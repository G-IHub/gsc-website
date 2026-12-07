import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BookOpen, ChartColumn, FolderOpen, House, KeyRound, ShieldCheck, UserCog, Users, type LucideIcon } from "lucide-react";
import { Btn, Field, inputClass } from "../admin/ui";
import { ROLE_LABEL, errorText, hub, type Me } from "../hub/hubApi";
import Projects from "../hub/Projects";
import Home from "../hub/Home";
import Library from "../hub/Library";
import Reports from "../hub/Reports";
import Team from "../hub/Team";
import ProjectPage from "../hub/ProjectPage";
import People from "../hub/People";
import AccessLog from "../hub/AccessLog";
import Account from "../hub/Account";

// Genomac Research Hub: private, staff only. Not linked anywhere on the site and kept out of search results.
// Every call goes to /api/hub, which decides what each person may see; this page only shows what comes back.

type View = { name: "home" | "projects" | "library" | "reports" | "team" | "people" | "log" | "account" } | { name: "project"; id: number; tab?: "overview" | "workspace" | "qa" | "client" | "access" };

const SignIn = ({ onDone }: { onDone: () => void }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await hub("login", { method: "POST", body: { email, password } });
    setBusy(false);
    if (r.ok) onDone();
    else setError(errorText(r));
  };

  return (
    <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-3xl border border-gray-200/80 p-8 shadow-xl shadow-plum/5">
      <img src="/os-wordmark.png" alt="Omicsboard" className="h-7 w-auto mb-4" />
      <p className="text-xs font-bold tracking-widest uppercase text-magenta-dark">Staff only</p>
      <h1 className="text-2xl text-plum mt-1">Genomac Research Hub</h1>
      <p className="text-sm text-muted mt-1 mb-6">Sign in with your own account.</p>
      <div className="space-y-4">
        <Field label="Email">
          <input type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Password">
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
        </Field>
      </div>
      {error && <p className="text-sm text-red-600 mt-3" role="alert">{error}</p>}
      <button
        type="submit"
        disabled={busy || !email || !password}
        className="mt-5 w-full bg-magenta hover:bg-magenta-dark disabled:opacity-60 text-white py-3 rounded-xl text-sm font-medium transition-colors"
      >
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
};

