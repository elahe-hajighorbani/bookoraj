
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AdminRequest,
  AdminRequestStatus,
  AdminListingType,
  getAdminRequests,
  getAdminRequestDetails,
  AdminRequestDetails,
  cancelAdminRequest,
} from "@/lib/admin";

const PAGE_SIZE = 20;

type StatusFilter = "all" | AdminRequestStatus;
type TypeFilter = "all" | AdminListingType;

const statusLabels: Record<AdminRequestStatus, string> = {
  pending: "در انتظار بررسی",
  approved: "تأییدشده",
  rejected: "ردشده",
  cancelled: "لغوشده",
  completed: "تکمیل‌شده",
};

const statusStyles: Record<AdminRequestStatus, string> = {
  pending: "bg-amber-100 text-amber-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
  cancelled: "bg-gray-100 text-gray-600",
  completed: "bg-blue-100 text-blue-700",
};

const typeLabels: Record<AdminListingType, string> = {
  exchange: "تبادل",
  donation: "اهدا",
  loan: "امانت",
};

const listingStatusLabels: Record<string, string> = {
  available: "در دسترس",
  reserved: "رزروشده",
  completed: "تکمیل‌شده",
  inactive: "غیرفعال",
};

const conditionLabels: Record<string, string> = {
  new: "نو",
  like_new: "در حد نو",
  good: "خوب",
  acceptable: "قابل قبول",
};

