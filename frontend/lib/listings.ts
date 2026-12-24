
import { apiFetch, apiUpload } from "./api";

export const LISTING_TYPES = ["exchange", "donation", "loan"] as const;
export type ListingType = (typeof LISTING_TYPES)[number];

export const CONDITIONS = ["new", "like_new", "good", "acceptable"] as const;
export type BookCondition = (typeof CONDITIONS)[number];

export const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  exchange: "تبادل",
  donation: "اهدا",
  loan: "امانت",
};

export const CONDITION_LABELS: Record<BookCondition, string> = {
  new: "نو",
  like_new: "در حد نو",
  good: "خوب",
  acceptable: "قابل قبول",
};

export const LISTING_STATUS_LABELS: Record<string, string> = {
  available: "در دسترس",
  reserved: "رزرو شده",
  completed: "تکمیل‌شده",
  inactive: "غیرفعال",
};

export type ListingImage = {
  id: number;
  listing_id: number;
  image_type: "cover" | "page";
  image_url: string;
  sort_order: number;
};

export type Listing = {
  id: number;
  listing_type: ListingType;
  condition: BookCondition;
  status: string;
  created_at: string;
  images?: ListingImage[];

  book: {
    id: number;
    title: string;
    author: string | null;
    isbn: string;
    publisher: string | null;
    publication_year: number | null;
    description: string | null;
  };

  owner: {
    id: number;
    full_name: string;
  };
};

export type ListingQuery = {
  q?: string;
  listing_type?: ListingType;
  condition?: BookCondition;
  skip?: number;
  limit?: number;
};

export type ListingCreateInput = {
  title: string;
  author: string;
  isbn: string;
  publisher: string;
  publication_year: number;
  description: string | null;
  listing_type: ListingType;
  condition: BookCondition;
};

export function getListings(query: ListingQuery = {}) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }

  const qs = params.toString();

  return apiFetch<Listing[]>(
    `/listings/${qs ? `?${qs}` : ""}`
  );
}

export function getListing(id: number) {
  return apiFetch<Listing>(`/listings/${id}`);
}

export function createListing(input: ListingCreateInput) {
  return apiFetch<Listing>("/listings/", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function uploadListingImages(
  listingId: number,
  cover: File,
  pages: File[],
): Promise<ListingImage[]> {
  const formData = new FormData();

  formData.append("cover", cover);

  for (const page of pages) {
    formData.append("pages", page);
  }

  return apiUpload<ListingImage[]>(
    `/listings/${listingId}/images/batch`,
    formData,
  );
}
