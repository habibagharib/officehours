import { useCallback, useEffect, useRef, useState } from 'react';

export default function useBookingList(fetchFn, token, revision = 0) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const loadBookings = useCallback(async () => {
    const id = ++requestId.current;

    try {
      const data = await fetchFn(token);
      if (id === requestId.current) {
        setBookings(Array.isArray(data) ? data : data?.bookings || []);
        setError('');
      }
    } catch (err) {
      if (id === requestId.current) {
        setError(err.message);
      }
    } finally {
      if (id === requestId.current) {
        setLoading(false);
      }
    }
  }, [fetchFn, token]);

  useEffect(() => {
    const timer = setTimeout(loadBookings, 0);
    return () => {
      clearTimeout(timer);
      requestId.current += 1;
    };
  }, [loadBookings, revision]);

  return {
    bookings,
    loading,
    error,
    setError,
    reload: loadBookings
  };
}
