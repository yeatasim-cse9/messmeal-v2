"use client";

import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { getDhakaMonthKey } from "@/lib/date";
import type { PublicMess } from "@/lib/mess-types";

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

export default function MessProvider({ children }: { children: ReactNode }) {
  const [activeMessId, setActiveMessId] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getDhakaMonthKey());

  const { data: messes = [], isLoading } = useQuery({
    queryKey: ["messes"],
    queryFn: async (): Promise<PublicMess[]> => {
      const res = await fetch("/api/messes", { credentials: "same-origin" });
      if (!res.ok) return [];
      const data = (await res.json()) as { messes: PublicMess[] };
      return data.messes;
    },
    retry: false,
    staleTime: 30_000,
  });

  const activeMess = useMemo(
    () => messes.find((m) => m.id === activeMessId) ?? messes[0] ?? null,
    [messes, activeMessId],
  );

  const value: MessContextValue = {
    messes,
    activeMess,
    activeMessId: activeMess?.id ?? null,
    setActiveMessId,
    selectedMonth,
    setSelectedMonth,
    isLoading,
  };
  return <MessContext.Provider value={value}>{children}</MessContext.Provider>;
}
