"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import RequestForm from "@/components/RequestForm";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  CONDITION_LABELS,
  LISTING_STATUS_LABELS,
  LISTING_TYPE_LABELS,
  getListing,
  type Listing,
} from "@/lib/listings";

const COVER_CLASSES = ["book-purple", "book-orange", "book-green", "book-blue"];
const NOT_FOUND = "آگهی پیدا نشد.";

type Result = { key: string; listing: Listing | null; error: string | null; status: number };

export default function BookDetails() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const validId = Number.isInteger(id) && id > 0;
  const { user } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  const key = `${id}:${attempt}`;

  useEffect(() => {
    if (!validId) return;
    let cancelled = false;
    const requestKey = `${id}:${attempt}`;

    getListing(id)
      .then((listing) => {
        if (!cancelled) setResult({ key: requestKey, listing, error: null, status: 200 });
      })
      .catch((err) => {
        if (cancelled) return;
        const isApi = err instanceof ApiError;
        setResult({
          key: requestKey,
          listing: null,
          error: isApi ? err.message : "خطایی رخ داد. دوباره تلاش کنید.",
          status: isApi ? err.status : 0,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [id, validId, attempt]);

  const loading = validId && (result === null || result.key !== key);
  const error = !validId ? NOT_FOUND : loading ? null : (result?.error ?? null);
  const status = !validId ? 404 : (result?.status ?? 0);
  const listing = !validId || loading ? null : (result?.listing ?? null);

  const cover = COVER_CLASSES[(validId ? id : 0) % COVER_CLASSES.length];

  const rows: [string, React.ReactNode][] = [];
  if (listing) {
    const { book, owner } = listing;
    if (book.publisher) rows.push(["ناشر", book.publisher]);
    if (book.publication_year) rows.push(["سال انتشار", String(book.publication_year)]);
    if (book.isbn) rows.push(["شابک", <span key="isbn" dir="ltr">{book.isbn}</span>]);
    rows.push(["مالک آگهی", owner.full_name]);
    rows.push(["تاریخ ثبت", new Date(listing.created_at).toLocaleDateString("fa-IR")]);
  }

  const badge = "rounded-full bg-black/5 px-3 py-1 text-xs";

  return (
    <main>
      <header className="site-header">
        <div className="container header-inner">
          <Link href="/" className="brand">
            <span className="brand-icon">ب</span>
            <span>بوکوراژ</span>
          </Link>
          {user ? (
            <span className="text-sm">{user.full_name}</span>
          ) : (
            <Link href="/login" className="header-button">
              ورود یا ثبت‌نام
            </Link>
          )}
        </div>
      </header>

      <section className="py-10">
        <div className="container">
          <Link href="/books" className="mb-8 inline-block text-sm text-[var(--purple)]">
            → بازگشت به فهرست کتاب‌ها
          </Link>

          {loading && (
            <div className="grid gap-8 md:grid-cols-[260px_1fr]" aria-busy="true">
              <div className="h-[340px] animate-pulse rounded-2xl bg-black/5" />
              <div className="space-y-4">
                <div className="h-8 w-2/3 animate-pulse rounded bg-black/5" />
                <div className="h-4 w-1/3 animate-pulse rounded bg-black/5" />
                <div className="h-24 animate-pulse rounded bg-black/5" />
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
              <p>{error}</p>
              {status !== 404 && (
                <button type="button" className="mt-2 underline" onClick={() => setAttempt((n) => n + 1)}>
                  تلاش دوباره
                </button>
              )}
            </div>
          )}

          {listing && (
            <div className="grid gap-8 md:grid-cols-[260px_1fr]">
              <div className={`book-cover ${cover}`}>
                <span className="book-symbol">{listing.book.title.charAt(0)}</span>
                <span className="book-cover-title">{listing.book.title}</span>
                {listing.book.author && <span className="book-cover-author">{listing.book.author}</span>}
                <span className="book-decoration">✳</span>
              </div>

              <div className="space-y-5">
                <div>
                  <h1 className="text-3xl font-black">{listing.book.title}</h1>
                  <p className="mt-2 text-sm text-[var(--muted)]">
                    {listing.book.author ?? "نویسنده نامشخص"}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <span className={badge}>{LISTING_TYPE_LABELS[listing.listing_type]}</span>
                  <span className={badge}>وضعیت کتاب: {CONDITION_LABELS[listing.condition]}</span>
                  <span className={badge}>
                    {LISTING_STATUS_LABELS[listing.status] ?? listing.status}
                  </span>
                </div>

                {listing.status !== "available" && (
                  <p className="rounded-xl bg-yellow-50 p-3 text-sm text-yellow-800">
                    این آگهی در حال حاضر در دسترس نیست.
                  </p>
                )}

                {listing.book.description && (
                  <p className="whitespace-pre-line text-sm leading-8">{listing.book.description}</p>
                )}

                <dl className="divide-y divide-black/5 rounded-2xl bg-white">
                  {rows.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4 px-4 py-3 text-sm">
                      <dt className="text-[var(--muted)]">{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>

                <RequestForm listing={listing} />
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
