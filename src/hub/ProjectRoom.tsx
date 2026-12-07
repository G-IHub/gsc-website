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
import ClientDocs from "./ClientDocs";
import ClientFiles from "./ClientFiles";
import { phasesOf } from "./phases";
import { loadConversation } from "./inbox";

// One project = one room: the work (steps and tasks), next steps and the project files. Messages have their own page.
// Everything the team needs less often lives under "Team only" so the page stays simple.

const fmtDay = (iso?: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null);
type Task = { id: number; text: string; assignee: string | null; due: string | null; milestone: number | null; done: boolean; canDelete: boolean };
type Detail = { project: Project; members: Member[]; canSeeMoney: boolean; canManageMembers: boolean };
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

const btnDark = "inline-flex items-center min-h-[28px] px-3 rounded-[8.5px] bg-[#0f172a] text-white text-[11.5px] font-medium disabled:opacity-50";
const btnLight = "inline-flex items-center min-h-[28px] px-3 rounded-[8.5px] border border-black/10 bg-[#fafaf7] text-ink text-[11.5px] font-medium hover:bg-mist";

// Steps this person may update: lead and management any step, finance the money steps, a team member the steps owned by their own role.
const MySteps = ({ projectId, miles, onChanged }: { projectId: number; miles: Milestone[]; onChanged: () => void }) => {
  const [err, setErr] = useState("");
  const mine = miles.filter((m) => m.canEdit && m.status !== "done").slice(0, 4);
  const set = async (n: number, status: string) => {
    const r = await hub("milestone-update", { method: "POST", body: { project_id: projectId, n, status } });
    if (r.ok) { setErr(""); onChanged(); } else setErr(errorText(r));
  };
  return (
    <Card title="My steps" action={<span className="text-[11px] text-muted">Steps you can update</span>}>
      {mine.length === 0 ? <p className="text-[12px] text-muted">No open steps for you right now.</p> : (
        <ul>
          {mine.map((m) => (
            <li key={m.n} className="flex items-center gap-3 py-2 border-t border-gray-100 first:border-t-0">
              <span className={`w-[22px] h-[22px] shrink-0 rounded-full flex items-center justify-center text-[10px] font-semibold ${m.status === "in_progress" ? "bg-[#f97316] text-white" : "border-2 border-slate-200 text-slate-400"}`} aria-hidden="true">{m.n}</span>
              <div className="flex-1 min-w-0"><p className="text-[12.25px] font-medium">{m.name}</p><p className="text-[10.5px] text-muted">{m.status === "in_progress" ? "In progress" : "Not started"}{m.planned ? ` · planned ${fmtDay(m.planned)}` : ""}</p></div>
              {m.status === "not_started" && <button className={btnLight} onClick={() => set(m.n, "in_progress")}>Start</button>}
              <button className={btnDark} onClick={() => set(m.n, "done")}>Mark done</button>
            </li>
          ))}
        </ul>
      )}
      {err && <p className="text-[12px] text-red-600 mt-2" role="alert">{err}</p>}
    </Card>
  );
};

const Tasks = ({ projectId, meId }: { projectId: number; meId: number }) => {
  const [list, setList] = useState<Task[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const r = await hub<{ tasks: Task[] }>("tasks", { query: { id: String(projectId) } });
    if (r.ok && r.data) setList(r.data.tasks);
  }, [projectId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const r = await hub("task-add", { method: "POST", body: { project_id: projectId, text, due: due || null, assignee_id: meId } });
    if (r.ok) { setText(""); setDue(""); setAdding(false); setErr(""); load(); } else setErr(errorText(r));
  };
  const toggle = async (t: Task) => {
    const r = await hub("task-done", { method: "POST", body: { project_id: projectId, id: t.id, done: !t.done } });
    if (r.ok) load(); else setErr(errorText(r));
  };
  const remove = async (t: Task) => {
    if (!window.confirm("Delete this task?")) return;
    const r = await hub("task-delete", { method: "POST", body: { project_id: projectId, id: t.id } });
    if (r.ok) load(); else setErr(errorText(r));
  };
  const open = (list ?? []).filter((t) => !t.done);
  const done = (list ?? []).filter((t) => t.done);
  return (
    <Card title="Tasks" action={!adding ? <button className={btnLight} onClick={() => setAdding(true)}>+ Add task</button> : undefined}>
      {adding && (
        <form onSubmit={add} className="flex flex-wrap items-end gap-2 mb-3 rounded-xl bg-mist p-3">
          <input className={`${smallInput} flex-1 basis-48`} placeholder="What needs doing?" value={text} onChange={(e) => setText(e.target.value)} aria-label="Task" autoFocus />
          <input type="date" className={`${smallInput} w-40`} value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
          <button type="submit" disabled={!text.trim()} className={btnDark}>Add</button>
          <button type="button" className={btnLight} onClick={() => setAdding(false)}>Cancel</button>
        </form>
      )}
      {list && open.length === 0 && done.length === 0 && <p className="text-[12px] text-muted">No tasks yet. Add one to keep track of the work.</p>}
      <ul>
        {[...open, ...done].map((t) => (
          <li key={t.id} className="flex items-center gap-3 py-2 border-t border-gray-100 first:border-t-0">
            <input type="checkbox" checked={t.done} onChange={() => toggle(t)} aria-label={`Done: ${t.text}`} className="w-4 h-4" />
            <p className={`flex-1 min-w-0 text-[12.25px] ${t.done ? "text-muted line-through" : ""}`}>{t.text}{t.assignee && <span className="ml-1.5 text-[10.5px] text-muted">· {t.assignee}</span>}</p>
            {t.due && !t.done && <span className="text-[11px] text-muted">{fmtDay(t.due)}</span>}
            {t.canDelete && <button onClick={() => remove(t)} className="text-[11px] text-muted hover:text-red-600">Delete</button>}
          </li>
        ))}
      </ul>
      {err && <p className="text-[12px] text-red-600 mt-2" role="alert">{err}</p>}
    </Card>
  );
};

