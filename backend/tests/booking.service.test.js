
const bookingService = require('../src/services/booking.service');
const bookingRepo = require('../src/repositories/booking.repository');

const {
  ValidationError,
  NotFoundError,
  ConflictError
} = require('../src/middleware/errorHandler');

jest.mock('../src/repositories/booking.repository');

describe('Booking Service - Create Booking', () => {

  const userId = 1;
  const slotId = 10;

  const availableSlot = {
    id: slotId,
    active: true,
    is_future: true
  };

  const createdBooking = {
    id: 1,
    user_id: userId,
    slot_id: slotId,
    status: 'PENDING',
    price: '0.00'
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  // 1. Successful booking creation
  test('should create a booking with PENDING status', async () => {
    bookingRepo.findSlotById.mockResolvedValue(availableSlot);
    bookingRepo.createBooking.mockResolvedValue(createdBooking);

    const result = await bookingService.createBooking(userId, slotId);

    expect(result).toEqual(createdBooking);
    expect(result.status).toBe('PENDING');

    expect(bookingRepo.findSlotById)
      .toHaveBeenCalledWith(slotId);

    expect(bookingRepo.createBooking)
      .toHaveBeenCalledWith(userId, slotId);
  });

  // 2. Invalid slot IDs
  test.each([
    -1,
    0,
    1.5,
    '10',
    null,
    undefined,
    2147483648
  ])('should reject invalid slot ID: %s', async (invalidSlotId) => {

    await expect(
      bookingService.createBooking(userId, invalidSlotId)
    ).rejects.toThrow(ValidationError);

    expect(bookingRepo.findSlotById).not.toHaveBeenCalled();
    expect(bookingRepo.createBooking).not.toHaveBeenCalled();
  });

  // 3. Slot does not exist
  test('should reject a nonexistent slot', async () => {
    bookingRepo.findSlotById.mockResolvedValue(undefined);

    await expect(
      bookingService.createBooking(userId, slotId)
    ).rejects.toThrow(NotFoundError);

    expect(bookingRepo.createBooking).not.toHaveBeenCalled();
  });

  // 4. Inactive service
  test('should reject a slot belonging to an inactive service', async () => {
    bookingRepo.findSlotById.mockResolvedValue({
      ...availableSlot,
      active: false
    });

    await expect(
      bookingService.createBooking(userId, slotId)
    ).rejects.toThrow('Service is inactive');

    expect(bookingRepo.createBooking).not.toHaveBeenCalled();
  });

  // 5. Slot has already started
  test('should reject a slot that has already started', async () => {
    bookingRepo.findSlotById.mockResolvedValue({
      ...availableSlot,
      is_future: false
    });

    await expect(
      bookingService.createBooking(userId, slotId)
    ).rejects.toThrow('Slot has already started');

    expect(bookingRepo.createBooking).not.toHaveBeenCalled();
  });

  // 6. Double-booking
  test('should throw ConflictError when the slot is already booked', async () => {
    bookingRepo.findSlotById.mockResolvedValue(availableSlot);

    const databaseError = Object.assign(
      new Error('Unique constraint violation'),
      {
        code: '23505',
        constraint: 'one_active_booking_per_slot'
      }
    );

    bookingRepo.createBooking.mockRejectedValue(databaseError);

    await expect(
      bookingService.createBooking(userId, slotId)
    ).rejects.toThrow(ConflictError);
  });

  // 7. Slot becomes unavailable before insertion
  test('should reject a slot that is no longer available', async () => {
    bookingRepo.findSlotById.mockResolvedValue(availableSlot);
    bookingRepo.createBooking.mockResolvedValue(undefined);

    await expect(
      bookingService.createBooking(userId, slotId)
    ).rejects.toThrow('Slot is no longer available');
  });

  // 8. Unexpected database error
  test('should propagate unexpected database errors', async () => {
    bookingRepo.findSlotById.mockResolvedValue(availableSlot);

    const databaseError = new Error('Database connection failed');

    bookingRepo.createBooking.mockRejectedValue(databaseError);

    await expect(
      bookingService.createBooking(userId, slotId)
    ).rejects.toThrow('Database connection failed');
  });

  // 9. Unrelated unique constraint violation
  test('should not treat unrelated unique violations as double-booking', async () => {
    bookingRepo.findSlotById.mockResolvedValue(availableSlot);

    const databaseError = Object.assign(
      new Error('Another unique constraint violation'),
      {
        code: '23505',
        constraint: 'another_unique_constraint'
      }
    );

    bookingRepo.createBooking.mockRejectedValue(databaseError);

    await expect(
      bookingService.createBooking(userId, slotId)
    ).rejects.toBe(databaseError);
  });
});


describe('Booking Service - Confirm Booking', () => {

  const bookingId = 1;

  const pendingBooking = {
    id: bookingId,
    user_id: 1,
    slot_id: 10,
    status: 'PENDING',
    price: '0.00'
  };

  const confirmedBooking = {
    ...pendingBooking,
    status: 'CONFIRMED'
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  // 1. Successful confirmation
  test('should confirm a PENDING booking', async () => {
    bookingRepo.findBookingById.mockResolvedValue(
      pendingBooking
    );

    bookingRepo.confirmBooking.mockResolvedValue(
      confirmedBooking
    );

    const result = await bookingService.confirmBooking(
      bookingId
    );

    expect(result).toEqual(confirmedBooking);
    expect(result.status).toBe('CONFIRMED');

    expect(bookingRepo.findBookingById)
      .toHaveBeenCalledWith(bookingId);

    expect(bookingRepo.confirmBooking)
      .toHaveBeenCalledWith(bookingId);
  });

  // 2. Invalid booking IDs
  test.each([
    -1,
    0,
    1.5,
    '1',
    null,
    undefined,
    NaN,
    2147483648
  ])('should reject invalid booking ID: %s', async (invalidId) => {

    await expect(
      bookingService.confirmBooking(invalidId)
    ).rejects.toThrow(ValidationError);

    expect(bookingRepo.findBookingById)
      .not.toHaveBeenCalled();

    expect(bookingRepo.confirmBooking)
      .not.toHaveBeenCalled();
  });

  // 3. Booking does not exist
  test('should reject a nonexistent booking', async () => {
    bookingRepo.findBookingById.mockResolvedValue(
      undefined
    );

    await expect(
      bookingService.confirmBooking(bookingId)
    ).rejects.toThrow(NotFoundError);

    expect(bookingRepo.confirmBooking)
      .not.toHaveBeenCalled();
  });

  // 4. Invalid status transitions
  test.each([
    'CONFIRMED',
    'CANCELLED',
    'COMPLETED'
  ])('should reject confirmation of a %s booking', async (status) => {

    bookingRepo.findBookingById.mockResolvedValue({
      ...pendingBooking,
      status
    });

    await expect(
      bookingService.confirmBooking(bookingId)
    ).rejects.toThrow(ConflictError);

    expect(bookingRepo.confirmBooking)
      .not.toHaveBeenCalled();
  });

  // 5. Concurrent status change
  test('should reject if the booking status changes before the update', async () => {

    bookingRepo.findBookingById.mockResolvedValue(
      pendingBooking
    );

    bookingRepo.confirmBooking.mockResolvedValue(
      undefined
    );

    await expect(
      bookingService.confirmBooking(bookingId)
    ).rejects.toThrow('Booking status has changed');
  });

  // 6. Unexpected database error
  test('should propagate unexpected database errors', async () => {

    bookingRepo.findBookingById.mockResolvedValue(
      pendingBooking
    );

    const databaseError = new Error(
      'Database connection failed'
    );

    bookingRepo.confirmBooking.mockRejectedValue(
      databaseError
    );

    await expect(
      bookingService.confirmBooking(bookingId)
    ).rejects.toBe(databaseError);
  });
});


describe('Booking Service - Cancel Booking', () => {

  const bookingId = 1;
  const userId = 1;

  const pendingBooking = {
    id: bookingId,
    user_id: userId,
    slot_id: 10,
    status: 'PENDING',
    price: '0.00'
  };

  const cancelledBooking = {
    ...pendingBooking,
    status: 'CANCELLED'
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  // 1. Successfully cancel PENDING or CONFIRMED
  test.each([
    'PENDING',
    'CONFIRMED'
  ])('should cancel a %s booking', async (status) => {

    bookingRepo.findBookingById.mockResolvedValue({
      ...pendingBooking,
      status
    });

    bookingRepo.cancelBooking.mockResolvedValue(
      cancelledBooking
    );

    const result = await bookingService.cancelBooking(
      bookingId,
      userId
    );

    expect(result).toEqual(cancelledBooking);
    expect(result.status).toBe('CANCELLED');

    expect(bookingRepo.findBookingById)
      .toHaveBeenCalledWith(bookingId);

    expect(bookingRepo.cancelBooking)
      .toHaveBeenCalledWith(bookingId, userId);
  });

  // 2. Invalid booking IDs
  test.each([
    -1,
    0,
    1.5,
    '1',
    null,
    undefined,
    NaN,
    2147483648
  ])('should reject invalid booking ID: %s', async (invalidId) => {

    await expect(
      bookingService.cancelBooking(invalidId, userId)
    ).rejects.toThrow(ValidationError);

    expect(bookingRepo.findBookingById)
      .not.toHaveBeenCalled();

    expect(bookingRepo.cancelBooking)
      .not.toHaveBeenCalled();
  });

  // 3. Nonexistent booking
  test('should reject a nonexistent booking', async () => {

    bookingRepo.findBookingById.mockResolvedValue(
      undefined
    );

    await expect(
      bookingService.cancelBooking(bookingId, userId)
    ).rejects.toThrow(NotFoundError);

    expect(bookingRepo.cancelBooking)
      .not.toHaveBeenCalled();
  });

  // 4. Booking belongs to another student
  test('should reject cancellation by another student', async () => {

    bookingRepo.findBookingById.mockResolvedValue({
      ...pendingBooking,
      user_id: 99
    });

    await expect(
      bookingService.cancelBooking(bookingId, userId)
    ).rejects.toThrow(NotFoundError);

    expect(bookingRepo.cancelBooking)
      .not.toHaveBeenCalled();
  });

  // 5. Invalid status transitions
  test.each([
    'CANCELLED',
    'COMPLETED'
  ])('should reject cancellation of a %s booking', async (status) => {

    bookingRepo.findBookingById.mockResolvedValue({
      ...pendingBooking,
      status
    });

    await expect(
      bookingService.cancelBooking(bookingId, userId)
    ).rejects.toThrow(ConflictError);

    expect(bookingRepo.cancelBooking)
      .not.toHaveBeenCalled();
  });

  // 6. Concurrent status change
  test('should reject cancellation if the booking changes before update', async () => {

    bookingRepo.findBookingById.mockResolvedValue(
      pendingBooking
    );

    bookingRepo.cancelBooking.mockResolvedValue(
      undefined
    );

    await expect(
      bookingService.cancelBooking(bookingId, userId)
    ).rejects.toThrow('Booking status has changed');
  });

  // 7. Unexpected database error
  test('should propagate unexpected database errors', async () => {

    bookingRepo.findBookingById.mockResolvedValue(
      pendingBooking
    );

    const databaseError = new Error(
      'Database connection failed'
    );

    bookingRepo.cancelBooking.mockRejectedValue(
      databaseError
    );

    await expect(
      bookingService.cancelBooking(bookingId, userId)
    ).rejects.toBe(databaseError);
  });
});


describe('Booking Service - Complete Booking', () => {

  const bookingId = 1;

  const confirmedBooking = {
    id: bookingId,
    user_id: 1,
    slot_id: 10,
    status: 'CONFIRMED',
    price: '0.00'
  };

  const completedBooking = {
    ...confirmedBooking,
    status: 'COMPLETED'
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  // 1. Successful completion
  test('should complete a CONFIRMED booking', async () => {
    bookingRepo.findBookingById.mockResolvedValue(
      confirmedBooking
    );

    bookingRepo.completeBooking.mockResolvedValue(
      completedBooking
    );

    const result = await bookingService.completeBooking(
      bookingId
    );

    expect(result).toEqual(completedBooking);
    expect(result.status).toBe('COMPLETED');

    expect(bookingRepo.findBookingById)
      .toHaveBeenCalledWith(bookingId);

    expect(bookingRepo.completeBooking)
      .toHaveBeenCalledWith(bookingId);
  });

  // 2. Invalid booking IDs
  test.each([
    -1,
    0,
    1.5,
    '1',
    null,
    undefined,
    NaN,
    2147483648
  ])('should reject invalid booking ID: %s', async (invalidId) => {

    await expect(
      bookingService.completeBooking(invalidId)
    ).rejects.toThrow(ValidationError);

    expect(bookingRepo.findBookingById)
      .not.toHaveBeenCalled();

    expect(bookingRepo.completeBooking)
      .not.toHaveBeenCalled();
  });

  // 3. Nonexistent booking
  test('should reject a nonexistent booking', async () => {
    bookingRepo.findBookingById.mockResolvedValue(
      undefined
    );

    await expect(
      bookingService.completeBooking(bookingId)
    ).rejects.toThrow(NotFoundError);

    expect(bookingRepo.completeBooking)
      .not.toHaveBeenCalled();
  });

  // 4. Invalid status transitions
  test.each([
    'PENDING',
    'CANCELLED',
    'COMPLETED'
  ])('should reject completion of a %s booking', async (status) => {

    bookingRepo.findBookingById.mockResolvedValue({
      ...confirmedBooking,
      status
    });

    await expect(
      bookingService.completeBooking(bookingId)
    ).rejects.toThrow(ConflictError);

    expect(bookingRepo.completeBooking)
      .not.toHaveBeenCalled();
  });

  // 5. Concurrent status change
  test('should reject completion if booking status changes before update', async () => {

    bookingRepo.findBookingById.mockResolvedValue(
      confirmedBooking
    );

    bookingRepo.completeBooking.mockResolvedValue(
      undefined
    );

    await expect(
      bookingService.completeBooking(bookingId)
    ).rejects.toThrow('Booking status has changed');
  });

  // 6. Unexpected database error
  test('should propagate unexpected database errors', async () => {

    bookingRepo.findBookingById.mockResolvedValue(
      confirmedBooking
    );

    const databaseError = new Error(
      'Database connection failed'
    );

    bookingRepo.completeBooking.mockRejectedValue(
      databaseError
    );

    await expect(
      bookingService.completeBooking(bookingId)
    ).rejects.toBe(databaseError);
  });
});


describe('Booking Service - Retrieve Bookings', () => {

  const userId = 1;
  const bookingId = 10;

  const booking = {
    id: bookingId,
    user_id: userId,
    slot_id: 5,
    status: 'PENDING',
    price: '0.00'
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  // Retrieve all bookings
  test('should retrieve bookings belonging to the student', async () => {
    bookingRepo.findBookingsByUserId.mockResolvedValue([
      booking
    ]);

    const result = await bookingService.getBookings(
      userId
    );

    expect(result).toEqual([booking]);

    expect(bookingRepo.findBookingsByUserId)
      .toHaveBeenCalledWith(userId);
  });

  // Empty booking history
  test('should return an empty array when the student has no bookings', async () => {
    bookingRepo.findBookingsByUserId.mockResolvedValue([]);

    const result = await bookingService.getBookings(
      userId
    );

    expect(result).toEqual([]);
  });

  // Retrieve an individual booking
  test('should retrieve an individual owned booking', async () => {
    bookingRepo.findBookingByIdAndUserId.mockResolvedValue(
      booking
    );

    const result = await bookingService.getBookingById(
      bookingId,
      userId
    );

    expect(result).toEqual(booking);

    expect(bookingRepo.findBookingByIdAndUserId)
      .toHaveBeenCalledWith(bookingId, userId);
  });

  // Nonexistent or unowned booking
  test('should reject a nonexistent or unowned booking', async () => {
    bookingRepo.findBookingByIdAndUserId.mockResolvedValue(
      undefined
    );

    await expect(
      bookingService.getBookingById(bookingId, userId)
    ).rejects.toThrow(NotFoundError);
  });

  // Invalid booking IDs
  test.each([
    -1,
    0,
    '1',
    null,
    undefined,
    1.5,
    NaN,
    2147483648
  ])('should reject invalid booking ID: %s', async (invalidId) => {

    await expect(
      bookingService.getBookingById(invalidId, userId)
    ).rejects.toThrow(ValidationError);

    expect(bookingRepo.findBookingByIdAndUserId)
      .not.toHaveBeenCalled();
  });

  // Invalid student IDs
  test.each([
    -1,
    0,
    null,
    undefined,
    2147483648
  ])('should reject invalid student ID: %s', async (invalidId) => {

    await expect(
      bookingService.getBookings(invalidId)
    ).rejects.toThrow(ValidationError);

    expect(bookingRepo.findBookingsByUserId)
      .not.toHaveBeenCalled();
  });

  // Retrieve bookings regardless of status
  test.each([
    'PENDING',
    'CONFIRMED',
    'CANCELLED',
    'COMPLETED'
  ])('should retrieve a %s booking', async (status) => {

    const existingBooking = {
      ...booking,
      status
    };

    bookingRepo.findBookingByIdAndUserId.mockResolvedValue(
      existingBooking
    );

    const result = await bookingService.getBookingById(
      bookingId,
      userId
    );

    expect(result.status).toBe(status);
  });

  // Unexpected database errors
  test('should propagate database errors', async () => {
    const error = new Error(
      'Database connection failed'
    );

    bookingRepo.findBookingsByUserId.mockRejectedValue(
      error
    );

    await expect(
      bookingService.getBookings(userId)
    ).rejects.toBe(error);
  });
});


describe('Booking Service - Student ID Validation', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  const invalidUserIds = [
    -1, 0, 1.5, '1', null,
    undefined, NaN, 2147483648
  ];

  test.each(invalidUserIds)(
    'rejects invalid creator ID: %p',
    async (invalidUserId) => {
      await expect(
        bookingService.createBooking(invalidUserId, 10)
      ).rejects.toThrow(ValidationError);

      expect(bookingRepo.findSlotById).not.toHaveBeenCalled();
      expect(bookingRepo.createBooking).not.toHaveBeenCalled();
    }
  );

  test.each(invalidUserIds)(
    'rejects invalid cancellation user ID: %p',
    async (invalidUserId) => {
      await expect(
        bookingService.cancelBooking(1, invalidUserId)
      ).rejects.toThrow(ValidationError);

      expect(bookingRepo.findBookingById).not.toHaveBeenCalled();
      expect(bookingRepo.cancelBooking).not.toHaveBeenCalled();
    }
  );
});


