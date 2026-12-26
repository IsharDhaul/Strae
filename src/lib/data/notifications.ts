// The list behind the bell, and which kinds may be pushed. Sample data until B8 makes it real.

import type { AppNotification, NotificationSettings, Page } from '../shapes';
import { state } from '../sample/state';
import { onePage, respond } from '../sample/tools';

/** Open votes first, because they close. Then newest first. */
export async function getNotifications(cursor: string | null = null): Promise<Page<AppNotification>> {
  return respond(onePage(state.notifications));
}

export async function markNotificationsRead(notificationIds: string[]): Promise<void> {
  state.notifications = state.notifications.map((notification) =>
    notificationIds.includes(notification.id) ? { ...notification, isRead: true } : notification,
  );
  return respond(undefined);
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  return respond(state.notificationSettings);
}

export async function updateNotificationSettings(
  changes: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  state.notificationSettings = { ...state.notificationSettings, ...changes };
  return respond(state.notificationSettings);
}

/** Call after the user allows notifications, and again whenever the token changes. */
export async function savePushToken(token: string): Promise<void> {
  return respond(undefined);
}
