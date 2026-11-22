-- password_hash is a placeholder; SA replaces it with real bcrypt hashes
INSERT INTO users (name, email, password_hash, role) VALUES
  ('Sara Student', 'student@guc.de', 'PLACEHOLDER', 'STUDENT'),
  ('Dr. Weber',    'weber@guc.de',   'PLACEHOLDER', 'STAFF'),
  ('Tim TA',       'tim@guc.de',     'PLACEHOLDER', 'STAFF'),
  ('Admin',        'admin@guc.de',   'PLACEHOLDER', 'ADMIN');

INSERT INTO services (name, duration_minutes, active) VALUES
  ('Academic Advising', 30, true),
  ('Thesis Meeting',    30, true),
  ('Lab Help',          45, false);

INSERT INTO availability_slots (service_id, assigned_staff_id, starts_at, ends_at) VALUES
  (1, 2, date_trunc('day', now()) + interval '1 day 10 hours', date_trunc('day', now()) + interval '1 day 10 hours 30 minutes'),
  (1, 2, date_trunc('day', now()) + interval '1 day 11 hours', date_trunc('day', now()) + interval '1 day 11 hours 30 minutes'),
  (2, 2, date_trunc('day', now()) + interval '2 days 14 hours', date_trunc('day', now()) + interval '2 days 14 hours 30 minutes'),
  (2, 3, date_trunc('day', now()) + interval '2 days 15 hours', date_trunc('day', now()) + interval '2 days 15 hours 30 minutes'),
  (3, 3, date_trunc('day', now()) + interval '1 day 9 hours', date_trunc('day', now()) + interval '1 day 9 hours 45 minutes');

-- slot 2 is already booked, so we can test that booked slots are hidden
INSERT INTO bookings (user_id, slot_id, status) VALUES (1, 2, 'CONFIRMED');