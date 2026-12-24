
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import { ApiError } from "@/lib/api";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from "@/lib/notifications";

const GENERIC_ERROR = "خطایی رخ داد. دوباره تلاش کنید.";

export default function Notifications() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | "all" | null>(null);

  async function loadNotifications() {
    try {
      const result = await getNotifications();
      setItems(result.items);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : GENERIC_ERROR,
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function fetchNotifications() {
      try {
        const result = await getNotifications();

        if (cancelled) return;

        setItems(result.items);
        setError(null);
      } catch (err) {
        if (cancelled) return;

        setError(
          err instanceof ApiError ? err.message : GENERIC_ERROR,
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchNotifications();

    return () => {
      cancelled = true;
    };
  }, []);

  async function markRead(id: number) {
    if (busy !== null) return;

    setBusy(id);

    try {
      const updated = await markNotificationRead(id);

      setItems((current) =>
        current.map((item) =>
          item.id === id ? updated : item,
        ),
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : GENERIC_ERROR,
      );
    } finally {
      setBusy(null);
    }
  }

  async function markAllRead() {
    if (busy !== null) return;

    setBusy("all");

    try {
      await markAllNotificationsRead();

      setItems((current) =>
        current.map((item) => ({
          ...item,
          is_read: true,
        })),
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : GENERIC_ERROR,
      );
    } finally {
      setBusy(null);
    }
  }

  const unreadCount = items.filter((item) => !item.is_read).length;

  return (
    <main>
      <SiteHeader />

      <section className="py-10">
        <div className="container">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-black">اعلان‌ها</h1>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {unreadCount} اعلان خوانده‌نشده
              </p>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={markAllRead}
                className="rounded-xl border border-black/10 bg-white px-4 py-2 text-sm disabled:opacity-60"
              >
                خواندن همه اعلان‌ها
              </button>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700"
            >
              <p>{error}</p>
              <button
                type="button"
                className="mt-2 underline"
                onClick={() => {
                  setLoading(true);
                  void loadNotifications();
                }}
              >
                تلاش دوباره
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              <div className="h-24 animate-pulse rounded-2xl bg-black/5" />
              <div className="h-24 animate-pulse rounded-2xl bg-black/5" />
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center">
              <p className="font-bold">اعلانی ندارید.</p>
              <p className="mt-2 text-sm text-[var(--muted)]">
                وقتی اتفاق جدیدی در درخواست‌ها یا آگهی‌ها رخ دهد،
                اینجا به شما اطلاع می‌دهیم.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`rounded-2xl border p-5 ${
                    item.is_read
                      ? "border-black/5 bg-white"
                      : "border-[var(--purple)]/20 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-bold">{item.title}</h2>

                        {!item.is_read && (
                          <span className="rounded-full bg-[var(--purple)]/10 px-2 py-1 text-xs">
                            جدید
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-sm leading-7 text-[var(--muted)]">
                        {item.body}
                      </p>

                      <p className="mt-3 text-xs text-[var(--muted)]">
                        {new Date(item.created_at).toLocaleString("fa-IR")}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-3">
                        {item.data?.listing_id && (
                          <Link
                            href={`/books/${item.data.listing_id}`}
                            className="text-sm font-medium underline"
                          >
                            مشاهده آگهی
                          </Link>
                        )}

                        {!item.is_read && (
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => void markRead(item.id)}
                            className="text-sm underline disabled:opacity-60"
                          >
                            {busy === item.id
                              ? "در حال ثبت..."
                              : "علامت‌گذاری به‌عنوان خوانده‌شده"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
