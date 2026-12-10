CREATE TABLE IF NOT EXISTS hotel_branch (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  address TEXT,
  city TEXT
);

CREATE TABLE IF NOT EXISTS customer (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  passport_id TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS employee (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  hotel_branch_id INTEGER NOT NULL REFERENCES hotel_branch(id)
);

CREATE TABLE IF NOT EXISTS stay (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customer(id),
  hotel_branch_id INTEGER NOT NULL REFERENCES hotel_branch(id),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS review (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customer(id),
  stay_id INTEGER NOT NULL REFERENCES stay(id),
  hotel_branch_id INTEGER NOT NULL REFERENCES hotel_branch(id),
  employee_id INTEGER NOT NULL REFERENCES employee(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT
);
