# RankInAI - AI Visibility Platform

An "LLM SEO" platform that helps businesses understand and optimize their presence in AI assistant recommendations.

## Project Structure

```
geo/
├── frontend/          # Next.js 14 frontend application
├── backend/           # Node.js/Express backend API
└── README.md
```

## Features

- **Website Analysis**: Automatically scrape and analyze your website to understand your product
- **Competitor Discovery**: AI-powered competitor identification
- **Prompt Generation**: Generate prompts your ideal customers might ask AI
- **AI Simulation**: Test how different AI models (GPT-4, Claude, Gemini) respond to prompts
- **Share of Voice Analytics**: Track how often AI recommends your product vs competitors
- **Dashboard & Reporting**: Comprehensive analytics and insights

## Tech Stack

### Frontend
- Next.js 14 (App Router)
- TypeScript
- Tailwind CSS
- shadcn/ui
- React Query
- Zustand

### Backend
- Node.js with Express
- TypeScript
- Prisma ORM
- PostgreSQL
- BullMQ (Redis)
- OpenAI API

## Getting Started

### Prerequisites
- Node.js 18+
- PostgreSQL
- Redis
- OpenAI API Key

### Installation

1. Clone the repository
2. Set up environment variables (see `.env.example` files)
3. Install dependencies and start:

```bash
# Frontend
cd frontend
npm install
npm run dev

# Backend
cd backend
npm install
npm run dev
```

## License

MIT
