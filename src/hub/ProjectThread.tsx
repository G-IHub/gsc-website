import { useCallback, useEffect, useState, type FormEvent } from "react";
import { smallInput } from "../admin/ui";
import { errorText, hub } from "./hubApi";
import { initials } from "./bits";
import { markSeen } from "./inbox";

// One project's conversation: client messages and private team notes in one thread.

type ClientMsg = { id: number; at: string; text: string; from: "client" | "team"; who: string; mine: boolean };
type Note = { id: number; author_id: number | null; author: string | null; text: string; at: string; canDelete: boolean };
type Item = { key: string; at: string; kind: "client" | "team" | "note"; who: string; mine: boolean; text: string; noteId?: number; canDelete?: boolean };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const ProjectThread = ({ projectId, meId, canPost }: { projectId: number; meId: number; canPost: boolean }) => {
  const [msgs, setMsgs] = useState<ClientMsg[] | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [text, setText] = useState("");
  const [teamOnly, setTeamOnly] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { markSeen(meId, projectId); }, [projectId, meId, msgs, notes]);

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
    <section className="bg-white border border-black/10 rounded-[14.5px] flex flex-col h-full min-h-[460px]">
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


export default ProjectThread;
