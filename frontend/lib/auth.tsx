"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ApiError, getMe, setUnauthorizedHandler, tokenStore, type User } from "./api";

export type AuthStatus = "loading" | "authenticated" | "anonymous" | "unavailable";

type AuthState = {
  user: User | null;
  loading: boolean;
  status: AuthStatus;
  login: (token: string, user: User) => void;
  logout: () => void;
  retry: () => void;
};

type Session = { user: User | null; status: Exclude<AuthStatus, "loading"> };

const AuthContext = createContext<AuthState | null>(null);

function loadSession(): Promise<Session> {
  if (!tokenStore.get()) return Promise.resolve({ user: null, status: "anonymous" });

  return getMe()
    .then((user): Session => ({ user, status: "authenticated" }))
    .catch((err): Session => {
      if (err instanceof ApiError && err.status === 401) {
        tokenStore.clear();
        return { user: null, status: "anonymous" };
      }
      // Network failure or server error: keep the token, the session may still be valid.
      return { user: null, status: "unavailable" };
    });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    setUnauthorizedHandler(() => {
      setUser(null);
      setStatus("anonymous");
    });

    loadSession().then((session) => {
      if (cancelled) return;
      setUser(session.user);
      setStatus(session.status);
    });

    return () => {
      cancelled = true;
      setUnauthorizedHandler(null);
    };
  }, [attempt]);

  const login = useCallback((token: string, u: User) => {
    tokenStore.set(token);
    setUser(u);
    setStatus("authenticated");
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    setStatus("anonymous");
  }, []);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo(
    () => ({ user, loading: status === "loading", status, login, logout, retry }),
    [user, status, login, logout, retry],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
