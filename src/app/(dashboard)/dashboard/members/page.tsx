"use client";

import { PageSkeleton } from "@/components/ui/Skeleton";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useMess } from "@/components/providers/MessProvider";
import type { PublicMembership } from "@/lib/mess-types";

const ROLE_LABEL: Record<string, string> = {
  manager: "ম্যানেজার", co_manager: "কো-ম্যানেজার", member: "সদস্য",
};

interface MembersResponse { members: PublicMembership[]; messInviteCode: string | null }

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { code?: string; message?: string };
  };
  if (!res.ok) {
    const err = new Error(data.error?.message ?? "কিছু একটা ভুল হয়েছে") as Error & { code?: string };
    err.code = data.error?.code;
    throw err;
  }
  return data;
}

export default function MembersPage() {
  const { activeMess, activeMessId } = useMess();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"active" | "left">("active");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"member" | "co_manager">("member");
  const [planError, setPlanError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "transfer" | "remove"; member: PublicMembership } | null>(null);
  const [editing, setEditing] = useState<PublicMembership | null>(null);

  const myRole = activeMess?.role;
  const privileged = myRole === "manager" || myRole === "co_manager";

  const { data, isLoading } = useQuery({
    queryKey: ["members", activeMessId],
    enabled: !!activeMessId,
    queryFn: () => api<MembersResponse>(`/api/messes/${activeMessId}/members?includeLeft=true`),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["members", activeMessId] });
    void queryClient.invalidateQueries({ queryKey: ["messes"] });
  };
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };
  const copy = async (text: string, msg: string) => {
    await navigator.clipboard.writeText(text);
    showToast(msg);
  };

  const addMember = useMutation({
    mutationFn: () =>
      api(`/api/messes/${activeMessId}/members`, {
        method: "POST", body: JSON.stringify({ displayName: name, phone, role }),
      }),
    onSuccess: () => { setName(""); setPhone(""); setRole("member"); setPlanError(null); invalidate(); showToast("সদস্য যোগ হয়েছে"); },
    onError: (e: Error & { code?: string }) => {
      if (e.code === "PLAN_LIMIT_REACHED") {
        setPlanError("ফ্রি প্ল্যানে সর্বোচ্চ ৫ জন সদস্য রাখা যায়। আরও সদস্যের জন্য প্রো প্ল্যানে আপগ্রেড করুন।");
      } else showToast(e.message);
    },
  });

  const patchMember = useMutation({
    mutationFn: (vars: { id: string; body: Record<string, unknown> }) =>
      api(`/api/messes/${activeMessId}/members/${vars.id}`, {
        method: "PATCH", body: JSON.stringify(vars.body),
      }),
    onSuccess: () => { invalidate(); setConfirm(null); setEditing(null); showToast("সংরক্ষিত হয়েছে"); },
    onError: (e: Error) => showToast(e.message),
  });

  const removeMember = useMutation({
    mutationFn: (id: string) =>
      api(`/api/messes/${activeMessId}/members/${id}`, { method: "DELETE" }),
    onSuccess: () => { invalidate(); setConfirm(null); showToast("সদস্য বিদায় নিয়েছেন — আগের হিসাব অক্ষত আছে"); },
    onError: (e: Error) => showToast(e.message),
  });

  const members = useMemo(() => {
    const all = data?.members ?? [];
    return all.filter(
      (m) => m.status === tab &&
        (m.displayName.toLowerCase().includes(search.toLowerCase()) ||
          (m.phone ?? "").includes(search)),
    );
  }, [data, tab, search]);

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const actions = (m: PublicMembership) => (
    <div className="flex flex-wrap gap-1">
      {privileged && m.claimStatus === "unclaimed" && m.claimCode && (
        <button className="rounded border px-2 py-1 text-xs" onClick={() => void copy(`${origin}/join/${m.claimCode}`, "ক্লেইম লিংক কপি হয়েছে")}>
          ক্লেইম লিংক কপি
        </button>
      )}
      {privileged && tab === "active" && (
        <button className="rounded border px-2 py-1 text-xs" onClick={() => setEditing(m)}>সম্পাদনা</button>
      )}
      {myRole === "manager" && tab === "active" && m.role !== "manager" && m.claimStatus === "claimed" && (
        <button className="rounded border px-2 py-1 text-xs" onClick={() => setConfirm({ kind: "transfer", member: m })}>
          ম্যানেজার বানান
        </button>
      )}
      {myRole === "manager" && tab === "active" && (
        <button className="rounded border px-2 py-1 text-xs text-destructive" onClick={() => setConfirm({ kind: "remove", member: m })}>
          মেস থেকে বিদায়
        </button>
      )}
      {myRole === "manager" && tab === "left" && (
        <button className="rounded border px-2 py-1 text-xs" onClick={() => patchMember.mutate({ id: m.id, body: { action: "reactivate" } })}>
          ফিরিয়ে আনুন
        </button>
      )}
    </div>
  );

  const badges = (m: PublicMembership) => (
    <span className="flex flex-wrap gap-1">
      <span className="rounded-full bg-accent px-2 py-0.5 text-xs">{ROLE_LABEL[m.role] ?? m.role}</span>
      <span className="rounded-full border px-2 py-0.5 text-xs">
        {m.claimStatus === "claimed" ? "লিংকড" : "লিংক বাকি"}
      </span>
    </span>
  );

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">সদস্য</h1>

      {privileged && data?.messInviteCode && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-card px-4 py-3 text-sm">
          <span>মেস ইনভাইট লিংক:</span>
          <span className="break-all font-mono">{origin}/join/{data.messInviteCode}</span>
          <button className="rounded bg-primary px-3 py-1 text-primary-foreground"
            onClick={() => void copy(`${origin}/join/${data.messInviteCode}`, "ইনভাইট লিংক কপি হয়েছে")}>
            কপি করুন
          </button>
        </div>
      )}

      {privileged && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-md border bg-card px-4 py-3"
          onSubmit={(e) => { e.preventDefault(); addMember.mutate(); }}
        >
          <label className="text-sm">নাম
            <input className="mt-1 block rounded border bg-background px-2 py-1" value={name}
              onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={50} />
          </label>
          <label className="text-sm">মোবাইল (ঐচ্ছিক)
            <input className="mt-1 block rounded border bg-background px-2 py-1" value={phone}
              onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          </label>
          {myRole === "manager" && (
            <label className="text-sm">ভূমিকা
              <select className="mt-1 block rounded border bg-background px-2 py-1" value={role}
                onChange={(e) => setRole(e.target.value as "member" | "co_manager")}>
                <option value="member">সদস্য</option>
                <option value="co_manager">কো-ম্যানেজার</option>
              </select>
            </label>
          )}
          <button className="rounded bg-primary px-3 py-1.5 text-primary-foreground" disabled={addMember.isPending}>
            সদস্য যোগ করুন
          </button>
          {planError && <p className="w-full text-sm text-destructive">{planError}</p>}
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button className={`rounded px-3 py-1 ${tab === "active" ? "bg-primary text-primary-foreground" : "border"}`}
          onClick={() => setTab("active")}>সক্রিয়</button>
        <button className={`rounded px-3 py-1 ${tab === "left" ? "bg-primary text-primary-foreground" : "border"}`}
          onClick={() => setTab("left")}>বিদায়ী</button>
        <input className="rounded border bg-background px-2 py-1" placeholder="খুঁজুন…"
          value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {isLoading ? <PageSkeleton cards={2} /> : members.length === 0 ? (
        <p className="text-muted-foreground">কোনো সদস্য নেই।</p>
      ) : (
        <>
          <table className="hidden w-full text-sm md:table">
            <thead><tr className="border-b text-left">
              <th className="py-2">সদস্য</th><th>মোবাইল</th><th>ভূমিকা ও অবস্থা</th><th>কাজ</th>
            </tr></thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-b">
                  <td className="py-2">
                    <span className="mr-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent font-bold">
                      {m.displayName.slice(0, 1)}
                    </span>{m.displayName}
                  </td>
                  <td>{m.phone ?? "—"}</td>
                  <td>{badges(m)}</td>
                  <td>{actions(m)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="space-y-2 md:hidden">
            {members.map((m) => (
              <div key={m.id} className="rounded-md border bg-card px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent font-bold">
                    {m.displayName.slice(0, 1)}
                  </span>
                  <div>
                    <p className="font-medium">{m.displayName}</p>
                    <p className="text-xs text-muted-foreground">{m.phone ?? ""}</p>
                  </div>
                </div>
                <div className="mt-2">{badges(m)}</div>
                <div className="mt-2">{actions(m)}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {editing && (
        <EditDialog member={editing} isManager={myRole === "manager"}
          onClose={() => setEditing(null)}
          onSave={(body) => patchMember.mutate({ id: editing.id, body })} />
      )}

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-md bg-background p-4">
            <h2 className="font-bold">
              {confirm.kind === "transfer" ? "ম্যানেজার বদলি" : "মেস থেকে বিদায়"}
            </h2>
            <p className="mt-2 text-sm">
              {confirm.kind === "transfer"
                ? `${confirm.member.displayName}-কে ম্যানেজার বানাবেন? আপনি সদস্য হয়ে যাবেন।`
                : `${confirm.member.displayName}-কে বিদায় দেবেন? আগের মাসগুলোর হিসাব পুরোপুরি অক্ষত থাকবে, শুধু তিনি আর সক্রিয় সদস্য থাকবেন না।`}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button className="rounded border px-3 py-1" onClick={() => setConfirm(null)}>বাতিল</button>
              <button className="rounded bg-primary px-3 py-1 text-primary-foreground"
                onClick={() =>
                  confirm.kind === "transfer"
                    ? patchMember.mutate({ id: confirm.member.id, body: { action: "transfer_manager" } })
                    : removeMember.mutate(confirm.member.id)}>
                নিশ্চিত করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded bg-foreground px-4 py-2 text-sm text-background md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

function EditDialog({ member, isManager, onClose, onSave }: {
  member: PublicMembership;
  isManager: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [displayName, setDisplayName] = useState(member.displayName);
  const [phone, setPhone] = useState(member.phone ?? "");
  const [role, setRole] = useState(member.role === "co_manager" ? "co_manager" : "member");
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <form className="w-full max-w-sm space-y-3 rounded-md bg-background p-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ displayName, phone, ...(isManager && member.role !== "manager" ? { role } : {}) });
        }}>
        <h2 className="font-bold">সদস্য সম্পাদনা</h2>
        <label className="block text-sm">নাম
          <input className="mt-1 block w-full rounded border bg-background px-2 py-1" value={displayName}
            onChange={(e) => setDisplayName(e.target.value)} required minLength={2} maxLength={50} />
        </label>
        <label className="block text-sm">মোবাইল
          <input className="mt-1 block w-full rounded border bg-background px-2 py-1" value={phone}
            onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
        </label>
        {isManager && member.role !== "manager" && (
          <label className="block text-sm">ভূমিকা
            <select className="mt-1 block w-full rounded border bg-background px-2 py-1" value={role}
              onChange={(e) => setRole(e.target.value)}>
              <option value="member">সদস্য</option>
              <option value="co_manager">কো-ম্যানেজার</option>
            </select>
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="rounded border px-3 py-1" onClick={onClose}>বাতিল</button>
          <button className="rounded bg-primary px-3 py-1 text-primary-foreground">সংরক্ষণ</button>
        </div>
      </form>
    </div>
  );
}
