const { isLiveNotificationsEnabled } = require('../src/config/featureFlags');

describe('Live notification feature flag (US-AA2)', () => {
  test.each([
    ['true', true],
    ['false', false],
    [undefined, false],
    ['', false],
    ['TRUE', false],
    ['unexpected', false]
  ])('setting %p enables live delivery: %p', (setting, expected) => {
    expect(isLiveNotificationsEnabled(() => setting)).toBe(expected);
  });

  test('unreadable configuration safely defaults to OFF', () => {
    expect(isLiveNotificationsEnabled(() => {
      throw new Error('Configuration unavailable');
    })).toBe(false);
  });
});
