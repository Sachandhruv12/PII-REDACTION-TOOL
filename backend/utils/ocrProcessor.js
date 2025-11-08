import Tesseract from "tesseract.js";
import { PDFDocument } from "pdf-lib";
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { createCanvas, loadImage } from "canvas";

/**
 * Extract text from image using OCR
 */
async function extractTextFromImage(imagePath) {
  try {
    console.log(`  Performing OCR on image...`);
    const { data } = await Tesseract.recognize(imagePath, "eng");
    return {
      text: data.text,
      words: data.words.map((word) => ({
        text: word.text,
        bbox: word.bbox,
        confidence: word.confidence,
      })),
    };
  } catch (error) {
    console.error("OCR error:", error);
    return null;
  }
}

/**
 * Convert PDF to images using pdfjs-dist
 */
async function pdfToImages(pdfBytes, tempDir) {
  try {
    const pdfjsLib = await import("pdfjs-dist");
    const { createRequire } = await import("module");
    const require = createRequire(import.meta.url);

    try {
      const { GlobalWorkerOptions } = pdfjsLib;
      const workerPath = require.resolve("pdfjs-dist/build/pdf.worker.min.mjs");
      GlobalWorkerOptions.workerSrc = workerPath;
    } catch {
      console.log("    ⚠️  PDF worker not found, continuing without worker (slower but works)");
    }

    const getDocument = pdfjsLib.getDocument || pdfjsLib.default?.getDocument;
    const loadingTask = getDocument({ data: new Uint8Array(pdfBytes) });
    const pdfDoc = await loadingTask.promise;
    const images = [];

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      console.log(`    Rendering page ${pageNum}/${pdfDoc.numPages}...`);
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2.0 });

      const canvas = createCanvas(viewport.width, viewport.height);
      const ctx = canvas.getContext("2d");

      await page.render({ canvasContext: ctx, viewport }).promise;
      images.push(canvas.toBuffer("image/png"));
    }

    return images;
  } catch (error) {
    console.error("Error converting PDF to images:", error);
    throw new Error(`Failed to convert PDF: ${error.message}`);
  }
}

/**
 * Redact image based on OCR word positions
 */
async function redactImage(imageBuffer, wordsToRedact) {
  const img = await loadImage(imageBuffer);
  const { width, height } = img;

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);

  ctx.fillStyle = "black";
  for (const word of wordsToRedact) {
    const { x0, y0, x1, y1 } = word.bbox;
    const pad = 3;
    const x = Math.max(0, x0 - pad);
    const y = Math.max(0, y0 - pad);
    const w = Math.min(width - x, x1 - x0 + pad * 2);
    const h = Math.min(height - y, y1 - y0 + pad * 2);
    ctx.fillRect(x, y, w, h);
  }

  return canvas.toBuffer("image/png");
}

/**
 * Combine images into PDF
 */
async function imagesToPDF(imageBuffers, outputPath) {
  const pdfDoc = await PDFDocument.create();
  for (const imageBuffer of imageBuffers) {
    const img = await pdfDoc.embedPng(imageBuffer);
    const page = pdfDoc.addPage([img.width, img.height]);
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  }
  const pdfBytes = await pdfDoc.save();
  writeFileSync(outputPath, pdfBytes);
  return outputPath;
}

/**
 * Main OCR Redaction Flow (for Hugging Face LLM)
 */
export async function redactScannedPDF(filePath, outputDir, redactTypes) {
  const tempDir = join(outputDir, "temp_ocr");
  mkdirSync(tempDir, { recursive: true });
  console.log("📄 Processing scanned PDF with OCR...");

  try {
    const pdfBytes = readFileSync(filePath);
    console.log("  Converting PDF pages to images...");
    const pageImages = await pdfToImages(pdfBytes, tempDir);
    console.log(`  ✓ Converted ${pageImages.length} pages`);

    const ocrResults = [];
    for (let i = 0; i < pageImages.length; i++) {
      console.log(`\n  OCR for page ${i + 1}/${pageImages.length}...`);
      const tempImagePath = join(tempDir, `page_${i}.png`);
      writeFileSync(tempImagePath, pageImages[i]);
      const ocrResult = await extractTextFromImage(tempImagePath);
      ocrResults.push({ ...ocrResult, image: pageImages[i] });
    }

    const { findPIICandidates, batchRedactWithLLM } = await import("./llmRedactor.js");
    const fullText = ocrResults.map((r) => r.text).join("\n\n");
    const allCandidates = findPIICandidates(fullText);
    const filtered = allCandidates.filter(
      (c) => redactTypes.length === 0 || redactTypes.includes(c.type.toLowerCase())
    );

    console.log(`🔍 Found ${filtered.length} raw PII candidates`);

    let confirmed = [];
    try {
      confirmed = await batchRedactWithLLM(filtered, fullText);
      console.log(`  ✓ Hugging Face LLM confirmed ${confirmed.length} candidates`);
    } catch (e) {
      console.warn("⚠️  Hugging Face LLM failed, falling back to regex results");
      confirmed = filtered;
    }

    const redactedImages = [];
    for (let pageIdx = 0; pageIdx < ocrResults.length; pageIdx++) {
      const { text, words, image } = ocrResults[pageIdx];
      if (!words || words.length === 0) {
        redactedImages.push(image);
        continue;
      }

      const wordsToRedact = [];
      for (const cand of confirmed) {
        const candLower = cand.text.toLowerCase();
        const matches = words.filter((w) => {
          const wordLower = w.text.toLowerCase();
          return wordLower.includes(candLower) || candLower.includes(wordLower);
        });
        if (matches.length > 0) wordsToRedact.push(...matches);
      }

      if (wordsToRedact.length > 0) {
        const redacted = await redactImage(image, wordsToRedact);
        redactedImages.push(redacted);
      } else redactedImages.push(image);
    }

    console.log("\n  Creating final redacted PDF...");
    const { v4: uuidv4 } = await import("uuid");
    const outputPath = join(outputDir, `${uuidv4()}.pdf`);
    await imagesToPDF(redactedImages, outputPath);

    console.log("✅ OCR redaction complete!");
    return outputPath;
  } catch (error) {
    console.error("OCR redaction error:", error);
    throw error;
  }
}