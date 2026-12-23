-- Supervisor pay. Kept here and not in Firebase, where lecturers can read shared records. Money is stored in halalas.
CREATE TABLE IF NOT EXISTS payroll_rates (
  lecturer TEXT NOT NULL,
  from_month TEXT NOT NULL,
  rate INTEGER NOT NULL CHECK(rate>0),
  actor TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(lecturer,from_month)
);
CREATE TABLE IF NOT EXISTS payroll_payments (
  id TEXT PRIMARY KEY,
  lecturer TEXT NOT NULL,
  month TEXT NOT NULL,
  hours INTEGER NOT NULL, -- hundredths of an hour, as agreed on the day of payment
  rate INTEGER NOT NULL,
  amount INTEGER NOT NULL CHECK(amount>0),
  paid_on TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL,
  voided_at TEXT,
  voided_by TEXT,
  void_reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_payroll_payments ON payroll_payments(lecturer,month);
