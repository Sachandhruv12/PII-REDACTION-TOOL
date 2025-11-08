import pdf from 'pdf-parse';
import { PDFDocument, rgb } from 'pdf-lib';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { v4 as uuidv4 } from 'uuid';
import { findPIICandidates, shouldRedactWithLLM } from './llmRedactor.js';

/**
 * Extract text from PDF with page information
 */
async function extractTextFromPDF(filePath) {
  try {
    const dataBuffer = readFileSync(filePath);
    const data = await pdf(dataBuffer);
    return {
      text: data.text,
      numPages: data.numpages
    };
  } catch (error) {
    console.error('Text extraction error:', error);
    return null;
  }
}

/**
 * Get context around a text match (for better LLM decisions)
 */
function getContext(text, start, end, radius = 150) {
  const contextStart = Math.max(0, start - radius);
  const contextEnd = Math.min(text.length, end + radius);
  return text.substring(contextStart, contextEnd);
}

/**
 * Split text into approximate pages (for positioning)
 */
function splitIntoPages(text, numPages) {
  const avgCharsPerPage = Math.floor(text.length / numPages);
  const pages = [];
  let currentPos = 0;
  
  for (let i = 0; i < numPages; i++) {
    const start = currentPos;
    const end = i === numPages - 1 ? text.length : start + avgCharsPerPage;
    pages.push({
      start,
      end,
      text: text.substring(start, end)
    });
    currentPos = end;
  }
  
  return pages;
}

/**
 * Redact PDF using smart LLM-based detection
 */
