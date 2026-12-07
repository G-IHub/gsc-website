import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BookOpen, ChartColumn, FolderOpen, House, KeyRound, LogOut, ShieldCheck, UserCog, Users, type LucideIcon } from "lucide-react";
import { Btn, Field, inputClass } from "../admin/ui";
import { ROLE_LABEL, errorText, hub, type Me } from "../hub/hubApi";
import ProjectList from "../hub/ProjectList";
import Home from "../hub/Home";
import Library from "../hub/Library";
import Reports from "../hub/Reports";
import Team from "../hub/Team";
import ProjectRoom from "../hub/ProjectRoom";
import People from "../hub/People";
import AccessLog from "../hub/AccessLog";
import Account from "../hub/Account";
import ClientAccess from "../hub/ClientAccess";

// Genomac Research Hub: private, staff only. Not linked anywhere on the site and kept out of search results.
// Every call goes to /api/hub, which decides what each person may see; this page only shows what comes back.

type View = { name: "home" | "projects" | "admin" | "clients" | "library" | "reports" | "team" | "people" | "log" | "account" } | { name: "project"; id: number; tab?: string };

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
  const [view, setView] = useState<View>({ name: "projects" });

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
    setView({ name: "projects" });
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
  // Simple menu: Projects, People (management), My account. Everything else sits behind one Admin link.
  const main: Item[] = [
    { key: "projects", label: limited ? "My projects" : "Projects", icon: FolderOpen, go: { name: "projects" } },
    ...(isMgmt ? ([{ key: "people", label: "People", icon: UserCog, go: { name: "people" } }] as Item[]) : []),
    { key: "account", label: "My account", icon: KeyRound, go: { name: "account" } },
  ];
  const inAdmin = ["admin", "clients", "home", "library", "reports", "team", "log"].includes(section);
  const adminCards: { label: string; note: string; icon: LucideIcon; go: View; show: boolean }[] = [
    { label: "Dashboard", note: "Portfolio overview and what needs attention", icon: House, go: { name: "home" }, show: true },
    { label: "Client access", note: "Invite a client and manage their sign-in", icon: KeyRound, go: { name: "clients" }, show: !limited },
    { label: "Reports and KPIs", note: "Delivery, money and quality figures", icon: ChartColumn, go: { name: "reports" }, show: !limited },
    { label: "Resource library", note: "Templates, guides and shared documents", icon: BookOpen, go: { name: "library" }, show: true },
    { label: "Team", note: "Who is on which project", icon: Users, go: { name: "team" }, show: !limited },
    { label: "Access log", note: "Who opened sensitive information", icon: ShieldCheck, go: { name: "log" }, show: isMgmt },
  ];
  const NavItem = ({ it }: { it: Item }) => (
    <button
      onClick={() => setView(it.go!)}
      aria-current={section === it.key ? "page" : undefined}
      className={`hub-nav w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] py-[7px] rounded-[8.5px] text-left whitespace-nowrap font-medium transition-colors ${section === it.key ? "bg-[#f97316] text-white shadow-md" : "text-white/80 hover:text-white hover:bg-white/10"}`}
    >
      <it.icon size={14} strokeWidth={1.8} aria-hidden="true" /> {it.label}
    </button>
  );
  const initialsOf = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

  return (
    <div className="hub-root min-h-screen bg-[#FAFAF7]">
      <div className="hub-frame md:flex min-h-screen">
        {/* sidebar */}
        <aside className="hub-side md:w-56 md:shrink-0 bg-[#0f172a] flex flex-col gap-4 p-3.5 md:sticky md:top-0 md:self-start md:h-screen md:overflow-y-auto">
          <div className="flex items-center gap-2.5 px-1 pt-1">
            <img src="/os-icon.png" alt="" className="w-[31.5px] h-[31.5px] object-contain" />
            <div className="leading-tight">
              <p className="text-[17.5px] font-bold text-white">Omicsboard</p>
              <p className="text-[10.5px] text-slate-400">Research hub · Staff</p>
            </div>
          </div>
          <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible" aria-label="Hub">
            {main.map((it) => <NavItem key={it.key} it={it} />)}
          </nav>
          <div className="md:mt-auto flex flex-col gap-3 border-t border-slate-800 pt-4">
            <button onClick={() => setView({ name: "admin" })} aria-current={inAdmin ? "page" : undefined} className={`text-left text-[11px] px-[10.5px] hover:text-white ${inAdmin ? "text-white font-medium" : "text-slate-400"}`}>Admin: dashboard, reports, library</button>
            <div className="flex items-center gap-2.5">
              <span className="w-[31.5px] h-[31.5px] shrink-0 rounded-full bg-[#f97316] text-white flex items-center justify-center text-[10.5px] font-semibold" aria-hidden="true">{initialsOf(me.user.name)}</span>
              <div className="leading-tight min-w-0">
                <p className="text-[12px] font-medium text-white truncate">{me.user.name}</p>
                <p className="text-[10.5px] text-slate-400 truncate">{ROLE_LABEL[role] ?? role}</p>
              </div>
            </div>
            <button onClick={signOut} className="hub-nav w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] rounded-[8.5px] text-left text-red-400 hover:bg-white/10 font-medium"><LogOut size={14} strokeWidth={1.8} aria-hidden="true" /> Sign out</button>
          </div>
        </aside>

        {/* main column */}
        <div className="flex-1 min-w-0 flex flex-col">
          <main className="hub-panel flex-1 bg-transparent px-4 md:px-6 py-5 min-w-0">
            {view.name === "admin" && (
              <div className="space-y-4">
                <div><h1>Admin</h1><p className="text-[14px] text-muted mt-0.5">The less common pages, all in one place.</p></div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {adminCards.filter((c) => c.show).map((c) => (
                    <button key={c.label} onClick={() => setView(c.go)} className="text-left bg-white border border-black/10 rounded-[14.5px] px-[21px] py-[17.5px] hover:shadow-sm flex gap-3 items-start">
                      <span className="w-9 h-9 shrink-0 rounded-[8.5px] bg-[#f97316] text-white flex items-center justify-center"><c.icon size={16} strokeWidth={1.8} aria-hidden="true" /></span>
                      <span><span className="block font-semibold text-ink">{c.label}</span><span className="block text-[11px] text-muted mt-0.5">{c.note}</span></span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {view.name === "clients" && !limited && <ClientAccess />}
            {view.name === "home" && <Home me={me} onOpen={(id, tab) => setView({ name: "project", id, tab })} onAll={() => setView({ name: "projects" })} onReports={() => setView({ name: "reports" })} onPeople={() => setView({ name: "people" })} onTeam={() => setView({ name: "team" })} />}
            {view.name === "projects" && <ProjectList me={me} onOpen={(id) => setView({ name: "project", id })} />}
            {view.name === "project" && <ProjectRoom key={`${view.id}-${view.tab ?? ""}`} id={view.id} me={me} onProjects={() => setView({ name: "projects" })} initialOpenUpdate={view.tab === "updates"} />}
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
