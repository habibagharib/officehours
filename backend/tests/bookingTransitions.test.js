
const {
  ALLOWED_TRANSITIONS,
  isValidTransition,
  validateTransition
} = require('../src/utils/bookingTransitions');

const {
  ConflictError
} = require('../src/middleware/errorHandler');

describe('Booking Status Transition Guard', () => {

  describe('Valid transitions', () => {

    test.each([
      ['PENDING', 'CONFIRMED'],
      ['PENDING', 'CANCELLED'],
      ['CONFIRMED', 'COMPLETED'],
      ['CONFIRMED', 'CANCELLED']
    ])('allows %s -> %s', (currentStatus, newStatus) => {

      expect(
        isValidTransition(currentStatus, newStatus)
      ).toBe(true);

      expect(() => {
        validateTransition(currentStatus, newStatus);
      }).not.toThrow();
    });

  });

  describe('Invalid transitions', () => {

    test.each([
      ['PENDING', 'PENDING'],
      ['PENDING', 'COMPLETED'],

      ['CONFIRMED', 'PENDING'],
      ['CONFIRMED', 'CONFIRMED'],

      ['CANCELLED', 'PENDING'],
      ['CANCELLED', 'CONFIRMED'],
      ['CANCELLED', 'CANCELLED'],
      ['CANCELLED', 'COMPLETED'],

      ['COMPLETED', 'PENDING'],
      ['COMPLETED', 'CONFIRMED'],
      ['COMPLETED', 'CANCELLED'],
      ['COMPLETED', 'COMPLETED']
    ])('rejects %s -> %s', (currentStatus, newStatus) => {

      expect(
        isValidTransition(currentStatus, newStatus)
      ).toBe(false);

      expect(() => {
        validateTransition(currentStatus, newStatus);
      }).toThrow(ConflictError);
    });

  });

  describe('Invalid status values', () => {

    test.each([
      ['UNKNOWN', 'CONFIRMED'],
      ['PENDING', 'UNKNOWN'],
      [null, 'CONFIRMED'],
      ['PENDING', null],
      [undefined, 'CONFIRMED'],
      ['PENDING', undefined],
      ['', 'CONFIRMED'],
      ['pending', 'CONFIRMED'],
      ['constructor', 'CONFIRMED']
    ])('rejects invalid statuses: %s -> %s',
      (currentStatus, newStatus) => {

        expect(
          isValidTransition(currentStatus, newStatus)
        ).toBe(false);

        expect(() => {
          validateTransition(currentStatus, newStatus);
        }).toThrow(ConflictError);
      }
    );

  });

  describe('Transition rule integrity', () => {

    test('CANCELLED is a terminal state', () => {
      expect(
        ALLOWED_TRANSITIONS.CANCELLED
      ).toEqual([]);
    });

    test('COMPLETED is a terminal state', () => {
      expect(
        ALLOWED_TRANSITIONS.COMPLETED
      ).toEqual([]);
    });

    test('transition rules cannot be modified', () => {
      expect(
        Object.isFrozen(ALLOWED_TRANSITIONS)
      ).toBe(true);

      expect(
        Object.values(ALLOWED_TRANSITIONS)
          .every(statuses => Object.isFrozen(statuses))
      ).toBe(true);
    });

  });
});
