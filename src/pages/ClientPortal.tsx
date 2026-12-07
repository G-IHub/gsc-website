import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Check, CreditCard, FileText, FolderOpen, KeyRound, ListChecks, LogOut, MessageSquare, Paperclip } from "lucide-react";
import Reader, { DocList } from "../client/PortalDocs";
import PortalIntake from "../client/PortalIntake";
import MilestoneSignoff from "../client/MilestoneSignoff";
import PortalFiles from "../client/PortalFiles";
import PortalPayments from "../client/PortalPayments";
import ChangePassword from "../client/ChangePassword";
import { PRIVACY_APPROVED } from "../../shared/privacyNotice.js";
import { phasesOf } from "../hub/phases";

// Genomac SC client portal: the client's own view of their research project.
// Separate from the staff hub (own sign-in, own address /client). The server decides what a client may see.

type Res<T> = { ok: boolean; status: number; data: (T & { error?: string }) | null };
const api = async <T,>(action: string, opts: { method?: "GET" | "POST"; body?: unknown; query?: Record<string, string> } = {}): Promise<Res<T>> => {
  try {
    const r = await fetch(`/api/client?${new URLSearchParams({ action, ...opts.query })}`, {
      method: opts.method ?? "GET",
      headers: { "X-Requested-With": "gsc-client", ...(opts.body ? { "Content-Type": "application/json" } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) };
  } catch {
    return { ok: false, status: 0, data: null };
  }
};
const errText = (r: Res<unknown>) => (r.status === 0 ? "Could not reach the server." : r.data?.error ?? "Something went wrong.");

type Me = { id: number; name: string; email: string; organization: string };
type ProjectLite = { id: number; ref: string; title: string; stage: string; target_date: string | null; done: number; total: number };
type Milestone = { n: number; name: string; status: string; done: string | null; planned: string | null; signoff: boolean; signed: boolean };
type Detail = { project: { id: number; ref: string; title: string; stage: string; target_date: string | null }; milestones: Milestone[]; team: { name: string; project_role: string }[]; updates: { id: number; date: string; author: string; done: string; next: string }[] };
type Message = { id: number; at: string; text: string; from: "client" | "team"; who: string; mine: boolean };

const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
const input = "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-[13px] focus:outline-none focus:border-plum";

// "New" messages are remembered in this browser: anything from the team newer than the last time the Messages page was open.
const seenKey = (clientId: number, projectId: number) => `client-seen-${clientId}-${projectId}`;
const markSeen = (clientId: number, projectId: number) => { try { localStorage.setItem(seenKey(clientId, projectId), new Date().toISOString()); } catch { /* ignore */ } };
const seenAt = (clientId: number, projectId: number) => { try { return localStorage.getItem(seenKey(clientId, projectId)) ?? ""; } catch { return ""; } };

const Panel = ({ title, action, children, className = "" }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`bg-white rounded-[16px] p-4 ${className}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
      <h2 className="text-[14px] text-ink font-medium">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

const SignIn = ({ onDone }: { onDone: () => void }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await api("login", { method: "POST", body: { email, password } });
    if (r.ok) onDone();
    else setMsg(errText(r));
  };
  return (
    <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-[22px] p-7 shadow-xl shadow-plum/5 space-y-3">
      <div className="flex items-center gap-2.5 mb-2">
        <img src="/os-wordmark.png" alt="Omicsboard" className="h-7 w-auto" />
        <div><p className="text-[10px] font-semibold tracking-widest uppercase text-magenta-dark leading-tight">Research</p><p className="text-[11px] text-muted">Delivered with Genomac Services &amp; Consult</p></div>
      </div>
      <h1 className="text-[20px] text-ink">Sign in to your project</h1>
      <input className={input} type="email" autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
      <input className={input} type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Password" />
      {msg && <p className="text-[12px] text-red-600" role="alert">{msg}</p>}
      <button type="submit" disabled={!email || !password} className="w-full rounded-full bg-plum hover:bg-plum-soft disabled:opacity-50 text-white py-2.5 text-[13px]">Sign in</button>
      <p className="text-[11px] text-muted">Your project lead sends you your sign-in details. Forgot your password? Ask your project lead for a new one.</p>
      {PRIVACY_APPROVED && <p className="text-[11px]"><a href="/client/privacy" className="text-plum underline">Privacy notice</a></p>}
    </form>
  );
};

const Thread = ({ projectId, meId, onRead }: { projectId: number; meId: number; onRead?: () => void }) => {
  const [list, setList] = useState<Message[] | null>(null);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const r = await api<{ messages: Message[] }>("messages", { query: { id: String(projectId) } });
    if (r.ok && r.data) setList(r.data.messages);
  }, [projectId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    if (list) { markSeen(meId, projectId); onRead?.(); }
  }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const r = await api("message-post", { method: "POST", body: { project_id: projectId, text } });
    if (r.ok) {
      setText("");
      setMsg("");
      load();
    } else setMsg(errText(r));
  };
  return (
    <Panel title="Messages with your Genomac team" className="h-full flex flex-col min-h-[520px]">
      <div className="flex-1 max-h-[62vh] overflow-y-auto pr-1 space-y-2.5">
        {list && list.length === 0 && <p className="text-[12px] text-muted">No messages yet. Ask your team anything about the project.</p>}
        {list?.map((m) => (
          <div key={m.id} className={`flex gap-2 ${m.mine ? "flex-row-reverse" : ""}`}>
            {!m.mine && <span className="w-7 h-7 rounded-full bg-gradient-to-br from-magenta to-plum text-white flex items-center justify-center text-[10px] font-semibold shrink-0" aria-hidden="true">{initials(m.who || "G")}</span>}
            <div className={`max-w-[80%] rounded-2xl px-3 py-2 ${m.mine ? "bg-plum text-white rounded-tr-sm" : "bg-mist text-ink rounded-tl-sm"}`}>
              <p className={`text-[10.5px] ${m.mine ? "text-white/70" : "text-muted"}`}>{m.mine ? "You" : `${m.who}${m.from === "team" ? " · Genomac team" : ""}`} · {when(m.at)}</p>
              <p className="text-[13px] whitespace-pre-wrap mt-0.5">{m.text}</p>
            </div>
          </div>
        ))}
      </div>
      <form onSubmit={send} className="mt-3 flex items-end gap-2">
        <textarea className={`${input} flex-1`} rows={1} placeholder="Write to your team…" value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" />
        <button type="submit" disabled={!text.trim()} className="rounded-full bg-plum hover:bg-plum-soft disabled:opacity-50 text-white px-4 py-2 text-[12px]">Send</button>
      </form>
      {msg && <p className="text-[12px] text-red-600 mt-1" role="alert">{msg}</p>}
    </Panel>
  );
};

const ProjectView = ({ id, onBack, showBack, page, meId, unread, onPage, onRead }: { id: number; onBack: () => void; showBack: boolean; page: "project" | "messages"; meId: number; unread: number; onPage: (p: "project" | "messages") => void; onRead: () => void }) => {
  const [d, setD] = useState<Detail | null>(null);
  const [msg, setMsg] = useState("");
  const [tick, setTick] = useState(0);
  const [doc, setDoc] = useState<number | null>(null);
  useEffect(() => {
    api<Detail>("project", { query: { id: String(id) } }).then((r) => (r.ok && r.data ? setD(r.data) : setMsg(errText(r))));
  }, [id, tick]);
  if (msg) return <p className="text-[13px] text-red-600">{msg}</p>;
  if (!d) return <p className="text-[13px] text-muted">Loading…</p>;
  const ph = phasesOf(d.milestones);
  const waiting = d.milestones.filter((m) => m.signoff && m.status === "done" && !m.signed);
  if (doc !== null) return <Reader projectId={d.project.id} docId={doc} onBack={() => setDoc(null)} />;
  const cur = ph.list[ph.current - 1];
  const pct = ph.allDone ? 100 : ((ph.current - 1) / ph.total) * 100 + (cur ? (cur.doneCount / Math.max(cur.steps.length, 1)) * (100 / ph.total) : 0);
  if (page === "messages") {
    return (
      <div className="space-y-3">
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div><h1>Messages</h1><p className="text-[14px] text-muted mt-0.5"><span className="text-[#c2410c] font-semibold">{d.project.ref}</span> · {d.project.title}</p></div>
          <button onClick={() => onPage("project")} className="inline-flex items-center min-h-[30px] px-3.5 rounded-[8.5px] border border-black/10 bg-[#fafaf7] font-medium hover:bg-mist">Back to project</button>
        </div>
        <MilestoneSignoff projectId={d.project.id} steps={waiting} onSigned={() => setTick((t) => t + 1)} />
        <Thread projectId={d.project.id} meId={meId} onRead={onRead} />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {showBack && <button onClick={onBack} className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-plum"><ArrowLeft size={14} /> All my projects</button>}
      <section className="rounded-[14.5px] bg-white border border-black/10 px-[21px] py-[17.5px] flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-80">
          <p className="text-[11px] text-[#c2410c] font-semibold tracking-wide">{d.project.ref}</p>
          <h1 className="!text-[21px] mt-0.5">{d.project.title}</h1>
          <p className="text-[12px] text-muted mt-1">Current stage: {d.project.stage || "getting started"}{d.project.target_date ? ` · target delivery ${day(d.project.target_date)}` : ""}</p>
          {d.team.length > 0 && (
            <div className="flex items-center mt-2.5">
              {d.team.slice(0, 6).map((t) => <span key={t.name} title={`${t.name} · ${t.project_role || "Team member"}`} className="-ml-1.5 first:ml-0 w-7 h-7 rounded-full ring-2 ring-white bg-[#e0e7ff] text-[#1e3a8a] flex items-center justify-center text-[10px] font-semibold">{initials(t.name)}</span>)}
              <span className="ml-2 text-[11px] text-muted">Your Genomac team: {d.team.slice(0, 3).map((t) => t.name).join(", ")}{d.team.length > 3 ? ` +${d.team.length - 3}` : ""}</span>
            </div>
          )}
        </div>
        <div className="w-full sm:w-64 shrink-0">
          <button onClick={() => onPage("messages")} className="mb-3 inline-flex items-center gap-1.5 min-h-[35px] px-[18px] rounded-[8.5px] bg-[#0f172a] text-white font-medium">Messages{unread > 0 && <span className="rounded-full bg-[#f97316] px-1.5 text-[10.5px]">{unread} new</span>}</button>
          <div className="flex justify-between text-[11px] text-muted"><span>{ph.allDone ? "All phases complete" : `Phase ${ph.current} of ${ph.total}`}</span><span>{Math.round(pct)}%</span></div>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden mt-1.5"><i className="block h-full bg-plum" style={{ width: `${pct}%` }} /></div>
          {cur && !ph.allDone && <p className="text-[11px] text-muted mt-1.5">Now: {cur.name}</p>}
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start">
        <div className="space-y-3">
          <MilestoneSignoff projectId={d.project.id} steps={waiting} onSigned={() => setTick((t) => t + 1)} />
          <div id="cp-steps" className="scroll-mt-6">
            <Panel title="Next steps">
              <ol>
                {ph.list.map((p, i) => (
                  <li key={p.name} className="flex gap-3 py-2 border-t border-gray-100 first:border-t-0">
                    <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[10px] font-semibold ${p.state === "done" ? "bg-emerald-100 text-emerald-700" : p.state === "current" ? "bg-[#f97316] text-white" : "border-2 border-slate-200 text-slate-400"}`} aria-hidden="true">{p.state === "done" ? <Check size={12} strokeWidth={3} /> : i + 1}</span>
                    <div className="min-w-0">
                      <p className={`text-[12.5px] ${p.state === "next" ? "text-muted" : "text-ink font-medium"}`}>{p.name}{p.state === "current" && <span className="ml-1.5 text-[10.5px] text-[#c2410c] font-medium">Now</span>}</p>
                      {p.state === "current" && (
                        <ul className="mt-0.5 text-[11px] text-muted space-y-0.5">
                          {p.steps.map((s) => <li key={s.n}>{s.status === "done" ? "Done: " : ""}{s.name}{s.signoff ? (s.signed ? " · signed off by you" : s.status === "done" ? " · needs your sign-off" : " · you will sign this off") : ""}</li>)}
                        </ul>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
          </div>
        </div>
        <div className="space-y-3">
          <div id="cp-documents" className="scroll-mt-6"><DocList projectId={d.project.id} onOpen={setDoc} /></div>
          <div id="cp-files" className="scroll-mt-6"><PortalFiles projectId={d.project.id} /></div>
          <div id="cp-payments" className="scroll-mt-6"><PortalPayments projectId={d.project.id} /></div>
          {d.updates.length > 0 && (
            <Panel title="Updates from your team">
              <ul className="divide-y divide-gray-100">
                {d.updates.map((u) => (
                  <li key={u.id} className="py-2.5 text-[12.5px]">
                    <p className="text-[10.5px] text-muted">{day(u.date)} · {u.author}</p>
                    <p className="mt-0.5 whitespace-pre-wrap">{u.done}</p>
                    {u.next && <p className="mt-0.5 text-muted whitespace-pre-wrap">Next: {u.next}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
      <PortalIntake projectId={d.project.id} />
    </div>
  );
};

const ClientPortal = () => {
  const [me, setMe] = useState<Me | null | "loading" | "off">("loading");
  const [projects, setProjects] = useState<ProjectLite[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [page, setPage] = useState<"project" | "messages">("project");
  const [unread, setUnread] = useState(0);
  const [pwOpen, setPwOpen] = useState(false);

  useEffect(() => {
    document.title = "Client portal — Genomac Services & Consult";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  const load = useCallback(async () => {
    const r = await api<{ client: Me }>("me");
    if (!r.ok || !r.data) return setMe(r.status === 503 ? "off" : null);
    setMe(r.data.client);
    const p = await api<{ projects: ProjectLite[] }>("projects");
    const list = p.ok && p.data ? p.data.projects : [];
    setProjects(list);
    if (list.length === 1) setOpen(list[0]!.id);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const refreshUnread = useCallback(async () => {
    if (open === null || me === "loading" || me === "off" || me === null) return;
    const r = await api<{ messages: Message[] }>("messages", { query: { id: String(open) } });
    if (r.ok && r.data) {
      const seen = seenAt(me.id, open);
      setUnread(r.data.messages.filter((m) => !m.mine && m.at > seen).length);
    }
  }, [open, me]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshUnread();
    const t = setInterval(refreshUnread, 60000);
    return () => clearInterval(t);
  }, [refreshUnread]);

  const signOut = async () => {
    await api("logout", { method: "POST" });
    setMe(null);
    setProjects(null);
    setOpen(null);
  };

  if (me === "loading") return <div className="hub-root min-h-screen bg-[#FAFAF7]" />;
  if (me === "off" || me === null) {
    return (
      <div className="hub-root min-h-screen bg-[#FAFAF7] flex items-center justify-center p-4">
        {me === "off" ? <p className="text-muted text-center text-[13px]">The client portal is not open yet.</p> : <SignIn onDone={load} />}
      </div>
    );
  }

  return (
    <div className="hub-root min-h-screen bg-[#FAFAF7]">
      <div className="md:flex min-h-screen">
        <aside className="md:w-56 md:shrink-0 bg-[#0f172a] flex flex-col gap-4 p-3.5 md:sticky md:top-0 md:self-start md:h-screen md:overflow-y-auto">
          <div className="flex items-center gap-2.5 px-1 pt-1">
            <img src="/os-icon.png" alt="" className="w-[31.5px] h-[31.5px] object-contain" />
            <div className="leading-tight">
              <p className="text-[17.5px] font-bold text-white">Omicsboard</p>
              <p className="text-[10.5px] text-slate-400">Research</p>
            </div>
          </div>
          <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible" aria-label="Portal">
            {(projects?.length ?? 0) > 1 && <button onClick={() => setOpen(null)} aria-current={open === null ? "page" : undefined} className={`w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] py-[7px] rounded-[8.5px] text-left font-medium whitespace-nowrap ${open === null ? "bg-[#f97316] text-white shadow-md" : "text-white/80 hover:text-white hover:bg-white/10"}`}><FolderOpen size={14} strokeWidth={1.8} aria-hidden="true" /> My projects</button>}
            {open !== null && (
              <>
                <button onClick={() => setPage("messages")} aria-current={page === "messages" ? "page" : undefined} className={`w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] py-[7px] rounded-[8.5px] text-left font-medium whitespace-nowrap ${page === "messages" ? "bg-[#f97316] text-white shadow-md" : "text-white/80 hover:text-white hover:bg-white/10"}`}><MessageSquare size={14} strokeWidth={1.8} aria-hidden="true" /> Messages{unread > 0 && <span className={`ml-auto rounded-full px-[7px] text-[10.5px] font-semibold ${page === "messages" ? "bg-white text-[#c2410c]" : "bg-[#f97316] text-white"}`}>{unread}</span>}</button>
                <button onClick={() => setPage("project")} aria-current={page === "project" ? "page" : undefined} className={`w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] py-[7px] rounded-[8.5px] text-left font-medium whitespace-nowrap ${page === "project" ? "bg-[#f97316] text-white shadow-md" : "text-white/80 hover:text-white hover:bg-white/10"}`}><FolderOpen size={14} strokeWidth={1.8} aria-hidden="true" /> Project</button>
                <a href="#cp-steps" onClick={(e) => { e.preventDefault(); setPage("project"); setTimeout(() => document.getElementById("cp-steps")?.scrollIntoView({ behavior: "smooth" }), 60); }} className="w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] py-[7px] rounded-[8.5px] text-white/80 hover:text-white hover:bg-white/10 font-medium whitespace-nowrap"><ListChecks size={14} strokeWidth={1.8} aria-hidden="true" /> Next steps</a>
                <a href="#cp-documents" onClick={(e) => { e.preventDefault(); setPage("project"); setTimeout(() => document.getElementById("cp-documents")?.scrollIntoView({ behavior: "smooth" }), 60); }} className="w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] py-[7px] rounded-[8.5px] text-white/80 hover:text-white hover:bg-white/10 font-medium whitespace-nowrap"><FileText size={14} strokeWidth={1.8} aria-hidden="true" /> Documents</a>
                <a href="#cp-files" onClick={(e) => { e.preventDefault(); setPage("project"); setTimeout(() => document.getElementById("cp-files")?.scrollIntoView({ behavior: "smooth" }), 60); }} className="w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] py-[7px] rounded-[8.5px] text-white/80 hover:text-white hover:bg-white/10 font-medium whitespace-nowrap"><Paperclip size={14} strokeWidth={1.8} aria-hidden="true" /> Files</a>
                <a href="#cp-payments" onClick={(e) => { e.preventDefault(); setPage("project"); setTimeout(() => document.getElementById("cp-payments")?.scrollIntoView({ behavior: "smooth" }), 60); }} className="w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] py-[7px] rounded-[8.5px] text-white/80 hover:text-white hover:bg-white/10 font-medium whitespace-nowrap"><CreditCard size={14} strokeWidth={1.8} aria-hidden="true" /> Payments</a>
              </>
            )}
          </nav>
          <div className="md:mt-auto flex flex-col gap-2 border-t border-slate-800 pt-3.5">
            <div className="flex items-center gap-2.5">
              <span className="w-[31.5px] h-[31.5px] shrink-0 rounded-full bg-[#f97316] text-white flex items-center justify-center text-[10.5px] font-semibold" aria-hidden="true">{initials(me.name)}</span>
              <div className="leading-tight min-w-0"><p className="text-[12px] font-medium text-white truncate">{me.name}</p><p className="text-[10.5px] text-slate-400 truncate">{me.organization || me.email}</p></div>
            </div>
            <button onClick={() => setPwOpen(true)} className="w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] rounded-[8.5px] text-left text-white/80 hover:text-white hover:bg-white/10 font-medium"><KeyRound size={14} strokeWidth={1.8} aria-hidden="true" /> Password</button>
            <button onClick={signOut} className="w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] rounded-[8.5px] text-left text-red-400 hover:bg-white/10 font-medium"><LogOut size={14} strokeWidth={1.8} aria-hidden="true" /> Sign out</button>
            <p className="text-[10.5px] text-slate-400 px-1">Delivered with Genomac Services &amp; Consult</p>
          </div>
        </aside>
        <div className="flex-1 min-w-0 flex flex-col">
        <main className="hub-panel flex-1 bg-transparent px-4 md:px-6 py-5">
          {open !== null ? (
            <ProjectView id={open} onBack={() => { setOpen(null); setPage("project"); }} showBack={(projects?.length ?? 0) > 1} page={page} meId={me.id} unread={unread} onPage={setPage} onRead={() => setUnread(0)} />
          ) : (
            <div className="space-y-3">
              <h1>Your projects</h1>
              {projects && projects.length === 0 && <p className="text-[13px] text-muted">No project is open for you yet. Your project lead will add you.</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                {projects?.map((p) => (
                  <button key={p.id} onClick={() => setOpen(p.id)} className="text-left bg-white rounded-[16px] p-4 hover:shadow-sm border border-transparent hover:border-plum/30">
                    <p className="text-[11px] text-magenta-dark">{p.ref}</p>
                    <p className="text-[14px] text-ink font-medium mt-0.5">{p.title}</p>
                    <p className="text-[11px] text-muted mt-0.5">Stage: {p.stage || "getting started"}</p>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden mt-3"><i className="block h-full bg-plum" style={{ width: `${(p.done / p.total) * 100}%` }} /></div>
                    <p className="text-[10.5px] text-muted mt-1">{p.done} of {p.total} steps complete</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>
        {PRIVACY_APPROVED && <footer className="text-center text-[11px] text-muted pb-3"><a href="/client/privacy" className="hover:text-plum">Privacy notice</a></footer>}
        </div>
      </div>
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}
    </div>
  );
};

export default ClientPortal;
