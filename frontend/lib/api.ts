const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const TOKEN_KEY = "bookoraj_token";

export type User = { id: number; full_name: string; phone_number: string };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const tokenStore = {
  get: () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

function errorMessage(status: number, detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (status === 422) return "اطلاعات واردشده معتبر نیست.";
  if (status === 401) return "لطفاً دوباره وارد شوید.";
  if (status === 429) return "درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.";
  return "خطایی رخ داد. دوباره تلاش کنید.";
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const token = tokenStore.get();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "ارتباط با سرور برقرار نشد.");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, errorMessage(res.status, data?.detail));
  return data as T;
}

export const sendOtp = (phone_number: string) =>
  apiFetch<{ message: string; development_otp?: string }>("/auth/send-otp", {
    method: "POST",
    body: JSON.stringify({ phone_number }),
  });

export const verifyOtp = (phone_number: string, otp: string, full_name?: string) =>
  apiFetch<{ access_token: string; user: User }>("/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify({ phone_number, otp, full_name: full_name || undefined }),
  });

export const getMe = () => apiFetch<User>("/auth/me");
