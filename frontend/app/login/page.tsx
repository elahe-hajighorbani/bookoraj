"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiError, sendOtp, verifyOtp } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const PHONE_RE = /^09\d{9}$/;
const toLatinDigits = (s: string) =>
  s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  if (value.split("").some((c) => c === "\\" || c.charCodeAt(0) < 32)) return "/";
  try {
    const url = new URL(value, "http://localhost");
    if (url.origin !== "http://localhost") return "/";
    if (url.pathname === "/login" || url.pathname.startsWith("/login/")) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get("next"));
  const { user, status, login } = useAuth();
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [fullName, setFullName] = useState("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === "authenticated" && user) {
      router.replace(next);
    }
  }, [status, user, next, router]);

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    const p = toLatinDigits(phone.trim());
    if (!PHONE_RE.test(p)) return setError("شماره موبایل باید مانند ۰۹۱۲۳۴۵۶۷۸۹ باشد.");
    setBusy(true);
    setError(null);
    try {
      const res = await sendOtp(p);
      setPhone(p);
      setDevOtp(res.development_otp ?? null);
      setStep("otp");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطایی رخ داد.");
    } finally {
      setBusy(false);
    }
  }

  async function onVerify(e: React.FormEvent) {
    e.preventDefault();
    const code = toLatinDigits(otp.trim());
    if (!/^\d{6}$/.test(code)) return setError("کد تأیید ۶ رقمی است.");
    setBusy(true);
    setError(null);
    try {
      const res = await verifyOtp(phone, code, fullName.trim());
      login(res.access_token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطایی رخ داد.");
    } finally {
      setBusy(false);
    }
  }

  const input =
    "w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-right outline-none focus:border-black/40";
  const button =
    "w-full rounded-xl bg-black px-4 py-3 text-white disabled:opacity-60";

  if (status === "authenticated" && user) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 text-sm" aria-busy="true">
        در حال انتقال…
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-5 rounded-2xl bg-white/70 p-6 shadow-sm">
        <h1 className="text-2xl font-bold">ورود یا ثبت‌نام در بوکوراژ</h1>

        {step === "phone" ? (
          <form onSubmit={onSend} className="space-y-4">
            <label className="block space-y-2">
              <span>شماره موبایل</span>
              <input className={input} dir="ltr" inputMode="numeric" autoComplete="tel" placeholder="09123456789" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            <button className={button} disabled={busy}>{busy ? "در حال ارسال…" : "دریافت کد تأیید"}</button>
          </form>
        ) : (
          <form onSubmit={onVerify} className="space-y-4">
            <p className="text-sm">کد ارسال‌شده به <span dir="ltr">{phone}</span> را وارد کنید.</p>
            {devOtp && <p className="rounded-lg bg-yellow-100 p-2 text-sm">حالت توسعه: کد {devOtp}</p>}
            <input className={input} dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="------" value={otp} onChange={(e) => setOtp(e.target.value)} />
            <label className="block space-y-2">
              <span className="text-sm">نام و نام خانوادگی (فقط برای ثبت‌نام اولیه)</span>
              <input className={input} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </label>
            <button className={button} disabled={busy}>{busy ? "در حال بررسی…" : "ورود"}</button>
            <button type="button" className="w-full text-sm underline" onClick={() => { setStep("phone"); setError(null); }}>تغییر شماره</button>
          </form>
        )}

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
