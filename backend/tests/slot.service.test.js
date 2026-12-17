jest.mock('../src/repositories/slot.repository');

const slotRepo = require('../src/repositories/slot.repository');
const { ValidationError } = require('../src/middleware/errorHandler');
const { getOpenSlots } = require('../src/services/slot.service');

beforeEach(() => {
  jest.resetAllMocks();
  slotRepo.findOpen.mockResolvedValue([]);
});

describe('getOpenSlots query validation', () => {
  test('normalizes valid filters before calling the repository', async () => {
    await expect(getOpenSlots({ serviceId: '12', staffId: '4', date: '2032-02-29' }))
      .resolves.toEqual([]);

    expect(slotRepo.findOpen).toHaveBeenCalledWith({
      serviceId: 12,
      staffId: 4,
      date: '2032-02-29'
    });
  });

  test.each([
    ['0'],
    ['-1'],
    ['+1'],
    ['1.5'],
    [' 1'],
    ['9007199254740992'],
    [['1']],
    [{ value: '1' }]
  ])('rejects invalid serviceId %p', async (serviceId) => {
    await expect(getOpenSlots({ serviceId })).rejects.toBeInstanceOf(ValidationError);
    expect(slotRepo.findOpen).not.toHaveBeenCalled();
  });

  test.each([
    [''],
    ['2026-2-03'],
    ['2026-02-30'],
    ['2025-02-29'],
    ['not-a-date'],
    [['2032-02-29']],
    [{ value: '2032-02-29' }]
  ])('rejects invalid date %p', async (date) => {
    await expect(getOpenSlots({ date })).rejects.toBeInstanceOf(ValidationError);
    expect(slotRepo.findOpen).not.toHaveBeenCalled();
  });

  test('rejects an invalid query container', async () => {
    await expect(getOpenSlots(null)).rejects.toBeInstanceOf(ValidationError);
    await expect(getOpenSlots([])).rejects.toBeInstanceOf(ValidationError);
    expect(slotRepo.findOpen).not.toHaveBeenCalled();
  });
});
