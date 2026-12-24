
"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AdminReport,
  AdminReportContextMessage,
  AdminReportStatus,
  getAdminReports,
  getAdminReportContext,
  getAdminReportAttachment,
  updateAdminReportStatus,
} from "@/lib/admin";

const PAGE_SIZE = 20;

type FilterType = "all" | AdminReportStatus;

const statusLabels: Record<AdminReportStatus, string> = {
  pending: "در انتظار بررسی",
  reviewed: "بررسی‌شده",
  dismissed: "ردشده",
};

const statusStyles: Record<AdminReportStatus, string> = {
  pending: "bg-amber-100 text-amber-700",
  reviewed: "bg-green-100 text-green-700",
  dismissed: "bg-gray-100 text-gray-600",
};

const reasonLabels: Record<string, string> = {
  spam: "هرزنامه",
  harassment: "آزار و توهین",
  inappropriate: "محتوای نامناسب",
  scam: "کلاهبرداری",
  other: "سایر موارد",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function getMessageTypeLabel(
  type: AdminReportContextMessage["message_type"]
) {
  switch (type) {
    case "image":
      return "پیام تصویری";
    case "voice":
      return "پیام صوتی";
    default:
      return "پیام متنی";
  }
}

export default function AdminReportsPage() {
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<FilterType>("all");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [selectedReport, setSelectedReport] =
    useState<AdminReport | null>(null);

  const [contextMessages, setContextMessages] = useState<
    AdminReportContextMessage[]
  >([]);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState("");

  const [attachmentUrls, setAttachmentUrls] = useState<
    Record<number, string>
  >({});
  const [attachmentErrors, setAttachmentErrors] = useState<
    Record<number, string>
  >({});

  const loadReports = useCallback(async () => {
    try {
      const result = await getAdminReports({
        status: filter === "all" ? undefined : filter,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });

      setReports(result.items);
      setTotal(result.total);
      setError("");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "خطا در دریافت گزارش‌ها";

      setError(
        message.includes("403")
          ? "شما دسترسی مدیر سیستم را ندارید."
          : message
      );
    } finally {
      setLoading(false);
    }
  }, [filter, page]);

  useEffect(() => {
    let cancelled = false;

    async function fetchReports() {
      try {
        const result = await getAdminReports({
          status: filter === "all" ? undefined : filter,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        });

        if (cancelled) return;

        setReports(result.items);
        setTotal(result.total);
        setError("");
      } catch (err) {
        if (cancelled) return;

        const message =
          err instanceof Error
            ? err.message
            : "خطا در دریافت گزارش‌ها";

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

    void fetchReports();

    return () => {
      cancelled = true;
    };
  }, [filter, page]);

  // دریافت پیام‌های اطراف پیام گزارش‌شده
  const selectedReportId = selectedReport?.id;

  useEffect(() => {
    if (selectedReportId === undefined) {
      return;
    }

    let cancelled = false;

    const loadContext = async () => {
      setContextLoading(true);
      setContextError("");

      try {
        const result = await getAdminReportContext(selectedReportId);

        if (cancelled) return;

        setContextMessages(result.messages);
      } catch (err) {
        if (cancelled) return;

        setContextError(
          err instanceof Error
            ? err.message
            : "دریافت سابقه گفتگو انجام نشد."
        );

        console.error("Failed to load report context:", err);
      } finally {
        if (!cancelled) {
          setContextLoading(false);
        }
      }
    };

    void loadContext();

    return () => {
      cancelled = true;
    };
  }, [selectedReportId]);

  // دریافت فایل‌های صوتی و تصویری با توکن احراز هویت مدیر
  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];

    const attachments = contextMessages
      .filter((message) => !message.deleted_at)
      .flatMap((message) => message.attachments ?? []);

    if (attachments.length === 0) {
      return;
    }

    async function loadAttachments() {
      await Promise.all(
        attachments.map(async (attachment) => {
          try {
            const blob = await getAdminReportAttachment(attachment.id);
            const url = URL.createObjectURL(blob);

            if (cancelled) {
              URL.revokeObjectURL(url);
              return;
            }

            createdUrls.push(url);

            setAttachmentUrls((current) => ({
              ...current,
              [attachment.id]: url,
            }));
          } catch {
            if (!cancelled) {
              setAttachmentErrors((current) => ({
                ...current,
                [attachment.id]: "دریافت فایل انجام نشد.",
              }));
            }
          }
        })
      );
    }

    void loadAttachments();

    return () => {
      cancelled = true;

      createdUrls.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [contextMessages]);

  function openReport(report: AdminReport) {
    setContextMessages([]);
    setContextError("");
    setContextLoading(true);
    setAttachmentUrls({});
    setAttachmentErrors({});
    setSelectedReport(report);
  }

  function closeReport() {
    setSelectedReport(null);
    setContextMessages([]);
    setContextError("");
    setContextLoading(false);
    setAttachmentUrls({});
    setAttachmentErrors({});
  }

  async function handleStatusChange(
    report: AdminReport,
    nextStatus: AdminReportStatus
  ) {
    const confirmed = window.confirm(
      `وضعیت گزارش شماره ${report.id} به «${statusLabels[nextStatus]}» تغییر کند؟`
    );

    if (!confirmed) return;

    setUpdatingId(report.id);
    setError("");

    try {
      await updateAdminReportStatus(report.id, nextStatus);

      if (selectedReport?.id === report.id) {
        setSelectedReport({
          ...selectedReport,
          status: nextStatus,
        });
      }

      await loadReports();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "تغییر وضعیت گزارش انجام نشد."
      );
    } finally {
      setUpdatingId(null);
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
            مدیریت گزارش‌های پیام
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            بررسی گزارش‌های ثبت‌شده توسط کاربران درباره پیام‌های گفتگو
          </p>
        </div>

        <div className="mb-6 rounded-2xl border border-[#eadfce] bg-white p-5">
          <p className="text-sm text-gray-500">تعداد کل گزارش‌ها</p>
          <p className="mt-2 text-3xl font-bold">{total}</p>
        </div>

        <div className="mb-5 rounded-2xl border border-[#eadfce] bg-white p-5">
          <p className="mb-3 text-sm font-medium">
            فیلتر وضعیت گزارش‌ها
          </p>

          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", "همه گزارش‌ها"],
                ["pending", "در انتظار بررسی"],
                ["reviewed", "بررسی‌شده"],
                ["dismissed", "ردشده"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => {
                  setLoading(true);
                  setFilter(value);
                  setPage(0);
                  closeReport();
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

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-[#eadfce] bg-white">
          {loading ? (
            <p className="p-8 text-center text-gray-500">
              در حال دریافت گزارش‌ها...
            </p>
          ) : reports.length === 0 ? (
            <p className="p-8 text-center text-gray-500">
              گزارشی پیدا نشد.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-right text-sm">
                <thead className="bg-[#f5efe5]">
                  <tr>
                    <th className="p-4">شناسه</th>
                    <th className="p-4">فرستنده پیام</th>
                    <th className="p-4">گزارش‌دهنده</th>
                    <th className="p-4">دلیل گزارش</th>
                    <th className="p-4">تاریخ ثبت</th>
                    <th className="p-4">وضعیت</th>
                    <th className="p-4">جزئیات</th>
                    <th className="p-4">عملیات</th>
                  </tr>
                </thead>

                <tbody>
                  {reports.map((report) => (
                    <tr
                      key={report.id}
                      className="border-t border-gray-100"
                    >
                      <td className="p-4">#{report.id}</td>

                      <td className="p-4">
                        <Link
                          href={`/admin/users/${report.sender.id}`}
                          className="text-[#8b5e25] hover:underline"
                        >
                          {report.sender.full_name}
                        </Link>
                      </td>

                      <td className="p-4">
                        <Link
                          href={`/admin/users/${report.reporter.id}`}
                          className="text-[#8b5e25] hover:underline"
                        >
                          {report.reporter.full_name}
                        </Link>
                      </td>

                      <td className="p-4">
                        {reasonLabels[report.reason] || report.reason}
                      </td>

                      <td className="p-4 whitespace-nowrap">
                        {formatDate(report.created_at)}
                      </td>

                      <td className="p-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs ${
                            statusStyles[report.status]
                          }`}
                        >
                          {statusLabels[report.status]}
                        </span>
                      </td>

                      <td className="p-4">
                        <button
                          onClick={() => openReport(report)}
                          className="rounded-lg border border-[#eadfce] px-3 py-2 text-xs hover:bg-[#faf8f4]"
                        >
                          مشاهده
                        </button>
                      </td>

                      <td className="p-4">
                        <select
                          value={report.status}
                          disabled={updatingId === report.id}
                          onChange={(event) =>
                            handleStatusChange(
                              report,
                              event.target.value as AdminReportStatus
                            )
                          }
                          className="rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs disabled:opacity-40"
                        >
                          <option value="pending">در انتظار بررسی</option>
                          <option value="reviewed">بررسی‌شده</option>
                          <option value="dismissed">ردشده</option>
                        </select>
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

        {selectedReport && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={closeReport}
          >
            <div
              className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 p-5">
                <h2 className="text-lg font-bold">
                  جزئیات گزارش #{selectedReport.id}
                </h2>

                <button
                  onClick={closeReport}
                  className="rounded-lg px-3 py-1 text-gray-500 hover:bg-gray-100"
                >
                  بستن
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-6 text-sm">
                <div className="space-y-5">
                  <div>
                    <p className="mb-2 font-medium text-gray-500">
                      متن پیام گزارش‌شده
                    </p>
                    <div className="max-w-full whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-xl bg-[#faf8f4] p-4 leading-7">
                      {selectedReport.message_deleted_at
                        ? "این پیام حذف شده است."
                        : selectedReport.message_content ||
                          "متن قابل نمایش نیست."}
                    </div>
                  </div>

                  <div>
                    <p className="mb-1 text-gray-500">نوع پیام</p>
                    <p>
                      {selectedReport.message_type === "text"
                        ? "متنی"
                        : selectedReport.message_type === "image"
                          ? "تصویر"
                          : "صوتی"}
                    </p>
                  </div>

                  <div>
                    <p className="mb-1 text-gray-500">دلیل گزارش</p>
                    <p>
                      {reasonLabels[selectedReport.reason] ||
                        selectedReport.reason}
                    </p>
                  </div>

                  <div>
                    <p className="mb-1 text-gray-500">
                      توضیحات گزارش‌دهنده
                    </p>
                    <div className="max-w-full whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-xl bg-[#faf8f4] p-4 leading-7">
                      {selectedReport.description ||
                        "توضیحی ثبت نشده است."}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="mb-1 text-gray-500">شناسه گفتگو</p>
                      <p>{selectedReport.conversation_id}</p>
                    </div>

                    <div>
                      <p className="mb-1 text-gray-500">شناسه پیام</p>
                      <p>{selectedReport.message_id}</p>
                    </div>
                  </div>

                  <div>
                    <p className="mb-1 text-gray-500">تاریخ ارسال پیام</p>
                    <p>{formatDate(selectedReport.message_created_at)}</p>
                  </div>

                  <div>
                    <p className="mb-1 text-gray-500">وضعیت فعلی</p>
                    <span
                      className={`rounded-full px-3 py-1 text-xs ${
                        statusStyles[selectedReport.status]
                      }`}
                    >
                      {statusLabels[selectedReport.status]}
                    </span>
                  </div>

                  <div className="border-t border-gray-100 pt-5">
                    <h3 className="mb-1 text-base font-bold">
                      سابقه گفتگو
                    </h3>
                    <p className="mb-4 text-xs text-gray-500">
                      پیام‌های اطراف پیام گزارش‌شده برای بررسی بهتر مدیر
                    </p>

                    {contextLoading ? (
                      <p className="rounded-xl bg-gray-50 p-5 text-center text-gray-500">
                        در حال دریافت پیام‌های گفتگو...
                      </p>
                    ) : contextError ? (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                        {contextError}
                      </div>
                    ) : contextMessages.length === 0 ? (
                      <p className="rounded-xl bg-gray-50 p-5 text-center text-gray-500">
                        پیام دیگری برای نمایش وجود ندارد.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {contextMessages.map((message) => (
                          <div
                            key={message.id}
                            className={`max-w-full rounded-xl border p-4 ${
                              message.is_reported
                                ? "border-[#DAAA63] bg-[#fff5e5] ring-1 ring-[#DAAA63]"
                                : "border-gray-100 bg-gray-50"
                            }`}
                          >
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold">
                                {message.sender.full_name}
                              </span>

                              <span className="text-xs text-gray-500">
                                {formatDate(message.created_at)}
                              </span>
                            </div>

                            {message.is_reported && (
                              <span className="mb-3 inline-block rounded-full bg-[#DAAA63] px-3 py-1 text-xs font-bold text-[#2c1810]">
                                پیام گزارش‌شده
                              </span>
                            )}

                            <p className="mb-2 text-xs text-gray-500">
                              {getMessageTypeLabel(message.message_type)}
                            </p>

                            <div className="whitespace-pre-wrap break-words leading-7 [overflow-wrap:anywhere]">
                              {message.deleted_at
                                ? "این پیام حذف شده است."
                                : message.content ||
                                  (message.message_type === "image"
                                    ? "محتوای تصویری"
                                    : message.message_type === "voice"
                                      ? "محتوای صوتی"
                                      : "متن قابل نمایش نیست.")}
                            </div>

                            {!message.deleted_at &&
                              message.attachments?.map((attachment) => (
                                <div
                                  key={attachment.id}
                                  className="mt-3 rounded-xl border border-gray-200 bg-white p-3"
                                >
                                  <p className="mb-2 break-all text-xs text-gray-500">
                                    {attachment.original_filename}
                                  </p>

                                  {attachmentErrors[attachment.id] ? (
                                    <p className="text-xs text-red-600">
                                      {attachmentErrors[attachment.id]}
                                    </p>
                                  ) : !attachmentUrls[attachment.id] ? (
                                    <p className="text-xs text-gray-500">
                                      در حال بارگذاری فایل...
                                    </p>
                                  ) : attachment.file_type === "image" ? (
                                    <a
                                      href={attachmentUrls[attachment.id]}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="block"
                                    >
                                      <Image
                                        src={attachmentUrls[attachment.id]}
                                        alt={attachment.original_filename}
                                        width={640}
                                        height={480}
                                        unoptimized
                                        className="h-auto max-h-72 max-w-full rounded-lg object-contain"
                                      />
                                    </a>
                                  ) : (
                                    <audio
                                      controls
                                      preload="metadata"
                                      src={attachmentUrls[attachment.id]}
                                      className="w-full"
                                    >
                                      مرورگر شما از پخش صوت پشتیبانی نمی‌کند.
                                    </audio>
                                  )}

                                  {attachment.file_type === "voice" &&
                                    attachment.duration_seconds !== null && (
                                      <p className="mt-2 text-xs text-gray-500">
                                        مدت‌زمان: {attachment.duration_seconds} ثانیه
                                      </p>
                                    )}
                                </div>
                              ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-gray-100 bg-white p-4">
                <button
                  disabled={
                    updatingId === selectedReport.id ||
                    selectedReport.status === "reviewed"
                  }
                  onClick={() =>
                    handleStatusChange(selectedReport, "reviewed")
                  }
                  className="rounded-xl bg-green-700 px-4 py-2 text-sm text-white disabled:opacity-40"
                >
                  بررسی‌شده
                </button>

                <button
                  disabled={
                    updatingId === selectedReport.id ||
                    selectedReport.status === "dismissed"
                  }
                  onClick={() =>
                    handleStatusChange(selectedReport, "dismissed")
                  }
                  className="rounded-xl bg-gray-600 px-4 py-2 text-sm text-white disabled:opacity-40"
                >
                  رد گزارش
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
