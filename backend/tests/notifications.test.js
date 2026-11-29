const {
  buildNotificationMessage
} = require('../src/services/notification.service');

describe('Notification service', () => {
  test.each([
    ['PENDING', 'Your booking request has been received.'],
    ['CONFIRMED', 'Your booking has been confirmed.'],
    ['CANCELLED', 'Your booking has been cancelled.'],
    ['COMPLETED', 'Your booking has been completed.']
  ])('creates a message for %s', (status, message) => {
    expect(buildNotificationMessage(status)).toBe(message);
  });

  test('rejects an invalid booking status', () => {
    expect(() => buildNotificationMessage('INVALID'))
      .toThrow('Invalid booking status');
  });
});
