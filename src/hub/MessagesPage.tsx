import { useCallback, useEffect, useState } from "react";
import type { Me } from "./hubApi";
import { loadInbox, type Conversation } from "./inbox";
import ProjectThread from "./ProjectThread";

// Messages: every project conversation in one place. Left: the list. Right: the thread.

const short = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString() ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

const MessagesPage = ({ me, initialId, onOpenProject, onSeen }: { me: Me; initialId?: number; onOpenProject: (id: number) => void; onSeen: () => void }) => {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [sel, setSel] = useState<number | null>(initialId ?? null);
  const [filter, setFilter] = useState<"all" | "unread" | "client" | "team">("all");

  const load = useCallback(async () => {
    const l = await loadInbox(me.user.id);
    setList(l);
    setSel((s) => s ?? l[0]?.project.id ?? null);
  }, [me.user.id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);
  useEffect(() => {
    if (sel === null) return;
    const t = setTimeout(() => { load(); onSeen(); }, 1200); // the open thread marks itself read, then refresh the list and the menu badge
    return () => clearTimeout(t);
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!list) return <p className="text-muted">Loading…</p>;
  const unreadTotal = list.reduce((n, c) => n + c.unread, 0);
  const shown = list.filter((c) => filter === "all" || (filter === "unread" && c.unread > 0) || (filter === "client" && c.last?.kind === "client") || (filter === "team" && c.last?.kind === "note"));
  const cur = list.find((c) => c.project.id === sel) ?? null;
  const tab = (k: typeof filter, label: string) => (
    <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={`min-h-[28px] px-3 rounded-[8.5px] font-medium ${filter === k ? "bg-[#0f172a] text-white" : "text-slate-600 hover:bg-mist"}`}>{label}</button>
  );

  return (
    <div className="space-y-4">
      <div><h1>Messages</h1><p className="text-[14px] text-muted mt-0.5">All your client and team conversations in one place.</p></div>
      {list.length === 0 ? (
        <section className="bg-white border border-black/10 rounded-[14.5px] p-5 text-[12px] text-muted">You are not on any project yet, so there are no conversations.</section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] items-stretch">
          <section className="bg-white border border-black/10 rounded-[14.5px] overflow-hidden self-start">
            <div className="px-3.5 py-3 flex flex-wrap gap-1.5">{tab("all", "All")}{tab("unread", `Unread ${unreadTotal}`)}{tab("client", "Client")}{tab("team", "Team only")}</div>
            {shown.length === 0 && <p className="px-4 py-4 text-[12px] text-muted border-t border-slate-100">Nothing here.</p>}
            {shown.map((c) => (
              <button key={c.project.id} onClick={() => setSel(c.project.id)} aria-current={sel === c.project.id ? "true" : undefined} className={`w-full text-left flex gap-2.5 px-4 py-3 border-t border-slate-100 ${sel === c.project.id ? "bg-[#fff7ed]" : "hover:bg-[#fafaf7]"}`}>
                <span className="w-[30px] h-[30px] shrink-0 rounded-full bg-[#e0e7ff] text-[#1e3a8a] flex items-center justify-center text-[10px] font-semibold" aria-hidden="true">{c.project.ref.slice(-3)}</span>
                <span className="flex-1 min-w-0">
                  <span className="flex justify-between gap-2"><span className={`truncate ${c.unread ? "font-semibold" : "font-medium"}`}><span className="text-[#c2410c]">{c.project.ref}</span> · {c.project.title}</span>{c.last && <span className="text-[10.5px] text-muted whitespace-nowrap">{short(c.last.at)}</span>}</span>
                  <span className={`block truncate text-[11.5px] ${c.unread ? "text-ink" : "text-muted"}`}>{c.last ? `${c.last.kind === "note" ? "Team only: " : c.last.mine ? "You: " : `${c.last.who}: `}${c.last.text}` : "No messages yet"}</span>
                </span>
                {c.unread > 0 && <span className="mt-1.5 w-2 h-2 shrink-0 rounded-full bg-[#f97316]" aria-label={`${c.unread} unread`} />}
              </button>
            ))}
          </section>
          <div className="min-w-0 flex flex-col gap-2">
            {cur ? (
              <>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <p className="font-semibold"><span className="text-[#c2410c]">{cur.project.ref}</span> · {cur.project.title}{cur.project.client?.name && <span className="text-muted font-normal"> · Client: {cur.project.client.name}</span>}</p>
                  <button onClick={() => onOpenProject(cur.project.id)} className="inline-flex items-center min-h-[30px] px-3.5 rounded-[8.5px] border border-black/10 bg-[#fafaf7] font-medium hover:bg-mist">Open project</button>
                </div>
                <ProjectThread key={cur.project.id} projectId={cur.project.id} meId={me.user.id} canPost />
              </>
            ) : <p className="text-muted">Choose a conversation.</p>}
          </div>
        </div>
      )}
    </div>
  );
};

export default MessagesPage;
