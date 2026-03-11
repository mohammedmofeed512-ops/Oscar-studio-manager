# Studio Management App

A full-stack studio/photography business management application with Arabic RTL UI.

## Architecture

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS
- **Backend**: Express.js (TypeScript) serving both API routes and Vite dev middleware
- **Database**: SQLite via `better-sqlite3` (file: `studio.db`)
- **Auth**: localStorage-based authentication (no Firebase). Hardcoded MANAGERS: اسلام مفيد, احمد حسن, محمد مفيد (password: 123456)
- **Notifications**: Twilio WhatsApp (optional, requires env vars)

## Project Structure

- `server.ts` - Express server with all API routes + Vite middleware
- `db.ts` - SQLite database setup and schema initialization (19 tables)
- `src/` - React frontend
  - `pages/` - 18 application pages (Login, Dashboard, Projects, ProjectDetails, Tasks, Team, Partners, Trainees, Management, Finance, Expenses, FinancialGoal, FinancialHistory, TeamDashboard, PartnerDashboard, Profile, Tasbeeh, CompanyStatus)
  - `components/` - Shared components (Layout, Avatar, Toast, ConfirmationModal, LoadingSpinner, Notifications)
  - `context/AuthContext.tsx` - React auth context (localStorage-based)
  - `lib/utils.ts` - Utility functions (cn)
- `vite.config.ts` - Vite configuration

## Database Tables

projects, tasks, team, expenses, goals, evaluations, trainee_evaluations, notifications, project_updates, project_items, marketing_strategies, sponsored_ads, reels_schedule, tasbeeh_records, login_streaks, user_badges, user_selected_badges, admin_evaluations, company_feedback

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

### Pages showing financial data
- **Dashboard**: Monthly summary (revenue/expenses/profit) + goal progress
- **Finance**: Detailed monthly view with income records list, expense records list, ratios
- **Expenses**: Manual expense management (filters out income categories from display)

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
- Admin evaluations: GET/POST /admin-evaluations (team/trainees evaluate managers)
- Company feedback: GET/POST /company-feedback (team/trainees rate company & give suggestions)
- Auth: POST /login
- Expenses: GET/POST /expenses, PUT/DELETE /expenses/:id, POST /expenses/record-salaries
- Goals: GET /goals/:month, GET /goals-history, POST /goals, GET /stats/:month
- Data Backup: GET /export-data (download JSON backup), POST /import-data (restore from JSON backup)

## Running

- **Dev**: `npm run dev` (runs `tsx server.ts`) - serves on port 5000
- **Build**: `npm run build` - builds Vite frontend to `dist/`
- **Production**: `node --import tsx server.ts` (serves built frontend from `dist/`)

## User Roles

- **admin**: Full access to all pages (Dashboard, Projects, Tasks, Team, Partners, Trainees, Management, Finance, Expenses, Goals, Financial History, Profile)
- **team/member**: Access to TeamDashboard, Tasbeeh, and Profile
- **trainee**: Access to TeamDashboard, Tasbeeh, and Profile
- **partner**: Access to PartnerDashboard (client info tab with account manager & marketing strategies, calendar view with rejection/edit color indicators, content plan, sponsored ads, reels/video, client approval system)

## Replit Configuration

- Workflow: "Start application" runs `npm run dev` on port 5000
- Deployment: autoscale with `npm run build` + `node --import tsx server.ts`
- Vite configured with `allowedHosts: true` and `host: '0.0.0.0'` for Replit proxy
