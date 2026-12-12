
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  REQUEST_STATUS_LABELS,
  cancelRequest,
  confirmCompletion,
  getReceivedRequests,
  getSentRequests,
  updateRequestStatus,
  type BookRequest,
} from "@/lib/requests";

type Tab = "received" | "sent";
type Result = { key: string; items: BookRequest[]; error: string | null };

const GENERIC_ERROR = "خطایی رخ داد. دوباره تلاش کنید.";

export default function MyRequests() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<Tab>("received");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const userId = user?.id ?? null;
  const key = `${userId}:${tab}:${attempt}`;

  useEffect(() => {
    if (userId === null) return;

    let cancelled = false;
    const requestKey = `${userId}:${tab}:${attempt}`;
    const load = tab === "received" ? getReceivedRequests : getSentRequests;

    load()
      .then((items) => {
        if (!cancelled) {
          setResult({ key: requestKey, items, error: null });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const message = err instanceof ApiError ? err.message : GENERIC_ERROR;
        setResult({ key: requestKey, items: [], error: message });
      });

    return () => {
      cancelled = true;
    };
  }, [userId, tab, attempt]);

  const loading = userId !== null && (result === null || result.key !== key);

  const items = loading
    ? []
    : [...(result?.items ?? [])].sort(
        (a, b) =>
          new Date(a.created_at).getTime() -
          new Date(b.created_at).getTime()
      );

  const error = loading ? null : (result?.error ?? null);

  async function run(id: number, action: () => Promise<unknown>) {
    if (busyId !== null) return;

    setBusyId(id);
    setActionError(null);

    try {
      await action();
      setAttempt((n) => n + 1);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : GENERIC_ERROR);
    } finally {
      setBusyId(null);
    }
  }

  function changeTab(next: Tab) {
    setTab(next);
    setActionError(null);
  }

  const chip = (active: boolean) =>
    `rounded-full border px-4 py-2 text-sm ${
      active
        ? "border-transparent bg-[var(--purple)] text-white"
        : "border-black/10 bg-white"
    }`;

  const primary =
    "rounded-xl bg-[var(--purple)] px-4 py-2 text-sm text-white disabled:opacity-60";

  const secondary =
    "rounded-xl border border-black/10 bg-white px-4 py-2 text-sm disabled:opacity-60";

  function renderActions(r: BookRequest) {
    const busy = busyId === r.id;
    const isReceived = tab === "received";

    const confirmed = isReceived
      ? r.owner_confirmed_completion
      : r.requester_confirmed_completion;

    const otherConfirmed = isReceived
      ? r.requester_confirmed_completion
      : r.owner_confirmed_completion;

    if (r.status === "pending") {
      return isReceived ? (
        <>
          <button
            type="button"
            disabled={busy || busyId !== null}
            className={primary}
            onClick={() =>
              run(r.id, () => updateRequestStatus(r.id, "approved"))
            }
          >
            {busy ? "در حال ثبت..." : "انتخاب و تأیید این متقاضی"}
          </button>

          <button
            type="button"
            disabled={busy || busyId !== null}
            className={secondary}
            onClick={() =>
              run(r.id, () => updateRequestStatus(r.id, "rejected"))
            }
          >
            رد درخواست
          </button>
        </>
      ) : (
        <button
          type="button"
          disabled={busy || busyId !== null}
          className={secondary}
          onClick={() => run(r.id, () => cancelRequest(r.id))}
        >
          لغو درخواست
        </button>
      );
    }

    if (r.status === "approved") {
      if (confirmed) {
        return (
          <span className="text-sm text-[var(--muted)]">
            تحویل را تأیید کرده‌اید؛ منتظر تأیید طرف مقابل.
          </span>
        );
      }

      return (
        <>
          <button
            type="button"
            disabled={busy || busyId !== null}
            className={primary}
            onClick={() => run(r.id, () => confirmCompletion(r.id))}
          >
            تأیید تحویل کتاب
          </button>

          {otherConfirmed && (
            <span className="text-sm text-[var(--muted)]">
              طرف مقابل تحویل را تأیید کرده است.
            </span>
          )}
        </>
      );
    }

    return null;
  }

  return (
    <main>
      <SiteHeader />

      <section className="py-10">
        <div className="container">
          <Link
            href="/books"
            className="mb-8 inline-block text-sm text-[var(--purple)]"
          >
            → بازگشت به فهرست کتاب‌ها
          </Link>

          <h1 className="mb-6 text-3xl font-black">درخواست‌های من</h1>

          {authLoading && (
            <div className="space-y-4" aria-busy="true">
              <div className="h-24 animate-pulse rounded-2xl bg-black/5" />
              <div className="h-24 animate-pulse rounded-2xl bg-black/5" />
            </div>
          )}

          {!authLoading && !user && (
            <div className="space-y-3 rounded-2xl bg-white p-5">
              <p className="text-sm">
                برای دیدن درخواست‌ها ابتدا وارد حساب خود شوید.
              </p>

              <Link href="/login" className="header-button inline-block">
                ورود یا ثبت‌نام
              </Link>
            </div>
          )}

          {user && (
            <>
              <div className="mb-6 flex gap-2">
                <button
                  type="button"
                  aria-pressed={tab === "received"}
                  className={chip(tab === "received")}
                  onClick={() => changeTab("received")}
                >
                  دریافتی
                </button>

                <button
                  type="button"
                  aria-pressed={tab === "sent"}
                  className={chip(tab === "sent")}
                  onClick={() => changeTab("sent")}
                >
                  ارسالی
                </button>
              </div>

              {tab === "received" && (
                <p className="mb-4 text-sm text-[var(--muted)]">
                  درخواست‌ها بر اساس زمان ثبت نمایش داده می‌شوند. با تأیید
                  یک متقاضی، درخواست‌های معلق دیگر همان آگهی رد خواهند شد.
                </p>
              )}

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
                  {tab === "received"
                    ? "هنوز درخواستی برای آگهی‌های شما ثبت نشده است."
                    : "هنوز درخواستی ارسال نکرده‌اید."}
                </p>
              )}

              <ul className="space-y-4">
                {items.map((r) => (
                  <li
                    key={r.id}
                    className="space-y-3 rounded-2xl bg-white p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <Link
                          href={`/books/${r.listing_id}`}
                          className="font-bold"
                        >
                          {r.book.title}
                        </Link>

                        <p className="mt-1 text-sm text-[var(--muted)]">
                          {r.book.author ?? "نویسنده نامشخص"}
                        </p>
                      </div>

                      <span className="rounded-full bg-black/5 px-3 py-1 text-xs">
                        {REQUEST_STATUS_LABELS[r.status] ?? r.status}
                      </span>
                    </div>

                    <p className="text-sm">
                      {tab === "received"
                        ? `درخواست‌دهنده: ${r.requester_name}`
                        : `مالک آگهی: ${r.owner.full_name}`}

                      <span className="text-[var(--muted)]">
                        {" "}
                        · {new Date(r.created_at).toLocaleDateString("fa-IR")}
                      </span>
                    </p>

                    {r.message && (
                      <p className="whitespace-pre-line rounded-xl bg-black/5 p-3 text-sm leading-7">
                        {r.message}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {renderActions(r)}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
