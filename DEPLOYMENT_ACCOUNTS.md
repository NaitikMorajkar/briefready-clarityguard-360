# BriefReady – ClarityGuard 360: Accounts & Project Vault Deployment Guide

## Architecture Summary

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Authentication | Supabase Auth (managed) | Sign up, login, logout, password reset, session management |
| Database | Supabase PostgreSQL | Project vault storage with Row Level Security |
| Backend | Express.js (existing) | Vault API routes with Supabase JWT verification |
| Frontend | React 19 + TypeScript | Auth UI, vault UI, guest mode preserved |

## Prerequisites

1. A Supabase project (https://supabase.com)
2. The BriefReady backend deployed on Render (existing)
3. Node.js 18+ for local development

## Step 1: Create Supabase Project

1. Go to https://supabase.com and create a new project
2. Note your Project URL and Anon Key from Settings → API
3. Note your Service Role Key from Settings → API (keep secret, server-side only)

## Step 2: Run Database Migration

1. In your Supabase dashboard, go to the SQL Editor
2. Copy and paste the contents of `supabase/migrations/001_project_vault.sql`
3. Click Run

This creates the `projects` table with Row Level Security policies that enforce user ownership.

## Step 3: Configure Environment Variables

### `.env` (local development)

```env
# Supabase Auth + Project Vault (optional; guest mode works without these)
VITE_SUPABASE_URL="https://your-project-ref.supabase.co"
VITE_SUPABASE_ANON_KEY="your-anon-key"
SUPABASE_URL="https://your-project-ref.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"
SUPABASE_ANON_KEY="your-anon-key"
```

### Render Dashboard (production)

Add these environment variables in the Render dashboard for the `briefready-api` service:

| Key | Value | Sensitivity |
|-----|-------|-------------|
| `SUPABASE_URL` | https://your-project-ref.supabase.co | Server-side |
| `SUPABASE_SERVICE_ROLE_KEY` | your-service-role-key | **SECRET** - server-side only |
| `SUPABASE_ANON_KEY` | your-anon-key | Server-side |
| `VITE_SUPABASE_URL` | https://your-project-ref.supabase.co | Frontend (Vite) |
| `VITE_SUPABASE_ANON_KEY` | your-anon-key | Frontend (Vite) |

**Never commit `.env` to version control.** The `.env.example` file documents all required variables without real values.

## Step 4: Configure Supabase Auth Settings

1. In Supabase dashboard, go to Authentication → Settings
2. Set "Site URL" to your BriefReady URL (e.g., https://your-app.onrender.com)
3. Add redirect URLs:
   - https://your-app.onrender.com/auth/callback
   - http://localhost:3000/auth/callback (for local development)
4. Enable email confirmations if desired (recommended for production)

## Step 5: Deploy

1. Commit your code (excluding `.env`)
2. Push to your Git repository
3. Render will auto-deploy on push
4. Verify `/api/health` returns 200

## Guest Mode (when auth is not configured)

If `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_ANON_KEY` are not set:
- The `/api/vault/*` routes return 503 `AUTH_NOT_CONFIGURED`
- The frontend hides sign-in/sign-up UI
- All existing features work in guest mode using localStorage
- Users can still create, extract, analyze, and export projects locally

## Security Model

1. **Authentication**: Supabase Auth manages users, sessions, and passwords. BriefReady never stores passwords.
2. **Session verification**: Every vault API request includes a Bearer JWT. The Express middleware verifies it with Supabase using the service role key.
3. **Row Level Security**: PostgreSQL RLS policies enforce `auth.uid() = user_id` on all SELECT, INSERT, UPDATE, DELETE operations.
4. **Server-side ownership**: Vault routes additionally filter by `user_id` from the verified JWT, providing defense in depth.
5. **No secrets in frontend**: `SUPABASE_SERVICE_ROLE_KEY` is server-side only. `VITE_SUPABASE_ANON_KEY` is frontend-safe (Supabase anon key is designed for client use).
6. **No password logging**: Passwords, tokens, and API keys are never logged.

## File Changes Summary

### New files
- `supabase/migrations/001_project_vault.sql` — Database migration
- `src/types/auth.ts` — Auth and vault types
- `shared/vault.ts` — Shared Zod schemas for vault API
- `src/lib/auth.ts` — Supabase client + auth helpers
- `src/lib/vault.ts` — Vault API client
- `src/components/auth/AuthProvider.tsx` — Auth context provider
- `src/components/auth/LoginPage.tsx` — Login page
- `src/components/auth/SignUpPage.tsx` — Sign up page
- `src/components/auth/AccountSettings.tsx` — Account settings
- `src/components/vault/MyProjects.tsx` — My Projects dashboard
- `src/components/vault/ProjectDialogs.tsx` — Save/Rename/Delete dialogs
- `server/middleware/requireAuth.ts` — Supabase JWT verification middleware
- `server/routes/vault.ts` — Vault CRUD routes with ownership enforcement

### Modified files
- `src/App.tsx` — Auth integration, vault view, save-to-vault dialog
- `src/components/Layout.tsx` — Auth props, user menu
- `src/components/Header.tsx` — Sign in/out, user menu
- `src/components/Sidebar.tsx` — Vault nav, user account section
- `src/components/AnalysisResults.tsx` — Save to Vault button
- `src/types/request.ts` — userId field, vault WorkspaceView
- `server/config.ts` — Supabase env vars, isAuthConfigured()
- `server/app.ts` — Vault route mounting
- `server.ts` — Pass vault deps to createApp
- `package.json` — Added @supabase/supabase-js dependency
- `.env.example` — Documented new env vars

## Testing

Run `npm test` to execute all tests (179 existing + new auth/vault tests).
Run `npm run lint` for TypeScript type checking.
Run `npm run build` for production build verification.

## Known Limitations

1. Guest-to-account transition saves the current project after sign-in, but requires explicit user action (no silent auto-upload)
2. Vault requires Supabase to be configured; without it, the vault is unavailable but guest mode works fully
3. Password reset uses Supabase's email flow; ensure redirect URLs are configured
4. The service role key must be kept secret and never exposed to the frontend
