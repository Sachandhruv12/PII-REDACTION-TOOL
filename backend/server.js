import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync } from 'fs';
import dotenv from 'dotenv';
import { v4 as uuidv4 } from 'uuid';
import { redactPDF } from './utils/pdfProcessor.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8000;

// Middleware
app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5174'
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Directories
const UPLOAD_DIR = join(__dirname, 'uploads');
const REDACTED_DIR = join(__dirname, 'redacted');

import { mkdir } from 'fs/promises';
await mkdir(UPLOAD_DIR, { recursive: true });
await mkdir(REDACTED_DIR, { recursive: true });

// Multer configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}.pdf`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'), false);
    }
  },
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

// Routes
app.post('/upload', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    
    const fileId = req.file.filename.replace('.pdf', '');
    res.json({
      success: true,
      file_id: fileId,
      filename: req.file.originalname
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Upload failed', details: error.message });
  }
});

app.post('/redact', async (req, res) => {
  try {
    const {
      file_id,
      redact_types = [],
      use_ocr = false
    } = req.body;

    if (!file_id) {
      return res.status(400).json({ error: 'file_id is required' });
    }

    const filePath = join(UPLOAD_DIR, `${file_id}.pdf`);
    const { existsSync } = await import('fs');
    
    if (!existsSync(filePath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Load prompt.txt
    const promptPath = join(__dirname, 'prompt.txt');
    let systemPrompt = '';
    try {
      systemPrompt = readFileSync(promptPath, 'utf-8');
    } catch (error) {
      console.warn('Could not read prompt.txt, using default');
      systemPrompt = 'You are a PII redaction assistant. Only redact personal information like names, emails, phones, addresses, and IDs. Do NOT redact institution names, company names, or project names.';
    }

    // Process PDF with smart redaction
    const outputPath = await redactPDF(
      filePath,
      REDACTED_DIR,
      redact_types,
      use_ocr,
      systemPrompt
    );

    // Send file
    res.download(outputPath, 'redacted.pdf', (err) => {
      if (err) {
        console.error('Download error:', err);
        res.status(500).json({ error: 'Failed to send file' });
      }
    });
  } catch (error) {
    console.error('Redaction error:', error);
    res.status(500).json({ error: 'Redaction failed', details: error.message });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📁 Upload directory: ${UPLOAD_DIR}`);
  console.log(`📁 Redacted directory: ${REDACTED_DIR}`);
});

