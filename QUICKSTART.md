# Quick Start Guide

## 🚀 Get Started in 5 Minutes

### Step 1: Backend Setup
```bash
cd backend
npm install
```

Create `.env` file:
```
OPENAI_API_KEY=your_key_here
PORT=8000
```

Start server:
```bash
npm start
```

### Step 2: Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

### Step 3: Use the App
1. Open http://localhost:5173
2. Drag & drop a PDF
3. Select redaction types from dropdown
4. Click "Redact & Download PDF"

## ✨ Key Features

- **Smart AI Redaction**: Uses `prompt.txt` to avoid over-redacting institutions/projects
- **Beautiful UI**: Modern gradient design with smooth animations
- **Drag & Drop**: Easy file upload
- **Selective Redaction**: Choose exactly what to redact
- **Responsive**: Works on desktop and mobile

## 🔧 Troubleshooting

**Backend won't start?**
- Check Node.js version (need v18+)
- Verify `.env` file exists with `OPENAI_API_KEY`

**Frontend can't connect?**
- Make sure backend is running on port 8000
- Check browser console for errors

**Redaction not working?**
- Verify OpenAI API key is valid
- Check `prompt.txt` exists in backend folder
- Look at server console for error messages

## 📝 Customization

Edit `backend/prompt.txt` to change how the AI redacts data. The prompt file controls:
- What gets redacted (personal PII)
- What doesn't get redacted (institutions, companies)
- Context-aware decision making

