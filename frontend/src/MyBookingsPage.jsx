import { useCallback, useEffect, useState } from 'react';
import { fetchBookings, cancelBooking } from './bookingApi';

export default function MyBookingsPage({ token, revision }) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const data = await fetchBookings(token);
      setBookings(Array.isArray(data) ? data : data.bookings || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings, revision]);

  async function handleCancel(id) {
    if (!window.confirm('Cancel this booking?')) return;

    setBusy(true);
    setError('');

    try {
      await cancelBooking(id, token);
      await loadBookings();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <h1>My bookings</h1>

      <button onClick={loadBookings} disabled={loading || busy}>
        Refresh
      </button>

      {loading && <p>Loading bookings...</p>}
      {error && <p role="alert" className="error">{error}</p>}

      {!loading && !error && bookings.length === 0 && (
        <p>You have no bookings yet.</p>
      )}

      {bookings.map((booking) => {
        const startsAt = booking.startsAt || booking.starts_at;
        const serviceName = booking.serviceName || booking.service_name;
        const staffName = booking.staffName || booking.staff_name;

        return (
          <article className="aa-card" key={booking.id}>
            <h2>{serviceName || `Booking #${booking.id}`}</h2>

            {staffName && <p>Staff: {staffName}</p>}

            {startsAt && (
              <p>{new Date(startsAt).toLocaleString()}</p>
            )}

            <span className={`aa-status ${booking.status}`}>
              {booking.status}
            </span>

            {['PENDING', 'CONFIRMED'].includes(booking.status) && (
              <div className="aa-actions">
                <button
                  disabled={busy}
                  onClick={() => handleCancel(booking.id)}
                >
                  Cancel booking
                </button>
              </div>
            )}
          </article>
        );
      })}
    </main>
  );
}
