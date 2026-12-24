
import { apiFetch } from "./api";
import type { BookCondition, Listing, ListingType } from "./listings";

export type ListingUpdateInput = {
  listing_type?: ListingType;
  condition?: BookCondition;
  title?: string;
  author?: string;
  isbn?: string;
  publisher?: string;
  publication_year?: number;
  description?: string | null;
};

export const getMyListings = () =>
  apiFetch<Listing[]>("/listings/my");

export const getMyPaidListings = () =>
  apiFetch<Listing[]>("/listings/my/paid");

export const updateListing = (id: number, changes: ListingUpdateInput) =>
  apiFetch<Listing>(`/listings/${id}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });

export const deactivateListing = (id: number) =>
  apiFetch<{ message: string; listing_id: number; status: string }>(
    `/listings/${id}`,
    {
      method: "DELETE",
    },
  );
