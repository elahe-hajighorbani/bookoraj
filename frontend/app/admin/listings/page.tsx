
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

const typeLabels: Record<AdminListing["listing_type"], string> = {
  exchange: "تبادل",
  donation: "اهدا",
  loan: "امانت",
};

function getImageUrl(path: string) {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  return `${baseUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString("fa-IR");
}

export default function AdminListingsPage() {
  const [listings, setListings] = useState<AdminListing[]>([]);
  const [total, setTotal] = useState(0);

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");

  const [filter, setFilter] = useState<FilterType>("all");
  const [page, setPage] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadListings = useCallback(async () => {
    setLoading(true);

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
        err instanceof Error
          ? err.message
          : "خطا در دریافت آگهی‌ها";

      setError(
        message.includes("403")
          ? "شما دسترسی مدیر سیستم را ندارید."
          : message
      );

      setListings([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [search, filter, page]);

  useEffect(() => {
    void loadListings();
  }, [loadListings]);

  async function handleStatusChange(listing: AdminListing) {
    const nextStatus =
      listing.status === "available" ? "inactive" : "available";

    let reason: string | undefined;

    setSuccess("");
    setError("");

    if (nextStatus === "inactive") {
      const enteredReason = window.prompt(
        `دلیل غیرفعال‌سازی آگهی «${listing.book.title}» را وارد کنید:`
      );

      if (enteredReason === null) {
        return;
      }

      reason = enteredReason.trim();

      if (!reason) {
        window.alert("وارد کردن دلیل غیرفعال‌سازی الزامی است.");
        return;
      }

      if (reason.length > 250) {
        window.alert("دلیل نمی‌تواند بیشتر از ۲۵۰ کاراکتر باشد.");
        return;
      }
    } else {
      const confirmed = window.confirm(
        `آیا می‌خواهید آگهی «${listing.book.title}» دوباره فعال شود؟`
      );

      if (!confirmed) {
        return;
      }
    }

    setUpdatingId(listing.id);

    try {
      let result;

      if (nextStatus === "inactive") {
        if (!reason) {
          throw new Error("وارد کردن دلیل غیرفعال‌سازی الزامی است.");
        }

        result = await updateAdminListingStatus(
          listing.id,
          "inactive",
          reason
        );
      } else {
        result = await updateAdminListingStatus(
          listing.id,
          "available"
        );
      }

      if (nextStatus === "inactive" && result.paid_slot_released) {
        setSuccess(
          `آگهی «${listing.book.title}» غیرفعال شد و ظرفیت خریداری‌شده آن به حساب صاحب آگهی بازگشت.`
        );
      } else if (nextStatus === "inactive") {
        setSuccess(
          `آگهی «${listing.book.title}» با موفقیت غیرفعال شد.`
        );
      } else {
        setSuccess(
          `آگهی «${listing.book.title}» با موفقیت فعال شد.`
        );
      }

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
    setSuccess("");
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <main className="min-h-screen bg-[#faf8f4] text-[#2c1810]">
      <header className="border-b border-[#eadfce] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DAAA63]">
              ب
            </span>
            <span>بوکوراژ</span>
          </Link>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/users"
              className="rounded-xl border border-[#eadfce] px-4 py-2 text-sm transition hover:bg-[#faf8f4]"
            >
              مدیریت کاربران
            </Link>

            <Link
              href="/admin/requests"
              className="rounded-xl border border-[#eadfce] px-4 py-2 text-sm transition hover:bg-[#faf8f4]"
            >
              مدیریت درخواست‌ها
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl p-5 md:p-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold md:text-3xl">
            مدیریت آگهی‌ها
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            مشاهده، جست‌وجو و مدیریت آگهی‌های ثبت‌شده در بوکوراژ
          </p>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#eadfce] bg-white p-5">
            <p className="text-sm text-gray-500">تعداد کل آگهی‌ها</p>
            <p className="mt-2 text-3xl font-bold">{total}</p>
          </div>

          <div className="rounded-2xl border border-[#eadfce] bg-white p-5">
            <p className="text-sm text-gray-500">
              آگهی‌های نمایش‌داده‌شده
            </p>
            <p className="mt-2 text-3xl font-bold">{listings.length}</p>
          </div>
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
                  setSuccess("");
                }}
                className={`rounded-lg px-4 py-2 text-sm transition ${
                  filter === value
                    ? "bg-[#DAAA63] font-bold text-[#2c1810]"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {success && (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            {success}
          </div>
        )}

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
            <div className="p-8 text-center text-gray-500">
              آگهی‌ای پیدا نشد.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1150px] text-right text-sm">
                <thead className="bg-[#f5efe5]">
                  <tr>
                    <th className="p-4">تصویر</th>
                    <th className="p-4">عنوان کتاب</th>
                    <th className="p-4">نویسنده</th>
                    <th className="p-4">صاحب آگهی</th>
                    <th className="p-4">شماره تماس</th>
                    <th className="p-4">نوع آگهی</th>
                    <th className="p-4">وضعیت</th>
                    <th className="p-4">تاریخ ثبت</th>
                    <th className="p-4">جزئیات</th>
                    <th className="p-4">عملیات</th>
                  </tr>
                </thead>

                <tbody>
                  {listings.map((listing) => {
                    const cover = listing.images?.find(
                      (image) => image.image_type === "cover"
                    );

                    return (
                      <tr
                        key={listing.id}
                        className="border-t border-gray-100 transition hover:bg-[#fdfbf8]"
                      >
                        <td className="p-3">
                          {cover ? (
                            <img
                              src={getImageUrl(cover.image_url)}
                              alt={listing.book.title}
                              className="h-16 w-12 rounded-lg border border-gray-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-16 w-12 items-center justify-center rounded-lg bg-gray-100 text-center text-[10px] text-gray-400">
                              بدون عکس
                            </div>
                          )}
                        </td>

                        <td className="max-w-[200px] p-4 font-medium">
                          {listing.book.title}
                          <p className="mt-1 text-xs font-normal text-gray-400">
                            شناسه آگهی: {listing.id}
                          </p>
                        </td>

                        <td className="p-4">
                          {listing.book.author || "—"}
                        </td>

                        <td className="p-4">
                          <Link
                            href={`/admin/users/${listing.owner.id}`}
                            className="font-medium text-[#8b5e25] hover:underline"
                          >
                            {listing.owner.full_name}
                          </Link>

                          <p className="mt-1 text-xs text-gray-400">
                            شناسه کاربر: {listing.owner.id}
                          </p>

                          {!listing.owner.is_active && (
                            <span className="mt-1 inline-block rounded-full bg-red-100 px-2 py-1 text-[10px] text-red-700">
                              حساب غیرفعال
                            </span>
                          )}
                        </td>

                        <td className="p-4" dir="ltr">
                          {listing.owner.phone_number || "—"}
                        </td>

                        <td className="p-4">
                          {typeLabels[listing.listing_type]}
                        </td>

                        <td className="p-4">
                          <span
                            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs ${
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

                        <td className="whitespace-nowrap p-4">
                          {formatDate(listing.created_at)}
                        </td>

                        <td className="p-4">
                          <Link
                            href={`/admin/listings/${listing.id}`}
                            className="whitespace-nowrap rounded-lg border border-[#eadfce] px-3 py-2 text-xs hover:bg-[#faf8f4]"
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
                              className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs text-white disabled:opacity-40 ${
                                listing.status === "available"
                                  ? "bg-red-600 hover:bg-red-700"
                                  : "bg-green-600 hover:bg-green-700"
                              }`}
                            >
                              {updatingId === listing.id
                                ? "در حال انجام..."
                                : listing.status === "available"
                                  ? "غیرفعال‌سازی"
                                  : "فعال‌سازی"}
                            </button>
                          ) : (
                            <span className="whitespace-nowrap text-xs text-gray-400">
                              غیرقابل تغییر
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-500">
            صفحه {totalPages === 0 ? 0 : page + 1} از {totalPages}
            {" — "}
            مجموع {total} آگهی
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