function formatDate(value: string | null | undefined) {
  if (!value) return "ثبت نشده";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "تاریخ نامعتبر";
  }

  return new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export default function AdminRequestsPage() {
  const [requests, setRequests] = useState<AdminRequest[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [listingType, setListingType] = useState<TypeFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedRequest, setSelectedRequest] =
    useState<AdminRequestDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [cancelTarget, setCancelTarget] =
    useState<AdminRequestDetails | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelError, setCancelError] = useState("");

  const loadRequests = useCallback(async () => {
    setLoading(true);

    try {
      const result = await getAdminRequests({
        q: search.trim() || undefined,
        status: status === "all" ? undefined : status,
        listing_type:
          listingType === "all" ? undefined : listingType,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });

      setRequests(result.items);
      setTotal(result.total);
      setError("");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "خطا در دریافت درخواست‌ها";

      setError(
        message.includes("403")
          ? "شما دسترسی مدیر سیستم را ندارید."
          : message
      );
    } finally {
      setLoading(false);
    }
  }, [search, status, listingType, page]);

  useEffect(() => {
    let cancelled = false;

    async function fetchRequests() {
      setLoading(true);

      try {
        const result = await getAdminRequests({
          q: search.trim() || undefined,
          status: status === "all" ? undefined : status,
          listing_type:
            listingType === "all" ? undefined : listingType,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        });

        if (cancelled) return;

        setRequests(result.items);
        setTotal(result.total);
        setError("");
      } catch (err) {
        if (cancelled) return;

        const message =
          err instanceof Error
            ? err.message
            : "خطا در دریافت درخواست‌ها";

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

    void fetchRequests();

    return () => {
      cancelled = true;
    };
  }, [search, status, listingType, page]);

  async function openDetails(request: AdminRequest) {
    setSelectedRequest(null);
    setDetailsLoading(true);
    setError("");

    try {
      const result = await getAdminRequestDetails(request.id);
      setSelectedRequest(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "دریافت جزئیات درخواست انجام نشد."
      );
    } finally {
      setDetailsLoading(false);
    }
  }

  function closeDetails() {
    setSelectedRequest(null);
  }

  function openCancelDialog(request: AdminRequestDetails) {
    setCancelTarget(request);
    setCancelReason("");
    setCancelError("");
  }

  function closeCancelDialog() {
    if (cancelLoading) return;

    setCancelTarget(null);
    setCancelReason("");
    setCancelError("");
  }

  async function submitCancellation() {
    if (!cancelTarget) return;

    const reason = cancelReason.trim();

    if (!reason) {
      setCancelError("وارد کردن دلیل لغو الزامی است.");
      return;
    }

    if (reason.length > 250) {
      setCancelError("دلیل لغو نباید بیشتر از ۲۵۰ کاراکتر باشد.");
      return;
    }

    setCancelLoading(true);
    setCancelError("");

    try {
      const result = await cancelAdminRequest(cancelTarget.id, reason);

      setCancelTarget(null);
      setCancelReason("");

    // به‌روزرسانی فهرست درخواست‌ها
      await loadRequests();

    // دریافت مجدد جزئیات درخواست لغوشده
      try {
        const updatedRequest = await getAdminRequestDetails(result.id);
        setSelectedRequest(updatedRequest);
      } catch {
      // لغو موفق بوده؛ فقط دریافت جزئیات مجدداً انجام نشده است.
        setSelectedRequest((previous) => {
         if (!previous || previous.id !== result.id) return previous;

          return {
            ...previous,
            status: "cancelled",
            listing_status: result.listing_status,
            admin_cancelled_by_id: result.admin_cancelled_by_id,
            admin_cancellation_reason: result.admin_cancellation_reason,
            admin_cancelled_at: result.admin_cancelled_at,
            admin_cancelled_by: {
              id: result.admin_cancelled_by_id,
              full_name: result.admin_cancelled_by,
            },
          };
        });

        setError("درخواست لغو شد، اما دریافت مجدد جزئیات با مشکل مواجه شد.");
      }
    } catch (err) {
      setCancelError(
        err instanceof Error
          ? err.message
          : "لغو درخواست انجام نشد."
      );
    } finally {
      setCancelLoading(false);
    }
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <main className="min-h-screen bg-[#faf8f4] text-[#2c1810]">
      <header className="border-b border-[#eadfce] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DAAA63]">
              ب
            </span>
            <span>بوکوراژ</span>
          </Link>

          <Link
            href="/admin/users"
            className="rounded-xl border border-[#eadfce] px-4 py-2 text-sm transition hover:bg-[#faf8f4]"
          >
            مدیریت کاربران
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl p-5 md:p-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold md:text-3xl">
            مدیریت درخواست‌ها
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            مشاهده و بررسی درخواست‌های ثبت‌شده برای آگهی‌های کتاب
          </p>
        </div>

        <div className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-5">
          <p className="text-sm text-gray-500">تعداد کل درخواست‌ها</p>
          <p className="mt-2 text-3xl font-bold">{total}</p>
        </div>

        <div className="mb-5 space-y-5 rounded-2xl border border-[#eadfce] bg-white p-5">
          <div>
            <label
              htmlFor="request-search"
              className="mb-2 block text-sm font-medium"
            >
              جست‌وجو
            </label>
            <input
              id="request-search"
              value={search}
              onChange={(event) => {
                setLoading(true);
                setSearch(event.target.value);
                setPage(0);
              }}
              placeholder="عنوان کتاب یا نام درخواست‌دهنده و مالک..."
              className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-[#DAAA63]"
            />
          </div>

          <div>
            <p className="mb-3 text-sm font-medium">فیلتر وضعیت</p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", "همه"],
                  ["pending", "در انتظار بررسی"],
                  ["approved", "تأییدشده"],
                  ["rejected", "ردشده"],
                  ["cancelled", "لغوشده"],
                  ["completed", "تکمیل‌شده"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => {
                    setLoading(true);
                    setStatus(value);
                    setPage(0);
                  }}
                  className={`rounded-lg px-4 py-2 text-sm ${
                    status === value
                      ? "bg-[#DAAA63] font-bold text-[#2c1810]"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-3 text-sm font-medium">نوع آگهی</p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", "همه انواع"],
                  ["exchange", "تبادل"],
                  ["donation", "اهدا"],
                  ["loan", "امانت"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => {
                    setLoading(true);
                    setListingType(value);
                    setPage(0);
                  }}
                  className={`rounded-lg px-4 py-2 text-sm ${
                    listingType === value
                      ? "bg-[#DAAA63] font-bold text-[#2c1810]"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-[#eadfce] bg-white">
          {loading ? (
            <p className="p-8 text-center text-gray-500">
              در حال دریافت درخواست‌ها...
            </p>
          ) : requests.length === 0 ? (
            <p className="p-8 text-center text-gray-500">
              درخواستی پیدا نشد.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-right text-sm">
                <thead className="bg-[#f5efe5]">
                  <tr>
                    <th className="p-4">شناسه</th>
                    <th className="p-4">کتاب</th>
                    <th className="p-4">درخواست‌دهنده</th>
                    <th className="p-4">مالک آگهی</th>
                    <th className="p-4">نوع آگهی</th>
                    <th className="p-4">وضعیت درخواست</th>
                    <th className="p-4">تاریخ ثبت</th>
                    <th className="p-4">جزئیات</th>
                  </tr>
                </thead>

                <tbody>
                  {requests.map((request) => (
                    <tr
                      key={request.id}
                      className="border-t border-gray-100"
                    >
                      <td className="p-4">#{request.id}</td>

                      <td className="p-4 font-medium">
                        {request.book.title}
                      </td>

                      <td className="p-4">
                        <Link
                          href={`/admin/users/${request.requester.id}`}
                          className="text-[#8b5e25] hover:underline"
                        >
                          {request.requester.full_name}
                        </Link>
                      </td>

                      <td className="p-4">
                        <Link
                          href={`/admin/users/${request.owner.id}`}
                          className="text-[#8b5e25] hover:underline"
                        >
                          {request.owner.full_name}
                        </Link>
                      </td>

                      <td className="p-4">
                        {typeLabels[request.listing_type]}
                      </td>

                      <td className="p-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs ${
                            statusStyles[request.status]
                          }`}
                        >
                          {statusLabels[request.status]}
                        </span>
                      </td>

                      <td className="whitespace-nowrap p-4">
                        {formatDate(request.created_at)}
                      </td>

                      <td className="p-4">
                        <button
                          onClick={() => void openDetails(request)}
                          className="rounded-lg border border-[#eadfce] px-3 py-2 text-xs hover:bg-[#faf8f4]"
                        >
                          مشاهده
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-sm text-gray-500">
            صفحه {totalPages === 0 ? 0 : page + 1} از {totalPages}
          </p>

          <div className="flex gap-2">
            <button
              disabled={page === 0 || loading}
              onClick={() => {
                setLoading(true);
                setPage((current) => current - 1);
              }}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm disabled:opacity-40"
            >
              قبلی
            </button>

            <button
              disabled={page + 1 >= totalPages || loading}
              onClick={() => {
                setLoading(true);
                setPage((current) => current + 1);
              }}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm disabled:opacity-40"
            >
              بعدی
            </button>
          </div>
        </div>

        {detailsLoading && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="rounded-2xl bg-white p-8 text-sm text-gray-600">
              در حال دریافت جزئیات درخواست...
            </div>
          </div>
        )}

        {selectedRequest && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
            onClick={closeDetails}
          >
            <div
              className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 p-5">
                <h2 className="text-lg font-bold">
                  جزئیات درخواست #{selectedRequest.id}
                </h2>

                <button
                  onClick={closeDetails}
                  className="rounded-lg px-3 py-1 text-gray-500 hover:bg-gray-100"
                >
                  بستن
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6 text-sm">
                <section>
                  <h3 className="mb-3 font-bold">اطلاعات کتاب</h3>
                  <p className="font-medium">{selectedRequest.book.title}</p>
                  <p className="mt-1 text-gray-500">
                    نویسنده: {selectedRequest.book.author || "ثبت نشده"}
                  </p>
                </section>

                <section className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="mb-1 text-gray-500">درخواست‌دهنده</p>
                    <Link
                      href={`/admin/users/${selectedRequest.requester.id}`}
                      className="text-[#8b5e25] hover:underline"
                    >
                      {selectedRequest.requester.full_name}
                    </Link>
                  </div>

                  <div>
                    <p className="mb-1 text-gray-500">مالک آگهی</p>
                    <Link
                      href={`/admin/users/${selectedRequest.owner.id}`}
                      className="text-[#8b5e25] hover:underline"
                    >
                      {selectedRequest.owner.full_name}
                    </Link>
                  </div>
                </section>

                <section className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="mb-1 text-gray-500">نوع آگهی</p>
                    <p>{typeLabels[selectedRequest.listing_type]}</p>
                  </div>

                  <div>
                    <p className="mb-1 text-gray-500">وضعیت آگهی</p>
                    <p>
                      {listingStatusLabels[selectedRequest.listing_status] ??
                        selectedRequest.listing_status}
                    </p>
                  </div>

                  <div>
                    <p className="mb-1 text-gray-500">وضعیت درخواست</p>
                    <span
                      className={`rounded-full px-3 py-1 text-xs ${
                        statusStyles[selectedRequest.status]
                      }`}
                    >
                      {statusLabels[selectedRequest.status]}
                    </span>
                  </div>

                  <div>
                    <p className="mb-1 text-gray-500">وضعیت کتاب</p>
                    <p>
                      {selectedRequest.condition
                        ? conditionLabels[selectedRequest.condition] ??
                          selectedRequest.condition
                        : "ثبت نشده"}
                    </p>
                  </div>
                </section>

                <section>
                  <p className="mb-2 text-gray-500">پیام درخواست‌دهنده</p>
                  <div className="whitespace-pre-wrap break-words rounded-xl bg-[#faf8f4] p-4 leading-7">
                    {selectedRequest.message || "پیامی ثبت نشده است."}
                  </div>
                </section>

                <section>
                  <p className="mb-2 text-gray-500">تأیید پایان درخواست</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#faf8f4] p-3">
                      <p className="text-gray-500">تأیید مالک</p>
                      <p className="mt-1 font-medium">
                        {selectedRequest.owner_confirmed_completion
                          ? "تأیید کرده"
                          : "تأیید نکرده"}
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#faf8f4] p-3">
                      <p className="text-gray-500">تأیید درخواست‌دهنده</p>
                      <p className="mt-1 font-medium">
                        {selectedRequest.requester_confirmed_completion
                          ? "تأیید کرده"
                          : "تأیید نکرده"}
                      </p>
                    </div>
                  </div>
                </section>

                <section>
                  <p className="mb-1 text-gray-500">تاریخ ثبت درخواست</p>
                  <p>{formatDate(selectedRequest.created_at)}</p>
                </section>

                {selectedRequest.status === "cancelled" && (
                  <section className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4">
                    <h3 className="font-bold text-red-800">
                      سابقه لغو درخواست
                    </h3>

                    <div>
                      <p className="mb-1 text-red-700/70">
                        مدیر لغوکننده
                      </p>
                      {selectedRequest.admin_cancelled_by ? (
                        <Link
                          href={`/admin/users/${selectedRequest.admin_cancelled_by.id}`}
                          className="font-medium text-red-800 hover:underline"
                        >
                          {selectedRequest.admin_cancelled_by.full_name}
                        </Link>
                      ) : (
                        <p className="text-red-800">
                          {selectedRequest.admin_cancelled_by_id
                            ? `مدیر شماره ${selectedRequest.admin_cancelled_by_id}`
                            : "اطلاعات مدیر ثبت نشده است."}
                        </p>
                      )}
                    </div>

                    <div>
                      <p className="mb-1 text-red-700/70">دلیل لغو</p>
                      <p className="whitespace-pre-wrap break-words leading-7 text-red-900">
                        {selectedRequest.admin_cancellation_reason ||
                          "دلیلی ثبت نشده است."}
                      </p>
                    </div>

                    <div>
                      <p className="mb-1 text-red-700/70">زمان لغو</p>
                      <p className="text-red-900">
                        {formatDate(selectedRequest.admin_cancelled_at)}
                      </p>
                    </div>
                  </section>
                )}

                {(selectedRequest.status === "pending" ||
                  selectedRequest.status === "approved") && (
                  <section className="border-t border-gray-100 pt-5">
                    <p className="mb-3 text-gray-600">
                      در صورت وجود تخلف یا مشکل، می‌توانی درخواست را با ثبت دلیل لغو کنی.
                    </p>

                    <button
                      onClick={() => openCancelDialog(selectedRequest)}
                      className="w-full rounded-xl bg-red-600 px-4 py-3 font-medium text-white transition hover:bg-red-700"
                    >
                      لغو درخواست
                    </button>
                  </section>
                )}
              </div>
            </div>
          </div>
        )}

        {cancelTarget && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
            onClick={closeCancelDialog}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
              onClick={(event) => event.stopPropagation()}
            >
              <h2 className="text-lg font-bold">
                لغو درخواست #{cancelTarget.id}
              </h2>

              <p className="mt-3 text-sm leading-7 text-gray-600">
                دلیل لغو را وارد کن. این دلیل برای ثبت سابقه مدیریتی ذخیره می‌شود.
              </p>

              <label
                htmlFor="cancel-reason"
                className="mb-2 mt-5 block text-sm font-medium"
              >
                دلیل لغو
              </label>

              <textarea
                id="cancel-reason"
                value={cancelReason}
                onChange={(event) => {
                  setCancelReason(event.target.value);
                  setCancelError("");
                }}
                maxLength={250}
                rows={4}
                placeholder="دلیل لغو درخواست را بنویس..."
                className="w-full resize-none rounded-xl border border-gray-200 p-3 text-sm outline-none focus:border-[#DAAA63]"
              />

              <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                <span>وارد کردن دلیل الزامی است.</span>
                <span>{cancelReason.length}/250</span>
              </div>

              {cancelError && (
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {cancelError}
                </div>
              )}

              <div className="mt-6 flex gap-3">
                <button
                  onClick={closeCancelDialog}
                  disabled={cancelLoading}
                  className="flex-1 rounded-xl border border-gray-200 px-4 py-3 text-sm disabled:opacity-50"
                >
                  انصراف
                </button>

                <button
                  onClick={() => void submitCancellation()}
                  disabled={cancelLoading || !cancelReason.trim()}
                  className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cancelLoading ? "در حال لغو..." : "تأیید لغو"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
