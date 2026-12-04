// Shared database schema (Mac server and in-browser offline engine)
export async function initSchemaWith(pool: { query: (sql: string, params?: any[]) => Promise<any> }, opts: { seedAdmins?: boolean } = {}): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS projects (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      client TEXT,
      status TEXT DEFAULT 'pending',
      date TEXT,
      budget REAL,
      description TEXT,
      created_by TEXT,
      category TEXT DEFAULT 'piecework',
      partner_id INTEGER,
      account_manager_id INTEGER,
      partner_policy TEXT,
      partner_package TEXT,
      payment_status TEXT DEFAULT 'unpaid'
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      project_id INTEGER,
      assigned_to INTEGER,
      priority TEXT DEFAULT 'medium',
      status TEXT DEFAULT 'todo',
      due_date TEXT,
      created_by TEXT,
      description TEXT,
      service_name TEXT,
      service_price REAL,
      content_text TEXT,
      caption TEXT,
      hashtags TEXT,
      publish_accounts TEXT,
      supervisor_id INTEGER,
      client_approval TEXT DEFAULT 'pending',
      content_type TEXT,
      pieces_count INTEGER DEFAULT 1,
      project_item_id INTEGER,
      participating_trainees TEXT
    );

    CREATE TABLE IF NOT EXISTS team (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT,
      phone TEXT,
      type TEXT DEFAULT 'member',
      contract_type TEXT DEFAULT 'piecework',
      salary REAL,
      piece_name TEXT,
      piece_price REAL,
      services TEXT,
      password TEXT,
      description TEXT,
      avatar TEXT,
      avatar_icon TEXT,
      reward REAL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT,
      date TEXT,
      project_id INTEGER,
      created_by TEXT
    );

    CREATE TABLE IF NOT EXISTS goals (
      id SERIAL PRIMARY KEY,
      month TEXT UNIQUE,
      revenue_target REAL DEFAULT 0,
      target_wedding INTEGER DEFAULT 0,
      target_content INTEGER DEFAULT 0,
      target_commercial INTEGER DEFAULT 0,
      target_charity INTEGER DEFAULT 0,
      actual_revenue REAL DEFAULT 0,
      actual_profit REAL DEFAULT 0,
      actual_expenses REAL DEFAULT 0,
      saved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS evaluations (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL,
      evaluator_id INTEGER,
      month TEXT NOT NULL,
      attendance_score INTEGER DEFAULT 0,
      deadline_score INTEGER DEFAULT 0,
      policy_score INTEGER DEFAULT 0,
      teamwork_score INTEGER DEFAULT 0,
      development_score INTEGER DEFAULT 0,
      property_score INTEGER DEFAULT 0,
      notes TEXT,
      created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS trainee_evaluations (
      id SERIAL PRIMARY KEY,
      trainee_id INTEGER NOT NULL,
      evaluator_id INTEGER,
      month TEXT NOT NULL,
      discipline_score INTEGER DEFAULT 0,
      punctuality_score INTEGER DEFAULT 0,
      technical_score INTEGER DEFAULT 0,
      productivity_score INTEGER DEFAULT 0,
      teamwork_score INTEGER DEFAULT 0,
      belonging_score INTEGER DEFAULT 0,
      notes TEXT,
      created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      type TEXT NOT NULL,
      message TEXT NOT NULL,
      target_group TEXT,
      source_id INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      is_read INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS project_updates (
      id SERIAL PRIMARY KEY,
      project_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      created_by TEXT
    );

    CREATE TABLE IF NOT EXISTS project_items (
      id SERIAL PRIMARY KEY,
      project_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      price REAL DEFAULT 0,
      is_paid INTEGER DEFAULT 0,
      created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS marketing_strategies (
      id SERIAL PRIMARY KEY,
      project_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT,
      created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sponsored_ads (
      id SERIAL PRIMARY KEY,
      project_id INTEGER NOT NULL,
      platform TEXT,
      budget REAL,
      start_date TEXT,
      end_date TEXT,
      status TEXT DEFAULT 'pending',
      notes TEXT,
      client_approval TEXT DEFAULT 'pending',
      assigned_to INTEGER,
      supervisor_id INTEGER,
      participating_trainees TEXT
    );

    CREATE TABLE IF NOT EXISTS reels_schedule (
      id SERIAL PRIMARY KEY,
      project_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      shoot_date TEXT,
      publish_date TEXT,
      status TEXT DEFAULT 'planned',
      assigned_to INTEGER,
      notes TEXT,
      client_approval TEXT DEFAULT 'pending',
      supervisor_id INTEGER,
      participating_trainees TEXT
    );

    CREATE TABLE IF NOT EXISTS tasbeeh_records (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      count INTEGER DEFAULT 0,
      completed INTEGER DEFAULT 0,
      points_earned INTEGER DEFAULT 0,
      UNIQUE(user_id, date)
    );

    CREATE TABLE IF NOT EXISTS login_streaks (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      login_date TEXT NOT NULL,
      streak_count INTEGER DEFAULT 1,
      UNIQUE(user_id, login_date)
    );

    CREATE TABLE IF NOT EXISTS user_badges (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      badge_id TEXT NOT NULL,
      earned_at TEXT NOT NULL,
      UNIQUE(user_id, badge_id)
    );

    CREATE TABLE IF NOT EXISTS user_selected_badges (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      badge_id TEXT NOT NULL,
      slot INTEGER NOT NULL,
      UNIQUE(user_id, slot)
    );

    CREATE TABLE IF NOT EXISTS admin_evaluations (
      id SERIAL PRIMARY KEY,
      admin_id INTEGER NOT NULL,
      evaluator_id INTEGER NOT NULL,
      evaluator_type TEXT NOT NULL,
      month TEXT NOT NULL,
      communication_score INTEGER DEFAULT 0,
      support_score INTEGER DEFAULT 0,
      fairness_score INTEGER DEFAULT 0,
      leadership_score INTEGER DEFAULT 0,
      organization_score INTEGER DEFAULT 0,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS company_feedback (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      user_type TEXT NOT NULL,
      month TEXT NOT NULL,
      overall_rating INTEGER DEFAULT 0,
      environment_rating INTEGER DEFAULT 0,
      growth_rating INTEGER DEFAULT 0,
      suggestions TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS studio_backups (
      id SERIAL PRIMARY KEY,
      backup_type TEXT NOT NULL,
      label TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      data JSONB NOT NULL,
      size_bytes INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      id SERIAL PRIMARY KEY,
      key TEXT UNIQUE NOT NULL,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // Personal design style per user (added for the local version)
  await pool.query(`ALTER TABLE team ADD COLUMN IF NOT EXISTS ui_theme TEXT`);
  await pool.query(`ALTER TABLE team ADD COLUMN IF NOT EXISTS ui_color TEXT`);

  const seed = opts.seedAdmins !== false;
  const managers = ['اسلام مفيد', 'احمد حسن', 'محمد مفيد'];
  for (const name of seed ? managers : []) {
    await pool.query(
      `INSERT INTO team (name, type, password, role) VALUES ($1, 'admin', '123456', 'مدير') ON CONFLICT DO NOTHING`,
      [name]
    ).catch(() => {});
  }

  try {
    await pool.query(`
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint 
          WHERE conname = 'team_name_type_unique'
        ) THEN
          ALTER TABLE team ADD CONSTRAINT team_name_type_unique UNIQUE (name, type);
        END IF;
      END $$;
    `);
  } catch {}

  for (const name of seed ? managers : []) {
    const exists = await pool.query(
      `SELECT id FROM team WHERE name = $1 AND type = 'admin'`,
      [name]
    );
    if (exists.rows.length === 0) {
      await pool.query(
        `INSERT INTO team (name, type, password, role) VALUES ($1, 'admin', '123456', 'مدير')`,
        [name]
      );
    }
  }
}

