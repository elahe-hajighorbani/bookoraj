import { apiFetch } from "./api";
import type { BookCondition, Listing, ListingType } from "./listings";

export type ListingUpdateInput = {
  listing_type?: ListingType;
  condition?: BookCondition;
};

export const getMyListings = () => apiFetch<Listing[]>("/listings/my");

export const updateListing = (id: number, changes: ListingUpdateInput) =>
  apiFetch<Listing>(`/listings/${id}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });

export const deactivateListing = (id: number) =>
  apiFetch<{ message: string; listing_id: number; status: string }>(`/listings/${id}`, {
    method: "DELETE",
  });
