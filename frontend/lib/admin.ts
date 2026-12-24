
import { apiFetch, apiFetchBlob } from "@/lib/api";

// ==================== USERS ====================

export type AdminUser = {
  id: number;
  full_name: string;
  phone_number: string;
  student_number: string | null;
  is_active: boolean;
  is_admin: boolean;
  created_at: string;
  last_seen_at: string | null;
};

export type AdminUsersResponse = {
  items: AdminUser[];
  total: number;
  limit: number;
  offset: number;
};

// ==================== LISTINGS ====================

export type AdminListingStatus =
  | "available"
  | "reserved"
  | "completed"
  | "inactive";

export type AdminListingType =
  | "exchange"
  | "donation"
  | "loan";

export type AdminListingCondition =
  | "new"
  | "like_new"
  | "good"
  | "acceptable";

export type AdminListingImage = {
  id: number;
  image_url: string;
  image_type: "cover" | "page";
  sort_order: number;
};

export type AdminListingBook = {
  id: number;
  title: string;
  author: string;
  isbn: string;
  publisher: string;
  publication_year: number | null;
  description: string | null;
};

export type AdminListingOwner = {
  id: number;
  full_name: string;
  phone_number: string;
  is_active: boolean;
};

export type AdminListing = {
  id: number;
  status: AdminListingStatus;
  listing_type: AdminListingType;
  condition: AdminListingCondition;
  publication_year: number | null;
  created_at: string;
  book: AdminListingBook;
  owner: AdminListingOwner;
  images: AdminListingImage[];
};

export type AdminListingHistoryValues = {
  status?: string;
  [key: string]: unknown;
};

export type AdminListingHistory = {
  id: number;
  actor_id: number;
  actor_name: string | null;
  old_values: AdminListingHistoryValues;
  new_values: AdminListingHistoryValues;
  reason: string | null;
  created_at: string;
};

export type AdminListingDetails = AdminListing & {
  history: AdminListingHistory[];
};

export type AdminListingsResponse = {
  items: AdminListing[];
  total: number;
  limit: number;
  offset: number;
};

export type AdminListingStatusUpdateResponse = {
  message: string;
  listing_id: number;
  status: AdminListingStatus;
  old_status: AdminListingStatus;
  new_status: AdminListingStatus;
  paid_slot_released: boolean;
};

// ==================== REPORTS ====================

export type AdminReportStatus =
  | "pending"
  | "reviewed"
  | "dismissed";

export type AdminReport = {
  id: number;
  message_id: number;
  conversation_id: number;
  message_content: string | null;
  message_type: "text" | "image" | "voice";
  message_created_at: string;
  message_deleted_at: string | null;
  sender: {
    id: number;
    full_name: string;
  };
  reporter: {
    id: number;
    full_name: string;
  };
  reason: string;
  description: string | null;
  status: AdminReportStatus;
  created_at: string;
};

export type AdminReportsResponse = {
  items: AdminReport[];
  total: number;
  limit: number;
  offset: number;
};

export type AdminReportAttachment = {
  id: number;
  file_type: "image" | "voice";
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  duration_seconds: number | null;
  url: string;
};

export type AdminReportContextMessage = {
  id: number;
  content: string | null;
  message_type: "text" | "image" | "voice";
  created_at: string;
  deleted_at: string | null;
  sender: {
    id: number;
    full_name: string;
  };
  is_reported: boolean;
  attachments: AdminReportAttachment[];
};

export type AdminReportContextResponse = {
  report_id: number;
  conversation_id: number;
  reported_message_id: number;
  messages: AdminReportContextMessage[];
};

// ==================== REQUESTS ====================

export type AdminRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "completed";

export type AdminRequest = {
  id: number;
  listing_id: number;
  conversation_id: number | null;
  status: AdminRequestStatus;
  message: string | null;
  created_at: string;

  listing_type: AdminListingType;
  listing_status: AdminListingStatus;

  owner_confirmed_completion: boolean;
  requester_confirmed_completion: boolean;

  admin_cancelled_by_id: number | null;
  admin_cancellation_reason: string | null;
  admin_cancelled_at: string | null;

  admin_cancelled_by: {
    id: number;
    full_name: string;
  } | null;

  book: {
    title: string;
    author: string | null;
  };

  requester: {
    id: number;
    full_name: string;
  };

  owner: {
    id: number;
    full_name: string;
  };
};

export type AdminRequestsResponse = {
  items: AdminRequest[];
  total: number;
  limit: number;
  offset: number;
};

export type AdminRequestDetails = AdminRequest & {
  condition: string | null;
};

export type AdminCancelRequestResponse = {
  id: number;
  status: AdminRequestStatus;

  admin_cancelled_by: string;
  admin_cancelled_by_id: number;
  admin_cancellation_reason: string;
  admin_cancelled_at: string | null;

  listing_id: number;
  listing_status: AdminListingStatus;
};

