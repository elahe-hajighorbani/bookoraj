
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  type AdminListingDetails,
  getAdminListingDetails,
  updateAdminListingStatus,
} from "@/lib/admin";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const labels: Record<string, string> = {
  exchange: "تبادل",
  donation: "اهدا",
  loan: "امانت",
  new: "نو",
  like_new: "در حد نو",
  good: "خوب",
  acceptable: "قابل قبول",
  available: "در دسترس",
  reserved: "رزرو شده",
  completed: "تکمیل شده",
  inactive: "غیرفعال",
};

function formatDate(value: string) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("fa-IR", {
    dateStyle: "long",
    timeStyle: "short",
  });
}

function getImageUrl(path: string) {
  if (!path) return "";

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  return `${API_URL.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
}

function getStatusClass(status: string) {
  switch (status) {
    case "available":
      return "bg-green-100 text-green-700";
    case "inactive":
      return "bg-red-100 text-red-700";
    case "reserved":
      return "bg-amber-100 text-amber-700";
    case "completed":
      return "bg-blue-100 text-blue-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

function getHistoryStatus(values: unknown): string | null {
  if (
    !values ||
    typeof values !== "object" ||
    Array.isArray(values)
  ) {
    return null;
  }

  const status = (values as Record<string, unknown>).status;

  return typeof status === "string" ? status : null;
}

function AdminListingDetailsContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();

  const listingId = Number(params.id);
  const userId = searchParams.get("userId");

  const backHref =
    userId && /^\d+$/.test(userId)
      ? `/admin/users/${userId}`
      : "/admin/listings";

  const isValidListingId =
    Number.isInteger(listingId) && listingId > 0;

  const [listing, setListing] =
    useState<AdminListingDetails | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const loadListing = useCallback(async () => {
    if (!isValidListingId) {
      setLoading(false);
      return;
    }

    try {
      setError("");

      const result = await getAdminListingDetails(listingId);

      setListing(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "دریافت اطلاعات آگهی ناموفق بود."
      );
    } finally {
      setLoading(false);
    }
  }, [listingId, isValidListingId]);

  useEffect(() => {
    void loadListing();
  }, [loadListing]);

  async function handleStatusChange() {
    if (!listing || actionLoading) return;

    if (
      listing.status === "reserved" ||
      listing.status === "completed"
    ) {
      setActionError(
        "آگهی رزروشده یا تکمیل‌شده از این بخش قابل تغییر نیست."
      );
      return;
    }

    setActionError("");
    setActionMessage("");

    // غیرفعال‌سازی آگهی
    if (listing.status === "available") {
      const input = window.prompt(
        `دلیل غیرفعال کردن آگهی «${listing.book.title}» را وارد کنید:`
      );

      if (input === null) return;

      const reason = input.trim();

      if (!reason) {
        setActionError(
          "وارد کردن دلیل غیرفعال‌سازی الزامی است."
        );
        return;
      }

      if (reason.length > 250) {
        setActionError(
          "دلیل نمی‌تواند بیشتر از ۲۵۰ کاراکتر باشد."
        );
        return;
      }

      try {
        setActionLoading(true);

        await updateAdminListingStatus(
          listing.id,
          "inactive",
          reason
        );

        setActionMessage(
          "آگهی با موفقیت غیرفعال شد."
        );

        await loadListing();
      } catch (err) {
        setActionError(
          err instanceof Error
            ? err.message
            : "تغییر وضعیت آگهی ناموفق بود."
        );
      } finally {
        setActionLoading(false);
      }

      return;
    }

    // فعال‌سازی مجدد آگهی
    const confirmed = window.confirm(
      `آیا از فعال کردن مجدد آگهی «${listing.book.title}» مطمئن هستید؟`
    );

    if (!confirmed) return;

    try {
      setActionLoading(true);

      await updateAdminListingStatus(
        listing.id,
        "available"
      );

      setActionMessage(
        "آگهی با موفقیت فعال شد."
      );

      await loadListing();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "تغییر وضعیت آگهی ناموفق بود."
      );
    } finally {
      setActionLoading(false);
    }
  }

  if (!isValidListingId) {
    return (
      <main className="min-h-screen bg-[#faf8f4] p-8 text-[#2c1810]">
        <p className="mb-5 text-red-600">
          شناسه آگهی معتبر نیست.
        </p>

        <Link
          href={backHref}
          className="font-bold text-[#8b5e25]"
        >
          بازگشت
        </Link>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#faf8f4] p-8 text-center text-[#2c1810]">
        در حال دریافت اطلاعات آگهی...
      </main>
    );
  }

  if (error || !listing) {
    return (
      <main className="min-h-screen bg-[#faf8f4] p-8 text-[#2c1810]">
        <p className="mb-5 text-red-600">
          {error || "آگهی پیدا نشد."}
        </p>

        <Link
          href={backHref}
          className="font-bold text-[#8b5e25]"
        >
          بازگشت
        </Link>
      </main>
    );
  }

  const canChangeStatus =
    listing.status === "available" ||
    listing.status === "inactive";

  const sortedImages = [...(listing.images ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order
  );

  return (
    <main className="min-h-screen bg-[#faf8f4] p-5 text-[#2c1810] md:p-8">
      <div className="mx-auto max-w-5xl">
        <Link
          href={backHref}
          className="mb-6 inline-block text-sm font-bold text-[#8b5e25]"
        >
          ← بازگشت
        </Link>

        {/* اطلاعات اصلی آگهی */}
        <section className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-6">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
            <div>
              <h1 className="text-2xl font-bold">
                {listing.book.title}
              </h1>

              <p className="mt-2 text-sm text-gray-500">
                آگهی شماره {listing.id}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {[listing.listing_type, listing.condition].map(
                  (value) => (
                    <span
                      key={value}
                      className="rounded-full bg-black/5 px-3 py-1 text-xs"
                    >
                      {labels[value] ?? value}
                    </span>
                  )
                )}

                <span
                  className={`rounded-full px-3 py-1 text-xs ${getStatusClass(
                    listing.status
                  )}`}
                >
                  {labels[listing.status] ?? listing.status}
                </span>
              </div>
            </div>

            {canChangeStatus && (
              <button
                type="button"
                onClick={handleStatusChange}
                disabled={actionLoading}
                className={`rounded-xl px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                  listing.status === "available"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-green-600 hover:bg-green-700"
                }`}
              >
                {actionLoading
                  ? "در حال انجام..."
                  : listing.status === "available"
                    ? "غیرفعال کردن آگهی"
                    : "فعال کردن آگهی"}
              </button>
            )}
          </div>

          {!canChangeStatus && (
            <p className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              این آگهی رزرو شده یا تکمیل شده است و تغییر وضعیت آن از این بخش مجاز نیست.
            </p>
          )}

          {actionMessage && (
            <p className="mt-4 rounded-xl bg-green-50 p-3 text-sm text-green-700">
              {actionMessage}
            </p>
          )}

          {actionError && (
            <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {actionError}
            </p>
          )}
        </section>

        {/* تصاویر کتاب */}
        <section className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-6">
          <h2 className="mb-4 text-lg font-bold">
            تصاویر کتاب
          </h2>

          {sortedImages.length === 0 ? (
            <p className="text-sm text-gray-500">
              تصویری برای این آگهی ثبت نشده است.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {sortedImages.map((image) => (
                <div key={image.id}>
                  <a
                    href={getImageUrl(image.image_url)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getImageUrl(image.image_url)}
                      alt={
                        image.image_type === "cover"
                          ? "جلد کتاب"
                          : "تصویر صفحات کتاب"
                      }
                      className="h-52 w-full rounded-xl border border-gray-100 object-contain"
                    />
                  </a>

                  <p className="mt-2 text-center text-xs text-gray-500">
                    {image.image_type === "cover"
                      ? "جلد کتاب"
                      : "صفحه داخلی کتاب"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* اطلاعات کتاب */}
        <section className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">
            اطلاعات کتاب
          </h2>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-xs text-gray-500">عنوان</p>
              <p className="mt-1 font-medium">
                {listing.book.title || "—"}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">نویسنده</p>
              <p className="mt-1 font-medium">
                {listing.book.author || "—"}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">ناشر</p>
              <p className="mt-1 font-medium">
                {listing.book.publisher || "—"}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">سال انتشار</p>
              <p className="mt-1 font-medium">
                {listing.book.publication_year ??
                  listing.publication_year ??
                  "—"}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">شابک</p>
              <p className="mt-1 font-medium" dir="ltr">
                {listing.book.isbn || "—"}
              </p>
            </div>

            {listing.book.description && (
              <div className="sm:col-span-2">
                <p className="text-xs text-gray-500">توضیحات</p>
                <p className="mt-2 whitespace-pre-line text-sm leading-8">
                  {listing.book.description}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* اطلاعات مالک آگهی */}
        <section className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">
            اطلاعات مالک آگهی
          </h2>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-xs text-gray-500">نام کاربر</p>
              <p className="mt-1 font-medium">
                {listing.owner.full_name}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">شناسه کاربر</p>
              <p className="mt-1 font-medium" dir="ltr">
                {listing.owner.id}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">شماره موبایل</p>
              <p className="mt-1 font-medium" dir="ltr">
                {listing.owner.phone_number || "—"}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">
                وضعیت حساب کاربری
              </p>

              <span
                className={`mt-1 inline-block rounded-full px-3 py-1 text-xs ${
                  listing.owner.is_active
                    ? "bg-green-100 text-green-700"
                    : "bg-red-100 text-red-700"
                }`}
              >
                {listing.owner.is_active ? "فعال" : "غیرفعال"}
              </span>
            </div>

            <div>
              <p className="text-xs text-gray-500">
                تاریخ ثبت آگهی
              </p>
              <p className="mt-1 font-medium">
                {formatDate(listing.created_at)}
              </p>
            </div>
          </div>

          <Link
            href={`/admin/users/${listing.owner.id}`}
            className="mt-6 inline-block rounded-xl border border-[#eadfce] px-4 py-2 text-sm font-bold text-[#8b5e25] hover:bg-[#faf8f4]"
          >
            مشاهده پروفایل مالک
          </Link>
        </section>

        {/* تاریخچه تغییرات آگهی */}
        <section className="rounded-2xl border border-[#eadfce] bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">
            تاریخچه تغییرات آگهی
          </h2>

          {!listing.history || listing.history.length === 0 ? (
            <p className="text-sm text-gray-500">
              هنوز تغییری برای این آگهی ثبت نشده است.
            </p>
          ) : (
            <div className="space-y-4">
              {listing.history.map((item) => {
                const oldStatus = getHistoryStatus(item.old_values);
                const newStatus = getHistoryStatus(item.new_values);

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-gray-100 bg-[#faf8f4] p-4"
                  >
                    <div className="flex flex-col justify-between gap-2 sm:flex-row">
                      <p className="font-bold">
                        {item.actor_name ||
                          `مدیر شماره ${item.actor_id}`}
                      </p>

                      <p className="text-xs text-gray-500">
                        {formatDate(item.created_at)}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                      {oldStatus && (
                        <span className="rounded-full bg-gray-200 px-3 py-1">
                          {labels[oldStatus] ?? oldStatus}
                        </span>
                      )}

                      {oldStatus && newStatus && (
                        <span className="text-gray-400">←</span>
                      )}

                      {newStatus && (
                        <span className="rounded-full bg-blue-100 px-3 py-1 text-blue-700">
                          {labels[newStatus] ?? newStatus}
                        </span>
                      )}
                    </div>

                    {item.reason && (
                      <p className="mt-3 text-sm leading-7 text-gray-600">
                        <span className="font-bold">
                          دلیل تغییر:
                        </span>{" "}
                        {item.reason}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function AdminListingDetailsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f4] p-8 text-center text-[#2c1810]">
          در حال بارگذاری صفحه...
        </main>
      }
    >
      <AdminListingDetailsContent />
    </Suspense>
  );
}
