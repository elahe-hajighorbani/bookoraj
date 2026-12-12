
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  CONDITIONS,
  CONDITION_LABELS,
  LISTING_TYPES,
  LISTING_TYPE_LABELS,
  createListing,
  type BookCondition,
  type ListingType,
} from "@/lib/listings";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function toEnglishDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

const field =
  "w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm outline-none focus:border-black/40";
const label = "mb-1 block text-sm";

export default function CreateListing() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [isbn, setIsbn] = useState("");
  const [publisher, setPublisher] = useState("");
  const [year, setYear] = useState("");
  const [description, setDescription] = useState("");
  const [listingType, setListingType] = useState<ListingType>("exchange");
  const [condition, setCondition] = useState<BookCondition>("good");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const cleanTitle = title.trim();
    const cleanAuthor = author.trim();
    const cleanPublisher = publisher.trim();
    const cleanIsbn = toEnglishDigits(isbn.trim());
    const yearText = toEnglishDigits(year.trim());

    if (cleanTitle.length < 2) {
      setError("عنوان کتاب باید حداقل ۲ نویسه باشد.");
      return;
    }

    if (!cleanAuthor || !cleanPublisher || !cleanIsbn || !yearText) {
      setError("لطفاً نویسنده، ناشر، سال انتشار و شابک را تکمیل کنید.");
      return;
    }

    const publicationYear = Number(yearText);

    if (
      !/^\d+$/.test(yearText) ||
      !Number.isInteger(publicationYear) ||
      publicationYear < 0 ||
      publicationYear > 2100
    ) {
      setError("سال انتشار باید عددی بین ۰ تا ۲۱۰۰ باشد.");
      return;
    }

    setSubmitting(true);
    try
     {
      const created = await createListing({
  title: cleanTitle,
  author: cleanAuthor,
  isbn: cleanIsbn,
  publisher: cleanPublisher,
  publication_year: publicationYear,
  description: description.trim() || null,
  listing_type: listingType,
  condition,
});

setTitle("");
setAuthor("");
setIsbn("");
setPublisher("");
setYear("");
setDescription("");
setSubmitting(false);

router.replace(`/books/${created.id}`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "خطایی رخ داد. دوباره تلاش کنید."
      );
      setSubmitting(false);
    }
  }

  return (
    <main>
      <SiteHeader />

      <section className="py-10">
        <div className="container max-w-2xl">
          <Link href="/books" className="mb-8 inline-block text-sm text-[var(--purple)]">
            → بازگشت به فهرست کتاب‌ها
          </Link>

          <h1 className="mb-6 text-3xl font-black">ثبت آگهی کتاب</h1>

          {authLoading && (
            <div className="h-64 animate-pulse rounded-2xl bg-black/5" aria-busy="true" />
          )}

          {!authLoading && !user && (
            <div className="space-y-3 rounded-2xl bg-white p-5">
              <p className="text-sm">برای ثبت آگهی ابتدا وارد حساب خود شوید.</p>
              <Link href="/login" className="header-button inline-block">
                ورود یا ثبت‌نام
              </Link>
            </div>
          )}

          {user && (
            <form onSubmit={onSubmit} className="space-y-5 rounded-2xl bg-white p-6">
              <div>
                <label htmlFor="title" className={label}>
                  عنوان کتاب *
                </label>
                <input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                  required
                  className={field}
                />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="listing-type" className={label}>
                    نوع آگهی *
                  </label>
                  <select
                    id="listing-type"
                    value={listingType}
                    onChange={(e) => setListingType(e.target.value as ListingType)}
                    required
                    className={field}
                  >
                    {LISTING_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {LISTING_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="condition" className={label}>
                    وضعیت کتاب *
                  </label>
                  <select
                    id="condition"
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as BookCondition)}
                    required
                    className={field}
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {CONDITION_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="author" className={label}>
                    نویسنده *
                  </label>
                  <input
                    id="author"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    maxLength={150}
                    required
                    className={field}
                  />
                </div>

                <div>
                  <label htmlFor="publisher" className={label}>
                    ناشر *
                  </label>
                  <input
                    id="publisher"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    maxLength={150}
                    required
                    className={field}
                  />
                </div>

                <div>
                  <label htmlFor="year" className={label}>
                    سال انتشار *
                  </label>
                  <input
                    id="year"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    inputMode="numeric"
                    maxLength={4}
                    required
                    className={field}
                  />
                </div>

                <div>
                  <label htmlFor="isbn" className={label}>
                    شابک *
                  </label>
                  <input
                    id="isbn"
                    value={isbn}
                    onChange={(e) => setIsbn(e.target.value)}
                    dir="ltr"
                    maxLength={20}
                    required
                    className={field}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="description" className={label}>
                  توضیحات
                </label>
                <textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  className={field}
                />
              </div>

              <p className="text-xs text-[var(--muted)]">
                اگر کتابی با همین شابک قبلاً در سامانه ثبت شده باشد، همان کتاب برای آگهی شما استفاده می‌شود.
              </p>

              {error && (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="header-button disabled:opacity-60"
              >
                {submitting ? "در حال ثبت…" : "ثبت آگهی"}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
