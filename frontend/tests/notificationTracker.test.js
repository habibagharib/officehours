import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNotificationTracker } from '../src/notificationTracker.js';

test('accepts each valid WebSocket ID only once (US-AA3)', () => {
  const tracker = createNotificationTracker();
  assert.equal(tracker.acceptPush({ type: 'notification', notification: { id: 8 } }), true);
  assert.equal(tracker.acceptPush({ type: 'notification', notification: { id: 8 } }), false);
  assert.equal(tracker.acceptPush({ type: 'notification', notification: {} }), false);
  assert.equal(tracker.acceptPush({ type: 'other', notification: { id: 9 } }), false);
});

test('polling discovers missed notifications and does not repeat a booking refresh', () => {
  const tracker = createNotificationTracker();
  assert.equal(tracker.updateSnapshot([{ id: 8, isRead: false }]), true);
  assert.equal(tracker.updateSnapshot([{ id: 8, isRead: true }]), false);
  assert.equal(tracker.acceptPush({ type: 'notification', notification: { id: 8 } }), false);
  assert.equal(tracker.updateSnapshot([{ id: 9 }, { id: 8 }]), true);
  assert.equal(tracker.updateSnapshot([{ id: 9 }, { id: 8 }]), false);
});

test('separate sessions do not share notification IDs', () => {
  const event = { type: 'notification', notification: { id: 1 } };
  assert.equal(createNotificationTracker().acceptPush(event), true);
  assert.equal(createNotificationTracker().acceptPush(event), true);
});
