# How to Fix Your .env File

## ❌ What NOT to put in .env:
```
🚀 Server running on http://localhost:8000
📁 Upload directory: C:\Users\HP\OneDrive\Desktop\value_ai_project\backend\uploads
📁 Redacted directory: C:\Users\HP\OneDrive\Desktop\value_ai_project\backend\redacted
```

Those are just **messages** that the server prints when it starts. They don't belong in the .env file!

## ✅ What SHOULD be in .env:

Open your `.env` file in the `backend` folder and replace everything with:

```
PORT=8000
OPENAI_API_KEY=your_openai_api_key_here
NODE_ENV=development
```

## Steps:

1. **Open** `backend\.env` file in a text editor
2. **Delete** all the server messages
3. **Copy and paste** the correct content above
4. **Replace** `your_openai_api_key_here` with your actual OpenAI API key (if you have one)
5. **Save** the file

## What each line does:

- `PORT=8000` - Tells the server to run on port 8000
- `OPENAI_API_KEY=...` - Your OpenAI API key for smart redaction (optional, but needed for LLM features)
- `NODE_ENV=development` - Sets the environment to development mode

## After fixing:

1. **Stop** the server (Ctrl+C in the terminal)
2. **Restart** it with `npm start`
3. The server will now read the correct .env file

---

**Note:** The upload and redacted directories are automatically created by the server - you don't need to configure them in .env!