// ==================== USER API ====================

export async function getAdminUsers(params: {
  q?: string;
  is_active?: boolean;
  limit?: number;
  offset?: number;
}) {
  const searchParams = new URLSearchParams();

  if (params.q) {
    searchParams.set("q", params.q);
  }

  if (params.is_active !== undefined) {
    searchParams.set("is_active", String(params.is_active));
  }

  searchParams.set("limit", String(params.limit ?? 20));
  searchParams.set("offset", String(params.offset ?? 0));

  return apiFetch<AdminUsersResponse>(
    `/admin/users?${searchParams.toString()}`
  );
}

export async function updateAdminUserStatus(
  userId: number,
  is_active: boolean
) {
  return apiFetch<{ message: string; user: AdminUser }>(
    `/admin/users/${userId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    }
  );
}

// ==================== LISTING API ====================

export async function getAdminListings(params: {
  q?: string;
  status?: AdminListingStatus;
  limit?: number;
  offset?: number;
}) {
  const searchParams = new URLSearchParams();

  if (params.q) {
    searchParams.set("q", params.q);
  }

  if (params.status) {
    searchParams.set("status", params.status);
  }

  searchParams.set("limit", String(params.limit ?? 20));
  searchParams.set("offset", String(params.offset ?? 0));

  return apiFetch<AdminListingsResponse>(
    `/admin/listings?${searchParams.toString()}`
  );
}

export async function getAdminListingDetails(
  listingId: number
) {
  return apiFetch<AdminListingDetails>(
    `/admin/listings/${listingId}`
  );
}

export function updateAdminListingStatus(
  listingId: number,
  status: "available",
  reason?: string
): Promise<AdminListingStatusUpdateResponse>;

export function updateAdminListingStatus(
  listingId: number,
  status: "inactive",
  reason: string
): Promise<AdminListingStatusUpdateResponse>;

export function updateAdminListingStatus(
  listingId: number,
  status: "available" | "inactive",
  reason: string
): Promise<AdminListingStatusUpdateResponse>;

export async function updateAdminListingStatus(
  listingId: number,
  status: "available" | "inactive",
  reason?: string
): Promise<AdminListingStatusUpdateResponse> {
  const normalizedReason = reason?.trim() || null;

  if (status === "inactive" && !normalizedReason) {
    throw new Error(
      "برای غیرفعال‌سازی آگهی وارد کردن دلیل الزامی است."
    );
  }

  return apiFetch<AdminListingStatusUpdateResponse>(
    `/admin/listings/${listingId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({
        status,
        reason: normalizedReason,
      }),
    }
  );
}

// ==================== REPORT API ====================

export async function getAdminReports(params: {
  status?: AdminReportStatus;
  limit?: number;
  offset?: number;
}) {
  const searchParams = new URLSearchParams();

  if (params.status) {
    searchParams.set("status", params.status);
  }

  searchParams.set("limit", String(params.limit ?? 20));
  searchParams.set("offset", String(params.offset ?? 0));

  return apiFetch<AdminReportsResponse>(
    `/admin/reports?${searchParams.toString()}`
  );
}

export async function getAdminReportContext(reportId: number) {
  return apiFetch<AdminReportContextResponse>(
    `/admin/reports/${reportId}/context`
  );
}

export async function getAdminReportAttachment(
  attachmentId: number
): Promise<Blob> {
  return apiFetchBlob(
    `/admin/reports/attachments/${attachmentId}`
  );
}

export async function updateAdminReportStatus(
  reportId: number,
  status: AdminReportStatus
) {
  return apiFetch<{
    message: string;
    id: number;
    status: AdminReportStatus;
  }>(`/admin/reports/${reportId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

// ==================== REQUEST API ====================

export async function getAdminRequests(params: {
  q?: string;
  status?: AdminRequestStatus;
  listing_type?: AdminListingType;
  limit?: number;
  offset?: number;
}) {
  const searchParams = new URLSearchParams();

  if (params.q) {
    searchParams.set("q", params.q);
  }

  if (params.status) {
    searchParams.set("status", params.status);
  }

  if (params.listing_type) {
    searchParams.set("listing_type", params.listing_type);
  }

  searchParams.set("limit", String(params.limit ?? 20));
  searchParams.set("offset", String(params.offset ?? 0));

  return apiFetch<AdminRequestsResponse>(
    `/admin/requests?${searchParams.toString()}`
  );
}

export async function getAdminRequestDetails(
  requestId: number
) {
  return apiFetch<AdminRequestDetails>(
    `/admin/requests/${requestId}`
  );
}

export async function cancelAdminRequest(
  requestId: number,
  reason: string
) {
  return apiFetch<AdminCancelRequestResponse>(
    `/admin/requests/${requestId}/cancel`,
    {
      method: "PATCH",
      body: JSON.stringify({
        reason: reason.trim(),
      }),
    }
  );
}
