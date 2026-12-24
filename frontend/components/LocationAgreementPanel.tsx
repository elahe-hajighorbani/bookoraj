
"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

type Position = {
  latitude: number;
  longitude: number;
  label: string;
};

type LocationMapProps = {
  positions: Position[];
  selected: {
    latitude: number;
    longitude: number;
  } | null;
  onSelect: (point: {
    latitude: number;
    longitude: number;
  }) => void;
};

const LocationMap = dynamic<LocationMapProps>(
  () => import("@/components/LocationMap"),
  {
    ssr: false,
    loading: () => (
      <div className="p-6 text-center">
        در حال بارگذاری نقشه...
      </div>
    ),
  }
);

type Agreement = {
  id: number;
  latitude: number;
  longitude: number;
  place_name?: string | null;
  description?: string | null;
  proposer_id: number;
  owner_approved_at?: string | null;
  requester_approved_at?: string | null;
  created_at?: string;
  is_current?: boolean;
};

type Props = {
  requestId: number;
};

export default function LocationAgreementPanel({
  requestId,
}: Props) {
  const [data, setData] = useState<any>(null);

  const [selected, setSelected] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const [placeName, setPlaceName] = useState("");
  const [description, setDescription] = useState("");

  const [loading, setLoading] = useState(false);
  const [sharing, setSharing] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = useCallback(async () => {
    try {
      setError("");

      const result = await apiFetch<any>(
        `/locations/requests/${requestId}`
      );

      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "دریافت اطلاعات ناموفق بود."
      );
    }
  }, [requestId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function enableSharing() {
    setError("");
    setMessage("");

    if (!navigator.geolocation) {
      setError(
        "مرورگر شما از موقعیت مکانی پشتیبانی نمی‌کند."
      );
      return;
    }

    setSharing(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          // ثبت رضایت کاربر
          await apiFetch(
            `/locations/requests/${requestId}/consent`,
            {
              method: "POST",
            }
          );

          // ارسال مختصات کاربر
          await apiFetch(
            `/locations/requests/${requestId}/my-position`,
            {
              method: "POST",
              body: JSON.stringify({
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                accuracy_m: position.coords.accuracy,
              }),
            }
          );

          setMessage(
            "موقعیت شما با موفقیت به اشتراک گذاشته شد."
          );

          await loadData();
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : "ثبت موقعیت ناموفق بود."
          );
        } finally {
          setSharing(false);
        }
      },
      (err) => {
        setSharing(false);

        setError(
          err.code === 1
            ? "دسترسی به موقعیت مکانی داده نشد."
            : "دریافت موقعیت مکانی ناموفق بود."
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
      }
    );
  }

  async function revokeSharing() {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      await apiFetch(
        `/locations/requests/${requestId}/consent`,
        {
          method: "DELETE",
        }
      );

      setMessage("اشتراک موقعیت لغو شد.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "لغو اشتراک ناموفق بود."
      );
    } finally {
      setLoading(false);
    }
  }

  async function proposeMeetingPoint() {
    if (!selected) {
      setError(
        "ابتدا محل ملاقات را روی نقشه انتخاب کنید."
      );
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      await apiFetch(
        `/locations/requests/${requestId}/proposals`,
        {
          method: "POST",
          body: JSON.stringify({
            latitude: selected.latitude,
            longitude: selected.longitude,
            place_name: placeName || null,
            description: description || null,
          }),
        }
      );

      setMessage("محل ملاقات پیشنهاد شد.");

      setSelected(null);
      setPlaceName("");
      setDescription("");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "ثبت پیشنهاد ناموفق بود."
      );
    } finally {
      setLoading(false);
    }
  }

  async function approveAgreement(agreementId: number) {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      await apiFetch(
        `/locations/requests/${requestId}/proposals/${agreementId}/approve`,
        {
          method: "POST",
        }
      );

      setMessage("تأیید شما ثبت شد.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "تأیید ناموفق بود."
      );
    } finally {
      setLoading(false);
    }
  }

  const sharedPositions: Position[] = (
    data?.shared_positions ?? []
  ).map((item: any, index: number) => ({
    latitude: item.latitude,
    longitude: item.longitude,
    label: `موقعیت طرف ${index + 1}`,
  }));

  const current: Agreement | null =
    data?.current_agreement ?? null;

  const mapPositions: Position[] = [
    ...sharedPositions,
    ...(current
      ? [
          {
            latitude: current.latitude,
            longitude: current.longitude,
            label:
              current.place_name ||
              "محل ملاقات پیشنهادی",
          },
        ]
      : []),
  ];

  return (
    <section
      className="my-6 rounded-xl border border-gray-200 bg-white p-4 text-right shadow-sm"
      dir="rtl"
    >
      <h2 className="mb-2 text-lg font-bold">
        توافق محل ملاقات
      </h2>

      <p className="mb-4 text-sm text-gray-600">
        اشتراک موقعیت اختیاری است. فقط پس از اجازه شما،
        موقعیت مکانی دریافت و برای طرف دیگر این درخواست
        نمایش داده می‌شود.
      </p>

      {error && (
        <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {message && (
        <p className="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">
          {message}
        </p>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={enableSharing}
          disabled={sharing}
          className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {sharing
            ? "در حال دریافت موقعیت..."
            : "اشتراک موقعیت من"}
        </button>

        <button
          type="button"
          onClick={revokeSharing}
          disabled={loading}
          className="rounded-lg border border-red-300 px-4 py-2 text-red-700 disabled:opacity-50"
        >
          لغو اشتراک موقعیت
        </button>
      </div>

      <div className="mb-3">
        <p className="mb-2 text-sm font-medium">
          برای پیشنهاد محل ملاقات، روی نقشه کلیک کنید:
        </p>

        <LocationMap
          positions={mapPositions}
          selected={selected}
          onSelect={setSelected}
        />
      </div>

      {selected && (
        <div className="mb-4 space-y-3">
          <p className="text-sm text-gray-600">
            مختصات انتخاب‌شده:{" "}
            {selected.latitude.toFixed(5)}،{" "}
            {selected.longitude.toFixed(5)}
          </p>

          <input
            value={placeName}
            onChange={(e) =>
              setPlaceName(e.target.value)
            }
            placeholder="نام محل ملاقات"
            className="w-full rounded-lg border p-3"
          />

          <textarea
            value={description}
            onChange={(e) =>
              setDescription(e.target.value)
            }
            placeholder="توضیحات تکمیلی (اختیاری)"
            className="w-full rounded-lg border p-3"
            rows={2}
          />

          <button
            type="button"
            onClick={proposeMeetingPoint}
            disabled={loading}
            className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          >
            ثبت پیشنهاد محل ملاقات
          </button>
        </div>
      )}

      {current && (
        <div className="mt-5 rounded-lg border p-4">
          <h3 className="font-bold">
            پیشنهاد فعلی
          </h3>

          <p className="mt-2">
            {current.place_name ||
              "محل انتخاب‌شده روی نقشه"}
          </p>

          {current.description && (
            <p className="mt-1 text-sm text-gray-600">
              {current.description}
            </p>
          )}

          <div className="mt-3 space-y-1 text-sm">
            <p>
              تأیید مالک:{" "}
              {current.owner_approved_at
                ? "تأیید شده"
                : "در انتظار"}
            </p>

            <p>
              تأیید درخواست‌دهنده:{" "}
              {current.requester_approved_at
                ? "تأیید شده"
                : "در انتظار"}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              approveAgreement(current.id)
            }
            disabled={loading}
            className="mt-3 rounded-lg bg-green-600 px-4 py-2 text-white disabled:opacity-50"
          >
            تأیید محل ملاقات
          </button>
        </div>
      )}

      {(data?.history ?? []).length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 font-bold">
            تاریخچه پیشنهادها
          </h3>

          <div className="space-y-2">
            {data.history.map((item: Agreement) => (
              <div
                key={item.id}
                className="rounded-lg bg-gray-50 p-3 text-sm"
              >
                <p>
                  {item.place_name || "محل ملاقات"}
                </p>

                <p className="text-gray-500">
                  {item.created_at
                    ? new Date(
                        item.created_at
                      ).toLocaleString("fa-IR")
                    : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
