"use client";

import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { PublicUser } from "@/lib/auth-types";
import { ACTIVE_MESS_STORAGE_KEY, QUERY_DEFAULTS } from "@/lib/perf";
import PwaRegister from "@/components/providers/PwaRegister";

interface AuthContextValue {
  user: PublicUser | null;
  isLoading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: true,
  refreshUser: async () => {},
  logout: async () => {},
});

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data: user = null, isLoading } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: async (): Promise<PublicUser | null> => {
      const res = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
      // Always consume the body (no-store responses otherwise keep the
      // connection busy). 401 = simply not logged in; null user.
      const data = (await res.json().catch(() => null)) as
        | { user: PublicUser | null }
        | null;
      if (!res.ok || !data) return null;
      return data.user;
    },
    retry: false,
    staleTime: 5 * 60_000,
  });

  const refreshUser = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
  }, [queryClient]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE", credentials: "same-origin", cache: "no-store" });
    try { localStorage.removeItem(ACTIVE_MESS_STORAGE_KEY); } catch { /* ignore */ }
    queryClient.clear();
    queryClient.setQueryData(["auth", "me"], null);
  }, [queryClient]);

  return (
    <AuthContext.Provider value={{ user, isLoading, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export default function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { ...QUERY_DEFAULTS } } }),
  );
  // Restore saved theme on every load so dark mode survives reloads.
  useEffect(() => {
    try {
      const saved = localStorage.getItem("messmeal-theme");
      if (saved === "dark" || saved === "light") {
        document.documentElement.classList.toggle("dark", saved === "dark");
      }
    } catch { /* ignore */ }
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider><PwaRegister />{children}</AuthProvider>
    </QueryClientProvider>
  );
}
