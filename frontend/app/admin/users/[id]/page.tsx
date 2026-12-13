
"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import type { AdminUser } from "@/lib/admin";

type AdminListing = {
  id: number;
  title: string;
  author: string;
  listing_type: string;
  condition: string;
  status: string;
  publication_year: number | null;
  created_at: string;
};

type AdminRequest = {
  id: number;
  listing_id: number;
  status: string;
  message: string | null;
  created_at: string;
};

type AdminUserDetails = AdminUser & {
  listings_count: number;
  requests_count: number;
  listings: AdminListing[];
  requests: AdminRequest[];
};

function formatDate(value: string | null) {
  if (!value) return "ثبت نشده";

  return new Date(value).toLocaleString("fa-IR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Tehran",
  });
}


function translateListingType(value: string) {
  const labels: Record<string, string> = {
    exchange: "تبادل",
    donation: "اهدا",
    loan: "امانت",
  };

  return labels[value] ?? value;
}

function translateListingStatus(value: string) {
  const labels: Record<string, string> = {
    available: "در دسترس",
    reserved: "رزرو شده",
    completed: "تکمیل شده",
    inactive: "غیرفعال",
  };

  return labels[value] ?? value;
}

function translateRequestStatus(value: string) {
  const labels: Record<string, string> = {
    pending: "در انتظار",
    approved: "تأیید شده",
    rejected: "رد شده",
    cancelled: "لغو شده",
    completed: "تکمیل شده",
  };

  return labels[value] ?? value;
}

function AdminUserDetailsContent() {
  const params = useParams<{ id: string }>();
  const userId = params.id;

  const [user, setUser] = useState<AdminUserDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadUser() {
      try {
        setLoading(true);
        setError("");

        const result = await apiFetch<AdminUserDetails>(
          `/admin/users/${userId}`
        );

        if (!cancelled) {
          setUser(result);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "دریافت اطلاعات کاربر ناموفق بود."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (userId) {
      void loadUser();
    }

    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#faf8f4] p-8 text-center text-[#2c1810]">
        در حال دریافت اطلاعات کاربر...
      </main>
    );
  }

  if (error || !user) {
    return (
      <main className="min-h-screen bg-[#faf8f4] p-8 text-[#2c1810]">
        <p className="mb-5 text-red-600">
          {error || "کاربر پیدا نشد."}
        </p>

        <Link
          href="/admin/users"
          className="text-sm font-bold text-[#8b5e25]"
        >
          بازگشت به مدیریت کاربران
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#faf8f4] p-5 text-[#2c1810] md:p-8">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/admin/users"
          className="mb-6 inline-block text-sm font-bold text-[#8b5e25]"
        >
          ← بازگشت به فهرست کاربران
        </Link>

        <section className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">
                {user.full_name}
              </h1>
              <p className="mt-2 text-sm text-gray-500">
                شناسه کاربر: {user.id}
              </p>
            </div>

            <span
              className={`rounded-full px-4 py-2 text-sm ${
                user.is_active
                  ? "bg-green-100 text-green-700"
                  : "bg-red-100 text-red-700"
              }`}
            >
              {user.is_active ? "حساب فعال" : "حساب مسدود"}
            </span>
          </div>
        </section>

        <section className="mb-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#eadfce] bg-white p-5">
            <p className="text-sm text-gray-500">تعداد آگهی‌ها</p>
            <p className="mt-2 text-3xl font-bold">
              {user.listings_count}
            </p>
          </div>

          <div className="rounded-2xl border border-[#eadfce] bg-white p-5">
            <p className="text-sm text-gray-500">
              تعداد درخواست‌های ثبت‌شده
            </p>
            <p className="mt-2 text-3xl font-bold">
              {user.requests_count}
            </p>
          </div>
        </section>

        <section className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">
            اطلاعات حساب کاربری
          </h2>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-xs text-gray-500">شماره موبایل</p>
              <p className="mt-1 font-medium" dir="ltr">
                {user.phone_number}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">شماره دانشجویی</p>
              <p className="mt-1 font-medium">
                {user.student_number || "ثبت نشده"}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">نوع حساب</p>
              <p className="mt-1 font-medium">
                {user.is_admin ? "مدیر" : "کاربر عادی"}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">تاریخ عضویت</p>
              <p className="mt-1 font-medium">
                {formatDate(user.created_at)}
              </p>
            </div>

            <div className="sm:col-span-2">
              <p className="text-xs text-gray-500">آخرین فعالیت</p>
              <p className="mt-1 font-medium">
                {formatDate(user.last_seen_at)}
              </p>
            </div>
          </div>
        </section>

        <section className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">
            آگهی‌های ثبت‌شده توسط کاربر
          </h2>

          {user.listings.length === 0 ? (
            <p className="text-sm text-gray-500">
              این کاربر هنوز آگهی‌ای ثبت نکرده است.
            </p>
          ) : (
            <div className="space-y-3">
              {user.listings.map((listing) => (
                <div
                  key={listing.id}
                  className="rounded-xl border border-gray-100 p-4"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <Link
                      href={`/admin/listings/${listing.id}?userId=${user.id}`}
                      className="font-bold text-[#8b5e25] hover:underline"
                    >
                      {listing.title} — آگهی شماره {listing.id} ←
                    </Link>

                    <p className="mt-1 text-xs text-gray-500">
                      نویسنده: {listing.author}
                    </p>

                    <span className="text-sm text-gray-600">
                      {translateListingStatus(listing.status)}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-600">
                    <span>
                      نوع: {translateListingType(listing.listing_type)}
                    </span>
                    <span>
                      وضعیت کتاب: {listing.condition}
                    </span>
                    <span>
                      سال انتشار: {listing.publication_year ?? "نامشخص"}
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-gray-400">
                    تاریخ ثبت: {formatDate(listing.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#eadfce] bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">
            درخواست‌های ثبت‌شده توسط کاربر
          </h2>

          {user.requests.length === 0 ? (
            <p className="text-sm text-gray-500">
              این کاربر هنوز درخواستی ثبت نکرده است.
            </p>
          ) : (
            <div className="space-y-3">
              {user.requests.map((request) => (
                <div
                  key={request.id}
                  className="rounded-xl border border-gray-100 p-4"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="font-bold">
                      درخواست شماره {request.id}
                    </p>

                    <span className="text-sm text-gray-600">
                      {translateRequestStatus(request.status)}
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-gray-600">
                    شناسه آگهی: {request.listing_id}
                  </p>

                  {request.message && (
                    <p className="mt-2 text-sm text-gray-600">
                      پیام: {request.message}
                    </p>
                  )}

                  <p className="mt-3 text-xs text-gray-400">
                    تاریخ ثبت: {formatDate(request.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function AdminUserDetailsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f4] p-8 text-center text-[#2c1810]">
          در حال بارگذاری صفحه...
        </main>
      }
    >
      <AdminUserDetailsContent />
    </Suspense>
  );
}
