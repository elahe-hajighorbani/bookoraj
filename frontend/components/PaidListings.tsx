
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  CONDITION_LABELS,
  LISTING_STATUS_LABELS,
  LISTING_TYPE_LABELS,
  type Listing,
} from "@/lib/listings";
import { getMyPaidListings } from "@/lib/my-listings";

const GENERIC_ERROR = "خطایی رخ داد. دوباره تلاش کنید.";

export default function PaidListings() {
  const { user, loading: authLoading } = useAuth();

  const [items, setItems] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    setLoading(true);
    setError(null);

    getMyPaidListings()
      .then((data) => {
        if (!cancelled) setItems(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : GENERIC_ERROR,
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, attempt]);

  return (
    <main>
      <SiteHeader />

      <section className="py-10">
        <div className="container">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-black">
                آگهی‌های پرداخت‌شده
              </h1>
              <p className="mt-2 text-sm text-[var(--muted)]">
                آگهی‌هایی که با ظرفیت خریداری‌شده ثبت کرده‌اید.
              </p>
            </div>

            <Link
              href="/payments/listing-slot"
              className="header-button"
            >
              افزایش ظرفیت آگهی
            </Link>
          </div>

          {authLoading && (
            <p className="py-10 text-center">در حال بررسی حساب...</p>
          )}

          {!authLoading && !user && (
            <div className="rounded-2xl bg-white p-5">
              <p className="mb-3 text-sm">
                برای مشاهده آگهی‌های پرداخت‌شده وارد حساب شوید.
              </p>
              <Link href="/login" className="header-button">
                ورود یا ثبت‌نام
              </Link>
            </div>
          )}

          {user && (
            <>
              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 p-4 text-sm text-red-700"
                >
                  <p>{error}</p>
                  <button
                    type="button"
                    className="mt-2 underline"
                    onClick={() => setAttempt((n) => n + 1)}
                  >
                    تلاش دوباره
                  </button>
                </div>
              )}

              {loading && (
                <div className="space-y-4" aria-busy="true">
                  <div className="h-28 animate-pulse rounded-2xl bg-black/5" />
                  <div className="h-28 animate-pulse rounded-2xl bg-black/5" />
                </div>
              )}

              {!loading && !error && items.length === 0 && (
                <div className="rounded-2xl bg-white p-8 text-center">
                  <p className="font-bold">
                    هنوز آگهی پرداخت‌شده‌ای ندارید.
                  </p>
                  <p className="mt-2 text-sm text-[var(--muted)]">
                    آگهی‌هایی که با ظرفیت خریداری‌شده ثبت شوند،
                    در این قسمت نمایش داده می‌شوند.
                  </p>
                  <Link
                    href="/payments/listing-slot"
                    className="header-button mt-5 inline-block"
                  >
                    افزایش ظرفیت آگهی
                  </Link>
                </div>
              )}

              {!loading && !error && items.length > 0 && (
                <ul className="space-y-4">
                  {items.map((listing) => (
                    <li
                      key={listing.id}
                      className="rounded-2xl bg-white p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <Link
                            href={`/books/${listing.id}`}
                            className="font-bold hover:underline"
                          >
                            {listing.book.title}
                          </Link>

                          <p className="mt-1 text-sm text-[var(--muted)]">
                            {listing.book.author ?? "نویسنده نامشخص"}
                          </p>
                        </div>

                        <span className="rounded-full bg-[#f3eadc] px-3 py-1 text-xs font-medium text-[#8b5e25]">
                          ظرفیت خریداری‌شده
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--muted)]">
                        <span>
                          نوع: {LISTING_TYPE_LABELS[listing.listing_type]}
                        </span>

                        <span>
                          وضعیت: {LISTING_STATUS_LABELS[listing.status] ?? listing.status}
                        </span>

                        <span>
                          وضعیت کتاب: {CONDITION_LABELS[listing.condition]}
                        </span>

                        <span>
                          تاریخ ثبت:{" "}
                          {new Date(listing.created_at).toLocaleDateString("fa-IR")}
                        </span>
                      </div>

                      <Link
                        href={`/books/${listing.id}`}
                        className="mt-4 inline-block text-sm font-bold text-[var(--purple)] underline"
                      >
                        مشاهده جزئیات آگهی
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
