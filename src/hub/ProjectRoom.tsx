import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { Btn, Card, Field, smallInput } from "../admin/ui";
import { ROLE_LABEL, errorText, hub, type Me, type Project } from "./hubApi";
import { HEALTH_LABEL, HEALTH_STYLE, PAY_LABEL, Pill, daysLeft, daysText, initials } from "./bits";
import ProjectAccess, { type Member, type Person } from "./ProjectAccess";
import { MoneyCard } from "./Projects";
import Milestones, { type Milestone } from "./Milestones";
import Updates from "./Updates";
import Clearance from "./Clearance";
import Payments from "./Payments";
import ChangeLog from "./ChangeLog";
import QaChecklist from "./QaChecklist";
import ClientTab from "./ClientTab";
import ClientDocs from "./ClientDocs";
import ClientFiles from "./ClientFiles";
import { phasesOf } from "./phases";

// One project = one room. Messages are the centre; next steps, documents, files and payments sit beside them.
// Everything the team needs less often lives under "Team only" so the page stays simple.

type Detail = { project: Project; members: Member[]; canSeeMoney: boolean; canManageMembers: boolean };
type ClientMsg = { id: number; at: string; text: string; from: "client" | "team"; who: string; mine: boolean };
type Note = { id: number; author_id: number | null; author: string | null; text: string; at: string; canDelete: boolean };
type Item = { key: string; at: string; kind: "client" | "team" | "note"; who: string; mine: boolean; text: string; noteId?: number; canDelete?: boolean };

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const fmtDay = (iso?: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null);

