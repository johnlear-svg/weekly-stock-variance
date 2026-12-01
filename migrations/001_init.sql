CREATE TABLE IF NOT EXISTS venues (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL DEFAULT '',
  tolerance_pct DOUBLE PRECISION NOT NULL DEFAULT 5,
  tolerance_value DOUBLE PRECISION NOT NULL DEFAULT 10
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  venue_id INTEGER
);

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  venue_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  unit_cost DOUBLE PRECISION NOT NULL,
  par_level DOUBLE PRECISION,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (venue_id, name)
);

CREATE TABLE IF NOT EXISTS recipes (
  id SERIAL PRIMARY KEY,
  venue_id INTEGER NOT NULL,
  menu_item TEXT NOT NULL,
  product_id INTEGER NOT NULL,
  portion DOUBLE PRECISION NOT NULL,
  UNIQUE (venue_id, menu_item, product_id)
);

CREATE TABLE IF NOT EXISTS weeks (
  id SERIAL PRIMARY KEY,
  venue_id INTEGER NOT NULL,
  week_ending TEXT NOT NULL,
  status TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  UNIQUE (venue_id, week_ending)
);

CREATE TABLE IF NOT EXISTS movements (
  id SERIAL PRIMARY KEY,
  week_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  opening_qty DOUBLE PRECISION NOT NULL,
  delivery_qty DOUBLE PRECISION NOT NULL,
  wastage_qty DOUBLE PRECISION NOT NULL,
  closing_qty DOUBLE PRECISION,
  UNIQUE (week_id, product_id)
);

CREATE TABLE IF NOT EXISTS sales_lines (
  id SERIAL PRIMARY KEY,
  week_id INTEGER NOT NULL,
  menu_item TEXT NOT NULL,
  qty DOUBLE PRECISION NOT NULL,
  net_sales DOUBLE PRECISION,
  UNIQUE (week_id, menu_item)
);

CREATE TABLE IF NOT EXISTS column_maps (
  venue_id INTEGER PRIMARY KEY,
  item_column TEXT NOT NULL,
  qty_column TEXT NOT NULL,
  revenue_column TEXT
);
