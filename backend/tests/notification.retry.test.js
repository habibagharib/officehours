const {
  emitBookingStatusChanged,
  registerBookingNotificationListener,
  removeBookingNotificationListener
} = require('../src/events/bookingEvents');

const event = { userId: 1, bookingId: 2, status: 'CONFIRMED' };

const waitUntil = async (condition) => {
  for (let i = 0; i < 100; i++) {
    if (condition()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error('Timed out waiting for listener');
};

describe('Booking event failure recovery (US-AA3)', () => {
  let log;
  beforeEach(() => {
    log = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    removeBookingNotificationListener();
    log.mockRestore();
  });

  test('emission is asynchronous and retries a transient persistence failure', async () => {
    const handler = jest.fn()
      .mockRejectedValueOnce(new Error('Database temporarily unavailable'))
      .mockResolvedValueOnce({});
    registerBookingNotificationListener(handler, { retryDelayMs: 1 });
    emitBookingStatusChanged(event);
    expect(handler).not.toHaveBeenCalled();
    await waitUntil(() => handler.mock.calls.length === 2);
    expect(handler.mock.calls).toEqual([[event], [event]]);
  });

  test('retries are bounded and an exhausted failure is logged', async () => {
    const handler = jest.fn().mockRejectedValue(new Error('Database unavailable'));
    registerBookingNotificationListener(handler, { retryDelayMs: 1 });
    emitBookingStatusChanged(event);
    await waitUntil(() => log.mock.calls.length > 0);
    expect(handler).toHaveBeenCalledTimes(3);
    expect(log).toHaveBeenCalledWith(
      'Failed to process booking status notification after 3 attempts:',
      'Database unavailable'
    );
  });

  test('a duplicate listener registration does not process an event twice', async () => {
    const handler = jest.fn().mockResolvedValue({});
    const second = jest.fn();
    registerBookingNotificationListener(handler);
    registerBookingNotificationListener(second);
    emitBookingStatusChanged(event);
    await waitUntil(() => handler.mock.calls.length > 0);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });
});
