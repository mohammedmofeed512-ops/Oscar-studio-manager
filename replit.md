# Studio Management App

A full-stack studio/photography business management application with Arabic RTL UI.

## Architecture

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS
- **Backend**: Express.js (TypeScript) serving both API routes and Vite dev middleware
- **Database**: PostgreSQL (Replit managed cloud database, env: DATABASE_URL)
- **Backup**: Automated via node-cron — daily 2AM, weekly Sun 3AM, monthly 1st 4AM, yearly Jan 1st. Stored in `studio_backups` table as JSONB
- **Auth**: localStorage-based authentication. Admins: اسلام مفيد, احمد حسن, محمد مفيد (password: 123456)
- **Notifications**: Twilio WhatsApp (optional, requires env vars)

## Project Structure

- `server.ts` - Express server with all API routes + Vite middleware (fully async PostgreSQL)
- `pgdb.ts` - PostgreSQL pool, schema init, helper functions (getAll, getOne, run, rawQuery, withTransaction)
- `db.ts` - Legacy SQLite file (no longer used by server)
- `src/` - React frontend
  - `pages/` - 18 application pages (Login, Dashboard, Projects, ProjectDetails, Tasks, Team, Partners, Trainees, Management, Finance, Expenses, FinancialGoal, FinancialHistory, TeamDashboard, PartnerDashboard, Profile, Tasbeeh, CompanyStatus)
  - `components/` - Shared components (Layout, Avatar, Toast, ConfirmationModal, LoadingSpinner, Notifications)
  - `context/AuthContext.tsx` - React auth context (localStorage-based)
  - `lib/utils.ts` - Utility functions (cn)
- `vite.config.ts` - Vite configuration (watches ignored: .local/**, studio.db*)

## Database Tables (PostgreSQL)

projects, tasks, team, expenses, goals, evaluations, trainee_evaluations, notifications, project_updates, project_items, marketing_strategies, sponsored_ads, reels_schedule, tasbeeh_records, login_streaks, user_badges, user_selected_badges, admin_evaluations, company_feedback, **studio_backups**

## pgdb.ts Helper Functions

- `getAll(sql, params)` - SELECT returning array of rows (? placeholders auto-converted to $N)
- `getOne(sql, params)` - SELECT returning single row or null
- `run(sql, params)` - INSERT/UPDATE/DELETE; INSERT auto-appends RETURNING id; returns {id, changes}
- `rawQuery(sql, params)` - Raw pg query for dynamic SQL with $N placeholders
- `withTransaction(fn)` - Wraps fn in BEGIN/COMMIT, rollback on error
- `initSchema()` - Creates all tables if not exist, seeds 3 admin users

## Backup System

- **Automatic**: node-cron schedules in startServer():
  - Daily: 2AM (keep last 30)
  - Weekly: Sunday 3AM (keep last 52)
  - Monthly: 1st of month 4AM (keep last 24)
  - Yearly: January 1st 5AM (keep all)
  - Boot: creates a daily backup at every server start
- **Manual**: POST /api/backups/create with optional {label}
- **API**:
  - GET /api/backups — list all backups (id, type, label, created_at, size_bytes)
  - POST /api/backups/create — create manual backup
  - POST /api/backups/restore/:id — restore from backup (replaces all data)
  - DELETE /api/backups/:id — delete a backup
- **UI**: "النسخ الاحتياطية" button in Dashboard header opens management modal

## Financial System

### Income (إيرادات) — auto-recorded in expenses table
- **إيرادات_مشروع**: Project budgets (non-piecework projects with budget > 0) — auto-created on project create/update
- **إيرادات_مهمة**: Piecework item payments — auto-created when project item is marked as paid (is_paid toggle). Also created for task completion with service_price

### Expenses (مصروفات)
- **salaries**: Payroll — recorded via "صرف الرواتب" (record-salaries endpoint)
- **مكافآت**: Bonuses — auto-recorded when reward granted via POST /team/:id/reward or PUT /team/:id (reward increase)
- **تكلفة_مهمة**: Piecework task costs — auto-recorded when piecework employee's task → done
- **general, equipment, rent, marketing, maintenance, hospitality**: Manual expenses via Expenses page

### Stats Calculation (/api/stats/:month)
- Revenue = MAX(income records sum, non-piecework budgets + piecework paid items)
- Expenses = all expense records EXCEPT إيرادات_مشروع and إيرادات_مهمة
- Profit = Revenue - Expenses

## API Routes

All routes prefixed with `/api/`:
- Projects: GET/POST /projects, GET/PUT/DELETE /projects/:id
- Project updates: GET/POST /projects/:id/updates, GET /updates/recent
- Project items: GET/POST /projects/:id/items, PUT/DELETE /project-items/:id
- Tasks: GET/POST /tasks, PUT/DELETE /tasks/:id
- Marketing: GET/POST/DELETE /projects/:id/marketing-strategies, sponsored-ads, reels-schedule
- Team: GET/POST /team, GET/PUT/DELETE /team/:id, POST /team/:id/reward, GET /team-stats
- Notifications: GET/DELETE /notifications
- Evaluations: GET/POST /evaluations, GET /evaluations/:employeeId
- Trainee evaluations: GET/POST /trainee-evaluations, GET /trainee-evaluations/:traineeId
- Admin evaluations: GET/POST /admin-evaluations
- Company feedback: GET/POST /company-feedback
- Auth: POST /login
- Expenses: GET/POST /expenses, PUT/DELETE /expenses/:id, POST /expenses/record-salaries
- Goals: GET /goals/:month, GET /goals-history, POST /goals, GET /stats/:month
- Finance export: GET /finance/export/:month (CSV)
- Data: GET /export-data (JSON download), POST /import-data (restore from JSON)
- Backups: GET /backups, POST /backups/create, POST /backups/restore/:id, DELETE /backups/:id

## Running

- **Dev**: `npm run dev` (runs `tsx server.ts`) - serves on port 5000
- **Build**: `npm run build` - builds Vite frontend to `dist/`
- **Production**: `NODE_ENV=production node --import tsx server.ts` (serves built frontend from `dist/`)

## User Roles

- **admin**: Full access to all pages
- **team/member**: TeamDashboard, Tasbeeh, Profile
- **trainee**: TeamDashboard, Tasbeeh, Profile
- **partner**: PartnerDashboard (client info, calendar, content plan, ads, reels, approval system)

## Replit Configuration

- Workflow: "Start application" runs `npm run dev` on port 5000
- Deployment: VM target with `npm run build` + `NODE_ENV=production node --import tsx server.ts`
- Vite: `allowedHosts: true`, `host: '0.0.0.0'`, watch ignores `.local/**` and `studio.db*`
- PostgreSQL: DATABASE_URL auto-injected by Replit
