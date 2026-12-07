import { useEffect, useState } from "react";
import { errorText, hub, type Project } from "./hubApi";
import ClientTab from "./ClientTab";

// Admin page: pick a project, then invite the client, reset their password or remove them.

const ClientAccess = () => {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [id, setId] = useState<number | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    hub<{ projects: Project[] }>("projects").then((r) => (r.ok && r.data ? setProjects(r.data.projects) : setError(errorText(r))));
  }, []);
  if (error) return <p className="text-red-600">{error}</p>;
  if (!projects) return <p className="text-muted">Loading…</p>;
  return (
    <div className="space-y-4">
      <div><h1>Client access</h1><p className="text-[14px] text-muted mt-0.5">Choose a project, then invite its client or manage their sign-in.</p></div>
      <select className="rounded-[8.5px] border border-black/10 bg-white px-3 min-h-[35px] max-w-md w-full" value={id ?? ""} onChange={(e) => setId(e.target.value ? Number(e.target.value) : null)} aria-label="Project">
        <option value="">Select a project…</option>
        {projects.map((p) => <option key={p.id} value={p.id}>{p.ref} · {p.title}</option>)}
      </select>
      {id !== null && <ClientTab key={id} projectId={id} part="access" />}
    </div>
  );
};

export default ClientAccess;
