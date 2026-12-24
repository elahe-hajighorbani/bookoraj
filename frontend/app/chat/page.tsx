
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import RequireAuth from "@/components/RequireAuth";
import SiteHeader from "@/components/SiteHeader";
import {
  getConversations,
  type Conversation,
} from "@/lib/chat";

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("fa-IR");
}

function ChatListContent() {
  const [items, setItems] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const result = await getConversations();
      setItems(result.items);
      setError(null);
    } catch {
      setError("دریافت گفت‌وگوها با مشکل مواجه شد.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchConversations() {
      try {
        const result = await getConversations();

        if (cancelled) return;

        setItems(result.items);
        setError(null);
      } catch {
        if (cancelled) return;

        setError("دریافت گفت‌وگوها با مشکل مواجه شد.");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchConversations();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main>
      <SiteHeader />

      <section className="py-10">
        <div className="container">
          <h1 className="mb-2 text-3xl font-black">گفت‌وگوهای من</h1>
          <p className="mb-8 text-sm text-[var(--muted)]">
            پیام‌های شما و دیگر کاربران بوکوراژ
          </p>

          {loading && (
            <div className="space-y-4" aria-busy="true">
              <div className="h-24 animate-pulse rounded-2xl bg-black/5" />
              <div className="h-24 animate-pulse rounded-2xl bg-black/5" />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 p-4 text-sm text-red-700"
            >
              <p>{error}</p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void loadConversations();
                }}
                className="mt-2 underline"
              >
                تلاش دوباره
              </button>
            </div>
          )}

          {!loading && !error && items.length === 0 && (
            <div className="rounded-2xl bg-white px-5 py-16 text-center">
              <p className="font-bold">هنوز گفت‌وگویی ندارید.</p>
              <p className="mt-2 text-sm text-[var(--muted)]">
                با ثبت درخواست برای یک کتاب، گفت‌وگوی شما ایجاد می‌شود.
              </p>
              <Link
                href="/books"
                className="header-button mt-5 inline-block"
              >
                مشاهده کتاب‌ها
              </Link>
            </div>
          )}

          {!loading && !error && items.length > 0 && (
            <ul className="space-y-4">
              {items.map((conversation) => (
                <li key={conversation.id}>
                  <Link
                    href={`/chat/${conversation.id}`}
                    className="block rounded-2xl bg-white p-5 transition hover:shadow-md"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-bold">
                          {conversation.other_user.full_name}
                        </h2>
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          شروع گفت‌وگو: {formatDate(conversation.created_at)}
                        </p>
                      </div>

                      <span className="rounded-full bg-black/5 px-3 py-1 text-xs">
                        {conversation.listings.length} کتاب مرتبط
                      </span>
                    </div>

                    <p className="mt-4 line-clamp-2 text-sm text-[var(--muted)]">
                      {conversation.last_message?.content ??
                        "هنوز پیامی ارسال نشده است."}
                    </p>

                    {conversation.listings.length > 0 && (
                      <p className="mt-3 text-xs text-[var(--muted)]">
                        آخرین کتاب مرتبط:{" "}
                        {conversation.listings[0].title}
                      </p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}

export default function ChatPage() {
  return (
    <RequireAuth>
      <ChatListContent />
    </RequireAuth>
  );
}