const Hub = () => {
  const [me, setMe] = useState<Me | null | "loading" | "off">("loading");
  const [view, setView] = useState<View>({ name: "home" });

  useEffect(() => {
    document.title = "Research Hub — GSC";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const load = useCallback(async () => {
    const r = await hub<{ user: Me["user"]; canSeeMoney: boolean }>("me");
    if (r.ok && r.data) setMe({ user: r.data.user, canSeeMoney: r.data.canSeeMoney });
    else setMe(r.status === 503 ? "off" : null);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const signOut = async () => {
    await hub("logout", { method: "POST" });
    setMe(null);
    setView({ name: "home" });
  };

  if (me === "loading") return <div className="hub-root min-h-screen bg-mist" />;
  if (me === "off" || me === null) {
    return (
      <div className="hub-root min-h-screen bg-mist flex items-center justify-center p-4">
        {me === "off" ? (
          <p className="text-muted text-center">The Research Hub is not switched on yet.</p>
        ) : (
          <SignIn onDone={load} />
        )}
      </div>
    );
  }

  const role = me.user.role;
  const isMgmt = role === "management";
  const limited = role === "member" || role === "coordinator"; // team members and coordinators get the shorter menu
  const section = view.name === "project" ? "projects" : view.name;

  type Item = { key: string; label: string; icon: LucideIcon; go?: View; soon?: boolean };
  const main: Item[] = [
    { key: "home", label: "Home", icon: House, go: { name: "home" } },
    { key: "projects", label: limited ? "My projects" : "Projects", icon: FolderOpen, go: { name: "projects" } },
    { key: "library", label: "Resource library", icon: BookOpen, go: { name: "library" } },
    ...(limited ? [] : ([
      { key: "reports", label: "Reports and KPIs", icon: ChartColumn, go: { name: "reports" } },
      { key: "team", label: "Team", icon: Users, go: { name: "team" } },
    ] as Item[])),
  ];
  const admin: Item[] = [
    ...(isMgmt ? ([
      { key: "people", label: "People", icon: UserCog, go: { name: "people" } },
      { key: "log", label: "Access log", icon: ShieldCheck, go: { name: "log" } },
    ] as Item[]) : []),
    { key: "account", label: "My account", icon: KeyRound, go: { name: "account" } },
  ];
  const NavItem = ({ it }: { it: Item }) => (
    <button
      onClick={() => setView(it.go!)}
      aria-current={section === it.key ? "page" : undefined}
      className={`hub-nav w-full flex items-center min-h-[44px] px-3 rounded-[10px] text-left whitespace-nowrap font-medium transition-colors ${section === it.key ? "bg-[#1e293b] text-white border-l-[3px] border-magenta" : "text-slate-300 hover:text-white hover:bg-white/5"}`}
    >
      {it.label}
    </button>
  );
  const initialsOf = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

  return (
    <div className="hub-root min-h-screen bg-[#FAFAF7]">
      <div className="hub-frame md:flex min-h-screen">
        {/* sidebar */}
        <aside className="hub-side md:w-64 md:shrink-0 bg-[#0f172a] flex flex-col gap-6 p-4 md:sticky md:top-0 md:self-start md:h-screen md:overflow-y-auto">
          <div className="flex flex-col gap-2.5">
            <div className="bg-white rounded-xl px-3 py-2.5"><img src="/os-wordmark.png" alt="Omicsboard" className="h-[34px] w-auto" /></div>
            <p className="text-[12px] font-semibold tracking-[1.5px] uppercase text-orange-400">Research hub · Staff</p>
          </div>
          <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible" aria-label="Hub">
            {main.map((it) => <NavItem key={it.key} it={it} />)}
            {admin.map((it) => <NavItem key={it.key} it={it} />)}
          </nav>
          <div className="md:mt-auto flex flex-col gap-3 border-t border-slate-800 pt-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 shrink-0 rounded-full bg-slate-800 text-orange-300 flex items-center justify-center text-[13px] font-semibold" aria-hidden="true">{initialsOf(me.user.name)}</span>
              <div className="leading-tight min-w-0">
                <p className="text-[13px] font-medium text-white truncate">{me.user.name}</p>
                <p className="text-[12px] text-slate-400 truncate">{ROLE_LABEL[role] ?? role}</p>
              </div>
            </div>
            <button onClick={signOut} className="text-left text-[13px] text-slate-300 hover:text-white min-h-[24px]">Sign out</button>
          </div>
        </aside>

        {/* main column */}
        <div className="flex-1 min-w-0 flex flex-col">
          <main className="hub-panel flex-1 bg-transparent px-4 md:px-8 py-6 md:py-7 min-w-0">
            {view.name === "home" && <Home me={me} onOpen={(id, tab) => setView({ name: "project", id, tab })} onAll={() => setView({ name: "projects" })} onReports={() => setView({ name: "reports" })} onPeople={() => setView({ name: "people" })} onTeam={() => setView({ name: "team" })} />}
            {view.name === "projects" && <Projects me={me} onOpen={(id) => setView({ name: "project", id })} />}
            {view.name === "project" && <ProjectPage key={`${view.id}-${view.tab ?? ""}`} id={view.id} initialTab={view.tab} me={me} onHome={() => setView({ name: "home" })} onProjects={() => setView({ name: "projects" })} />}
            {view.name === "library" && <Library />}
            {view.name === "reports" && !limited && <Reports me={me} />}
            {view.name === "team" && !limited && <Team me={me} />}
            {view.name === "people" && isMgmt && <People me={me} />}
            {view.name === "log" && isMgmt && <AccessLog />}
            {view.name === "account" && <Account />}
          </main>
        </div>
      </div>
    </div>
  );
};

export default Hub;
