jest.mock('../src/repositories/notification.repository');
jest.mock('../src/realtime/wsServer');

const repository = require('../src/repositories/notification.repository');
const { sendToUser } = require('../src/realtime/wsServer');
const service = require('../src/services/notification.service');

const event = {
  userId: 1,
  bookingId: 10,
  status: 'CONFIRMED'
};

const notification = {
  id: 5,
  ...event,
  message: 'Your booking has been confirmed.',
  isRead: false
};

const originalFlag = process.env.LIVE_NOTIFICATIONS_ENABLED;

beforeEach(() => {
  jest.resetAllMocks();
  process.env.LIVE_NOTIFICATIONS_ENABLED = 'true';
});

afterEach(() => {
  if (originalFlag === undefined) delete process.env.LIVE_NOTIFICATIONS_ENABLED;
  else process.env.LIVE_NOTIFICATIONS_ENABLED = originalFlag;
});

describe('Asynchronous notifications', () => {
  test('stores and delivers a notification', async () => {
    repository.createIdempotent.mockResolvedValue(notification);

    const result = await service.notifyBookingStatusChanged(event);

    expect(result).toEqual(notification);
    expect(repository.createIdempotent).toHaveBeenCalledWith({
      ...event,
      message: notification.message
    });
    expect(sendToUser).toHaveBeenCalledWith(1, {
      type: 'notification',
      notification
    });
  });

  test.each(['false', undefined, 'invalid'])(
    'flag %p suppresses push but still persists notification (US-AA2)',
    async (flag) => {
      if (flag === undefined) delete process.env.LIVE_NOTIFICATIONS_ENABLED;
      else process.env.LIVE_NOTIFICATIONS_ENABLED = flag;
      repository.createIdempotent.mockResolvedValue(notification);
      expect(await service.notifyBookingStatusChanged(event)).toEqual(notification);
      expect(repository.createIdempotent).toHaveBeenCalledTimes(1);
      expect(sendToUser).not.toHaveBeenCalled();
    }
  );

  test('a failed live send leaves the persisted notification available (US-AA3)', async () => {
    repository.createIdempotent.mockResolvedValue(notification);
    sendToUser.mockImplementation(() => { throw new Error('Socket closed'); });
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await service.notifyBookingStatusChanged(event)).toEqual(notification);
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  test('does not deliver duplicate notifications', async () => {
    repository.createIdempotent.mockResolvedValue(null);

    expect(await service.notifyBookingStatusChanged(event)).toBeNull();
    expect(sendToUser).not.toHaveBeenCalled();
  });

  test('does not send if database storage fails', async () => {
    repository.createIdempotent.mockRejectedValue(
      new Error('Database unavailable')
    );

    await expect(service.notifyBookingStatusChanged(event))
      .rejects.toThrow('Database unavailable');

    expect(sendToUser).not.toHaveBeenCalled();
  });

  test('preserves notifications when the student is offline', async () => {
    repository.createIdempotent.mockResolvedValue(notification);
    sendToUser.mockReturnValue(0);

    expect(await service.notifyBookingStatusChanged(event))
      .toEqual(notification);
  });

  test('returns only the requested users notifications', async () => {
    repository.findByUserId.mockResolvedValue([notification]);

    expect(await service.getUserNotifications(1))
      .toEqual([notification]);

    expect(repository.findByUserId).toHaveBeenCalledWith(1);
  });

  test('allows the owner to mark a notification as read', async () => {
    repository.findById.mockResolvedValue(notification);
    repository.markRead.mockResolvedValue({
      ...notification,
      isRead: true
    });

    const result = await service.markNotificationRead(5, 1);

    expect(result.isRead).toBe(true);
    expect(repository.markRead).toHaveBeenCalledWith(5);
  });

  test('prevents reading another users notification', async () => {
    repository.findById.mockResolvedValue(notification);

    await expect(service.markNotificationRead(5, 2))
      .rejects.toThrow('Access denied');

    expect(repository.markRead).not.toHaveBeenCalled();
  });
});
