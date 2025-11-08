# OCR Feature Setup

## ✅ What's Been Added

1. **OCR Toggle** in the frontend UI
2. **OCR Processing** for scanned PDFs
3. **Automatic fallback** - if no text is found, OCR is used automatically

## 📦 Dependencies

All required packages are in `package.json`:
- `tesseract.js` - OCR engine
- `pdfjs-dist` - PDF to image conversion
- `canvas` - Image manipulation

## ⚠️ Known Issues & Solutions

### Issue: pdfjs-dist worker path error

If you see: `Cannot find module 'pdfjs-dist/legacy/build/pdf.mjs'`

**Solution:** The code now tries multiple worker paths and falls back to disabling the worker if needed. This is slower but works.

### If OCR still doesn't work:

1. **Check pdfjs-dist installation:**
   ```bash
   cd backend
   npm install pdfjs-dist@latest
   ```

2. **Alternative:** Use a different PDF-to-image library:
   - Install `pdf2pic` (requires poppler)
   - Or use `pdf-poppler` (requires poppler)

## 🚀 How to Use

1. **Upload a scanned PDF**
2. **Check "Use OCR (for scanned PDFs)"** checkbox
3. **Select redaction types**
4. **Click "Redact & Download PDF"**

## ⏱️ Performance

- OCR processing is **slower** than text-based redaction
- Expect **1-3 minutes per page** depending on:
  - Image quality
  - Page complexity
  - System performance

## 🔧 Troubleshooting

**"Failed to convert PDF to images"**
- Make sure `pdfjs-dist` is installed: `npm install pdfjs-dist`
- Check that `canvas` is installed: `npm install canvas`
- Restart the server after installing

**OCR not finding text**
- Ensure the scanned PDF has clear, readable text
- Try increasing image quality/resolution
- Check that Tesseract.js is working: it should download language data automatically

**Slow processing**
- This is normal for OCR - it's computationally intensive
- Consider processing fewer pages at a time
- Ensure your system has enough RAM

