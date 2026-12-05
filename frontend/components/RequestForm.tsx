"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Listing, ListingType } from "@/lib/listings";
import { REQUEST_MESSAGE_MAX, createRequest } from "@/lib/requests";

const COPY: Record<ListingType, { title: string; button: string; hint: string }> = {
  exchange: {
    title: "درخواست تبادل",
    button: "ارسال درخواست تبادل",
    hint: "کتابی را که برای تبادل پیشنهاد می‌دهید معرفی کنید.",
  },
  loan: {
    title: "درخواست امانت",
    button: "ارسال درخواست امانت",
    hint: "مدت امانت مدنظرتان را بنویسید.",
  },
  donation: {
    title: "درخواست دریافت کتاب",
    button: "ارسال درخواست",
    hint: "در صورت تمایل دلیل درخواست خود را بنویسید.",
  },
};

export default function RequestForm({ listing }: { listing: Listing }) {
  const { user, status, retry } = useAuth();
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const copy = COPY[listing.listing_type];

  if (listing.status !== "available") return null;

  const box = "rounded-2xl bg-white p-5 space-y-3";

  if (status === "loading") {
    return (
      <div className={box} aria-busy="true">
        <h2 className="font-bold">{copy.title}</h2>
        <p className="text-sm">در حال بررسی وضعیت ورود…</p>
      </div>
    );
  }

  if (status === "unavailable") {
    return (
      <div className={box}>
        <h2 className="font-bold">{copy.title}</h2>
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          بررسی وضعیت ورود انجام نشد. اتصال یا سرور را بررسی کنید.
        </p>
        <button type="button" className="header-button" onClick={retry}>
          تلاش دوباره
        </button>
      </div>
    );
  }

  if (status !== "authenticated" || !user) {
    const loginHref = `/login?next=${encodeURIComponent(`/books/${listing.id}`)}`;
    return (
      <div className={box}>
        <h2 className="font-bold">{copy.title}</h2>
        <p className="text-sm">برای ارسال درخواست ابتدا وارد حساب خود شوید.</p>
        <Link href={loginHref} className="header-button inline-block">
          ورود یا ثبت‌نام
        </Link>
      </div>
    );
  }

  if (user.id === listing.owner.id) return null;

  if (sent) {
    return (
      <div className={box} role="status">
        <h2 className="font-bold">درخواست شما ارسال شد</h2>
        <p className="text-sm">مالک آگهی درخواست را بررسی می‌کند و نتیجه را اعلام می‌کند.</p>
        <Link href="/requests" className="text-sm text-[var(--purple)]">
          مشاهده درخواست‌های من
        </Link>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await createRequest(listing.id, message);
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطایی رخ داد. دوباره تلاش کنید.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className={box}>
      <h2 className="font-bold">{copy.title}</h2>
      <label className="block text-sm" htmlFor="request-message">
        پیام به مالک (اختیاری)
      </label>
      <textarea
        id="request-message"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={REQUEST_MESSAGE_MAX}
        rows={4}
        placeholder={copy.hint}
        className="w-full rounded-xl border border-black/10 p-3 text-sm"
      />
      <p className="text-xs text-[var(--muted)]">
        {message.length} / {REQUEST_MESSAGE_MAX}
      </p>
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <button type="submit" disabled={submitting} className="header-button disabled:opacity-60">
        {submitting ? "در حال ارسال…" : copy.button}
      </button>
    </form>
  );
}
