
"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/api";

type AdminListingDetails = {
  id: number;
  listing_type: string;
  condition: string;
  status: string;
  publication_year: number | null;
  created_at: string;
  book: {
    id: number;
    title: string;
    author: string;
    isbn: string;
    publisher: string;
    publication_year: number;
    description: string | null;
  };
  owner: {
    id: number;
    full_name: string;
    phone_number: string;
  };
  images: {
    id: number;
    image_url: string;
    image_type: string;
    sort_order: number;
  }[];
};

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8100";

function formatDate(value: string) {
  return new Date(value).toLocaleString("fa-IR", {
    dateStyle: "long",
    timeStyle: "short",
  });
}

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

function AdminListingDetailsContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();

  const listingId = Number(params.id);

  const userId = searchParams.get("userId");
  const backHref =
    userId && /^\d+$/.test(userId)
      ? `/admin/users/${userId}`
      : "/admin/users";

  const isValidListingId =
    Number.isInteger(listingId) && listingId > 0;

  const [listing, setListing] =
    useState<AdminListingDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isValidListingId) {
      return;
    }

    let cancelled = false;

    async function loadListing() {
      try {
        const result = await apiFetch<AdminListingDetails>(
          `/admin/listings/${listingId}`
        );

        if (!cancelled) {
          setListing(result);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "دریافت اطلاعات آگهی ناموفق بود."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadListing();

    return () => {
      cancelled = true;
    };
  }, [listingId, isValidListingId]);

  if (!isValidListingId) {
    return (
      <main className="min-h-screen bg-[#faf8f4] p-8 text-[#2c1810]">
        <p className="mb-5 text-red-600">
          شناسه آگهی معتبر نیست.
        </p>

        <Link href={backHref} className="font-bold text-[#8b5e25]">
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

        <Link href={backHref} className="font-bold text-[#8b5e25]">
          بازگشت
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#faf8f4] p-5 text-[#2c1810] md:p-8">
      <div className="mx-auto max-w-5xl">
        <Link
          href={backHref}
          className="mb-6 inline-block text-sm font-bold text-[#8b5e25]"
        >
          ← بازگشت به صفحه کاربر
        </Link>

        <section className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-6">
          <h1 className="text-2xl font-bold">{listing.book.title}</h1>

          <p className="mt-2 text-sm text-gray-500">
            آگهی شماره {listing.id}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {[listing.listing_type, listing.condition, listing.status].map(
              (value) => (
                <span
                  key={value}
                  className="rounded-full bg-black/5 px-3 py-1 text-xs"
                >
                  {labels[value] ?? value}
                </span>
              )
            )}
          </div>
        </section>

        <section className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-6">
          <h2 className="mb-4 text-lg font-bold">تصاویر کتاب</h2>

          {listing.images.length === 0 ? (
            <p className="text-sm text-gray-500">
              تصویری برای این آگهی ثبت نشده است.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {listing.images.map((image) => (
                <div key={image.id}>
                  <a
                    href={`${API_URL}${image.image_url}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`${API_URL}${image.image_url}`}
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
                      : "صفحه کتاب"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">اطلاعات کتاب</h2>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-xs text-gray-500">عنوان</p>
              <p className="mt-1 font-medium">{listing.book.title}</p>
            </div>

            <div>
              <p className="text-xs text-gray-500">نویسنده</p>
              <p className="mt-1 font-medium">{listing.book.author}</p>
            </div>

            <div>
              <p className="text-xs text-gray-500">ناشر</p>
              <p className="mt-1 font-medium">{listing.book.publisher}</p>
            </div>

            <div>
              <p className="text-xs text-gray-500">سال انتشار</p>
              <p className="mt-1 font-medium">
                {listing.book.publication_year}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">شابک</p>
              <p className="mt-1 font-medium" dir="ltr">
                {listing.book.isbn}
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

        <section className="rounded-2xl border border-[#eadfce] bg-white p-6">
          <h2 className="mb-5 text-lg font-bold">اطلاعات مالک آگهی</h2>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-xs text-gray-500">نام کاربر</p>
              <p className="mt-1 font-medium">
                {listing.owner.full_name}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">شماره موبایل</p>
              <p className="mt-1 font-medium" dir="ltr">
                {listing.owner.phone_number}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">تاریخ ثبت آگهی</p>
              <p className="mt-1 font-medium">
                {formatDate(listing.created_at)}
              </p>
            </div>
          </div>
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
