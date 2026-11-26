import { useState } from 'react';
import BrowsePage from './BrowsePage';
import LoginPage from './LoginPage';

export default function App() {
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [auth, setAuth] = useState(null);

  const logout = () => {
    setAuth(null);
    setSelectedSlot(null);
  };

  if (!auth) {
    return <LoginPage onLogin={setAuth} />;
  }

  return (
    <>
      <header className="auth-header">
        <div>
          <strong>{auth.user.name}</strong>
          <span> ({auth.user.role})</span>
        </div>

        <button onClick={logout}>Logout</button>
      </header>

      <BrowsePage
        onSelectSlot={setSelectedSlot}
        token={auth.token}
      />

      {selectedSlot && (
        <p className="page">
          Selected: {selectedSlot.serviceName} with{' '}
          {selectedSlot.staffName} at{' '}
          {new Date(selectedSlot.startsAt).toLocaleString()}.
          The review and confirm steps are added by the booking pages.
        </p>
      )}
    </>
  );
}