import { hub, type Project } from "./hubApi";

// Messages across all of a person's projects. "Unread" is remembered in this browser only (no server change):
// anything from someone else newer than the last time this person opened that conversation.

export type ThreadItem = { key: string; at: string; kind: "client" | "team" | "note"; who: string; mine: boolean; text: string };
export type Conversation = { project: Project; last: ThreadItem | null; unread: number };

const key = (meId: number, projectId: number) => `hub-seen-${meId}-${projectId}`;
export const markSeen = (meId: number, projectId: number) => {
  try { localStorage.setItem(key(meId, projectId), new Date().toISOString()); } catch { /* private mode: ignore */ }
};
const seenAt = (meId: number, projectId: number) => {
  try { return localStorage.getItem(key(meId, projectId)) ?? ""; } catch { return ""; }
};

type CM = { id: number; at: string; text: string; from: "client" | "team"; who: string; mine: boolean };
type Note = { id: number; author_id: number | null; author: string | null; text: string; at: string };

export const loadConversation = async (meId: number, project: Project): Promise<Conversation> => {
  const [m, n] = await Promise.all([
    hub<{ messages: CM[] }>("client-messages", { query: { id: String(project.id) } }),
    hub<{ comments: Note[] }>("comments", { query: { id: String(project.id) } }),
  ]);
  const items: ThreadItem[] = [
    ...(m.ok && m.data ? m.data.messages.map((x): ThreadItem => ({ key: `m${x.id}`, at: x.at, kind: x.from, who: x.who, mine: x.mine, text: x.text })) : []),
    ...(n.ok && n.data ? n.data.comments.map((c): ThreadItem => ({ key: `n${c.id}`, at: c.at, kind: "note", who: c.author ?? "Team", mine: c.author_id === meId, text: c.text })) : []),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const seen = seenAt(meId, project.id);
  return { project, last: items[items.length - 1] ?? null, unread: items.filter((i) => !i.mine && i.at > seen).length };
};

export const loadInbox = async (meId: number): Promise<Conversation[]> => {
  const r = await hub<{ projects: Project[] }>("projects");
  if (!r.ok || !r.data) return [];
  const list = await Promise.all(r.data.projects.map((p) => loadConversation(meId, p)));
  return list.sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? ""));
};
