-- hm ad World: PostgreSQL Schema
CREATE TYPE permission_scope AS ENUM ('none', 'own', 'team', 'all');
CREATE TYPE client_type AS ENUM ('OneTime', 'Retainer');
CREATE TYPE project_service AS ENUM ('Video', 'Branding', 'Website');
CREATE TYPE task_priority AS ENUM ('High', 'Medium', 'Low');
CREATE TYPE task_status AS ENUM ('To Do', 'In Progress', 'Review', 'Done');
CREATE TYPE milestone_status AS ENUM ('Upcoming', 'At Risk', 'Reached');
CREATE TYPE issue_severity AS ENUM ('Critical', 'High', 'Medium', 'Low');
CREATE TYPE issue_status AS ENUM ('Open', 'In Progress', 'Resolved');

CREATE TABLE roles (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE permissions (
  id SERIAL PRIMARY KEY,
  key VARCHAR(80) UNIQUE NOT NULL,
  label VARCHAR(120) NOT NULL,
  module VARCHAR(60) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role_id INT NOT NULL REFERENCES roles(id),
  manager_id INT REFERENCES users(id) ON DELETE SET NULL,
  job_title VARCHAR(100) NOT NULL DEFAULT 'Member',
  workload_pct INT NOT NULL DEFAULT 80,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  refresh_token_hash TEXT,
  reset_code VARCHAR(20),
  reset_code_exp TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE role_permissions (
  role_id INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  scope permission_scope NOT NULL DEFAULT 'none',
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_permissions (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  scope permission_scope NOT NULL DEFAULT 'none',
  granted BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (user_id, permission_id)
);

CREATE TABLE projects (
  id SERIAL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  owner_id INT NOT NULL REFERENCES users(id),
  client_type client_type NOT NULL DEFAULT 'OneTime',
  service project_service NOT NULL DEFAULT 'Website',
  status VARCHAR(60) NOT NULL DEFAULT 'Planning',
  progress INT NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  start_date DATE NOT NULL,
  due_date DATE NOT NULL,
  budget_paise BIGINT NOT NULL DEFAULT 0,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE project_members (
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_in_project VARCHAR(80) NOT NULL DEFAULT 'Contributor',
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE tasks (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  assignee_id INT NOT NULL REFERENCES users(id),
  priority task_priority NOT NULL DEFAULT 'Medium',
  status task_status NOT NULL DEFAULT 'To Do',
  due_date DATE NOT NULL,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE milestones (
  id SERIAL PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  due_date DATE NOT NULL,
  status milestone_status NOT NULL DEFAULT 'Upcoming',
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE issues (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) UNIQUE NOT NULL,
  title VARCHAR(200) NOT NULL,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  severity issue_severity NOT NULL DEFAULT 'Medium',
  status issue_status NOT NULL DEFAULT 'Open',
  owner_id INT NOT NULL REFERENCES users(id),
  reported_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE time_entries (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id INT REFERENCES tasks(id) ON DELETE SET NULL,
  work_date DATE NOT NULL,
  hours NUMERIC(5,2) NOT NULL CHECK (hours > 0 AND hours <= 24),
  notes TEXT,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE expenses (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  note VARCHAR(255) NOT NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  spent_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE files (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  uploaded_by INT NOT NULL REFERENCES users(id),
  size_bytes BIGINT NOT NULL,
  mime_type VARCHAR(120) NOT NULL DEFAULT 'application/octet-stream',
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE comments (
  id SERIAL PRIMARY KEY,
  project_id INT REFERENCES projects(id) ON DELETE CASCADE,
  author_id INT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE activity_log (
  id SERIAL PRIMARY KEY,
  actor_id INT REFERENCES users(id) ON DELETE SET NULL,
  actor_name VARCHAR(120) NOT NULL,
  action TEXT NOT NULL,
  entity_type VARCHAR(60),
  entity_id INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE app_settings (
  key VARCHAR(80) PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tasks_assignee ON tasks(assignee_id);
CREATE INDEX idx_tasks_project ON tasks(project_id);
CREATE INDEX idx_issues_owner ON issues(owner_id);
CREATE INDEX idx_time_user_date ON time_entries(user_id, work_date);
CREATE INDEX idx_users_manager ON users(manager_id);

CREATE TYPE invite_type AS ENUM ('Employee', 'Client');
CREATE TYPE invite_status AS ENUM ('Pending', 'Accepted', 'Revoked');

CREATE TABLE project_invites (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  email VARCHAR(160) NOT NULL,
  name VARCHAR(120),
  invite_type invite_type NOT NULL DEFAULT 'Employee',
  role_in_project VARCHAR(80) NOT NULL DEFAULT 'Contributor',
  token VARCHAR(120) UNIQUE NOT NULL,
  status invite_status NOT NULL DEFAULT 'Pending',
  expires_at TIMESTAMPTZ NOT NULL,
  invited_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
