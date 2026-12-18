/**
 * Tracks notification IDs per authenticated dashboard. The inbox snapshot,
 * not the WebSocket payload, remains the source of truth for read state.
 */
export function createNotificationTracker() {
  let snapshotIds = new Set();
  const recentPushIds = new Set();

  return {
    acceptPush(event) {
      const id = event?.notification?.id;
      if (event?.type !== 'notification' || !Number.isSafeInteger(id) ||
          id <= 0 || snapshotIds.has(id) || recentPushIds.has(id)) {
        return false;
      }
      recentPushIds.add(id);
      // Bound the memory used by pushes whose REST refresh has not succeeded.
      if (recentPushIds.size > 256) {
        recentPushIds.delete(recentPushIds.values().next().value);
      }
      return true;
    },
    updateSnapshot(notifications) {
      const next = new Set(notifications.map(notification => notification.id));
      const hasNew = [...next].some(id => !snapshotIds.has(id));
      snapshotIds = next;
      // IDs already in the authoritative list no longer need a push cache entry.
      for (const id of recentPushIds) {
        if (next.has(id)) recentPushIds.delete(id);
      }
      return hasNew;
    }
  };
}
