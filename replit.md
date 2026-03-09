# Studio Management App

A full-stack studio/photography business management application with Arabic UI.

## Architecture

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS
- **Backend**: Express.js (TypeScript) serving both API routes and Vite dev middleware
- **Database**: SQLite via `better-sqlite3` (file: `studio.db`)
- **Auth**: Firebase Authentication (optional, requires env vars)
- **Notifications**: Twilio WhatsApp (optional, requires env vars)

## Project Structure

- `server.ts` - Express server with all API routes + Vite middleware
- `db.ts` - SQLite database setup and schema initialization
- `src/` - React frontend
  - `pages/` - Application pages (Dashboard, Projects, Tasks, Finance, etc.)
  - `components/` - Shared components
  - `context/` - React context (Auth)
  - `services/` - API service functions
- `vite.config.ts` - Vite configuration

## Running

- **Dev**: `npm run dev` (runs `tsx server.ts`) - serves on port 5000
- **Build**: `npm run build` - builds Vite frontend to `dist/`
- **Production**: `node --import tsx server.ts` (serves built frontend from `dist/`)

## Environment Variables

See `.env.example` for required variables:
- `VITE_FIREBASE_*` - Firebase configuration (required for auth)
- `TWILIO_*` - Twilio credentials (optional, for WhatsApp notifications)
- `GEMINI_API_KEY` - Google Gemini AI (optional)

## Replit Configuration

- Workflow: "Start application" runs `npm run dev` on port 5000
- Deployment: autoscale with `npm run build` + `node --import tsx server.ts`
- Vite configured with `allowedHosts: true` and `host: '0.0.0.0'` for Replit proxy
