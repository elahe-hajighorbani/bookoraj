
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createListingSlotPayment,
  getListingSlots,
  simulatePaymentSuccess,
  simulatePaymentFailure,
  type ListingSlots,
  type PaymentTransaction,
} from "@/lib/payments";

export default function ListingSlotPaymentPage() {
  const router = useRouter();

  const [slots, setSlots] = useState<ListingSlots | null>(null);
  const [payment, setPayment] = useState<PaymentTransaction | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      try {
        const result = await getListingSlots();

        if (mounted) {
          setSlots(result);

          if (result.pending_payment) {
            setPayment(result.pending_payment);
          }

          if (result.remaining_purchases > 0) {
            setQuantity(1);
          }
        }
      } catch (err) {
        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : "دریافت اطلاعات ظرفیت ناموفق بود."
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    initialize();

    return () => {
      mounted = false;
    };
  }, []);

  const totalPrice = slots
    ? quantity * slots.slot_price
    : 0;

  async function loadSlots() {
    const result = await getListingSlots();
    setSlots(result);
    return result;
  }

  async function startPayment() {
    if (processing || !slots) return;

    if (
      quantity < 1 ||
      quantity > slots.remaining_purchases
    ) {
      setError("تعداد ظرفیت انتخاب‌شده معتبر نیست.");
      return;
    }

    setError("");
    setSuccess("");
    setProcessing(true);

    try {
      const key =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;

      const result = await createListingSlotPayment(
        quantity,
        key
      );

      setPayment(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "ایجاد تراکنش ناموفق بود."
      );

      await loadSlots().catch(() => undefined);
    } finally {
      setProcessing(false);
    }
  }

  async function handleSuccess() {
    if (!payment || processing) return;

    setError("");
    setSuccess("");
    setProcessing(true);

    try {
      const result = await simulatePaymentSuccess(payment.id);

      if (result.payment.status !== "succeeded") {
        setError("پرداخت هنوز تأیید نشده است.");
        return;
      }

      const updatedSlots = await loadSlots();

      if (
        updatedSlots.total_purchased_slots <
        (slots?.total_purchased_slots ?? 0) + payment.quantity
      ) {
        setError(
          "پرداخت تأیید شد، اما تعداد ظرفیت‌های ثبت‌شده با خرید مطابقت ندارد."
        );
        return;
      }

      setSuccess(
        `پرداخت موفق بود؛ ${payment.quantity.toLocaleString("fa-IR")} ظرفیت جدید به حساب شما اضافه شد.`
      );

      router.replace("/books/new?payment=success");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "تأیید پرداخت ناموفق بود."
      );
    } finally {
      setProcessing(false);
    }
  }

  async function handleFailure() {
    if (!payment || processing) return;

    setError("");
    setSuccess("");
    setProcessing(true);

    try {
      await simulatePaymentFailure(payment.id);

      setPayment(null);
      setError("پرداخت آزمایشی ناموفق بود. می‌توانید دوباره تلاش کنید.");

      const updatedSlots = await loadSlots();

      if (updatedSlots.remaining_purchases > 0) {
        setQuantity(1);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "ثبت نتیجه پرداخت ناموفق بود."
      );
    } finally {
      setProcessing(false);
    }
  }

  if (loading) {
    return (
      <main
        className="flex min-h-screen items-center justify-center"
        dir="rtl"
      >
        در حال دریافت اطلاعات...
      </main>
    );
  }

  if (!slots) {
    return (
      <main
        className="flex min-h-screen items-center justify-center bg-gray-50 p-6"
        dir="rtl"
      >
        <div className="w-full max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-gray-800">
            دریافت اطلاعات ناموفق بود
          </h1>

          <p className="mt-3 text-sm text-red-600">
            {error || "امکان دریافت اطلاعات ظرفیت وجود ندارد."}
          </p>

          <button
            onClick={() => router.push("/books/new")}
            className="mt-6 rounded-xl bg-blue-600 px-6 py-3 text-white"
          >
            بازگشت به ثبت آگهی
          </button>
        </div>
      </main>
    );
  }

  if (!slots.sandbox_enabled) {
    return (
      <main
        className="flex min-h-screen items-center justify-center p-6"
        dir="rtl"
      >
        <div className="w-full max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold">
            پرداخت آزمایشی غیرفعال است
          </h1>

          <p className="mt-3 text-sm text-gray-600">
            امکان استفاده از پرداخت آزمایشی در این محیط وجود ندارد.
          </p>

          <button
            onClick={() => router.push("/books/new")}
            className="mt-6 rounded-xl bg-blue-600 px-6 py-3 text-white"
          >
            بازگشت
          </button>
        </div>
      </main>
    );
  }

  return (
    <main
      className="flex min-h-screen items-center justify-center bg-gray-50 p-4"
      dir="rtl"
    >
      <div className="w-full max-w-md rounded-2xl border bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-gray-900">
          افزایش ظرفیت ثبت آگهی
        </h1>

        <p className="mt-3 text-sm leading-7 text-gray-600">
          می‌توانید چند ظرفیت را هم‌زمان خریداری کنید.
          هر ظرفیت امکان ثبت یک آگهی فعال اضافه را فراهم می‌کند.
        </p>

        <div className="mt-6 rounded-xl bg-gray-50 p-4">
          <div className="flex justify-between">
            <span className="text-gray-600">
              محدودیت آگهی رایگان
            </span>
            <strong>
              {slots.free_limit.toLocaleString("fa-IR")}
            </strong>
          </div>

          <div className="mt-3 flex justify-between">
            <span className="text-gray-600">
              قیمت هر ظرفیت
            </span>
            <strong>
              {slots.slot_price.toLocaleString("fa-IR")} تومان
            </strong>
          </div>

          <div className="mt-3 flex justify-between text-sm">
            <span className="text-gray-600">آگهی‌های فعال</span>
            <span>
              {slots.active_listings.toLocaleString("fa-IR")}
            </span>
          </div>

          <div className="mt-2 flex justify-between text-sm">
            <span className="text-gray-600">
              ظرفیت‌های آزاد خریداری‌شده
            </span>
            <span>
              {slots.available_paid_slots.toLocaleString("fa-IR")}
            </span>
          </div>

          <div className="mt-2 flex justify-between text-sm">
            <span className="text-gray-600">
              ظرفیت‌های استفاده‌شده
            </span>
            <span>
              {slots.used_paid_slots.toLocaleString("fa-IR")}
            </span>
          </div>

          <div className="mt-2 flex justify-between text-sm">
            <span className="text-gray-600">
              حداکثر ظرفیت پولی
            </span>
            <span>
              {slots.max_paid_slots.toLocaleString("fa-IR")}
            </span>
          </div>

          <div className="mt-2 flex justify-between text-sm">
            <span className="text-gray-600">
              ظرفیت قابل خرید باقی‌مانده
            </span>
            <span>
              {slots.remaining_purchases.toLocaleString("fa-IR")}
            </span>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mt-4 rounded-xl bg-green-50 p-3 text-sm leading-6 text-green-700">
            {success}
          </div>
        )}

        {!payment ? (
          <>
            <div className="mt-6">
              <label
                htmlFor="quantity"
                className="mb-2 block text-sm font-semibold text-gray-700"
              >
                تعداد ظرفیت موردنظر
              </label>

              <input
                id="quantity"
                type="number"
                min={1}
                max={Math.max(1, slots.remaining_purchases)}
                value={quantity}
                onChange={(event) => {
                  const value = Number(event.target.value);

                  if (!Number.isFinite(value)) return;

                  setQuantity(
                    Math.min(
                      Math.max(1, Math.floor(value)),
                      Math.max(1, slots.remaining_purchases)
                    )
                  );
                }}
                disabled={
                  processing ||
                  !slots.can_create_paid ||
                  slots.remaining_purchases <= 0
                }
                className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
              />

              <p className="mt-2 text-xs text-gray-500">
                حداکثر می‌توانید {slots.remaining_purchases.toLocaleString("fa-IR")} ظرفیت دیگر خریداری کنید.
              </p>
            </div>

            <div className="mt-4 flex justify-between rounded-xl bg-blue-50 p-4">
              <span className="font-semibold text-blue-900">
                مبلغ کل
              </span>

              <strong className="text-blue-900">
                {totalPrice.toLocaleString("fa-IR")} تومان
              </strong>
            </div>

            <button
              onClick={startPayment}
              disabled={
                processing ||
                !slots.can_create_paid ||
                slots.remaining_purchases <= 0
              }
              className="mt-6 w-full rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {processing
                ? "در حال ایجاد تراکنش..."
                : "شروع پرداخت آزمایشی"}
            </button>

            {!slots.can_create_paid && (
              <p className="mt-3 text-center text-xs text-gray-500">
                {slots.remaining_purchases <= 0
                  ? "ظرفیت قابل خرید باقی نمانده است."
                  : slots.active_listings < slots.free_limit
                    ? "ابتدا از ظرفیت رایگان آگهی خود استفاده کنید."
                    : "امکان خرید ظرفیت در حال حاضر وجود ندارد."}
              </p>
            )}
          </>
        ) : (
          <div className="mt-6">
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
              <p className="font-semibold text-blue-900">
                تراکنش آزمایشی ایجاد شد
              </p>

              <p className="mt-2 text-sm text-gray-600">
                شماره تراکنش: {payment.id}
              </p>

              <p className="mt-1 text-sm text-gray-600">
                تعداد ظرفیت: {payment.quantity.toLocaleString("fa-IR")}
              </p>

              <p className="mt-1 text-sm text-gray-600">
                مبلغ کل: {payment.amount.toLocaleString("fa-IR")} تومان
              </p>

              <p className="mt-1 text-sm text-gray-600">
                شماره پیگیری: {payment.reference}
              </p>

              <p className="mt-1 text-sm text-gray-600">
                وضعیت: {payment.status === "pending"
                  ? "در انتظار پرداخت"
                  : payment.status === "succeeded"
                    ? "موفق"
                    : "ناموفق"}
              </p>
            </div>

            <button
              onClick={handleSuccess}
              disabled={processing || payment.status !== "pending"}
              className="mt-4 w-full rounded-xl bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {processing
                ? "در حال پردازش..."
                : "شبیه‌سازی پرداخت موفق"}
            </button>

            <button
              onClick={handleFailure}
              disabled={processing || payment.status !== "pending"}
              className="mt-3 w-full rounded-xl border border-red-300 px-5 py-3 font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              شبیه‌سازی پرداخت ناموفق
            </button>
          </div>
        )}

        <button
          onClick={() => router.push("/books/new")}
          disabled={processing}
          className="mt-4 w-full rounded-xl px-5 py-3 text-gray-600 hover:bg-gray-50 disabled:opacity-50"
        >
          بازگشت به ثبت آگهی
        </button>

        <p className="mt-5 text-center text-xs text-gray-400">
          این صفحه صرفاً برای آزمایش است و هیچ پول واقعی جابه‌جا نمی‌شود.
        </p>
      </div>
    </main>
  );
}
