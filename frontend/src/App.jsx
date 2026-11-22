import { useState } from 'react';
import BrowsePage from './BrowsePage';

export default function App() {
  const [selectedSlot, setSelectedSlot] = useState(null);

  return (
    <>
      <BrowsePage onSelectSlot={setSelectedSlot} />
      {selectedSlot && (
        <p className="page">
          Selected: {selectedSlot.serviceName} with {selectedSlot.staffName} at{' '}
          {new Date(selectedSlot.startsAt).toLocaleString()}. The review and confirm
          steps are added by the booking pages.
        </p>
      )}
    </>
  );
}