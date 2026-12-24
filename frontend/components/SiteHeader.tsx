
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { getUnreadNotificationCount } from "@/lib/notifications";

export default function SiteHeader({
  homeLinks = false,
}: {
  homeLinks?: boolean;
}) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);

  const userId = user?.id;

  useEffect(() => {
    if (!userId) {
      setUnreadCount(0);
      return;
    }

    let cancelled = false;

    getUnreadNotificationCount()
      .then((result) => {
        if (!cancelled) {
          setUnreadCount(result.unread_count);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUnreadCount(0);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId, pathname]);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand">
          <span className="brand-icon">ب</span>
          <span>بوکوراژ</span>
        </Link>

        <nav
          className="flex flex-wrap items-center gap-5 text-sm"
          aria-label="ناوبری اصلی"
        >
          <Link href="/books">کتاب‌ها</Link>

          {homeLinks && <Link href="/#how">نحوه کار</Link>}
          {homeLinks && <Link href="/#about">درباره بوکوراژ</Link>}

          {user && <Link href="/books/new">ثبت آگهی</Link>}
          {user && <Link href="/my-listings">آگهی‌های من</Link>}

          {user && (
            <Link href="/my-listings/paid">
              آگهی‌های پرداخت‌شده
            </Link>
          )}

          {user && (
            <Link href="/payments/listing-slot">
              افزایش ظرفیت آگهی
            </Link>
          )}

          {user && <Link href="/requests">درخواست‌های من</Link>}
          {user && <Link href="/chat">گفت‌وگوها</Link>}

          {user?.is_admin && (
            <details className="relative">
              <summary className="cursor-pointer list-none font-bold text-[#8b5e25]">
                مدیریت
                <span className="mr-1">⌄</span>
              </summary>

              <div className="absolute left-0 top-full z-50 mt-3 min-w-48 rounded-xl border border-[#e8dccb] bg-white p-2 shadow-lg">
                <Link
                  href="/admin/users"
                  className="block rounded-lg px-4 py-3 transition hover:bg-[#faf3e8]"
                >
                  مدیریت کاربران
                </Link>

                <Link
                  href="/admin/listings"
                  className="block rounded-lg px-4 py-3 transition hover:bg-[#faf3e8]"
                >
                  مدیریت آگهی‌ها
                </Link>

                <Link
                  href="/admin/requests"
                  className="block rounded-lg px-4 py-3 transition hover:bg-[#faf3e8]"
                >
                  مدیریت درخواست‌ها
                </Link>

                <Link
                  href="/admin/reports"
                  className="block rounded-lg px-4 py-3 transition hover:bg-[#faf3e8]"
                >
                  مدیریت گزارش‌ها
                </Link>
              </div>
            </details>
          )}

          {user && (
            <Link
              href="/notifications"
              className="relative inline-flex items-center gap-2"
              aria-label={`اعلان‌ها، ${unreadCount} اعلان خوانده‌نشده`}
            >
              <span>اعلان‌ها</span>

              {userId && unreadCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>
          )}
        </nav>

        {loading ? (
          <span className="inline-block h-9 w-28" aria-hidden="true" />
        ) : user ? (
          <div className="flex items-center gap-3 text-sm">
            <span>{user.full_name}</span>

            <button
              type="button"
              onClick={logout}
              className="underline"
            >
              خروج
            </button>
          </div>
        ) : (
          <Link
            href={`/login?next=${encodeURIComponent(pathname)}`}
            className="header-button"
          >
            ورود یا ثبت‌نام
          </Link>
        )}
      </div>
    </header>
  );
}
