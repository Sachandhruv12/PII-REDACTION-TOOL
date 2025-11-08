# 🚀 How to Start Your Backend Server

## Step-by-Step Instructions

### Option 1: Using Terminal/Command Prompt (Recommended)

1. **Open a new terminal/command prompt window**
   - Press `Win + R`, type `cmd` or `powershell`, press Enter
   - OR right-click in your project folder and select "Open in Terminal"

2. **Navigate to the backend folder:**
   ```bash
   cd C:\Users\HP\OneDrive\Desktop\value_ai_project\backend
   ```

3. **Start the server:**
   ```bash
   npm start
   ```

4. **You should see:**
   ```
   🚀 Server running on http://localhost:8000
   📁 Upload directory: ...
   📁 Redacted directory: ...
   ```

5. **Keep this window open** - the server needs to keep running!

---

### Option 2: Using VS Code Terminal

1. **Open VS Code** in your project folder

2. **Open a new terminal:**
   - Press `` Ctrl + ` `` (backtick)
   - OR go to Terminal → New Terminal

3. **Run these commands:**
   ```bash
   cd backend
   npm start
   ```

---

## ⚙️ Optional: Create .env File (for OpenAI API)

If you want to use the LLM redaction feature, create a `.env` file in the `backend` folder:

1. **Create a file named `.env`** in the `backend` folder

2. **Add this content:**
   ```
   PORT=8000
   OPENAI_API_KEY=your_openai_api_key_here
   NODE_ENV=development
   ```

3. **Replace `your_openai_api_key_here`** with your actual OpenAI API key

**Note:** The server will start without this file, but LLM redaction won't work.

---

## ✅ Verify Server is Running

After starting, you should see:
- ✅ `🚀 Server running on http://localhost:8000`
- ✅ No error messages

You can also test by opening: http://localhost:8000/health in your browser
- Should show: `{"status":"ok","timestamp":"..."}`

---

## 🛑 To Stop the Server

Press `Ctrl + C` in the terminal where the server is running.

---

## ❌ Troubleshooting

**"npm: command not found"**
- Install Node.js from https://nodejs.org/

**"Cannot find module"**
- Run `npm install` in the backend folder first

**"Port 8000 already in use"**
- Another process is using port 8000
- Change PORT in `.env` file to 8001 or another port
- Update frontend `App.jsx` line 20 to use the new port

**Server starts but frontend can't connect**
- Make sure CORS is configured (already done in server.js)
- Check that backend is on port 8000
- Check that frontend URL matches allowed origins

