
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AdminUser,
  getAdminUsers,
  updateAdminUserStatus,
} from "@/lib/admin";

const PAGE_SIZE = 20;

type FilterType = "all" | "active" | "inactive";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      const result = await getAdminUsers({
        q: search,
        is_active:
          filter === "all"
            ? undefined
            : filter === "active",
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });

      setUsers(result.items);
      setTotal(result.total);
      setError("");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "خطا در دریافت کاربران";

      setError(
        message.includes("403")
          ? "شما دسترسی مدیر سیستم را ندارید."
          : message
      );
    } finally {
      setLoading(false);
    }
  }, [search, filter, page]);

  useEffect(() => {
    let cancelled = false;

    async function fetchUsers() {
      try {
        const result = await getAdminUsers({
          q: search,
          is_active:
            filter === "all"
              ? undefined
              : filter === "active",
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        });

        if (cancelled) return;

        setUsers(result.items);
        setTotal(result.total);
        setError("");
      } catch (err) {
        if (cancelled) return;

        const message =
          err instanceof Error ? err.message : "خطا در دریافت کاربران";

        setError(
          message.includes("403")
            ? "شما دسترسی مدیر سیستم را ندارید."
            : message
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchUsers();

    return () => {
      cancelled = true;
    };
  }, [search, filter, page]);

  async function handleStatusChange(user: AdminUser) {
    const nextStatus = !user.is_active;

    const confirmed = window.confirm(
      nextStatus
        ? `آیا می‌خواهید حساب ${user.full_name} فعال شود؟`
        : `آیا می‌خواهید حساب ${user.full_name} مسدود شود؟`
    );

    if (!confirmed) return;

    setUpdatingId(user.id);
    setError("");

    try {
      await updateAdminUserStatus(user.id, nextStatus);
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "تغییر وضعیت کاربر انجام نشد."
      );
    } finally {
      setUpdatingId(null);
    }
  }

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(0);
    setSearch(query.trim());
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <main className="min-h-screen bg-[#faf8f4] text-[#2c1810]">
      {/* هدر پنل مدیریت */}
      <header className="border-b border-[#eadfce] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <Link
            href="/"
            className="flex items-center gap-2 text-xl font-bold"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DAAA63]">
              ب
            </span>
            <span>بوکوراژ</span>
          </Link>

          <Link
            href="/"
            className="rounded-xl border border-[#eadfce] px-4 py-2 text-sm transition hover:bg-[#faf8f4]"
          >
            بازگشت به صفحه اصلی
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl p-5 md:p-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold md:text-3xl">
            مدیریت کاربران
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            مشاهده، جست‌وجو و مدیریت حساب کاربران بوکوراژ
          </p>
        </div>

        {/* تعداد کاربران */}
        <div className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-5">
          <p className="text-sm text-gray-500">تعداد کل کاربران</p>
          <p className="mt-2 text-3xl font-bold">{total}</p>
        </div>

        {/* جست‌وجو و فیلتر */}
        <div className="mb-5 rounded-2xl border border-[#eadfce] bg-white p-5">
          <form
            onSubmit={handleSearch}
            className="flex flex-col gap-3 md:flex-row"
          >
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جست‌وجو نام، موبایل یا شماره دانشجویی..."
              className="min-w-0 flex-1 rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-[#DAAA63]"
            />

            <button
              type="submit"
              className="rounded-xl bg-[#2c1810] px-6 py-3 text-white hover:opacity-90"
            >
              جست‌وجو
            </button>
          </form>

          <div className="mt-4 flex flex-wrap gap-2">
            {(
              [
                ["all", "همه کاربران"],
                ["active", "فعال"],
                ["inactive", "مسدود"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => {
                  setFilter(value);
                  setPage(0);
                }}
                className={`rounded-lg px-4 py-2 text-sm ${
                  filter === value
                    ? "bg-[#DAAA63] font-bold text-[#2c1810]"
                    : "bg-gray-100 text-gray-600"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* پیام خطا */}
        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* جدول کاربران */}
        <div className="overflow-hidden rounded-2xl border border-[#eadfce] bg-white">
          {loading ? (
            <p className="p-8 text-center text-gray-500">
              در حال دریافت اطلاعات...
            </p>
          ) : users.length === 0 ? (
            <p className="p-8 text-center text-gray-500">
              کاربری پیدا نشد.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-right text-sm">
                <thead className="bg-[#f5efe5]">
                  <tr>
                    <th className="p-4">نام کاربر</th>
                    <th className="p-4">شماره موبایل</th>
                    <th className="p-4">شماره دانشجویی</th>
                    <th className="p-4">وضعیت</th>
                    <th className="p-4">نوع حساب</th>
                    <th className="p-4">عملیات</th>
                  </tr>
                </thead>

                <tbody>
                  {users.map((user) => (
                    <tr
                      key={user.id}
                      className="border-t border-gray-100"
                    >
                      <td className="p-4 font-medium">
                        <Link
                          href={`/admin/users/${user.id}`}
                          className="text-[#8b5e25] hover:underline"
                        >
                          {user.full_name}
                        </Link>
                      </td>

                      <td className="p-4" dir="ltr">
                        {user.phone_number}
                      </td>

                      <td className="p-4">
                        {user.student_number || "—"}
                      </td>

                      <td className="p-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs ${
                            user.is_active
                              ? "bg-green-100 text-green-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {user.is_active ? "فعال" : "مسدود"}
                        </span>
                      </td>

                      <td className="p-4">
                        {user.is_admin ? "مدیر" : "کاربر"}
                      </td>

                      <td className="p-4">
                        <button
                          disabled={
                            updatingId === user.id || user.is_admin
                          }
                          onClick={() => handleStatusChange(user)}
                          className={`rounded-lg px-3 py-2 text-xs text-white disabled:cursor-not-allowed disabled:opacity-40 ${
                            user.is_active
                              ? "bg-red-600"
                              : "bg-green-600"
                          }`}
                        >
                          {updatingId === user.id
                            ? "در حال انجام..."
                            : user.is_active
                              ? "مسدودسازی"
                              : "فعال‌سازی"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* صفحه‌بندی */}
        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-sm text-gray-500">
            صفحه {totalPages === 0 ? 0 : page + 1} از {totalPages}
          </p>

          <div className="flex gap-2">
            <button
              disabled={page === 0 || loading}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm disabled:opacity-40"
            >
              قبلی
            </button>

            <button
              disabled={page + 1 >= totalPages || loading}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm disabled:opacity-40"
            >
              بعدی
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
