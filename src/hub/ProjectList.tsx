import { useCallback, useEffect, useState } from "react";
import { errorText, hub, type Me, type Project } from "./hubApi";
import { HEALTH_LABEL, HEALTH_STYLE, Pill, daysLeft, daysText, initials } from "./bits";
import { NewProject } from "./Projects";
import { phasesOf } from "./phases";

// The staff home: one row per project. Open a project to talk with the client and the team.

type Mile = { n: number; name: string; status: "not_started" | "in_progress" | "done" };

const ProjectList = ({ me, onOpen }: { me: Me; onOpen: (id: number) => void }) => {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [miles, setMiles] = useState<Record<number, Mile[]>>({});
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [show, setShow] = useState<"active" | "closed">("active");

  const load = useCallback(async () => {
    const r = await hub<{ projects: Project[] }>("projects");
    if (r.ok && r.data) setProjects(r.data.projects);
    else setError(errorText(r));
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);
  useEffect(() => {
    (projects ?? []).forEach((p) => {
      hub<{ milestones: Mile[] }>("milestones", { query: { id: String(p.id) } }).then((r) => r.ok && r.data && setMiles((m) => ({ ...m, [p.id]: r.data!.milestones })));
    });
  }, [projects]);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!projects) return <p className="text-muted">Loading…</p>;

  const isClosed = (p: Project) => (miles[p.id]?.length ?? 0) > 0 && miles[p.id]!.every((m) => m.status === "done");
  const active = projects.filter((p) => !isClosed(p));
  const closed = projects.filter(isClosed);
  const shown = show === "active" ? active : closed;
  const all = me.user.role === "management" || me.user.role === "finance";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1>Projects</h1>
          <p className="text-[14px] text-muted mt-0.5">Open a project to talk with the client and the team.</p>
        </div>
        {me.user.role === "management" && !adding && <button onClick={() => setAdding(true)} className="inline-flex items-center min-h-[35px] px-[21px] rounded-[8.5px] font-medium text-white bg-[#0f172a] shadow-sm">+ New project</button>}
      </div>

      {adding && <NewProject onCancel={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}

      <div className="flex gap-1.5" role="group" aria-label="Show">
        {([["active", "Active", active.length], ["closed", "Closed", closed.length]] as const).map(([k, label, n]) => (
          <button key={k} onClick={() => setShow(k)} aria-pressed={show === k} className={`min-h-[30px] px-3.5 rounded-[8.5px] font-medium ${show === k ? "bg-[#0f172a] text-white" : "text-slate-600 hover:bg-white"}`}>{label} {n}</button>
        ))}
      </div>

      <section className="bg-white border border-black/10 rounded-[14.5px] overflow-hidden">
        {projects.length === 0 && <p className="p-5 text-[12px] text-muted">{me.user.role === "management" ? "No projects yet. Create the first one with + New project." : "You are not on any project yet. Your lead or management will add you."}</p>}
        {projects.length > 0 && shown.length === 0 && <p className="p-5 text-[12px] text-muted">{show === "active" ? "No active projects." : "No closed projects yet."}</p>}
        {shown.map((p) => {
          const ph = phasesOf(miles[p.id] ?? []);
          const d = daysLeft(p.target_date);
          const pct = ph.allDone ? 100 : miles[p.id]?.length ? ((ph.current - 1) / ph.total) * 100 : 0;
          return (
            <button key={p.id} onClick={() => onOpen(p.id)} className="w-full text-left flex flex-wrap items-center gap-x-[14px] gap-y-2 px-[21px] py-[14px] border-t border-slate-100 first:border-t-0 hover:bg-[#fafaf7]">
              <div className="flex-1 basis-80 min-w-0">
                <p className="font-semibold truncate"><span className="text-[#c2410c]">{p.ref}</span> · {p.title}</p>
                <p className="text-[11px] text-muted truncate">{[p.client?.name ? `Client: ${p.client.name}` : null, p.unit || null].filter(Boolean).join(" · ") || "No client set"}</p>
              </div>
              <div className="flex items-center gap-1.5 w-40">
                {p.lead && <span className="w-[26px] h-[26px] shrink-0 rounded-full bg-[#e0e7ff] text-[#1e3a8a] flex items-center justify-center text-[10px] font-semibold" aria-hidden="true">{initials(p.lead)}</span>}
                <span className="text-muted truncate">{p.lead ?? "No lead yet"}</span>
              </div>
              <div className="w-[130px]">
                <div className="h-1.5 rounded-full bg-gray-200"><div className="h-1.5 rounded-full bg-[#f97316]" style={{ width: `${pct}%` }} /></div>
                <p className="text-[10.5px] text-muted mt-0.5">{ph.allDone ? "Complete" : miles[p.id]?.length ? `Phase ${ph.current} of ${ph.total}` : "No steps yet"}</p>
              </div>
              <Pill cls={HEALTH_STYLE[p.health]}>{HEALTH_LABEL[p.health]}</Pill>
              <span className={`w-24 text-right ${d !== null && d < 0 ? "text-red-700" : "text-muted"}`}>{d === null ? (all ? "No date" : "") : daysText(d)}</span>
            </button>
          );
        })}
      </section>
    </div>
  );
};

export default ProjectList;
