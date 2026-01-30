# RankInAI - Quick Start Guide

Get up and running in **10 minutes**!

---

## ⚡ Prerequisites

You need these installed:
- **Node.js** (v18+) - [Download](https://nodejs.org/)
- **PostgreSQL** (v14+) - Database
- **OpenAI API Key** - [Get one here](https://platform.openai.com/api-keys)

---

## 📦 Step 1: Install Node.js (if not installed)

### Check if you have Node.js:
```bash
node --version
npm --version
```

### If not installed:

**macOS:**
```bash
# Using Homebrew
brew install node

# Or download from https://nodejs.org/
```

**Windows:**
- Download installer from https://nodejs.org/

**Linux:**
```bash
# Ubuntu/Debian
sudo apt update
sudo apt install nodejs npm

# Or use nvm: https://github.com/nvm-sh/nvm
```

---

## 🗄️ Step 2: Install & Setup PostgreSQL

### macOS:
```bash
# Install PostgreSQL
brew install postgresql@14

# Start PostgreSQL service
brew services start postgresql@14

# Verify it's running
brew services list | grep postgresql
```

### Windows:
1. Download from https://www.postgresql.org/download/windows/
2. Run installer (remember the password you set!)
3. PostgreSQL will start automatically

### Linux:
```bash
# Ubuntu/Debian
sudo apt update
sudo apt install postgresql postgresql-contrib

# Start service
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

---

## 🔧 Step 3: Create Database

### macOS/Linux:
```bash
# Create database (no password needed on macOS with default setup)
createdb rankinai

# Test connection
psql rankinai
# You should see: rankinai=#
# Type \q to exit
```

### Windows:
```bash
# Open Command Prompt or PowerShell as Administrator
# Login to PostgreSQL (use the password you set during installation)
psql -U postgres

# Inside psql, create database:
CREATE DATABASE rankinai;

# Exit
\q
```

### If you set a password during PostgreSQL installation:

Your `DATABASE_URL` will be:
```
postgresql://postgres:YOUR_PASSWORD@localhost:5432/rankinai
```

Replace `YOUR_PASSWORD` with your actual PostgreSQL password.

---

## 🚀 Step 4: Setup Backend

```bash
# Navigate to backend folder
cd backend

# Install dependencies
npm install

# The .env file is already created!
# Open it and add your OpenAI API key:
nano .env
# or
code .env
```

**Edit the `.env` file:**

```env
# If PostgreSQL has no password (macOS default):
DATABASE_URL=postgresql://postgres@localhost:5432/rankinai

# If PostgreSQL has a password:
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/rankinai

# ADD YOUR OPENAI API KEY HERE (REQUIRED!):
OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxx
```

**Generate database schema:**
```bash
# Generate Prisma client
npx prisma generate

# Run database migrations (creates all tables)
npx prisma migrate dev --name init

# You should see: "Your database is now in sync with your schema"
```

**Start the backend server:**
```bash
npm run dev

# You should see:
# 🚀 Server running on http://localhost:4000
```

✅ **Backend is ready!** Keep this terminal open.

---

## 🎨 Step 5: Setup Frontend

Open a **NEW terminal** window:

```bash
# Navigate to frontend folder
cd frontend

# Install dependencies
npm install

# The .env.local file is already created!
# No changes needed unless you changed ports

# Start the frontend
npm run dev

# You should see:
# ▲ Next.js 14.x.x
# - Local:   http://localhost:3000
```

✅ **Frontend is ready!**

---

## 🎉 Step 6: Open the App!

**Open your browser and go to:**
```
http://localhost:3000
```

You should see the landing page!

---

## 🧪 Step 7: Test the Platform

### Create an Account:
1. Click **"Get Started"**
2. Fill in:
   - Name: `Test User`
   - Email: `test@example.com`
   - Password: `password123`
3. Click **"Create Account"**

### Add Your First Company:
1. You'll be redirected to **onboarding**
2. Enter a website URL (try: `https://linear.app` or your own site)
3. Watch the AI analyze it! (takes 30-60 seconds)
4. See the dashboard with generated prompts

### Run Simulations:
1. Click **"Run Simulations"** button
2. Wait 1-2 minutes
3. See how AI talks about the brand!

---

## 🔍 Verify Everything is Working

### Check Backend Health:
```bash
curl http://localhost:4000/health

# Should return: {"status":"ok","message":"RankInAI API is running"}
```

### Check Database:
```bash
cd backend
npx prisma studio

# Opens database viewer at http://localhost:5555
# You should see all your tables: User, Company, Prompt, etc.
```

---

## 🐛 Common Issues & Fixes

### Issue 1: "PostgreSQL connection failed"

**Solution:**
```bash
# Check if PostgreSQL is running
# macOS:
brew services list | grep postgresql

# If not running:
brew services start postgresql@14

# Windows: Check Services app
# Linux:
sudo systemctl status postgresql
```

### Issue 2: "DATABASE_URL invalid"

**Fix the format in `.env`:**
```env
# No password (macOS default):
DATABASE_URL=postgresql://postgres@localhost:5432/rankinai

# With password:
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/rankinai

# With custom username:
DATABASE_URL=postgresql://YOUR_USERNAME:YOUR_PASSWORD@localhost:5432/rankinai
```

### Issue 3: "OpenAI API error"

**Check your API key:**
1. Make sure it starts with `sk-`
2. No spaces before/after the key
3. Valid and has credits: https://platform.openai.com/account/usage

```env
OPENAI_API_KEY=sk-proj-abc123...
```

### Issue 4: "Port 4000 already in use"

**Find and kill the process:**
```bash
# macOS/Linux:
lsof -ti:4000 | xargs kill -9

# Windows:
netstat -ano | findstr :4000
taskkill /PID <PID_NUMBER> /F
```

### Issue 5: "Prisma migration failed"

**Reset and try again:**
```bash
cd backend

# Drop database and recreate
dropdb rankinai
createdb rankinai

# Run migrations again
npx prisma migrate dev --name init
```

### Issue 6: "npm install fails"

**Clear cache and retry:**
```bash
# Clear npm cache
npm cache clean --force

# Delete node_modules
rm -rf node_modules package-lock.json

# Reinstall
npm install
```

---

## 📊 Database Schema Overview

Your database has **8 tables**:

```
┌─────────────────────┐
│ User                │  ← Authentication
├─────────────────────┤
│ - id                │
│ - email             │
│ - password (hashed) │
│ - name              │
└─────────────────────┘
         ↓
┌─────────────────────┐
│ Organization        │  ← Teams/Workspaces
├─────────────────────┤
│ - id                │
│ - name              │
│ - slug              │
│ - plan              │
└─────────────────────┘
         ↓
┌─────────────────────┐
│ Company             │  ← Your tracked products
├─────────────────────┤
│ - id                │
│ - name              │
│ - websiteUrl        │
│ - overview          │
│ - analyzedData      │  ← AI analysis results
│ - keywords          │
└─────────────────────┘
         ↓
    ┌────┴────┐
    ↓         ↓
┌──────────┐  ┌─────────┐
│Competitor│  │ Prompt  │  ← AI-generated questions
└──────────┘  └─────────┘
                   ↓
              ┌──────────┐
              │Simulation│  ← AI response tracking
              └──────────┘
                   ↓
              ┌──────────────┐
              │ShareOfVoice  │  ← Analytics
              └──────────────┘
```

---

## 🎯 What Happens During Analysis?

When you add a company URL, the system:

```
Step 1: Scraping (10-15 sec)
  → Crawls homepage + /about, /features, /pricing
  → Extracts: title, headings, content, images
  → Saves raw data

Step 2: AI Analysis (15-20 sec)
  → GPT-4 analyzes content
  → Extracts: company info, features, USPs, keywords
  → Saves structured data

Step 3: Competitor Discovery (10 sec)
  → AI identifies likely competitors
  → Searches for alternatives
  → Saves top 12 competitors

Step 4: Prompt Generation (10-15 sec)
  → GPT-4 generates 25 customer questions
  → Categorizes by type (problem, feature, comparison)
  → Saves all prompts

Total: ~50 seconds
```

---

## 💰 OpenAI API Costs

**Per company analysis:**
- Scraping: Free (we do it)
- Analysis: ~$0.05 (GPT-4)
- Prompt generation: ~$0.03 (GPT-4)
- **Total: ~$0.08 one-time**

**Per simulation batch (25 prompts):**
- 25 prompts × $0.01 = ~$0.25
- Analysis: ~$0.05
- **Total: ~$0.30 per batch**

**Monthly estimate:**
- 1 company: $0.08
- 4 simulation batches: $1.20
- **Total: ~$1.30/month** for active use

Very affordable! 💰

---

## 📝 Next Steps

Once you have the platform running:

1. ✅ **Analyze your company** - See what AI knows about you
2. ✅ **Review prompts** - Edit or add custom ones
3. ✅ **Run simulations** - Test against GPT-4
4. ✅ **Check competitors** - See who you're up against
5. ✅ **Track SOV** - Monitor your AI visibility

---

## 🆘 Still Having Issues?

**Check the logs:**

Backend logs:
```bash
# In backend terminal, you'll see errors
# Common: DB connection, OpenAI API errors
```

Frontend logs:
```bash
# Open browser DevTools (F12)
# Check Console tab for errors
```

Database viewer:
```bash
cd backend
npx prisma studio
# Opens http://localhost:5555
```

**Common success indicators:**

✅ Backend terminal shows: `🚀 Server running on http://localhost:4000`
✅ Frontend shows landing page at `http://localhost:3000`
✅ Can create account and see onboarding
✅ Analysis completes and shows dashboard

---

## 🎓 Understanding the Tech Stack

**Frontend:**
- Next.js 14 - React framework
- Tailwind CSS - Styling
- shadcn/ui - UI components
- React Query - Data fetching

**Backend:**
- Express.js - API server
- Prisma - Database ORM
- PostgreSQL - Database
- OpenAI API - AI features
- Playwright - Web scraping

**Flow:**
```
Browser (Next.js)
  ↓ HTTP requests
Backend (Express API)
  ↓ SQL queries
PostgreSQL Database
  ↓ AI calls
OpenAI GPT-4
```

---

You're all set! 🚀

For detailed documentation, see `SETUP.md` and `IMPLEMENTATION_SUMMARY.md`
