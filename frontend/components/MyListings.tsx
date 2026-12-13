
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  CONDITIONS,
  CONDITION_LABELS,
  LISTING_STATUS_LABELS,
  LISTING_TYPES,
  LISTING_TYPE_LABELS,
  type BookCondition,
  type Listing,
  type ListingType,
} from "@/lib/listings";
import {
  deactivateListing,
  getMyListings,
  updateListing,
  type ListingUpdateInput,
} from "@/lib/my-listings";

type Result = {
  key: string;
  items: Listing[];
  error: string | null;
};

type BookDraft = {
  title: string;
  author: string;
  isbn: string;
  publisher: string;
  publicationYear: string;
  description: string;
};

const GENERIC_ERROR = "خطایی رخ داد. دوباره تلاش کنید.";

export default function MyListings() {
  const { user, loading: authLoading } = useAuth();

  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [draftType, setDraftType] = useState<ListingType>("exchange");
  const [draftCondition, setDraftCondition] =
    useState<BookCondition>("good");

  const [draftBook, setDraftBook] = useState<BookDraft>({
    title: "",
    author: "",
    isbn: "",
    publisher: "",
    publicationYear: "",
    description: "",
  });

  const userId = user?.id ?? null;
  const key = `${userId}:${attempt}`;

  useEffect(() => {
    if (userId === null) return;

    let cancelled = false;
    const requestKey = `${userId}:${attempt}`;

    getMyListings()
      .then((items) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            items,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;

        const message =
          err instanceof ApiError ? err.message : GENERIC_ERROR;

        setResult({
          key: requestKey,
          items: [],
          error: message,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  const loading =
    userId !== null && (result === null || result.key !== key);

  const items = loading ? [] : (result?.items ?? []);
  const error = loading ? null : (result?.error ?? null);

  async function run(id: number, action: () => Promise<unknown>) {
    if (busyId !== null) return;

    setBusyId(id);
    setActionError(null);

    try {
      await action();
      setEditingId(null);
      setAttempt((n) => n + 1);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : GENERIC_ERROR,
      );
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(l: Listing) {
    setActionError(null);
    setEditingId(l.id);

    setDraftType(l.listing_type);
    setDraftCondition(l.condition);

    setDraftBook({
      title: l.book.title ?? "",
      author: l.book.author ?? "",
      isbn: l.book.isbn ?? "",
      publisher: l.book.publisher ?? "",
      publicationYear:
        l.book.publication_year?.toString() ?? "",
      description: l.book.description ?? "",
    });
  }

  function updateDraftBook(field: keyof BookDraft, value: string) {
    setDraftBook((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function save(l: Listing) {
    const title = draftBook.title.trim();
    const author = draftBook.author.trim();
    const isbn = draftBook.isbn.trim();
    const publisher = draftBook.publisher.trim();
    const publicationYear = Number(draftBook.publicationYear);

    if (!title || !author || !isbn || !publisher) {
      setActionError("عنوان، نویسنده، ناشر و ISBN الزامی هستند.");
      return;
    }

    if (
      !draftBook.publicationYear.trim() ||
      !Number.isInteger(publicationYear) ||
      publicationYear < 0 ||
      publicationYear > 2100
    ) {
      setActionError("سال انتشار باید عددی بین ۰ تا ۲۱۰۰ باشد.");
      return;
    }

    const changes: ListingUpdateInput = {};

    if (draftType !== l.listing_type) {
      changes.listing_type = draftType;
    }

    if (draftCondition !== l.condition) {
      changes.condition = draftCondition;
    }

    if (title !== l.book.title) {
      changes.title = title;
    }

    if (author !== (l.book.author ?? "")) {
      changes.author = author;
    }

    if (isbn !== (l.book.isbn ?? "")) {
      changes.isbn = isbn;
    }

    if (publisher !== (l.book.publisher ?? "")) {
      changes.publisher = publisher;
    }

    if (publicationYear !== l.book.publication_year) {
      changes.publication_year = publicationYear;
    }

    if (draftBook.description !== (l.book.description ?? "")) {
      changes.description = draftBook.description;
    }

    if (Object.keys(changes).length === 0) {
      setEditingId(null);
      return;
    }

    run(l.id, () => updateListing(l.id, changes));
  }

  function deactivate(l: Listing) {
    if (
      !window.confirm(
        `آگهی «${l.book.title}» غیرفعال شود؟ این کار از این صفحه قابل برگشت نیست.`,
      )
    ) {
      return;
    }

    run(l.id, () => deactivateListing(l.id));
  }

  const primary =
    "rounded-xl bg-[var(--purple)] px-4 py-2 text-sm text-white disabled:opacity-60";

  const secondary =
    "rounded-xl border border-black/10 bg-white px-4 py-2 text-sm disabled:opacity-60";

  const field =
    "w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--purple)]";

  const fieldLabel = "mb-1.5 block text-sm font-medium";

  return (
    <main>
      <SiteHeader />

      <section className="py-10">
        <div className="container">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-3xl font-black">آگهی‌های من</h1>

            <Link href="/books/new" className="header-button">
              ثبت آگهی جدید
            </Link>
          </div>

          {authLoading && (
            <div className="space-y-4" aria-busy="true">
              <div className="h-24 animate-pulse rounded-2xl bg-black/5" />
              <div className="h-24 animate-pulse rounded-2xl bg-black/5" />
            </div>
          )}

          {!authLoading && !user && (
            <div className="space-y-3 rounded-2xl bg-white p-5">
              <p className="text-sm">
                برای دیدن آگهی‌هایتان ابتدا وارد حساب خود شوید.
              </p>

              <Link href="/login" className="header-button inline-block">
                ورود یا ثبت‌نام
              </Link>
            </div>
          )}

          {user && (
            <>
              {actionError && (
                <p
                  role="alert"
                  className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"
                >
                  {actionError}
                </p>
              )}

              {error && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700"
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
                <p className="py-16 text-center text-sm text-[var(--muted)]">
                  هنوز آگهیی ثبت نکرده‌اید.
                </p>
              )}

              <ul className="space-y-4">
                {items.map((l) => {
                  const busy = busyId === l.id;
                  const editable = l.status === "available";
                  const editing = editingId === l.id;

                  return (
                    <li
                      key={l.id}
                      className="space-y-4 rounded-2xl bg-white p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <Link
                            href={`/books/${l.id}`}
                            className="font-bold"
                          >
                            {l.book.title}
                          </Link>

                          <p className="mt-1 text-sm text-[var(--muted)]">
                            {l.book.author ?? "نویسنده نامشخص"}
                          </p>
                        </div>

                        <span className="rounded-full bg-black/5 px-3 py-1 text-xs">
                          {LISTING_STATUS_LABELS[l.status] ?? l.status}
                        </span>
                      </div>

                      {editing ? (
                        <div className="space-y-5">
                          <div>
                            <h2 className="mb-3 font-bold">
                              اطلاعات کتاب
                            </h2>

                            <div className="grid gap-4 sm:grid-cols-2">
                              <div>
                                <label className={fieldLabel}>
                                  عنوان کتاب *
                                </label>
                                <input
                                  className={field}
                                  value={draftBook.title}
                                  maxLength={200}
                                  onChange={(e) =>
                                    updateDraftBook("title", e.target.value)
                                  }
                                />
                              </div>

                              <div>
                                <label className={fieldLabel}>
                                  نویسنده *
                                </label>
                                <input
                                  className={field}
                                  value={draftBook.author}
                                  maxLength={150}
                                  onChange={(e) =>
                                    updateDraftBook("author", e.target.value)
                                  }
                                />
                              </div>

                              <div>
                                <label className={fieldLabel}>
                                  ناشر *
                                </label>
                                <input
                                  className={field}
                                  value={draftBook.publisher}
                                  maxLength={150}
                                  onChange={(e) =>
                                    updateDraftBook("publisher", e.target.value)
                                  }
                                />
                              </div>

                              <div>
                                <label className={fieldLabel}>
                                  ISBN *
                                </label>
                                <input
                                  className={field}
                                  value={draftBook.isbn}
                                  maxLength={20}
                                  dir="ltr"
                                  onChange={(e) =>
                                    updateDraftBook("isbn", e.target.value)
                                  }
                                />
                              </div>

                              <div>
                                <label className={fieldLabel}>
                                  سال انتشار *
                                </label>
                                <input
                                  className={field}
                                  type="number"
                                  min={0}
                                  max={2100}
                                  step={1}
                                  value={draftBook.publicationYear}
                                  onChange={(e) =>
                                    updateDraftBook(
                                      "publicationYear",
                                      e.target.value,
                                    )
                                  }
                                />
                              </div>

                              <div className="sm:col-span-2">
                                <label className={fieldLabel}>
                                  توضیحات کتاب
                                </label>
                                <textarea
                                  className={field}
                                  rows={4}
                                  value={draftBook.description}
                                  onChange={(e) =>
                                    updateDraftBook(
                                      "description",
                                      e.target.value,
                                    )
                                  }
                                  placeholder="توضیحات تکمیلی کتاب..."
                                />
                              </div>
                            </div>
                          </div>

                          <div>
                            <h2 className="mb-3 font-bold">
                              اطلاعات آگهی
                            </h2>

                            <div className="grid gap-4 sm:grid-cols-2">
                              <div>
                                <label className={fieldLabel}>
                                  نوع آگهی
                                </label>
                                <select
                                  aria-label="نوع آگهی"
                                  value={draftType}
                                  onChange={(e) =>
                                    setDraftType(
                                      e.target.value as ListingType,
                                    )
                                  }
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
                                <label className={fieldLabel}>
                                  وضعیت ظاهری کتاب
                                </label>
                                <select
                                  aria-label="وضعیت کتاب"
                                  value={draftCondition}
                                  onChange={(e) =>
                                    setDraftCondition(
                                      e.target.value as BookCondition,
                                    )
                                  }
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
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              className={primary}
                              onClick={() => save(l)}
                            >
                              {busy ? "در حال ذخیره..." : "ذخیره تغییرات"}
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              className={secondary}
                              onClick={() => {
                                setEditingId(null);
                                setActionError(null);
                              }}
                            >
                              انصراف
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="text-sm">
                            {LISTING_TYPE_LABELS[l.listing_type]} · وضعیت کتاب:{" "}
                            {CONDITION_LABELS[l.condition]}
                            <span className="text-[var(--muted)]">
                              {" "}
                              ·{" "}
                              {new Date(l.created_at).toLocaleDateString(
                                "fa-IR",
                              )}
                            </span>
                          </p>

                          {editable && (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                className={secondary}
                                onClick={() => startEdit(l)}
                              >
                                ویرایش اطلاعات
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                className={secondary}
                                onClick={() => deactivate(l)}
                              >
                                غیرفعال‌سازی
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
