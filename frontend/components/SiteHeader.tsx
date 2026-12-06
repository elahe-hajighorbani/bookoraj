"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";

export default function SiteHeader({ homeLinks = false }: { homeLinks?: boolean }) {
  const { user, status, logout, retry } = useAuth();
  const loading = status === "loading";
  const pathname = usePathname();

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand">
          <span className="brand-icon">ب</span>
          <span>بوکوراژ</span>
        </Link>

        <nav className="flex flex-wrap items-center gap-5 text-sm" aria-label="ناوبری اصلی">
          <Link href="/books">کتاب‌ها</Link>
          {homeLinks && <Link href="/#how">نحوه کار</Link>}
          {homeLinks && <Link href="/#about">درباره بوکوراژ</Link>}
          {user && <Link href="/books/new">ثبت آگهی</Link>}
          {user && <Link href="/my-listings">آگهی‌های من</Link>}
          {user && <Link href="/requests">درخواست‌های من</Link>}
        </nav>

        {loading ? (
          <span className="inline-block h-9 w-28" aria-hidden="true" />
        ) : user ? (
          <div className="flex items-center gap-3 text-sm">
            <span>{user.full_name}</span>
            <button type="button" onClick={logout} className="underline">
              خروج
            </button>
          </div>
        ) : status === "unavailable" ? (
          <div role="alert" className="flex items-center gap-3 text-sm">
            <span>وضعیت ورود بررسی نشد.</span>
            <button type="button" onClick={retry} className="underline">
              تلاش دوباره
            </button>
          </div>
        ) : (
          <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="header-button">
            ورود یا ثبت‌نام
          </Link>
        )}
      </div>
    </header>
  );
}