const Messages = ({ projectId, meId, canPost }: { projectId: number; meId: number; canPost: boolean }) => {
  const [msgs, setMsgs] = useState<ClientMsg[] | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [text, setText] = useState("");
  const [teamOnly, setTeamOnly] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const [m, n] = await Promise.all([
      hub<{ messages: ClientMsg[] }>("client-messages", { query: { id: String(projectId) } }),
      hub<{ comments: Note[] }>("comments", { query: { id: String(projectId) } }),
    ]);
    if (m.ok && m.data) setMsgs(m.data.messages);
    else if (!msgs) setMsgs([]);
    if (n.ok && n.data) setNotes(n.data.comments);
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const r = teamOnly
      ? await hub("comment-add", { method: "POST", body: { project_id: projectId, text } })
      : await hub("client-message-post", { method: "POST", body: { project_id: projectId, text } });
    if (r.ok) {
      setText("");
      setErr("");
      load();
    } else setErr(errorText(r));
  };
  const remove = async (id: number) => {
    if (!window.confirm("Delete this team note?")) return;
    const r = await hub("comment-delete", { method: "POST", body: { project_id: projectId, id } });
    if (r.ok) load();
    else setErr(errorText(r));
  };

  const items: Item[] = [
    ...(msgs ?? []).map((m): Item => ({ key: `m${m.id}`, at: m.at, kind: m.from, who: m.who, mine: m.mine, text: m.text })),
    ...notes.map((c): Item => ({ key: `n${c.id}`, at: c.at, kind: "note", who: c.author ?? "Team", mine: c.author_id === meId, text: c.text, noteId: c.id, canDelete: c.canDelete })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <section className="bg-white border border-black/10 rounded-[14.5px] flex flex-col min-h-[460px]">
      <div className="px-[21px] pt-[17.5px] pb-2 flex items-center justify-between gap-2">
        <h2 className="!text-[15.75px] font-semibold text-ink">Messages</h2>
        <span className="text-[10.5px] text-muted">Client and team talk here. Tick “Team only” for a private note.</span>
      </div>
      <div className="flex-1 max-h-[520px] overflow-y-auto px-[21px] space-y-3 pb-2" aria-live="polite">
        {msgs && items.length === 0 && <p className="text-[12px] text-muted py-6">No messages yet. Say hello to the client to get started.</p>}
        {items.map((m) => (
          <div key={m.key} className={`flex gap-2 ${m.mine ? "flex-row-reverse" : ""}`}>
            {!m.mine && <span className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 ${m.kind === "client" ? "bg-lime text-plum" : "bg-[#e0e7ff] text-[#1e3a8a]"}`} aria-hidden="true">{initials(m.who || "?")}</span>}
            <div className={`max-w-[80%] rounded-2xl px-3 py-2 ${m.kind === "note" ? "bg-[#fffbeb] border border-dashed border-amber-300 text-ink" : m.mine ? "bg-plum text-white rounded-tr-sm" : m.kind === "client" ? "bg-lime/40 text-ink rounded-tl-sm" : "bg-mist text-ink rounded-tl-sm"}`}>
              <p className={`text-[10.5px] ${m.kind !== "note" && m.mine ? "text-white/70" : "text-muted"}`}>
                {m.mine ? "You" : m.who}{m.kind === "client" ? " · client" : ""}{m.kind === "note" ? " · team only" : ""} · {when(m.at)}
                {m.kind === "note" && m.canDelete && <button onClick={() => remove(m.noteId!)} className="ml-2 text-[10.5px] text-muted hover:text-red-600">Delete</button>}
              </p>
              <p className="text-[12.25px] whitespace-pre-wrap mt-0.5">{m.text}</p>
            </div>
          </div>
        ))}
      </div>
      {canPost ? (
        <form onSubmit={send} className="border-t border-gray-100 px-[21px] py-3">
          <div className="flex items-end gap-2">
            <textarea className={`${smallInput} flex-1`} rows={2} placeholder={teamOnly ? "Write a note only your team will see…" : "Write to the client…"} value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" />
            <button type="submit" disabled={!text.trim()} className="rounded-[8.5px] bg-[#0f172a] disabled:opacity-50 text-white px-5 min-h-[35px] text-[12.25px] font-medium">Send</button>
          </div>
          <label className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-muted cursor-pointer">
            <input type="checkbox" checked={teamOnly} onChange={(e) => setTeamOnly(e.target.checked)} /> Team only (the client will not see this)
          </label>
          {err && <p className="text-[12px] text-red-600 mt-1" role="alert">{err}</p>}
        </form>
      ) : (
        <p className="border-t border-gray-100 px-[21px] py-3 text-[11px] text-muted">You can read this conversation. Team members on the project can write.</p>
      )}
    </section>
  );
};

const NextSteps = ({ miles }: { miles: Milestone[] }) => {
  const ph = phasesOf(miles);
  return (
    <Card title="Next steps">
      {miles.length === 0 ? <p className="text-[12px] text-muted">Steps appear once the project is set up.</p> : (
        <ol>
          {ph.list.map((p, i) => (
            <li key={p.name} className="flex gap-3 py-2 border-t border-gray-100 first:border-t-0">
              <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[10px] font-semibold ${p.state === "done" ? "bg-emerald-100 text-emerald-700" : p.state === "current" ? "bg-[#f97316] text-white" : "border-2 border-slate-200 text-slate-400"}`} aria-hidden="true">{p.state === "done" ? <Check size={12} strokeWidth={3} /> : i + 1}</span>
              <div className="min-w-0">
                <p className={`text-[12.25px] ${p.state === "next" ? "text-muted" : "text-ink font-medium"}`}>{p.name}{p.state === "current" && <span className="ml-1.5 text-[10.5px] text-[#c2410c] font-medium">Now</span>}</p>
                {p.state === "current" && <ul className="mt-0.5 text-[11px] text-muted list-disc pl-4">{p.steps.map((s) => <li key={s.n} className={s.status === "done" ? "line-through" : ""}>{s.name}</li>)}</ul>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
};

const ProjectRoom = ({ id, me, onProjects, initialOpenUpdate = false }: { id: number; me: Me; onProjects: () => void; initialOpenUpdate?: boolean }) => {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [miles, setMiles] = useState<Milestone[]>([]);
  const [edit, setEdit] = useState({ stage: "", health: "green", target_date: "" });
  const [msg, setMsg] = useState("");
  const [tool, setTool] = useState<string | null>(initialOpenUpdate ? "updates" : null);
  const [openUpdate, setOpenUpdate] = useState(initialOpenUpdate ? 1 : 0);
  const role = me.user.role;
  const moneyRole = role === "management" || role === "finance";

  const load = useCallback(async () => {
    const r = await hub<Detail>("project", { query: { id: String(id) } });
    if (!r.ok || !r.data) return setError(errorText(r));
    setD(r.data);
    const p = r.data.project;
    setEdit({ stage: p.stage, health: p.health, target_date: p.target_date ?? "" });
    const mr = await hub<{ milestones: Milestone[] }>("milestones", { query: { id: String(id) } });
    if (mr.ok && mr.data) setMiles(mr.data.milestones);
    if (r.data.canManageMembers) {
      const pr = await hub<{ people: Person[] }>("people");
      if (pr.ok && pr.data) setPeople(pr.data.people);
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (error) return <Card><p className="text-red-600">{error}</p><Btn className="mt-3" onClick={onProjects}>Back to projects</Btn></Card>;
  if (!d) return <p className="text-muted">Loading…</p>;
  const p = d.project;
  const days = daysLeft(p.target_date);
  const ph = phasesOf(miles);
  const inRoom = role === "management" || d.members.some((m) => m.user_id === me.user.id);
  const roleOf = (m: Member) => (m.project_role || ROLE_LABEL[m.role] || "").replace(/^./, (c) => c.toUpperCase());
  const update = async (body: Record<string, unknown>, ok: string) => {
    const r = await hub("project-update", { method: "POST", body: { id: p.id, ...body } });
    setMsg(r.ok ? ok : errorText(r));
    if (r.ok) load();
  };

  const tools: [string, string][] = [
    ["details", "Stage, health and dates"],
    ["milestones", "All 14 steps"],
    ["updates", "Weekly updates"],
    ...(inRoom ? ([["client", "Client sign-in"], ["qa", "QA checklist"]] as [string, string][]) : []),
    ["people", "People and access"],
    ...(moneyRole ? ([["clearance", "Clearance"]] as [string, string][]) : []),
    ["history", "Change history"],
  ];

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-muted"><button className="hover:text-plum hover:underline" onClick={onProjects}>Projects</button> / {p.ref}</p>

      <section className="bg-white border border-black/10 rounded-[14.5px] px-[21px] py-[17.5px] flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-80">
          <p className="text-[11px] text-[#c2410c] font-semibold">{p.ref}</p>
          <h1 className="!text-[21px] leading-tight mt-0.5">{p.title}</h1>
          <p className="text-[12px] text-muted mt-1">
            {p.client && <>Client: {p.client.name || "not set"} · </>}Stage: {p.stage || "not set"} · {days === null ? "No target date" : `${daysText(days)}${p.target_date ? ` (${fmtDay(p.target_date)})` : ""}`}
          </p>
          <div className="flex items-center mt-2.5">
            {d.members.slice(0, 6).map((m) => (
              <span key={m.user_id} title={`${m.name} · ${roleOf(m)}`} className="-ml-1.5 first:ml-0 w-7 h-7 rounded-full ring-2 ring-white bg-[#e0e7ff] text-[#1e3a8a] flex items-center justify-center text-[10px] font-semibold">{initials(m.name)}</span>
            ))}
            <span className="ml-2 text-[11px] text-muted">{d.members.length === 0 ? "No one on this project yet" : d.members.slice(0, 3).map((m) => `${m.name} (${roleOf(m)})`).join(", ") + (d.members.length > 3 ? ` +${d.members.length - 3}` : "")}</span>
          </div>
        </div>
        <div className="w-full sm:w-64 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <Pill cls={HEALTH_STYLE[p.health]}>{HEALTH_LABEL[p.health]}</Pill>
            {inRoom && <button onClick={() => { setTool("updates"); setOpenUpdate((n) => n + 1); setTimeout(() => document.getElementById("team-tools")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }} className="text-[11px] font-medium text-[#c2410c] hover:underline">+ Weekly update</button>}
          </div>
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden mt-3"><i className="block h-full bg-plum" style={{ width: `${ph.allDone ? 100 : ((ph.current - 1) / ph.total) * 100 + (ph.list[ph.current - 1] ? (ph.list[ph.current - 1]!.doneCount / Math.max(ph.list[ph.current - 1]!.steps.length, 1)) * (100 / ph.total) : 0)}%` }} /></div>
          <p className="text-[10.5px] text-muted mt-1">{miles.length === 0 ? "No steps yet" : ph.allDone ? "All phases complete" : `Phase ${ph.current} of ${ph.total}: ${ph.list[ph.current - 1]?.name}`}</p>
          {p.payment_status && <p className="text-[10.5px] text-muted mt-1">Payment: {PAY_LABEL[p.payment_status]}</p>}
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start">
        <Messages projectId={p.id} meId={me.user.id} canPost={inRoom} />
        <div className="space-y-3">
          <NextSteps miles={miles} />
          {inRoom && <ClientDocs projectId={p.id} />}
          {inRoom && <ClientFiles projectId={p.id} />}
          {moneyRole ? <Payments projectId={p.id} /> : d.canSeeMoney ? <MoneyCard id={p.id} canEdit={false} /> : null}
        </div>
      </div>

      <section id="team-tools" className="bg-white border border-dashed border-gray-300 rounded-[14.5px] px-[21px] py-[14px] scroll-mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[12.25px] font-semibold text-ink mr-1">Team only</p>
          <span className="text-[10.5px] text-muted mr-2">The client never sees this part.</span>
          {tools.map(([k, label]) => (
            <button key={k} onClick={() => setTool(tool === k ? null : k)} aria-pressed={tool === k} className={`min-h-[30px] px-3 rounded-[8.5px] text-[11.5px] font-medium ${tool === k ? "bg-[#0f172a] text-white" : "bg-[#fafaf7] border border-black/10 text-ink hover:bg-mist"}`}>{label}</button>
          ))}
        </div>
        {tool && (
          <div className="mt-3">
            {tool === "details" && (d.canManageMembers ? (
              <Card title="Stage, health and dates">
                <div className="grid sm:grid-cols-3 gap-4">
                  <Field label="Stage"><input className={smallInput} value={edit.stage} onChange={(e) => setEdit({ ...edit, stage: e.target.value })} /></Field>
                  <Field label="Health">
                    <select className={smallInput} value={edit.health} onChange={(e) => setEdit({ ...edit, health: e.target.value })}>
                      {Object.entries(HEALTH_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                  <Field label="Target date"><input type="date" className={smallInput} value={edit.target_date} onChange={(e) => setEdit({ ...edit, target_date: e.target.value })} /></Field>
                </div>
                <Btn variant="primary" className="mt-4" onClick={() => update({ ...edit, target_date: edit.target_date || null }, "Saved.")}>Save changes</Btn>
              </Card>
            ) : <Card title="Stage, health and dates"><p className="text-sm text-muted">Your lead or management updates these.</p></Card>)}
            {tool === "milestones" && (miles.length > 0 ? <Milestones projectId={p.id} rows={miles} onChanged={load} /> : <p className="text-[12px] text-muted">No steps yet.</p>)}
            {tool === "updates" && <div id="weekly-updates"><Updates projectId={p.id} onChanged={load} openSignal={openUpdate} /></div>}
            {tool === "client" && inRoom && <ClientTab projectId={p.id} part="access" />}
            {tool === "qa" && inRoom && <QaChecklist projectId={p.id} onChanged={load} />}
            {tool === "people" && <ProjectAccess projectId={p.id} members={d.members} people={people} canManage={d.canManageMembers} isManagement={role === "management"} onChanged={load} />}
            {tool === "clearance" && moneyRole && (
              <Clearance projectId={p.id} onChanged={load}>
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <Field label="Payment status the project team sees" hint={'It can move past "Not cleared" only when all five checks are ticked.'}>
                    <select className={`${smallInput} max-w-xs`} value={p.payment_status} onChange={(e) => update({ payment_status: e.target.value }, "Payment status updated.")}>
                      {Object.entries(PAY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                </div>
              </Clearance>
            )}
            {tool === "history" && <ChangeLog projectId={p.id} />}
          </div>
        )}
        {msg && <p className="text-[12px] text-muted mt-2" role="status">{msg}</p>}
      </section>
    </div>
  );
};

export default ProjectRoom;