export async function redactPDF(filePath, outputDir, redactTypes = [], useOCR = false, systemPrompt = '') {
  try {
    // If OCR is requested, use OCR-based redaction
    if (useOCR) {
      const { redactScannedPDF } = await import('./ocrProcessor.js');
      return await redactScannedPDF(filePath, outputDir, redactTypes, systemPrompt);
    }
    
    // Extract text from text-based PDF
    const textData = await extractTextFromPDF(filePath);
    
    if (!textData || !textData.text) {
      // If no text found, try OCR as fallback
      console.log('⚠️  No text found in PDF, attempting OCR...');
      const { redactScannedPDF } = await import('./ocrProcessor.js');
      return await redactScannedPDF(filePath, outputDir, redactTypes, systemPrompt);
    }

    const fullText = textData.text;
    const numPages = textData.numPages;

    // Filter redact types
    const activeTypes = redactTypes.length > 0 ? redactTypes : ['email', 'phone', 'name', 'address', 'id'];
    
    // Find PII candidates
    const allCandidates = findPIICandidates(fullText);
    
    // Filter by active types
    const filteredCandidates = allCandidates.filter(c => 
      activeTypes.includes(c.type.toLowerCase())
    );

    console.log(`Found ${filteredCandidates.length} PII candidates of types: ${[...new Set(filteredCandidates.map(c => c.type))].join(', ')}`);

    // Use LLM to filter out false positives (institutions, projects, etc.)
    const contextWindow = 200;
    const toRedact = [];
    const hasOpenAI = !!process.env.HUGGINGFACE_API_KEY;
    
    if (!hasOpenAI) {
      console.log('⚠️  No OpenAI API key found. Using basic filtering (may redact institution names).');
    }
    
    // Process candidates with LLM filtering
    for (const candidate of filteredCandidates) {
      const context = getContext(fullText, candidate.start, candidate.end, contextWindow);
      
      // Check for institution/project indicators in context
      const lowerContext = context.toLowerCase();
      const hasInstitutionHint = [
        'university', 'college', 'school', 'institute', 'project', 'company', 
        'ltd', 'inc', 'corp', 'organization', 'department', 'team', 'works',
        'technologies', 'systems', 'solutions', 'services'
      ].some(hint => lowerContext.includes(hint));
      
      let shouldRedact = false;
      
      // For emails, phones, IDs - ALWAYS redact by default (they're clearly PII)
      // These should NEVER be skipped unless LLM explicitly says no with high confidence
      if (['email', 'phone', 'id'].includes(candidate.type)) {
        shouldRedact = true; // Default: ALWAYS redact
        
        // Only check with LLM if context suggests it might be part of institution
        // But if LLM fails or is uncertain, STILL redact (safety first for PII)
        if (hasInstitutionHint && hasOpenAI) {
          try {
            const decision = await shouldRedactWithLLM(candidate.text, context, candidate.type);
            // Only skip if LLM explicitly says NO with high confidence
            if (decision.shouldRedact === false && decision.confidence === 'high') {
              shouldRedact = false;
              console.log(`    ⚠️  LLM says skip ${candidate.type} (high confidence)`);
            } else {
              // LLM says yes, or is uncertain - redact for safety
              shouldRedact = true;
            }
          } catch (error) {
            // LLM failed (429, etc.) - default to redacting for safety
            // Don't log every 429 error (too noisy)
            shouldRedact = true;
          }
        }
        // If no institution hint, definitely redact (no LLM check needed)
      }
      // For names - use LLM if available, otherwise use basic heuristics
      else if (candidate.type === 'name') {
        const nameText = candidate.text.toLowerCase();
        
        // Check if it's clearly a section header
        const isSectionHeader = [
          'education', 'skills', 'experience', 'projects', 'coursework', 
          'technical', 'professional', 'relevant', 'leadership', 'responsibility',
          'present', 'stack', 'business', 'rule', 'core', 'national', 'talent',
          'search', 'examination', 'web', 'development', 'master', 'course',
          'oriented programming', 'data structures', 'database management',
          'operating system', 'software defined', 'networking'
        ].some(header => nameText.includes(header));
        
        // Check if it's clearly an institution name
        const isInstitution = [
          'university', 'college', 'school', 'institute', 'vidyalaya', 'thapar',
          'technologies', 'systems', 'solutions', 'services', 'pvt', 'ltd', 'inc'
        ].some(inst => nameText.includes(inst));
        
        // Check if it's a skill/attribute phrase (not a personal name)
        const isSkillOrAttribute = [
          'innovative', 'thinking', 'self', 'teaching', 'project', 'work',
          'creative', 'problem', 'solving', 'team', 'player', 'communication',
          'analytical', 'critical', 'detail', 'oriented', 'time', 'management',
          'adaptable', 'flexible', 'proactive', 'collaborative', 'independent'
        ].some(skill => nameText.includes(skill));
        
        // Check if it's a job title or role
        const isJobTitle = [
          'developer', 'engineer', 'manager', 'analyst', 'designer', 'architect',
          'consultant', 'specialist', 'coordinator', 'director', 'lead', 'senior',
          'junior', 'assistant', 'executive', 'officer'
        ].some(title => nameText.includes(title));
        
        if (isSectionHeader || isInstitution || isSkillOrAttribute || isJobTitle) {
          shouldRedact = false;
          const reason = isSectionHeader ? 'section header' : 
                        isInstitution ? 'institution' : 
                        isSkillOrAttribute ? 'skill/attribute' : 'job title';
          console.log(`    ⚠️  Skipping "${candidate.text}" - appears to be ${reason}`);
        } else {
          // Likely a personal name - check if it's a simple 2-word name
          const words = candidate.text.trim().split(/\s+/);
          const isSimpleName = words.length === 2 && 
                              words.every(w => w.length > 1 && w[0] === w[0].toUpperCase());
          
          if (isSimpleName) {
            // Simple 2-word capitalized name - likely personal name, redact it
            shouldRedact = true;
          } else if (hasOpenAI) {
            // More complex - use LLM
            try {
              const decision = await shouldRedactWithLLM(candidate.text, context, candidate.type);
              shouldRedact = decision.shouldRedact;
            } catch (error) {
              // LLM failed - be conservative, don't redact if uncertain
              console.log(`    ⚠️  LLM check failed for name, skipping to avoid false positives`);
              shouldRedact = false;
            }
          } else {
            // No LLM - be conservative, only redact if it's a simple name
            shouldRedact = isSimpleName && !hasInstitutionHint;
          }
        }
      }
      // For addresses - use LLM if available
      else if (candidate.type === 'address') {
        if (hasOpenAI) {
          try {
            const decision = await shouldRedactWithLLM(candidate.text, context, candidate.type);
            shouldRedact = decision.shouldRedact;
          } catch (error) {
            // LLM failed - use basic heuristic
            console.log(`    ⚠️  LLM check failed for address, using basic heuristic`);
            shouldRedact = !hasInstitutionHint;
          }
        } else {
          // Basic heuristic: redact addresses unless clearly institutional
          shouldRedact = !hasInstitutionHint;
        }
      }
      
      if (shouldRedact) {
        toRedact.push(candidate);
        console.log(`✓ Will redact ${candidate.type}: "${candidate.text.substring(0, 50)}"`);
      } else {
        const reason = hasInstitutionHint ? 'likely institution/project' : 'filtered by LLM';
        console.log(`✗ Skipping ${candidate.type}: "${candidate.text.substring(0, 50)}" (${reason})`);
      }
    }

    console.log(`\n📊 Summary: ${toRedact.length} out of ${filteredCandidates.length} candidates will be redacted`);

    // Load PDF with pdf-lib
    const pdfBytes = readFileSync(filePath);
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const pages = pdfDoc.getPages();

    // Split text into pages for mapping
    const pageTexts = splitIntoPages(fullText, numPages);

    // For each page, find and redact text
    for (let pageIndex = 0; pageIndex < pages.length && pageIndex < pageTexts.length; pageIndex++) {
      const page = pages[pageIndex];
      const pageInfo = pageTexts[pageIndex];
      const { width, height } = page.getSize();

      // Find candidates on this page
      const pageCandidates = toRedact.filter(cand => 
        cand.start >= pageInfo.start && cand.end <= pageInfo.end
      );

      // Redact each candidate
      if (pageCandidates.length > 0) {
        console.log(`  Page ${pageIndex + 1}: Found ${pageCandidates.length} items to redact`);
        
        // Group candidates by approximate vertical position (line)
        const lineGroups = new Map();
        const textLines = pageInfo.text.split('\n');
        let currentTextPos = 0;
        
        for (let lineIdx = 0; lineIdx < textLines.length; lineIdx++) {
          const line = textLines[lineIdx];
          const lineStart = pageInfo.start + currentTextPos;
          const lineEnd = lineStart + line.length;
          
          // Find candidates on this line
          const lineCandidates = pageCandidates.filter(cand => 
            cand.start >= lineStart && cand.start < lineEnd
          );
          
          if (lineCandidates.length > 0) {
            if (!lineGroups.has(lineIdx)) {
              lineGroups.set(lineIdx, []);
            }
            lineGroups.get(lineIdx).push(...lineCandidates);
          }
          
          currentTextPos += line.length + 1; // +1 for newline
        }
        
        // Redact each candidate individually with improved positioning
        for (const candidate of pageCandidates) {
          try {
            // Find which line this candidate is on and its position within that line
            let lineIdx = -1;
            let charPosInLine = 0;
            let lineStart = pageInfo.start;
            let foundLine = '';
            
            for (let i = 0; i < textLines.length; i++) {
              const lineEnd = lineStart + textLines[i].length;
              if (candidate.start >= lineStart && candidate.start < lineEnd) {
                lineIdx = i;
                foundLine = textLines[i];
                charPosInLine = candidate.start - lineStart;
                break;
              }
              lineStart = lineEnd + 1; // +1 for newline
            }
            
            if (lineIdx === -1 || !foundLine) continue;
            
            // Calculate Y position: PDF coordinates start from bottom
            // Use a more accurate line height calculation
            const avgLineHeight = 14; // Average line height in points
            const totalEstimatedLines = Math.ceil(height / avgLineHeight);
            const actualLineHeight = height / Math.max(textLines.length, totalEstimatedLines);
            const yPos = height - ((lineIdx + 1) * actualLineHeight);
            
            // Calculate X position more accurately
            // Find the actual position of the text in the line
            const lineBeforeCandidate = foundLine.substring(0, charPosInLine);
            const candidateInLine = foundLine.substring(charPosInLine, charPosInLine + candidate.text.length);
            
            // Estimate character width (monospace approximation: ~6 points per char for 12pt font)
            const charWidth = 6;
            const xStart = width * 0.1 + (lineBeforeCandidate.length * charWidth);
            const textWidth = Math.max(candidate.text.length * charWidth * 1.3, 30); // At least 30 points wide
            
            // Draw multiple overlapping rectangles to ensure coverage
            // This compensates for positioning inaccuracies
            const rectHeight = Math.max(18, actualLineHeight * 0.9);
            
            // Main rectangle
            page.drawRectangle({
              x: Math.max(width * 0.05, xStart - 5), // Slight left padding
              y: Math.max(0, yPos - rectHeight * 0.5),
              width: Math.min(textWidth + 10, width * 0.9 - xStart), // Slight right padding
              height: rectHeight,
              color: rgb(0, 0, 0),
              opacity: 1.0
            });
            
            // Additional smaller rectangles for better coverage
            if (candidate.text.length > 5) {
              // Left side coverage
              page.drawRectangle({
                x: Math.max(width * 0.05, xStart - 8),
                y: Math.max(0, yPos - rectHeight * 0.5),
                width: 15,
                height: rectHeight,
                color: rgb(0, 0, 0),
                opacity: 1.0
              });
              
              // Right side coverage
              page.drawRectangle({
                x: Math.min(width * 0.9, xStart + textWidth - 7),
                y: Math.max(0, yPos - rectHeight * 0.5),
                width: 15,
                height: rectHeight,
                color: rgb(0, 0, 0),
                opacity: 1.0
              });
            }
            
            console.log(`    ✓ Redacted ${candidate.type} "${candidate.text.substring(0, 30)}..." at line ${lineIdx + 1}, pos ${Math.round(xStart)}`);
          } catch (error) {
            console.warn(`    ✗ Could not redact "${candidate.text}":`, error.message);
          }
        }
      } else {
        console.log(`  Page ${pageIndex + 1}: No items to redact on this page`);
      }
    }

    // Save redacted PDF
    const outputId = uuidv4();
    const outputPath = join(outputDir, `${outputId}.pdf`);
    const pdfBytesModified = await pdfDoc.save();
    writeFileSync(outputPath, pdfBytesModified);

    return outputPath;
  } catch (error) {
    console.error('PDF redaction error:', error);
    throw error;
  }
}

