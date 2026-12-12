# BriefReady

**Clarity Before Commitment.**  
AI-assisted project briefing platform built on the **ClarityGuard 360** framework for the Unstop Innovate Hackathon 2026.

> **Core Principle:** AI proposes. Code verifies. User decides.

---

## Phase 1 — Project Foundation

This phase establishes the full-stack TypeScript runtime, deterministic Zod schema validation, Express backend health-check endpoint, and React + Vite frontend shell.

### Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS
- **Backend:** Node.js, Express (TypeScript)
- **Validation:** Zod (shared client/server schemas)
- **Package Manager:** npm

### Project Structure

```text
.
├── server.ts                  # Unified Express + Vite dev/prod entry point
├── server/
│   ├── app.ts                 # Express app factory and API middleware
│   ├── config.ts              # Zod-validated environment configuration
│   └── routes/
│       └── health.ts          # GET /api/health route handler
├── shared/
│   └── health.ts              # Shared Zod schema and TypeScript types
├── src/
│   ├── App.tsx                # BriefReady Phase 1 application shell
│   ├── index.css              # Tailwind CSS v4 & typography tokens
│   ├── main.tsx               # React entry point
│   ├── components/
│   │   ├── Header.tsx         # Top navigation bar
│   │   └── HealthStatusCard.tsx # Live backend connection status panel
│   └── lib/
│       └── api.ts             # Typed health-check client with Zod verification
├── .env.example               # Example environment variables (no secrets)
├── .gitignore                 # Excludes node_modules, dist, logs, and .env*
└── package.json
```

---

## Getting Started

### Prerequisites
- **Node.js** v20.19+ or v22.12+ (recommended v22 LTS)
- **npm** v10+

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (never commit `.env` to source control):

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**Windows (Command Prompt):**
```cmd
copy .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

### 3. Run in Development Mode (Frontend + Backend Together)

```bash
npm run dev
```

This starts the Express server on `http://localhost:3000` with Vite middleware mounted so both the React frontend and `/api/*` backend routes run together on a single port across Windows, macOS, and Linux.

- **Frontend URL:** `http://localhost:3000`
- **Backend Health Check:** `http://localhost:3000/api/health`

### 4. Type-Check, Build, and Run in Production

```bash
npm run lint
npm run build
```

To start the built application in production mode:

**Windows (PowerShell):**
```powershell
$env:NODE_ENV="production"; npm start
```

**Windows (Command Prompt):**
```cmd
set NODE_ENV=production && npm start
```

**macOS / Linux:**
```bash
NODE_ENV=production npm start
```

### Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Starts Express + Vite together on port `3000` |
| `npm run build` | Builds the React frontend into `dist/` |
| `npm start` | Runs `server.ts` with Node.js |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Cross-platform removal of the `dist/` folder |
