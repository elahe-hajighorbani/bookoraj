"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";

export default function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, status, retry } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "anonymous") {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, router, pathname]);

  if (status === "unavailable") {
    return (
      <main className="container py-20 text-center text-sm">
        <p role="alert">بررسی وضعیت ورود انجام نشد. اتصال یا سرور را بررسی کنید.</p>
        <button type="button" className="mt-4 underline" onClick={retry}>
          تلاش دوباره
        </button>
      </main>
    );
  }

  if (status !== "authenticated" || !user) {
    return (
      <main className="container py-20 text-center text-sm" aria-busy="true">
        در حال بررسی ورود…
      </main>
    );
  }

  return <>{children}</>;
}
