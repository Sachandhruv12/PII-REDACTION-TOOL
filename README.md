# SafeText AI - Intelligent PII Redactor

A modern, AI-powered PDF redaction tool that intelligently identifies and redacts Personally Identifiable Information (PII) while avoiding over-redaction of institution names, project names, and company names.

## Features

- 🤖 **AI-Powered Redaction**: Uses OpenAI GPT models with custom prompt.txt for intelligent context-aware redaction
- 🎯 **Smart Detection**: Avoids redacting institution names, project names, and company names
- 📄 **PDF Support**: Handles both text-based and scanned PDFs
- 🎨 **Modern UI**: Beautiful, responsive interface with drag-and-drop file upload
- 📋 **Selective Redaction**: Choose which types of PII to redact (emails, phones, names, addresses, IDs)
- ⚡ **Fast Processing**: Efficient Node.js backend with Express

## Tech Stack

### Backend
- Node.js + Express
- OpenAI API (GPT-4o-mini)
- pdf-parse, pdf-lib for PDF processing
- Multer for file uploads

### Frontend
- React + Vite
- Modern CSS with gradients and animations
- Responsive design

## Setup Instructions

### Prerequisites
- Node.js (v18 or higher)
- npm or yarn
- OpenAI API key

### Backend Setup

1. Navigate to the backend directory:
```bash
cd backend
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file:
```bash
cp .env.example .env
```

4. Add your OpenAI API key to `.env`:
```
OPENAI_API_KEY=your_api_key_here
PORT=8000
NODE_ENV=development
```

5. Ensure `prompt.txt` exists in the backend directory (it should already be there)

6. Start the server:
```bash
npm start
# or for development with auto-reload:
npm run dev
```

The server will run on `http://localhost:8000`

### Frontend Setup

1. Navigate to the frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Start the development server:
```bash
npm run dev
```

The frontend will run on `http://localhost:5173`

## Usage

1. **Upload a PDF**: Drag and drop or click to upload a PDF file
2. **Select Redaction Types**: Use the dropdown to select which types of PII to redact:
   - Email Addresses
   - Phone Numbers
   - Names (personal names only, not institutions)
   - Addresses
   - ID Numbers (PAN, Aadhaar, SSN, etc.)
3. **Redact**: Click "Redact & Download PDF" to process and download the redacted PDF

## How It Works

1. **Text Extraction**: The PDF is parsed to extract all text content
2. **PII Detection**: Regex patterns identify potential PII candidates
3. **LLM Filtering**: OpenAI GPT model reviews each candidate using `prompt.txt` instructions to:
   - Verify if it's actual PII
   - Avoid redacting institution names, project names, company names
   - Make context-aware decisions
4. **Redaction**: Confirmed PII is redacted with black rectangles
5. **Download**: The redacted PDF is generated and downloaded

## Customization

### Modify Redaction Rules

Edit `backend/prompt.txt` to customize the AI's redaction behavior. The prompt file contains detailed instructions on:
- What to redact (personal PII)
- What NOT to redact (institutions, companies, projects)
- Context-aware decision making
- Handling ambiguous cases

### Adjust Redaction Types

Modify `frontend/src/components/RedactionOptions.jsx` to add or remove redaction types.

## Project Structure

```
value_ai_project/
├── backend/
│   ├── server.js              # Express server
│   ├── prompt.txt             # AI instructions for redaction
│   ├── package.json
│   ├── .env                   # Environment variables
│   └── utils/
│       ├── llmRedactor.js     # LLM integration
│       └── pdfProcessor.js    # PDF processing
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── components/
│   │   │   ├── UploadBox.jsx
│   │   │   ├── RedactionOptions.jsx
│   │   │   └── StatusMessage.jsx
│   │   └── styles.css
│   └── package.json
└── README.md
```

## Troubleshooting

### "OPENAI_API_KEY not set" warning
- Make sure you've created a `.env` file in the backend directory
- Add your OpenAI API key: `OPENAI_API_KEY=sk-...`
- Restart the server

### PDF not redacting properly
- Check that `prompt.txt` exists in the backend directory
- Verify your OpenAI API key is valid and has credits
- Check server console for error messages

### Frontend can't connect to backend
- Ensure backend is running on port 8000
- Check CORS settings in `backend/server.js`
- Verify frontend is running on port 5173

## License

This project is for demonstration purposes.

## Credits

Made with ❤️ by Dhruv | Powered by HuggingFace

