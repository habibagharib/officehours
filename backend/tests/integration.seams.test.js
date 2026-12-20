jest.mock('../src/repositories/booking.repository');
jest.mock('../src/events/bookingEvents');

const bookingRepo = require('../src/repositories/booking.repository');
const { emitBookingStatusChanged } = require('../src/events/bookingEvents');
const bookingService = require('../src/services/booking.service');
const errorHandler = require('../src/middleware/errorHandler');
const {
  ValidationError,
  ForbiddenError,
  NotFoundError,
  ConflictError
} = require('../src/middleware/errorHandler');

beforeEach(() => {
  jest.resetAllMocks();
});

describe('Unified Error Handler', () => {
  const createRes = () => {
    const res = { statusCode: null, body: null };
    res.status = jest.fn((code) => {
      res.statusCode = code;
      return res;
    });
    res.json = jest.fn((payload) => {
      res.body = payload;
      return res;
    });
    return res;
  };

  test.each([
    [new ValidationError('bad input'), 400, 'bad input'],
    [new ForbiddenError('forbidden'), 403, 'forbidden'],
    [new NotFoundError('missing'), 404, 'missing'],
    [new ConflictError('conflict'), 409, 'conflict']
  ])('maps %p to HTTP %i', (err, expectedStatus, expectedMessage) => {
    const res = createRes();
    errorHandler(err, {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(expectedStatus);
    expect(res.json).toHaveBeenCalledWith({ error: expectedMessage });
  });

  test('maps unexpected errors to HTTP 500 without leaking message', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = createRes();
    errorHandler(new Error('db secret'), {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Internal server error' });
    spy.mockRestore();
  });
});

describe('Booking & Notification Event Integration Seams', () => {
  test('emits PENDING event when a booking is created', async () => {
    const created = { id: 11, user_id: 1, slot_id: 4, status: 'PENDING', price: '0.00' };
    bookingRepo.findSlotById.mockResolvedValue({ id: 4, active: true, is_future: true });
    bookingRepo.createBooking.mockResolvedValue(created);

    await bookingService.createBooking(1, 4);

    expect(emitBookingStatusChanged).toHaveBeenCalledWith({
      userId: 1,
      bookingId: 11,
      status: 'PENDING'
    });
  });

  test('emits CONFIRMED event when assigned staff confirms a booking', async () => {
    const confirmed = { id: 11, user_id: 1, slot_id: 4, status: 'CONFIRMED' };
    bookingRepo.findBookingById.mockResolvedValue({
      id: 11,
      user_id: 1,
      slot_id: 4,
      assigned_staff_id: 2,
      status: 'PENDING'
    });
    bookingRepo.confirmBooking.mockResolvedValue(confirmed);

    await bookingService.confirmBooking(11, 2);

    expect(emitBookingStatusChanged).toHaveBeenCalledWith({
      userId: 1,
      bookingId: 11,
      status: 'CONFIRMED'
    });
  });

  test('emits CANCELLED event when student cancels a booking', async () => {
    const cancelled = { id: 11, user_id: 1, slot_id: 4, status: 'CANCELLED' };
    bookingRepo.findBookingById.mockResolvedValue({
      id: 11,
      user_id: 1,
      slot_id: 4,
      status: 'PENDING'
    });
    bookingRepo.cancelBooking.mockResolvedValue(cancelled);

    await bookingService.cancelBooking(11, 1);

    expect(emitBookingStatusChanged).toHaveBeenCalledWith({
      userId: 1,
      bookingId: 11,
      status: 'CANCELLED'
    });
  });

  test('emits COMPLETED event when assigned staff completes a booking', async () => {
    const completed = { id: 11, user_id: 1, slot_id: 4, status: 'COMPLETED' };
    bookingRepo.findBookingById.mockResolvedValue({
      id: 11,
      user_id: 1,
      slot_id: 4,
      assigned_staff_id: 2,
      status: 'CONFIRMED'
    });
    bookingRepo.completeBooking.mockResolvedValue(completed);

    await bookingService.completeBooking(11, 2);

    expect(emitBookingStatusChanged).toHaveBeenCalledWith({
      userId: 1,
      bookingId: 11,
      status: 'COMPLETED'
    });
  });

  test('BR4: rejects confirm/complete when staff member is not assigned to the slot', async () => {
    bookingRepo.findBookingById.mockResolvedValue({
      id: 11,
      user_id: 1,
      slot_id: 4,
      assigned_staff_id: 2,
      status: 'PENDING'
    });

    await expect(bookingService.confirmBooking(11, 3)).rejects.toThrow(ForbiddenError);
    expect(bookingRepo.confirmBooking).not.toHaveBeenCalled();

    bookingRepo.findBookingById.mockResolvedValue({
      id: 11,
      user_id: 1,
      slot_id: 4,
      assigned_staff_id: 2,
      status: 'CONFIRMED'
    });

    await expect(bookingService.completeBooking(11, 3)).rejects.toThrow(ForbiddenError);
    expect(bookingRepo.completeBooking).not.toHaveBeenCalled();
  });

  test('retrieves bookings assigned to a staff member', async () => {
    const rows = [{ id: 11, status: 'PENDING', studentName: 'Sara Student' }];
    bookingRepo.findBookingsByStaffId.mockResolvedValue(rows);

    await expect(bookingService.getStaffBookings(2)).resolves.toEqual(rows);
    expect(bookingRepo.findBookingsByStaffId).toHaveBeenCalledWith(2);
  });
});


describe('Booking Event Publishing - Rejected Operations', () => {

  test.each([
    ['confirmBooking', 'PENDING', 2],
    ['cancelBooking', 'CONFIRMED', 1],
    ['completeBooking', 'CONFIRMED', 2]
  ])('does not publish an event if %s loses a concurrent update',
    async (operation, status, actorId) => {

      bookingRepo.findBookingById.mockResolvedValue({
        id: 11,
        user_id: 1,
        slot_id: 4,
        assigned_staff_id: 2,
        status
      });

      bookingRepo[operation].mockResolvedValue(undefined);

      await expect(
        bookingService[operation](11, actorId)
      ).rejects.toThrow(ConflictError);

      expect(bookingRepo[operation]).toHaveBeenCalledTimes(1);
      expect(emitBookingStatusChanged).not.toHaveBeenCalled();
    }
  );

  test('does not publish an event when creating a duplicate booking', async () => {
    bookingRepo.findSlotById.mockResolvedValue({
      id: 4,
      active: true,
      is_future: true
    });

    bookingRepo.createBooking.mockRejectedValue({
      code: '23505',
      constraint: 'one_active_booking_per_slot'
    });

    await expect(
      bookingService.createBooking(1, 4)
    ).rejects.toThrow(ConflictError);

    expect(emitBookingStatusChanged).not.toHaveBeenCalled();
  });

  test('does not publish a confirmation event for a cancelled booking', async () => {
    bookingRepo.findBookingById.mockResolvedValue({
      id: 11,
      user_id: 1,
      assigned_staff_id: 2,
      status: 'CANCELLED'
    });

    await expect(
      bookingService.confirmBooking(11, 2)
    ).rejects.toThrow(ConflictError);

    expect(bookingRepo.confirmBooking).not.toHaveBeenCalled();
    expect(emitBookingStatusChanged).not.toHaveBeenCalled();
  });
});
