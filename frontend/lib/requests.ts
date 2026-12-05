import { apiFetch } from "./api";

export type BookRequest = {
  id: number;
  listing_id: number;
  requester_id: number;
  requester_name: string;
  message: string | null;
  status: string;
  owner_confirmed_completion: boolean;
  requester_confirmed_completion: boolean;
  created_at: string;
  book: { title: string; author: string | null };
  owner: { id: number; full_name: string };
};

export const REQUEST_MESSAGE_MAX = 1000;

export const REQUEST_STATUS_LABELS: Record<string, string> = {
  pending: "در انتظار بررسی",
  approved: "تأییدشده",
  rejected: "ردشده",
  cancelled: "لغوشده",
  completed: "تکمیل‌شده",
};

export function createRequest(listing_id: number, message?: string) {
  const trimmed = message?.trim();
  return apiFetch<BookRequest>("/requests/", {
    method: "POST",
    body: JSON.stringify({ listing_id, message: trimmed ? trimmed : null }),
  });
}

export const getSentRequests = () => apiFetch<BookRequest[]>("/requests/sent");

export const getReceivedRequests = () => apiFetch<BookRequest[]>("/requests/received");

export const updateRequestStatus = (id: number, status: "approved" | "rejected") =>
  apiFetch<{ message: string; request_id: number; status: string }>(`/requests/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });

export const cancelRequest = (id: number) =>
  apiFetch<{ message: string; request_id: number; status: string }>(`/requests/${id}/cancel`, {
    method: "PATCH",
  });

export const confirmCompletion = (id: number) =>
  apiFetch<{ message: string; request_id: number; status: string }>(
    `/requests/${id}/confirm-completion`,
    { method: "PATCH" },
  );
