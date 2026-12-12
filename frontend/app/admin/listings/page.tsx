
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AdminListing,
  AdminListingStatus,
  getAdminListings,
  updateAdminListingStatus,
} from "@/lib/admin";

const PAGE_SIZE = 20;

type FilterType = "all" | AdminListingStatus;

const statusLabels: Record<AdminListingStatus, string> = {
  available: "فعال",
  reserved: "رزروشده",
  completed: "تکمیل‌شده",
  inactive: "غیرفعال",
};

const typeLabels = {
  exchange: "تبادل",
  donation: "اهدا",
  loan: "امانت",
};
/*
const conditionLabels = {
  new: "نو",
  like_new: "در حد نو",
  good: "خوب",
  acceptable: "قابل قبول",
};
*/
export default function AdminListingsPage() {
  const [listings, setListings] = useState<AdminListing[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const loadListings = useCallback(async () => {
  try {
    const result = await getAdminListings({
      q: search,
      status: filter === "all" ? undefined : filter,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    });

    setListings(result.items);
    setTotal(result.total);
    setError("");
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "خطا در دریافت آگهی‌ها";

    if (message.includes("403")) {
      setError("شما دسترسی مدیر سیستم را ندارید.");
    } else {
      setError(message);
    }
  } finally {
    setLoading(false);
  }
}, [search, filter, page]);

useEffect(() => {
  let cancelled = false;

  async function fetchListings() {
    try {
      const result = await getAdminListings({
        q: search,
        status: filter === "all" ? undefined : filter,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });

      if (cancelled) return;

      setListings(result.items);
      setTotal(result.total);
      setError("");
    } catch (err) {
      if (cancelled) return;

      const message =
        err instanceof Error ? err.message : "خطا در دریافت آگهی‌ها";

      setError(
        message.includes("403")
          ? "شما دسترسی مدیر سیستم را ندارید."
          : message
      );
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void fetchListings();

  return () => {
    cancelled = true;
  };
}, [search, filter, page]);



  async function handleStatusChange(listing: AdminListing) {
    const nextStatus =
      listing.status === "available" ? "inactive" : "available";

    const confirmed = window.confirm(
      nextStatus === "inactive"
        ? `آیا می‌خواهید آگهی «${listing.title}» غیرفعال شود؟`
        : `آیا می‌خواهید آگهی «${listing.title}» دوباره فعال شود؟`
    );

    if (!confirmed) return;

    setUpdatingId(listing.id);
    setError("");

    try {
      await updateAdminListingStatus(listing.id, nextStatus);
      await loadListings();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "تغییر وضعیت آگهی انجام نشد."
      );
    } finally {
      setUpdatingId(null);
    }
  }

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(0);
    setSearch(query.trim());
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <main className="min-h-screen bg-[#faf8f4] text-[#2c1810]">
      <header className="border-b border-[#eadfce] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DAAA63]">
              ب
            </span>
            <span>بوکوراژ</span>
          </Link>

          <Link
            href="/admin/users"
            className="rounded-xl border border-[#eadfce] px-4 py-2 text-sm transition hover:bg-[#faf8f4]"
          >
            مدیریت کاربران
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl p-5 md:p-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold md:text-3xl">
            مدیریت آگهی‌ها
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            مشاهده، جست‌وجو و مدیریت آگهی‌های ثبت‌شده در بوکوراژ
          </p>
        </div>

        <div className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-5">
          <p className="text-sm text-gray-500">تعداد کل آگهی‌ها</p>
          <p className="mt-2 text-3xl font-bold">{total}</p>
        </div>

        <div className="mb-5 rounded-2xl border border-[#eadfce] bg-white p-5">
          <form
            onSubmit={handleSearch}
            className="flex flex-col gap-3 md:flex-row"
          >
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جست‌وجوی عنوان، نویسنده یا صاحب آگهی..."
              className="min-w-0 flex-1 rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-[#DAAA63]"
            />

            <button
              type="submit"
              className="rounded-xl bg-[#2c1810] px-6 py-3 text-white hover:opacity-90"
            >
              جست‌وجو
            </button>
          </form>

          <div className="mt-4 flex flex-wrap gap-2">
            {(
              [
                ["all", "همه آگهی‌ها"],
                ["available", "فعال"],
                ["reserved", "رزروشده"],
                ["completed", "تکمیل‌شده"],
                ["inactive", "غیرفعال"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => {
                  setFilter(value);
                  setPage(0);
                }}
                className={`rounded-lg px-4 py-2 text-sm ${
                  filter === value
                    ? "bg-[#DAAA63] font-bold text-[#2c1810]"
                    : "bg-gray-100 text-gray-600"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-[#eadfce] bg-white">
          {loading ? (
            <p className="p-8 text-center text-gray-500">
              در حال دریافت اطلاعات...
            </p>
          ) : listings.length === 0 ? (
            <p className="p-8 text-center text-gray-500">
              آگهی‌ای پیدا نشد.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-right text-sm">
                <thead className="bg-[#f5efe5]">
                  <tr>
                    <th className="p-4">عنوان کتاب</th>
                    <th className="p-4">نویسنده</th>
                    <th className="p-4">صاحب آگهی</th>
                    <th className="p-4">نوع آگهی</th>
                    <th className="p-4">وضعیت</th>
                    <th className="p-4">جزئیات</th>
                    <th className="p-4">عملیات</th>
                  </tr>
                </thead>

                <tbody>
                  {listings.map((listing) => (
                    <tr
                      key={listing.id}
                      className="border-t border-gray-100"
                    >
                      <td className="p-4 font-medium">
                        {listing.title}
                      </td>

                      <td className="p-4">
                        {listing.author || "—"}
                      </td>

                      <td className="p-4">
                        <Link
                          href={`/admin/users/${listing.owner_id}`}
                          className="text-[#8b5e25] hover:underline"
                        >
                          {listing.owner_name}
                        </Link>
                      </td>

                      <td className="p-4">
                        {typeLabels[listing.listing_type]}
                      </td>

                      <td className="p-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs ${
                            listing.status === "available"
                              ? "bg-green-100 text-green-700"
                              : listing.status === "inactive"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {statusLabels[listing.status]}
                        </span>
                      </td>

                      <td className="p-4">
                        <Link
                          href={`/admin/listings/${listing.id}`}
                          className="rounded-lg border border-[#eadfce] px-3 py-2 text-xs hover:bg-[#faf8f4]"
                        >
                          مشاهده
                        </Link>
                      </td>

                      <td className="p-4">
                        {listing.status === "available" ||
                        listing.status === "inactive" ? (
                          <button
                            disabled={updatingId === listing.id}
                            onClick={() => handleStatusChange(listing)}
                            className={`rounded-lg px-3 py-2 text-xs text-white disabled:opacity-40 ${
                              listing.status === "available"
                                ? "bg-red-600"
                                : "bg-green-600"
                            }`}
                          >
                            {updatingId === listing.id
                              ? "در حال انجام..."
                              : listing.status === "available"
                                ? "غیرفعال‌سازی"
                                : "فعال‌سازی"}
                          </button>
                        ) : (
                          <span className="text-xs text-gray-400">
                            غیرقابل تغییر
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-sm text-gray-500">
            صفحه {totalPages === 0 ? 0 : page + 1} از {totalPages}
          </p>

          <div className="flex gap-2">
            <button
              disabled={page === 0 || loading}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm disabled:opacity-40"
            >
              قبلی
            </button>

            <button
              disabled={page + 1 >= totalPages || loading}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm disabled:opacity-40"
            >
              بعدی
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