const ProjectRoom = ({ id, me, onProjects, onMessages, initialOpenUpdate = false }: { id: number; me: Me; onProjects: () => void; onMessages: (id: number) => void; initialOpenUpdate?: boolean }) => {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [miles, setMiles] = useState<Milestone[]>([]);
  const [edit, setEdit] = useState({ stage: "", health: "green", target_date: "" });
  const [msg, setMsg] = useState("");
  const [unread, setUnread] = useState(0);
  const [files, setFiles] = useState<string | null>(null);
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
  useEffect(() => {
    if (d) loadConversation(me.user.id, d.project).then((c) => setUnread(c.unread));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.project.id]);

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
    ...(inRoom ? ([["qa", "QA checklist"]] as [string, string][]) : []),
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
            {inRoom && <button onClick={() => onMessages(p.id)} className="inline-flex items-center gap-1.5 min-h-[35px] px-[18px] rounded-[8.5px] bg-[#0f172a] text-white font-medium">Messages{unread > 0 && <span className="rounded-full bg-[#f97316] px-1.5 text-[10.5px]">{unread} new</span>}</button>}
            {inRoom && <button onClick={() => { setTool("updates"); setOpenUpdate((n) => n + 1); setTimeout(() => document.getElementById("team-tools")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }} className="text-[11px] font-medium text-[#c2410c] hover:underline">+ Weekly update</button>}
          </div>
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden mt-3"><i className="block h-full bg-plum" style={{ width: `${ph.allDone ? 100 : ((ph.current - 1) / ph.total) * 100 + (ph.list[ph.current - 1] ? (ph.list[ph.current - 1]!.doneCount / Math.max(ph.list[ph.current - 1]!.steps.length, 1)) * (100 / ph.total) : 0)}%` }} /></div>
          <p className="text-[10.5px] text-muted mt-1">{miles.length === 0 ? "No steps yet" : ph.allDone ? "All phases complete" : `Phase ${ph.current} of ${ph.total}: ${ph.list[ph.current - 1]?.name}`}</p>
          {p.payment_status && <p className="text-[10.5px] text-muted mt-1">Payment: {PAY_LABEL[p.payment_status]}</p>}
        </div>
      </section>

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

      <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start">
        <div className="space-y-3 min-w-0">
          {inRoom && <MySteps projectId={p.id} miles={miles} onChanged={load} />}
          {inRoom && <Tasks projectId={p.id} meId={me.user.id} />}
        </div>
        <div className="space-y-3 min-w-0">
          <NextSteps miles={miles} />
          {inRoom && (
            <Card title="Project files">
              <ul className="-mx-1">
                {([["docs", "Documents for the client"], ["files", "Final files for the client"], ...(moneyRole || d.canSeeMoney ? [["pay", "Payments"]] : [])] as [string, string][]).map(([k, label]) => (
                  <li key={k}><button onClick={() => setFiles(files === k ? null : k)} aria-expanded={files === k} className="w-full flex items-center justify-between gap-2 px-1 py-2.5 border-t border-gray-100 first:border-t-0 text-left hover:text-plum"><span className="font-medium">{label}</span><span className="text-muted">{files === k ? "−" : "›"}</span></button></li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
      {inRoom && files === "docs" && <ClientDocs projectId={p.id} />}
      {inRoom && files === "files" && <ClientFiles projectId={p.id} />}
      {files === "pay" && (moneyRole ? <Payments projectId={p.id} /> : d.canSeeMoney ? <MoneyCard id={p.id} canEdit={false} /> : null)}
    </div>
  );
};

export default ProjectRoom;
