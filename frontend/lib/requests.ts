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

export function createRequest(listing_id: number, message?: string) {
  const trimmed = message?.trim();
  return apiFetch<BookRequest>("/requests/", {
    method: "POST",
    body: JSON.stringify({ listing_id, message: trimmed ? trimmed : null }),
  });
}
