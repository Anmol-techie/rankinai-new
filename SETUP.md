# RankInAI - Complete Setup Guide

## Prerequisites

Before you begin, make sure you have the following installed:

- **Node.js** (v18 or higher) - [Download](https://nodejs.org/)
- **PostgreSQL** (v14 or higher) - [Download](https://www.postgresql.org/download/)
- **Redis** (optional, for job queues) - [Download](https://redis.io/download/)
- **OpenAI API Key** - [Get one here](https://platform.openai.com/api-keys)

## Quick Start

### 1. Install Node.js & npm

If you don't have Node.js installed:

```bash
# On macOS (using Homebrew)
brew install node

# Verify installation
node --version
npm --version
```

### 2. Set Up PostgreSQL Database

```bash
# On macOS (using Homebrew)
brew install postgresql@14
brew services start postgresql@14

# Create database
createdb rankinai

# Or using psql
psql postgres
CREATE DATABASE rankinai;
\q
```

### 3. Install Backend Dependencies

```bash
cd backend
npm install

# Install Prisma CLI globally (optional)
npm install -g prisma
```

### 4. Configure Backend Environment

```bash
# In the backend folder
cp .env.example .env

# Edit .env file with your settings
nano .env
```

Update `.env` with:

```env
# Database
DATABASE_URL=postgresql://your-username:@localhost:5432/rankinai

# JWT Secret (generate a random string)
JWT_SECRET=your-super-secret-jwt-key-change-this

# OpenAI API Key (REQUIRED)
OPENAI_API_KEY=sk-your-openai-api-key-here

# Server
PORT=4000
NODE_ENV=development

# Frontend URL
FRONTEND_URL=http://localhost:3000

# Redis (optional, for job queues)
REDIS_URL=redis://localhost:6379

# Optional: For competitor discovery via search
SERPER_API_KEY=your-serper-api-key
```

### 5. Initialize Database

```bash
# In the backend folder
npm run prisma:generate
npm run prisma:migrate

# This will create all tables in your database
```

### 6. Start Backend Server

```bash
# In the backend folder
npm run dev

# Server will start on http://localhost:4000
```

### 7. Install Frontend Dependencies

Open a new terminal:

```bash
cd frontend
npm install
```

### 8. Configure Frontend Environment

```bash
# In the frontend folder
cp .env.example .env.local

# Edit if needed (defaults should work)
nano .env.local
```

Update `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 9. Start Frontend Server

```bash
# In the frontend folder
npm run dev

# Frontend will start on http://localhost:3000
```

### 10. Open the App

Navigate to: **http://localhost:3000**

## First Time Usage

### 1. Create an Account

1. Go to http://localhost:3000
2. Click "Get Started" or "Sign Up"
3. Fill in your name, email, and password
4. You'll be redirected to the onboarding flow

### 2. Add Your First Company

1. Enter your company's website URL
2. Wait for the AI to analyze (30-60 seconds):
   - Scrapes your website
   - Extracts product information
   - Discovers competitors
   - Generates customer prompts
3. Click "Go to Dashboard"

### 3. Run Your First Simulation

1. From the dashboard, click "Run Simulations"
2. The system will:
   - Send all generated prompts to GPT-4
   - Analyze responses
   - Track mentions and recommendations
3. View results in the dashboard

## Troubleshooting

### Database Connection Issues

If you get database connection errors:

```bash
# Check if PostgreSQL is running
brew services list

# Restart PostgreSQL
brew services restart postgresql@14

# Check connection
psql -d rankinai
```

### Prisma Migration Issues

If migrations fail:

```bash
# Reset database (WARNING: Deletes all data)
npm run prisma:migrate reset

# Or manually drop and recreate
dropdb rankinai
createdb rankinai
npm run prisma:migrate
```

### OpenAI API Errors

If you get OpenAI errors:

1. Verify your API key is correct in `.env`
2. Check your OpenAI account has credits: https://platform.openai.com/account/usage
3. Ensure the key starts with `sk-`

### Port Already in Use

If port 4000 or 3000 is taken:

```bash
# Find process using port
lsof -i :4000
lsof -i :3000

# Kill the process
kill -9 <PID>

# Or change the port in .env and .env.local
```

## Project Structure

```
geo/
├── frontend/              # Next.js frontend
│   ├── app/              # Pages (Next.js App Router)
│   │   ├── page.tsx      # Landing page
│   │   ├── login/        # Login page
│   │   ├── signup/       # Signup page
│   │   ├── onboarding/   # Onboarding flow
│   │   └── dashboard/    # Main dashboard
│   ├── components/       # React components
│   │   └── ui/          # shadcn/ui components
│   └── lib/             # Utilities
│
├── backend/              # Express backend
│   ├── src/
│   │   ├── server.ts    # Main server file
│   │   ├── routes/      # API routes
│   │   ├── services/    # Business logic
│   │   │   ├── scraping.service.ts    # Web scraping
│   │   │   ├── analysis.service.ts    # AI analysis
│   │   │   ├── competitor.service.ts  # Competitor discovery
│   │   │   ├── prompt.service.ts      # Prompt generation
│   │   │   └── simulation.service.ts  # AI simulations
│   │   ├── lib/         # Utilities
│   │   └── middleware/  # Express middleware
│   └── prisma/
│       └── schema.prisma # Database schema
│
└── README.md
```

## Key Features

### 🔍 Automated Website Analysis
- Deep scraping of your website
- AI-powered product understanding
- Automatic keyword extraction
- Industry classification

### 🤖 Intelligent Prompt Generation
- AI generates realistic customer questions
- Based on your product and target audience
- Multiple categories (problem-based, feature-based, comparison)
- 100% automated - no manual work needed

### 🎯 Competitor Discovery
- AI identifies likely competitors
- Search-based discovery
- Confidence scoring
- Manual additions supported

### 📊 AI Simulation
- Test prompts against GPT-4, Claude, Gemini
- Automatic response analysis
- Track mentions and positioning
- Sentiment analysis

### 📈 Share of Voice Analytics
- Track how often AI recommends you
- Compare against competitors
- Historical trends
- Position tracking (1st, 2nd, 3rd)

## API Endpoints

### Authentication
- `POST /api/auth/signup` - Create account
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user

### Companies
- `POST /api/companies` - Create & analyze company
- `GET /api/companies` - List companies
- `GET /api/companies/:id` - Get company details
- `PATCH /api/companies/:id` - Update company

### Competitors
- `GET /api/companies/:id/competitors` - List competitors
- `POST /api/companies/:id/competitors` - Add competitor
- `DELETE /api/companies/:id/competitors/:competitorId` - Remove

### Prompts
- `GET /api/prompts/company/:companyId` - List prompts
- `POST /api/prompts/company/:companyId/generate` - Generate prompts
- `POST /api/prompts` - Create manual prompt
- `PATCH /api/prompts/:id` - Update prompt
- `DELETE /api/prompts/:id` - Delete prompt

### Simulations
- `POST /api/simulations/run` - Run single simulation
- `POST /api/simulations/batch` - Run batch simulation
- `GET /api/simulations/company/:companyId` - List simulations

### Analytics
- `GET /api/analytics/company/:companyId/sov` - Get SOV metrics
- `GET /api/analytics/company/:companyId/sov/history` - SOV history
- `GET /api/analytics/company/:companyId/competitors` - Competitor comparison

## Environment Variables Reference

### Backend (.env)

| Variable | Required | Description |
|----------|----------|-------------|
| DATABASE_URL | Yes | PostgreSQL connection string |
| JWT_SECRET | Yes | Secret for JWT tokens |
| OPENAI_API_KEY | Yes | OpenAI API key for AI features |
| PORT | No | Backend port (default: 4000) |
| NODE_ENV | No | Environment (development/production) |
| FRONTEND_URL | No | Frontend URL for CORS |
| REDIS_URL | No | Redis URL for job queues |
| SERPER_API_KEY | No | Serper API for search-based competitor discovery |

### Frontend (.env.local)

| Variable | Required | Description |
|----------|----------|-------------|
| NEXT_PUBLIC_API_URL | Yes | Backend API URL |
| NEXT_PUBLIC_APP_URL | No | Frontend URL |

## Development Tips

### Viewing Database

```bash
# Open Prisma Studio
cd backend
npm run prisma:studio

# Opens at http://localhost:5555
```

### Regenerating Prisma Client

After changing schema.prisma:

```bash
cd backend
npm run prisma:generate
npm run prisma:migrate
```

### Testing the API

Using curl:

```bash
# Health check
curl http://localhost:4000/health

# Create account
curl -X POST http://localhost:4000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","password":"password123"}'
```

## Production Deployment

### Frontend (Vercel)

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
cd frontend
vercel
```

### Backend (Railway/Render)

1. Create account on Railway or Render
2. Connect your GitHub repo
3. Set environment variables
4. Deploy

### Database (Supabase/Neon)

1. Create PostgreSQL instance
2. Update DATABASE_URL in production env
3. Run migrations:

```bash
npx prisma migrate deploy
```

## Cost Estimates

### OpenAI API Usage

- **Analysis**: ~$0.05 per company (one-time)
- **Prompt Generation**: ~$0.03 per company (one-time)
- **Simulations**: ~$0.01 per simulation

**Example**: 100 simulations/month = ~$1.50/month

### Infrastructure

- **Database**: Free tier on Supabase/Neon
- **Frontend**: Free on Vercel
- **Backend**: Free tier on Railway/Render

## Support

If you encounter issues:

1. Check this guide first
2. Review error messages carefully
3. Check logs: `backend/logs` and browser console
4. Ensure all environment variables are set

## Next Steps

1. ✅ Set up and test locally
2. Add your company and run simulations
3. Review generated prompts and customize
4. Track your Share of Voice over time
5. Optimize based on insights

## License

MIT
