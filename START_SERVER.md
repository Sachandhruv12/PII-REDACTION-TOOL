# How to Start the Backend Server

## Quick Start

1. **Open a new terminal/command prompt**

2. **Navigate to backend directory:**
   ```bash
   cd C:\Users\HP\OneDrive\Desktop\value_ai_project\backend
   ```

3. **Create .env file (if not exists):**
   ```bash
   # Create .env file with this content:
   PORT=8000
   OPENAI_API_KEY=your_api_key_here
   NODE_ENV=development
   ```
   
   **Note:** The server will start without OPENAI_API_KEY, but LLM redaction won't work. You can add your key later.

4. **Start the server:**
   ```bash
   npm start
   ```
   
   You should see:
   ```
   🚀 Server running on http://localhost:8000
   📁 Upload directory: ...
   📁 Redacted directory: ...
   ```

5. **Keep this terminal open** - the server needs to keep running

6. **In another terminal, start the frontend:**
   ```bash
   cd C:\Users\HP\OneDrive\Desktop\value_ai_project\frontend
   npm run dev
   ```

## Alternative: Run in Background (Windows PowerShell)

If you want to run the backend in the background:

```powershell
cd C:\Users\HP\OneDrive\Desktop\value_ai_project\backend
Start-Process powershell -ArgumentList "-NoExit", "-Command", "npm start"
```

## Troubleshooting

- **Port 8000 already in use?** 
  - Change PORT in `.env` file to another port (e.g., 8001)
  - Update frontend `App.jsx` to use the new port

- **Missing .env file?**
  - Create it manually or copy from `.env.example` (if it exists)
  - Minimum required: `PORT=8000`

- **Server won't start?**
  - Make sure you're in the `backend` directory
  - Check that `node_modules` exists (run `npm install` if not)
  - Check for error messages in the terminal

