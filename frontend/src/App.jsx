import { useState } from 'react';
import BrowsePage from './BrowsePage';
import LoginPage from './LoginPage';
import BookingPage from './BookingPage';
import MyBookingsPage from './MyBookingsPage';
import NotificationsPage from './NotificationsPage';
import useNotifications from './useNotifications';

function Dashboard({ auth, onLogout }) {
  const [page, setPage] = useState('browse');
  const [selectedSlot, setSelectedSlot] = useState(null);

  const notificationState = useNotifications(auth.token);
  const isStudent = auth.user.role === 'STUDENT';

  function selectSlot(slot) {
    if (!isStudent) return;

    setSelectedSlot(slot);
    setPage('booking');
  }

  function bookingCompleted() {
    setSelectedSlot(null);
    setPage('bookings');
    notificationState.refresh();
  }

  return (
    <>
      <header className="auth-header">
        <div>
          <strong>{auth.user.name}</strong>
          <span> ({auth.user.role})</span>
        </div>

        <button onClick={onLogout}>Logout</button>
      </header>

      <nav className="aa-nav">
        <button onClick={() => setPage('browse')}>
          Browse
        </button>

        {isStudent && (
          <button onClick={() => setPage('bookings')}>
            My Bookings
          </button>
        )}

        <button onClick={() => setPage('notifications')}>
          Notifications ({notificationState.unreadCount})
        </button>
      </nav>

      {page === 'browse' && (
        <BrowsePage
          token={auth.token}
          onSelectSlot={selectSlot}
        />
      )}

      {page === 'booking' && selectedSlot && isStudent && (
        <BookingPage
          slot={selectedSlot}
          token={auth.token}
          onBack={() => setPage('browse')}
          onBooked={bookingCompleted}
        />
      )}

      {page === 'bookings' && isStudent && (
        <MyBookingsPage
          token={auth.token}
          revision={notificationState.revision}
        />
      )}

      {page === 'notifications' && (
        <NotificationsPage {...notificationState} />
      )}
    </>
  );
}

export default function App() {
  const [auth, setAuth] = useState(null);

  if (!auth) {
    return <LoginPage onLogin={setAuth} />;
  }

  return (
    <Dashboard
      key={auth.token}
      auth={auth}
      onLogout={() => setAuth(null)}
    />
  );
}
