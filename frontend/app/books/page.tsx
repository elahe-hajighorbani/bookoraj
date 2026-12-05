"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ListingCard from "@/components/ListingCard";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  CONDITIONS,
  CONDITION_LABELS,
  LISTING_TYPES,
  LISTING_TYPE_LABELS,
  getListings,
  type BookCondition,
  type Listing,
  type ListingType,
} from "@/lib/listings";

const PAGE_SIZE = 20;
const MAX_LIMIT = 100;

type Result = { key: string; items: Listing[]; error: string | null };

export default function BooksPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [type, setType] = useState<ListingType | "">("");
  const [condition, setCondition] = useState<BookCondition | "">("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  const params = useMemo(
    () => ({
      q: q || undefined,
      listing_type: type || undefined,
      condition: condition || undefined,
      skip: 0,
      limit,
    }),
    [q, type, condition, limit],
  );
  const key = JSON.stringify({ params, attempt });

  useEffect(() => {
    let cancelled = false;
    const requestKey = JSON.stringify({ params, attempt });

    getListings(params)
      .then((items) => {
        if (!cancelled) setResult({ key: requestKey, items, error: null });
      })
      .catch((err) => {
        if (cancelled) return;
        const message = err instanceof ApiError ? err.message : "خطایی رخ داد. دوباره تلاش کنید.";
        setResult({ key: requestKey, items: [], error: message });
      });

    return () => {
      cancelled = true;
    };
  }, [params, attempt]);

  const loading = result === null || result.key !== key;
  const items = result?.items ?? [];
  const error = loading ? null : result?.error ?? null;
  const hasMore = !loading && !error && items.length >= limit && limit < MAX_LIMIT;

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setQ(search.trim());
    setLimit(PAGE_SIZE);
  }

  function changeType(next: ListingType | "") {
    setType(next);
    setLimit(PAGE_SIZE);
  }

  function changeCondition(next: BookCondition | "") {
    setCondition(next);
    setLimit(PAGE_SIZE);
  }

  const chip = (active: boolean) =>
    `rounded-full border px-4 py-2 text-sm ${
      active ? "border-transparent bg-[var(--purple)] text-white" : "border-black/10 bg-white"
    }`;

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

      <section className="books-section">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="section-label">همه آگهی‌ها</span>
              <h2>
                کتاب بعدی‌ات را <span>پیدا کن.</span>
              </h2>
            </div>
          </div>

          <form onSubmit={onSubmit} className="mb-6 flex flex-col gap-3 sm:flex-row">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جست‌وجو بر اساس نام کتاب، نویسنده یا شابک"
              className="w-full flex-1 rounded-xl border border-black/10 bg-white px-4 py-3 outline-none focus:border-black/40"
            />
            <button className="rounded-xl bg-[var(--purple)] px-6 py-3 text-white">جست‌وجو</button>
          </form>

          <div className="mb-8 flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={type === ""} className={chip(type === "")} onClick={() => changeType("")}>
              همه
            </button>
            {LISTING_TYPES.map((t) => (
              <button key={t} type="button" aria-pressed={type === t} className={chip(type === t)} onClick={() => changeType(t)}>
                {LISTING_TYPE_LABELS[t]}
              </button>
            ))}

            <select
              value={condition}
              onChange={(e) => changeCondition(e.target.value as BookCondition | "")}
              aria-label="وضعیت کتاب"
              className="rounded-full border border-black/10 bg-white px-4 py-2 text-sm"
            >
              <option value="">همهٔ وضعیت‌ها</option>
              {CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {CONDITION_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div role="alert" className="mb-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">
              <p>{error}</p>
              <button type="button" className="mt-2 underline" onClick={() => setAttempt((n) => n + 1)}>
                تلاش دوباره
              </button>
            </div>
          )}

          {result === null ? (
            <div className="books-grid" aria-busy="true">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-[340px] animate-pulse rounded-2xl bg-black/5" />
              ))}
            </div>
          ) : items.length === 0 && !loading && !error ? (
            <p className="py-16 text-center text-sm text-[var(--muted)]">
              کتابی با این مشخصات پیدا نشد. جست‌وجو یا فیلترها را تغییر دهید.
            </p>
          ) : (
            <div className="books-grid" aria-busy={loading}>
              {items.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          )}

          {(hasMore || (loading && result !== null)) && (
            <div className="mt-10 text-center">
              <button
                type="button"
                disabled={loading}
                onClick={() => setLimit((l) => Math.min(l + PAGE_SIZE, MAX_LIMIT))}
                className="rounded-xl border border-black/10 bg-white px-6 py-3 text-sm disabled:opacity-60"
              >
                {loading ? "در حال بارگذاری…" : "نمایش بیشتر"}
              </button>
            </div>
          )}

          {!loading && !error && limit >= MAX_LIMIT && items.length >= MAX_LIMIT && (
            <p className="mt-6 text-center text-xs text-[var(--muted)]">
              برای دیدن نتایج دقیق‌تر، جست‌وجو یا فیلترها را محدودتر کنید.
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
