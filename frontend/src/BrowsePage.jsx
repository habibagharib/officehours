import { useEffect, useState } from 'react';
import { fetchServices, fetchSlots } from './api';

export default function BrowsePage({ onSelectSlot, token, canBook = true }) {
  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState('');
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchServices()
      .then(setServices)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!serviceId) return;

    let active = true;

    fetchSlots({ serviceId, date, token })
      .then((data) => {
        if (active) {
          setSlots(data);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });

    return () => {
      active = false;
    };
  }, [serviceId, date, token]);

  const changeService = (e) => {
    setServiceId(e.target.value);
    setSlots([]);
    setError('');
  };

  const changeDate = (e) => {
    setDate(e.target.value);
    setSlots([]);
    setError('');
  };

  return (
    <main className="page">
      <h1>Book office hours</h1>
      {error && <p role="alert" className="error">{error}</p>}

      <div className="filters">
        <label>
          Service
          <select value={serviceId} onChange={changeService}>
            <option value="">Select a service</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.durationMinutes} min)
              </option>
            ))}
          </select>
        </label>

        <label>
          Date
          <input type="date" value={date} onChange={changeDate} />
        </label>
      </div>

      {serviceId && slots.length === 0 && !error && (
        <p>No slots available.</p>
      )}

      <ul className="slots">
        {slots.map((s) => (
          <li key={s.id}>
            <span>
              {new Date(s.startsAt).toLocaleString()} with {s.staffName}
            </span>
            {canBook && (
              <button type="button" onClick={() => onSelectSlot(s)}>Select</button>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}