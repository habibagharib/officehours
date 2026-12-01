import { useState } from 'react';
import {
  fetchStaffBookings,
  confirmBooking,
  completeBooking
} from './bookingApi';
import useBookingList from './useBookingList';

export default function StaffBookingsPage({ token, revision }) {
  const { bookings, loading, error, setError, reload } = useBookingList(
    fetchStaffBookings,
    token,
    revision
  );
  const [busyId, setBusyId] = useState(null);

  async function handleAction(id, action) {
    setBusyId(id);
    setError('');

    try {
      await action(id, token);
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="page">
      <h1>Staff schedule</h1>

      <button type="button" onClick={reload} disabled={loading || busyId !== null}>
        Refresh
      </button>

      {loading && <p>Loading assigned bookings...</p>}
      {error && <p role="alert" className="error">{error}</p>}

      {!loading && !error && bookings.length === 0 && (
        <p>No bookings assigned to your slots yet.</p>
      )}

      {bookings.map((booking) => (
        <article className="aa-card" key={booking.id}>
          <h2>{booking.serviceName || `Booking #${booking.id}`}</h2>

          {booking.studentName && (
            <p>
              Student: {booking.studentName}
              {booking.studentEmail ? ` (${booking.studentEmail})` : ''}
            </p>
          )}

          {booking.startsAt && (
            <p>{new Date(booking.startsAt).toLocaleString()}</p>
          )}

          <span className={`aa-status ${booking.status}`}>
            {booking.status}
          </span>

          <div className="aa-actions">
            {booking.status === 'PENDING' && (
              <button
                type="button"
                disabled={busyId === booking.id}
                onClick={() => handleAction(booking.id, confirmBooking)}
              >
                Confirm booking
              </button>
            )}

            {booking.status === 'CONFIRMED' && (
              <button
                type="button"
                disabled={busyId === booking.id}
                onClick={() => handleAction(booking.id, completeBooking)}
              >
                Mark completed
              </button>
            )}
          </div>
        </article>
      ))}
    </main>
  );
}
