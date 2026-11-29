
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id),
    booking_id INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (
        status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED')
    ),
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (booking_id, status)
);

CREATE INDEX IF NOT EXISTS notifications_user_idx
    ON notifications(user_id);
