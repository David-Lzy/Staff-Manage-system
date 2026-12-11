CREATE TABLE departments (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  color text NOT NULL,
  description text NOT NULL
);
CREATE TABLE employees (
  id bigserial PRIMARY KEY,
  employee_number varchar(24) NOT NULL UNIQUE,
  name varchar(60) NOT NULL,
  department_id text NOT NULL REFERENCES departments(id),
  job_title varchar(80) NOT NULL,
  hire_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'on_leave', 'departed')),
  contract_start date NOT NULL,
  contract_end date,
  notes varchar(1000) NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK (contract_start >= hire_date),
  CHECK (contract_end IS NULL OR contract_end >= contract_start)
);
CREATE INDEX employees_department_status_idx ON employees(department_id, status) WHERE deleted_at IS NULL;
CREATE INDEX employees_contract_idx ON employees(contract_end) WHERE deleted_at IS NULL;
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE activity_log (
  id bigserial PRIMARY KEY,
  actor text NOT NULL,
  action text NOT NULL CHECK (action IN ('created','updated','deleted','restored','reset')),
  employee_id bigint,
  employee_name text NOT NULL,
  before_snapshot jsonb,
  after_snapshot jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_log_created_idx ON activity_log(created_at DESC);
CREATE TABLE rate_limits (
  key text NOT NULL,
  bucket text NOT NULL,
  uses integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(key, bucket)
);
CREATE TABLE demo_state (id integer PRIMARY KEY CHECK (id = 1), seeded_at timestamptz NOT NULL DEFAULT now());
