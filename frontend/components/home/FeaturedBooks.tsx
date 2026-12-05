"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ListingCard from "@/components/ListingCard";
import { ApiError } from "@/lib/api";
import { getListings, type Listing } from "@/lib/listings";

type State = { items: Listing[]; error: string | null } | null;

export default function FeaturedBooks() {
  const [state, setState] = useState<State>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getListings({ skip: 0, limit: 4 })
      .then((items) => !cancelled && setState({ items, error: null }))
      .catch((err) => {
        if (cancelled) return;
        const message = err instanceof ApiError ? err.message : "خطایی رخ داد. دوباره تلاش کنید.";
        setState({ items: [], error: message });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  function retry() {
    setState(null);
    setAttempt((n) => n + 1);
  }

  return (
    <section className="hp-section hp-section-white" id="books" aria-labelledby="hp-books-title">
      <div className="container">
        <div className="hp-heading hp-heading-row">
          <div>
            <h2 id="hp-books-title">کتاب‌های پیشنهادی برای شروع</h2>
            <p>شاید کتاب بعدی موردعلاقه‌ات همین‌جا باشد.</p>
          </div>
          <Link href="/books" className="hp-link">
            مشاهده همه کتاب‌ها ←
          </Link>
        </div>

        {state === null ? (
          <div className="books-grid" aria-busy="true">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="hp-skeleton" />
            ))}
          </div>
        ) : state.error ? (
          <div role="alert" className="hp-notice">
            <p>{state.error}</p>
            <button type="button" onClick={retry} className="hp-btn hp-btn-ghost">
              تلاش دوباره
            </button>
          </div>
        ) : state.items.length === 0 ? (
          <div className="hp-notice">
            <p>هنوز آگهی‌ای ثبت نشده است. اولین نفری باش که کتابش را به اشتراک می‌گذارد.</p>
            <Link href="/books/new" className="hp-btn hp-btn-primary">
              ثبت آگهی کتاب
            </Link>
          </div>
        ) : (
          <div className="books-grid">
            {state.items.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}

        <div className="hp-center">
          <Link href="/books" className="hp-btn hp-btn-ghost">
            مشاهده همه کتاب‌ها
          </Link>
        </div>
      </div>
    </section>
  );
}
