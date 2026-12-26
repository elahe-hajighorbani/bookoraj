

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL?.trim() || "http://127.0.0.1:8000"
).replace(/\/+$/, "");
const TOKEN_KEY = "bookoraj_token";

export function getAssetUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;

  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export type User = {
  id: number;
  full_name: string;
  phone_number: string;
  is_admin: boolean;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail: unknown = null,
    public path: string = "",
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const tokenStore = {
  get: () =>
    typeof window === "undefined"
      ? null
      : localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

const DETAIL_MESSAGES: Record<string, string> = {
  "Invalid or expired OTP": "کد تأیید نامعتبر یا منقضی شده است.",
  "Full name is required for registration":
    "برای ثبت‌نام وارد کردن نام و نام خانوادگی الزامی است.",
  "Please wait 60 seconds before requesting another OTP":
    "لطفاً ۶۰ ثانیه بعد مجدداً کد درخواست کنید.",
  "SMS service is not configured": "سرویس پیامک هنوز فعال نشده است.",
  "An error occurred during authentication":
    "در فرآیند ورود خطایی رخ داد.",
  "Invalid or expired token": "نشست شما منقضی شده است. دوباره وارد شوید.",
  "User not found or inactive": "حساب کاربری پیدا نشد یا غیرفعال است.",
  "Not authenticated": "برای ادامه باید وارد شوید.",
  "Listing not found": "آگهی پیدا نشد.",
  "Listing not found or unavailable": "آگهی پیدا نشد یا دیگر در دسترس نیست.",
  "You do not own this listing": "این آگهی متعلق به شما نیست.",
  "Could not create listing": "ثبت آگهی انجام نشد.",
  "Could not update listing": "ویرایش آگهی انجام نشد.",
  "Could not deactivate listing": "غیرفعال‌سازی آگهی انجام نشد.",
  "No valid changes provided": "تغییر معتبری ارسال نشده است.",
  "Invalid image type": "نوع تصویر نامعتبر است.",
  "Only JPEG, PNG and WEBP are allowed":
    "فقط تصاویر JPEG، PNG و WEBP مجاز است.",
  "Image must be 5 MB or smaller":
    "حجم تصویر نباید از ۵ مگابایت بیشتر باشد.",
  "Empty file": "فایل خالی است.",
  "Could not upload image": "آپلود تصویر انجام نشد.",
  "You cannot request your own listing":
    "نمی‌توانید برای آگهی خودتان درخواست ثبت کنید.",
  "You already have a pending request":
    "شما قبلاً برای این آگهی درخواست در انتظار دارید.",
  "Could not create request": "ثبت درخواست انجام نشد.",
  "Request not found": "درخواست پیدا نشد.",
  "This request has already been processed":
    "این درخواست قبلاً بررسی شده است.",
  "This listing is no longer available":
    "این آگهی دیگر در دسترس نیست.",
  "Could not update request": "به‌روزرسانی درخواست انجام نشد.",
  "You do not own this request": "این درخواست متعلق به شما نیست.",
  "Only pending requests can be cancelled":
    "فقط درخواست‌های در انتظار قابل لغو هستند.",
  "Could not cancel request": "لغو درخواست انجام نشد.",
  "Only approved requests can be completed":
    "فقط درخواست‌های تأییدشده قابل تکمیل هستند.",
  "Listing is not reserved": "آگهی رزرو نشده است.",
  "You are not part of this request":
    "شما طرف این درخواست نیستید.",
  "Could not confirm completion": "ثبت تأیید تحویل انجام نشد.",
};

const STATUS_MESSAGES: Record<number, string> = {
  0: "ارتباط با سرور برقرار نشد.",
  400: "درخواست نامعتبر است.",
  401: "نشست شما منقضی شده است. دوباره وارد شوید.",
  403: "شما مجاز به انجام این کار نیستید.",
  404: "مورد نظر پیدا نشد.",
  413: "حجم فایل بیش از حد مجاز است.",
  422: "اطلاعات واردشده معتبر نیست.",
  429: "درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.",
  500: "خطای سرور رخ داد. بعداً دوباره تلاش کنید.",
  503: "سرویس در حال حاضر در دسترس نیست.",
};

const GENERIC_MESSAGE = "خطایی رخ داد. دوباره تلاش کنید.";

export function translateError(status: number, detail: unknown): string {
  if (typeof detail === "string" && DETAIL_MESSAGES[detail]) {
    return DETAIL_MESSAGES[detail];
  }

  return STATUS_MESSAGES[status] ?? GENERIC_MESSAGE;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);

  if (init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const token = tokenStore.get();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;

  const controller = new AbortController();

  const timeoutId = setTimeout(() => {
    controller.abort();
  }, 15000);

  try {
    const requestUrl = new URL(path, `${API_URL}/`).toString();

    res = await fetch(requestUrl, {
      ...init,
      headers,
      signal: controller.signal,
    });
  } catch (cause) {
    if (controller.signal.aborted) {
      throw new ApiError(
        0,
        "زمان پاسخ‌گویی سرور تمام شد. دوباره تلاش کنید.",
        String(cause),
        path,
      );
    }

    throw new ApiError(
      0,
      translateError(0, null),
      String(cause),
      path,
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const detail = data?.detail ?? null;

    if (process.env.NODE_ENV !== "production") {
      console.debug("[api]", res.status, path, detail);
    }

    if (res.status === 401 && token) {
      tokenStore.clear();
      unauthorizedHandler?.();
    }

    throw new ApiError(
      res.status,
      translateError(res.status, detail),
      detail,
      path,
    );
  }

  return data as T;
}

export const sendOtp = (phone_number: string) =>
  apiFetch<{ message: string; development_otp?: string }>(
    "/auth/send-otp",
    {
      method: "POST",
      body: JSON.stringify({ phone_number }),
    },
  );

export const verifyOtp = (
  phone_number: string,
  otp: string,
  full_name?: string,
) =>
  apiFetch<{ access_token: string; user: User }>("/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify({
      phone_number,
      otp,
      full_name: full_name || undefined,
    }),
  });

export const getMe = () => apiFetch<User>("/auth/me");

export async function apiUpload<T>(
  path: string,
  formData: FormData,
): Promise<T> {
  const headers = new Headers();
  const token = tokenStore.get();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;

  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers,
      body: formData,
    });
  } catch (cause) {
    throw new ApiError(
      0,
      translateError(0, null),
      String(cause),
      path,
    );
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const detail = data?.detail ?? null;

    console.error("[CHAT UPLOAD ERROR]", {
      status: res.status,
      path,
      detail,
    });

    if (res.status === 401 && token) {
      tokenStore.clear();
      unauthorizedHandler?.();
    }

    throw new ApiError(
      res.status,
      translateError(res.status, detail),
      detail,
      path,
    );
  }

  return data as T;
}

export async function apiFetchBlob(path: string): Promise<Blob> {
  const headers = new Headers();
  const token = tokenStore.get();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;

  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "GET",
      headers,
    });
  } catch (cause) {
    throw new ApiError(
      0,
      translateError(0, null),
      String(cause),
      path,
    );
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const detail = data?.detail ?? null;

    console.error("[CHAT UPLOAD ERROR]", {
      status: res.status,
      path,
      detail,
    });

    if (res.status === 401 && token) {
      tokenStore.clear();
      unauthorizedHandler?.();
    }

    throw new ApiError(
      res.status,
      translateError(res.status, detail),
      detail,
      path,
    );
  }

  return res.blob();
}
