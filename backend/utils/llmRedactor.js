import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let cachedPrompt = null;
const HF_MODEL = 'HuggingFaceH4/zephyr-7b-beta tiiuae/falcon-7b-instruct'; // You can change this
const HF_API_URL = `https://api-inference.huggingface.co/models/${HF_MODEL}`;

/**
 * Helper: Get Hugging Face API key
 */
function getHuggingFaceKey() {
  const apiKey = process.env.HUGGINGFACE_API_KEY;
  if (!apiKey) {
    console.warn('⚠️  HUGGINGFACE_API_KEY not set. LLM redaction will be disabled.');
    return null;
  }
  return apiKey;
}

/**
 * Helper: Load redaction prompt
 */
function loadPrompt() {
  if (cachedPrompt) return cachedPrompt;

  try {
    const promptPath = join(__dirname, '..', 'prompt.txt');
    cachedPrompt = readFileSync(promptPath, 'utf-8');
    return cachedPrompt;
  } catch (error) {
    console.warn('Could not load prompt.txt:', error.message);
    return 'You are a PII redaction assistant. Only redact personal information. Do NOT redact institution names, company names, or project names.';
  }
}

/**
 * Use Hugging Face API for redaction decision
 */
export async function shouldRedactWithLLM(text, context = '', piiType = 'unknown') {
  const apiKey = getHuggingFaceKey();
  if (!apiKey) {
    return { shouldRedact: false, confidence: 'low', reason: 'LLM not available' };
  }

  const systemPrompt = loadPrompt();

  const userPrompt = `
${systemPrompt}

Analyze this text snippet and determine if it should be redacted as PII.

Text: "${text}"
Type: ${piiType}
Context: "${context.substring(0, 200)}"

Based on the instructions, should this be redacted?
- Respond ONLY with "YES" or "NO"
- If uncertain, respond "NO"
`;

  try {
    const response = await fetch(HF_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        inputs: userPrompt,
        parameters: {
          max_new_tokens: 20,
          temperature: 0.1,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`HF API error: ${response.statusText}`);
    }

    const data = await response.json();
    const answer = data[0]?.generated_text?.trim().toUpperCase() || '';
    const shouldRedact = answer.includes('YES') && !answer.includes('NO');

    return {
      shouldRedact,
      confidence: shouldRedact ? 'high' : 'low',
      reason: answer,
    };
  } catch (error) {
    console.error('❌ Hugging Face API call failed:', error.message);
    return { shouldRedact: false, confidence: 'low', reason: 'HF API call failed' };
  }
}

/**
 * Retry wrapper for Hugging Face API
 */
async function safeHFCall(callFn, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await callFn();
    } catch (err) {
      if (err.message.includes('rate') || err.message.includes('429')) {
        const wait = 10 * attempt;
        console.warn(`⚠️  Rate limit hit (attempt ${attempt}), waiting ${wait}s...`);
        await new Promise((res) => setTimeout(res, wait * 1000));
      } else {
        throw err;
      }
    }
  }
  throw new Error('Max retries reached for Hugging Face call');
}

/**
 * Confirm PII candidates using Hugging Face
 */
export async function batchRedactWithLLM(candidates, text) {
  if (!candidates || candidates.length === 0) return [];

  const apiKey = getHuggingFaceKey();
  if (!apiKey) return [];

  const confirmed = [];
  const batchSize = 20;

  for (let i = 0; i < candidates.length; i += batchSize) {
    const batch = candidates.slice(i, i + batchSize);

    const prompt = `
You are a data protection assistant.
Given a text and a list of potential PII items, confirm which ones are actually PII.

Text:
${text.slice(0, 4000)}

Candidates:
${batch.map((c, idx) => `${idx + 1}. "${c.text}" [${c.type}]`).join('\n')}

Return JSON list of confirmed items as: {"confirmed": [{"text": "...", "type": "..."}]}.
`;

    const data = await safeHFCall(async () => {
      const res = await fetch(HF_API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inputs: prompt,
          parameters: {
            max_new_tokens: 300,
            temperature: 0,
          },
        }),
      });

      if (!res.ok) throw new Error(`HF API failed with ${res.status}`);
      return await res.json();
    });

    const content = data[0]?.generated_text || '{}';
    let parsed = { confirmed: [] };

    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = { confirmed: [] };
    }

    if (Array.isArray(parsed.confirmed)) confirmed.push(...parsed.confirmed);
  }

  return confirmed;
}

/**
 * Regex-based initial PII candidate detection
 */
export function findPIICandidates(text) {
  const candidates = [];

  // Email pattern
  const emailRegex = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
  let match;
  while ((match = emailRegex.exec(text)) !== null) {
    candidates.push({
      type: 'email',
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  // Phone pattern
  const phoneRegex = /(\+?\d{1,3}[-.\s]?)?(\(?\d{2,4}\)?[-.\s]?)?\d{3,4}[-.\s]?\d{3,4}/g;
  while ((match = phoneRegex.exec(text)) !== null) {
    const digits = match[0].replace(/\D/g, '');
    if (digits.length >= 7 && digits.length <= 15) {
      candidates.push({
        type: 'phone',
        text: match[0],
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }

  // Name pattern
  const nameRegex = /\b([A-Z][a-z]{1,30}\s+(?:[A-Z]\.\s+)?[A-Z][a-z]{1,30})\b/g;
  while ((match = nameRegex.exec(text)) !== null) {
    candidates.push({
      type: 'name',
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  // Address pattern
  const addressRegex = /\b\d{1,4}\s+[\w\s,.#-]{3,100}?(?:Road|Street|Avenue|Lane|Drive|Block|Sector|Nagar|Colony)\b/gi;
  while ((match = addressRegex.exec(text)) !== null) {
    candidates.push({
      type: 'address',
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  // ID pattern
  const idRegex = /\b(?:Aadhaar|PAN|SSN|Passport|Voter|UID)[:\s#-]*[A-Z0-9\-]{4,}\b/gi;
  while ((match = idRegex.exec(text)) !== null) {
    candidates.push({
      type: 'id',
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  // Remove duplicates
  const unique = [];
  const seen = new Set();
  for (const cand of candidates) {
    const key = `${cand.type}:${cand.text.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(cand);
    }
  }

  return unique;
}