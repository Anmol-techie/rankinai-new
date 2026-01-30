# 🚀 Complete Setup & Fix Guide

## Step 1: Add Database Column

The `marketAnalysis` column needs to be added to the database.

### Option A: Using psql (Quickest)
```bash
psql -h localhost -U postgres -d rankinai -c 'ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "marketAnalysis" JSONB;'
```
Password: `admin`

### Option B: Using the script
```bash
cd /Users/anmol/Documents/geo/backend
node add-column.js
```

### Option C: Using any PostgreSQL client
Connect to:
- Host: localhost:5432
- Database: rankinai
- User: postgres
- Password: admin

Run:
```sql
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "marketAnalysis" JSONB;
```

## Step 2: Regenerate Prisma Client

```bash
cd /Users/anmol/Documents/geo/backend
npx prisma generate
```

## Step 3: Restart Backend

```bash
cd /Users/anmol/Documents/geo/backend
# Stop current server (Ctrl+C if running)
npm run dev
```

## Step 4: Test the System

1. **Add a company** (e.g., IndoSpace - https://indospace.in)
2. Watch the backend logs - you should see:
   ```
   Starting analysis for company...
   Step 1: Scraping website...
   Step 2: AI Analysis...
   Step 3: Discovering competitors...
   AI found X competitors
   Step 4: Generating prompts...
   Generated X prompts
   Step 5: Analyzing market position...
   Market analysis complete
   ```

## What's Fixed

### ✅ Empty OpenAI Response
- Increased token limits to accommodate GPT-5 reasoning tokens
- Changed default model to GPT-4 for stability
- Added better error logging

### ✅ Competitor Discovery
- Now automatically discovers competitors via AI
- Robust error handling - won't fail if AI returns empty
- Detailed logging to track progress
- NO MANUAL WORK NEEDED!

### ✅ Analysis Workflow
- Each step (Analysis, Competitors, Prompts, Market Analysis) has independent error handling
- If one step fails, others continue
- Fallback to basic extraction if AI analysis fails

### ✅ Share of Voice Metrics
- Shows AI-estimated metrics BEFORE running simulations
- Based on market analysis and competitive positioning
- Clear "Estimated" badges
- Automatic switch to real data once simulations run

## Expected Behavior

### For IndoSpace (or any company):

1. **Scraping**: Extracts content from website + key pages
2. **AI Analysis**: Identifies industry, features, USPs, target audience
3. **Competitors** (AUTO): AI discovers 10-12 competitors like:
   - Warehouse development companies
   - Industrial real estate players
   - Logistics park operators
4. **Prompts** (AUTO): Generates 25 prompts like:
   - "Best industrial warehouse space in Mumbai"
   - "Grade A warehouse developers in India"
   - "Alternatives to IndoSpace for logistics parks"
5. **Market Analysis** (AUTO): Estimates:
   - Share of Voice: ~15-25% (niche player)
   - Brand Visibility: 60-75
   - Market Position: "challenger" or "niche"
   - Recommended actions to improve SOV

### Dashboard Shows:
- Estimated SOV: 18% (example)
- Est. Market Queries: 1000
- Estimated mentions: 180
- Market Position: Niche
- Blue banner: "AI-Estimated Metrics"

## Troubleshooting

### Still getting empty responses?
- Check model in `.env`: Should be `gpt-4-turbo-preview`
- Restart backend after any .env changes
- Check OpenAI API key is valid

### Competitors not showing?
- Check backend logs for "Step 3: Discovering competitors..."
- Should see "AI found X competitors"
- If empty, check OpenAI API limits/quota

### Database errors?
- Make sure PostgreSQL is running
- Verify column was added: `\d+ "Company"` in psql
- Run `npx prisma generate` after schema changes

## Current Configuration

**Backend**: `/Users/anmol/Documents/geo/backend`
- Port: 4000
- Database: rankinai (PostgreSQL)
- Model: gpt-4-turbo-preview (stable)

**Frontend**: `/Users/anmol/Documents/geo/frontend`
- Port: 3000 (or 3001)
- API: http://localhost:4000/api

## Key Improvements Made

1. **Robust Error Handling**: System continues even if individual steps fail
2. **Increased Token Limits**: All AI calls now support GPT-5 reasoning tokens
3. **Better Logging**: Detailed console logs for debugging
4. **Automatic Fallbacks**: Basic extraction if AI fails
5. **Market Analysis**: AI-generated SOV estimates before simulations
6. **Competitor Discovery**: Fully automatic, no manual input needed

## Next Steps

After setup works:
1. Add IndoSpace (should complete all 5 steps)
2. Check competitors page (should show 10-12 auto-discovered)
3. Check prompts page (should show 25 AI-generated prompts)
4. Check analytics/market analysis tab (should show estimates)
5. Run simulations to get real data

Everything should be **100% AUTOMATED** - no manual work! 🎯
