
import { apiFetch } from "./api";

export type NotificationItem = {
  id: number;
  notification_type: string;
  title: string;
  body: string;
  data: {
    listing_id?: number;
    request_id?: number;
  } | null;
  is_read: boolean;
  created_at: string;
};

export type NotificationsResponse = {
  items: NotificationItem[];
  unread_count: number;
};

export const getNotifications = () =>
  apiFetch<NotificationsResponse>("/notifications/");

export const getUnreadNotificationCount = () =>
  apiFetch<{ unread_count: number }>("/notifications/unread-count");

export const markNotificationRead = (id: number) =>
  apiFetch<NotificationItem>(`/notifications/${id}/read`, {
    method: "PATCH",
  });

export const markAllNotificationsRead = () =>
  apiFetch<{ message: string }>("/notifications/read-all", {
    method: "PATCH",
  });
