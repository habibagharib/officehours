import { useState } from 'react';
import { createBooking } from './bookingApi';

export default function BookingPage({
  slot, token, onBack, onBooked
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submitBooking() {
    setLoading(true);
    setError('');

    try {
      await createBooking(slot.id, token);
      onBooked();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page">
      <h1>Review your booking</h1>

      <section className="aa-card">
        <h2>{slot.serviceName}</h2>
        <p>Staff: {slot.staffName}</p>
        <p>Starts: {new Date(slot.startsAt).toLocaleString()}</p>

        {slot.endsAt && (
          <p>Ends: {new Date(slot.endsAt).toLocaleString()}</p>
        )}

        <p>Your booking will await staff confirmation.</p>

        {error && <p role="alert" className="error">{error}</p>}

        <div className="aa-actions">
          <button onClick={onBack} disabled={loading}>
            Back
          </button>

          <button onClick={submitBooking} disabled={loading}>
            {loading ? 'Booking...' : 'Confirm booking request'}
          </button>
        </div>
      </section>
    </main>
  );
}
