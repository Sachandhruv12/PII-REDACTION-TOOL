import pdf from 'pdf-parse';
import { PDFDocument, rgb } from 'pdf-lib';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { v4 as uuidv4 } from 'uuid';
import { findPIICandidates } from './llmRedactor.js';

/**
 * Extract text with coordinates using pdf.js
 */
async function extractTextWithPositions(filePath) {
  try {
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const dataBuffer = readFileSync(filePath);
    
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(dataBuffer),
      useSystemFonts: true
    });
    
    const pdfDoc = await loadingTask.promise;
    const pageData = [];
    
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const viewport = page.getViewport({ scale: 1.0 });
      
      const items = textContent.items.map(item => ({
        text: item.str,
        x: item.transform[4],
        y: viewport.height - item.transform[5],
        width: item.width,
        height: item.height,
        pageHeight: viewport.height
      }));
      
      pageData.push({
        pageNum,
        items,
        viewport
      });
    }
    
    return pageData;
  } catch (error) {
    console.error('Error extracting text positions:', error);
    return null;
  }
}

/**
 * Find all occurrences of text on a page
 */
function findTextOccurrences(pageItems, searchText) {
  const matches = [];
  const normalizedSearch = searchText.toLowerCase().trim();
  const searchWords = normalizedSearch.split(/\s+/);
  
  // Method 1: Direct exact match in single item
  pageItems.forEach(item => {
    const normalizedItem = item.text.toLowerCase().trim();
    if (normalizedItem === normalizedSearch || normalizedItem.includes(normalizedSearch)) {
      matches.push({
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height
      });
    }
  });
  
  // Method 2: Match across multiple consecutive items (for multi-word phrases)
  for (let i = 0; i < pageItems.length; i++) {
    let combinedText = '';
    let matchedItems = [];
    let startX = Infinity;
    let endX = -Infinity;
    let startY = pageItems[i].y;
    let maxHeight = 0;
    
    for (let j = i; j < Math.min(i + 15, pageItems.length); j++) {
      const currentItem = pageItems[j];
      combinedText += currentItem.text + ' ';
      matchedItems.push(currentItem);
      
      startX = Math.min(startX, currentItem.x);
      endX = Math.max(endX, currentItem.x + currentItem.width);
      maxHeight = Math.max(maxHeight, currentItem.height);
      
      const normalizedCombined = combinedText.trim().toLowerCase();
      
      if (normalizedCombined.includes(normalizedSearch)) {
        const width = endX - startX;
        const isDuplicate = matches.some(m => 
          Math.abs(m.x - startX) < 5 && Math.abs(m.y - startY) < 5
        );
        
        if (!isDuplicate) {
          matches.push({
            x: startX,
            y: startY,
            width: width,
            height: maxHeight
          });
        }
        break;
      }
      
      const allWordsPresent = searchWords.every(word => 
        normalizedCombined.includes(word)
      );
      
      if (allWordsPresent && searchWords.length > 1) {
        const width = endX - startX;
        const isDuplicate = matches.some(m => 
          Math.abs(m.x - startX) < 5 && Math.abs(m.y - startY) < 5
        );
        
        if (!isDuplicate) {
          matches.push({
            x: startX,
            y: startY,
            width: width,
            height: maxHeight
          });
        }
        break;
      }
    }
  }
  
  // Method 3: Find individual words if multi-word search failed
  if (matches.length === 0 && searchWords.length > 1) {
    for (const word of searchWords) {
      if (word.length < 3) continue;
      
      pageItems.forEach(item => {
        const normalizedItem = item.text.toLowerCase().trim();
        if (normalizedItem === word || normalizedItem.includes(word)) {
          const isDuplicate = matches.some(m => 
            Math.abs(m.x - item.x) < 5 && Math.abs(m.y - item.y) < 5
          );
          
          if (!isDuplicate) {
            matches.push({
              x: item.x,
              y: item.y,
              width: item.width,
              height: item.height
            });
          }
        }
      });
    }
  }
  
  return matches;
}

/**
 * Get full text from PDF for PII detection
 */
async function getFullText(filePath) {
  try {
    const dataBuffer = readFileSync(filePath);
    const data = await pdf(dataBuffer);
    return data.text;
  } catch (error) {
    console.error('Error extracting text:', error);
    return null;
  }
}

/**
 * Redact PDF with accurate positioning
 */
export async function redactPDF(filePath, outputDir, redactTypes = [], useOCR = false, systemPrompt = '') {
  try {
    if (useOCR) {
      const { redactScannedPDF } = await import('./ocrProcessor.js');
      return await redactScannedPDF(filePath, outputDir, redactTypes, systemPrompt);
    }

    console.log('📄 Processing PDF...');
    
    const fullText = await getFullText(filePath);
    if (!fullText) {
      console.log('⚠️  No text found in PDF, attempting OCR...');
      const { redactScannedPDF } = await import('./ocrProcessor.js');
      return await redactScannedPDF(filePath, outputDir, redactTypes, systemPrompt);
    }

    console.log('📍 Extracting text positions...');
    const pageData = await extractTextWithPositions(filePath);
    if (!pageData) {
      console.log('⚠️  Could not get text positions, attempting OCR...');
      const { redactScannedPDF } = await import('./ocrProcessor.js');
      return await redactScannedPDF(filePath, outputDir, redactTypes, systemPrompt);
    }

    const activeTypes = redactTypes.length > 0 ? redactTypes : ['email', 'phone', 'name', 'address', 'id'];
    const allCandidates = findPIICandidates(fullText);
    const toRedact = allCandidates.filter(c => activeTypes.includes(c.type.toLowerCase()));

    console.log(`Found ${toRedact.length} PII items to redact: ${[...new Set(toRedact.map(c => c.type))].join(', ')}`);

    const pdfBytes = readFileSync(filePath);
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const pages = pdfDoc.getPages();

    let redactionCount = 0;

    for (const { pageNum, items, viewport } of pageData) {
      const page = pages[pageNum - 1];
      const { height: pageHeight } = page.getSize();
      
      for (const candidate of toRedact) {
        const matches = findTextOccurrences(items, candidate.text);
        
        if (matches.length === 0) {
          console.log(`⚠️  Could not find "${candidate.text}" on page ${pageNum}`);
          continue;
        }
        
        for (const match of matches) {
          const rectY = pageHeight - match.y - match.height;
          const padding = 3;
          const extraWidth = match.width * 0.05;
          
          page.drawRectangle({
            x: match.x - padding,
            y: rectY - padding,
            width: match.width + (padding * 2) + extraWidth,
            height: match.height + (padding * 2),
            color: rgb(0, 0, 0),
            opacity: 1,
          });

          redactionCount++;
          console.log(`✓ Redacted ${candidate.type}: "${candidate.text.substring(0, 40)}..." on page ${pageNum}`);
        }
      }
    }

    if (redactionCount === 0) {
      console.log('⚠️  Warning: No text positions found for redaction.');
    }

    const outputId = uuidv4();
    const outputPath = join(outputDir, `${outputId}.pdf`);
    const modifiedPdfBytes = await pdfDoc.save();
    writeFileSync(outputPath, modifiedPdfBytes);

    console.log(`✅ Redaction complete! ${redactionCount} items redacted.`);
    console.log(`📁 Output: ${outputPath}`);
    
    return outputPath;
  } catch (error) {
    console.error('❌ PDF redaction error:', error);
    throw error;
  }
}