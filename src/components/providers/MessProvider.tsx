"use client";

import { useQuery } from "@tanstack/react-query";
import {
  createContext, useCallback, useContext, useMemo, useState,
  type ReactNode,
} from "react";
import { getDhakaMonthKey } from "@/lib/date";
import type { PublicMess } from "@/lib/mess-types";
import { ACTIVE_MESS_STORAGE_KEY } from "@/lib/perf";

interface MessContextValue {
  messes: PublicMess[];
  activeMess: PublicMess | null;
  activeMessId: string | null;
  setActiveMessId: (id: string | null) => void;
  selectedMonth: string;
  setSelectedMonth: (monthKey: string) => void;
  isLoading: boolean;
}

const MessContext = createContext<MessContextValue>({
  messes: [], activeMess: null, activeMessId: null,
  setActiveMessId: () => {}, selectedMonth: getDhakaMonthKey(),
  setSelectedMonth: () => {}, isLoading: true,
});

export function useMess(): MessContextValue {
  return useContext(MessContext);
}

function storedMessId(): string | null {
  if (typeof window === "undefined") return null;
  try { return localStorage.getItem(ACTIVE_MESS_STORAGE_KEY); } catch { return null; }
}

export default function MessProvider({ children }: { children: ReactNode }) {
  // Restore last mess immediately so page queries fire in parallel with
  // /api/messes instead of waiting for it (validated below once loaded).
  const [activeMessId, setActiveMessIdState] = useState<string | null>(storedMessId);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getDhakaMonthKey());

  const setActiveMessId = useCallback((id: string | null) => {
    setActiveMessIdState(id);
    try {
      if (id) localStorage.setItem(ACTIVE_MESS_STORAGE_KEY, id);
      else localStorage.removeItem(ACTIVE_MESS_STORAGE_KEY);
    } catch { /* ignore */ }
  }, []);

  const { data: messes = [], isLoading } = useQuery({
    queryKey: ["messes"],
    queryFn: async (): Promise<PublicMess[]> => {
      const res = await fetch("/api/messes", { credentials: "same-origin" });
      if (!res.ok) return [];
      const data = (await res.json()) as { messes: PublicMess[] };
      return data.messes;
    },
    retry: false,
    staleTime: 5 * 60_000,
  });

  // Restored id is validated by derivation below: once messes load, an
  // id the user no longer belongs to falls back to the first mess.

  const activeMess = useMemo(
    () => messes.find((m) => m.id === activeMessId) ?? messes[0] ?? null,
    [messes, activeMessId],
  );

  const value: MessContextValue = {
    messes,
    activeMess,
    // Before /api/messes resolves, expose the restored id so page queries
    // start in parallel; afterwards the validated mess wins.
    activeMessId: activeMess?.id ?? activeMessId,
    setActiveMessId,
    selectedMonth,
    setSelectedMonth,
    isLoading,
  };
  return <MessContext.Provider value={value}>{children}</MessContext.Provider>;
}
