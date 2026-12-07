// The 14 standard steps are grouped into 6 phases so everyone reads progress the same simple way.
// Works for both the staff milestone rows and the client portal rows (only n, name and status are needed).

export const PHASES: { name: string; steps: number[] }[] = [
  { name: "Getting started", steps: [1, 2, 3] },
  { name: "Research plan", steps: [4] },
  { name: "Research work", steps: [5, 6] },
  { name: "Results and writing", steps: [7, 8, 9] },
  { name: "Review and delivery", steps: [10, 11, 12] },
  { name: "Wrap-up", steps: [13, 14] },
];

type Row = { n: number; name: string; status: "not_started" | "in_progress" | "done" };
export type PhaseInfo = { name: string; state: "done" | "current" | "next"; steps: Row[]; doneCount: number };

export const phasesOf = (rows: Row[]): { list: PhaseInfo[]; current: number; total: number; allDone: boolean } => {
  const list: PhaseInfo[] = PHASES.map((p) => {
    const steps = rows.filter((r) => p.steps.includes(r.n));
    return { name: p.name, steps, doneCount: steps.filter((s) => s.status === "done").length, state: "next" as const };
  });
  const firstOpen = list.findIndex((p) => p.steps.length > 0 && p.doneCount < p.steps.length);
  const allDone = rows.length > 0 && firstOpen === -1;
  list.forEach((p, i) => {
    p.state = p.steps.length > 0 && p.doneCount === p.steps.length ? "done" : i === firstOpen ? "current" : "next";
  });
  return { list, current: allDone ? list.length : Math.max(firstOpen, 0) + 1, total: list.length, allDone };
};
