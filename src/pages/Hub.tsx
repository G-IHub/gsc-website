import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BookOpen, ChartColumn, MessageSquare, FolderOpen, House, KeyRound, LogOut, ShieldCheck, UserCog, Users, type LucideIcon } from "lucide-react";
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
import MessagesPage from "../hub/MessagesPage";
import { loadInbox } from "../hub/inbox";

// Genomac Research Hub: private, staff only. Not linked anywhere on the site and kept out of search results.
// Every call goes to /api/hub, which decides what each person may see; this page only shows what comes back.

type View = { name: "home" | "projects" | "messages" | "admin" | "clients" | "library" | "reports" | "team" | "people" | "log" | "account" } | { name: "project"; id: number; tab?: string } | { name: "messages"; id?: number };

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
  const [unread, setUnread] = useState(0);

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

  const meId = me !== "loading" && me !== "off" && me ? me.user.id : null;
  const refreshUnread = useCallback(async () => {
    if (meId === null) return;
    const l = await loadInbox(meId);
    setUnread(l.reduce((n, c) => n + c.unread, 0));
  }, [meId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshUnread();
    const t = setInterval(refreshUnread, 60000);
    return () => clearInterval(t);
  }, [refreshUnread]);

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
  // Simple menu: Projects, People (management), My account. Everything else sits behind one Admin link.
  const main: Item[] = [
    { key: "home", label: "Home", icon: House, go: { name: "home" } },
    { key: "projects", label: limited ? "My projects" : "Projects", icon: FolderOpen, go: { name: "projects" } },
    ...(isMgmt ? ([{ key: "people", label: "People", icon: UserCog, go: { name: "people" } }] as Item[]) : []),
    { key: "messages", label: "Messages", icon: MessageSquare, go: { name: "messages" } },
    { key: "library", label: "Resource library", icon: BookOpen, go: { name: "library" } },
    { key: "account", label: "My account", icon: KeyRound, go: { name: "account" } },
  ];
  const inAdmin = ["clients", "reports", "team", "log"].includes(section);
  const adminNav: { label: string; key: string; icon: LucideIcon; go: View; show: boolean }[] = [
    { label: "Client access", key: "clients", icon: KeyRound, go: { name: "clients" }, show: !limited },
    { label: "Reports and KPIs", key: "reports", icon: ChartColumn, go: { name: "reports" }, show: !limited },
    { label: "Team", key: "team", icon: Users, go: { name: "team" }, show: !limited },
    { label: "Access log", key: "log", icon: ShieldCheck, go: { name: "log" }, show: isMgmt },
  ];
  const NavItem = ({ it }: { it: Item }) => (
    <button
      onClick={() => setView(it.go!)}
      aria-current={section === it.key ? "page" : undefined}
      className={`hub-nav w-full flex items-center gap-[10.5px] min-h-[35px] px-[10.5px] py-[7px] rounded-[8.5px] text-left whitespace-nowrap font-medium transition-colors ${section === it.key ? "bg-[#f97316] text-white shadow-md" : "text-white/80 hover:text-white hover:bg-white/10"}`}
    >
      <it.icon size={14} strokeWidth={1.8} aria-hidden="true" /> {it.label}
      {it.key === "messages" && unread > 0 && <span className={`ml-auto rounded-full px-[7px] text-[10.5px] font-semibold ${section === "messages" ? "bg-white text-[#c2410c]" : "bg-[#f97316] text-white"}`}>{unread}</span>}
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
          {!limited && (
          <div className="flex rounded-[8.5px] bg-white/10 p-0.5" role="group" aria-label="View">
            {([["Projects", false, { name: "home" }], ["Admin", true, { name: "clients" }]] as [string, boolean, View][]).map(([label, isAdm, go]) => (
              <button key={label} onClick={() => setView(go)} aria-pressed={inAdmin === isAdm} className={`flex-1 min-h-[30px] rounded-[7px] text-[12px] font-medium ${inAdmin === isAdm ? "bg-white text-[#0f172a] shadow-sm" : "text-white/80 hover:text-white"}`}>{label}</button>
            ))}
          </div>
          )}
          <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible" aria-label="Hub">
            {inAdmin ? adminNav.filter((c) => c.show).map((c) => <NavItem key={c.key} it={{ key: c.key, label: c.label, icon: c.icon, go: c.go }} />) : main.map((it) => <NavItem key={it.key} it={it} />)}
          </nav>
          <div className="md:mt-auto flex flex-col gap-3 border-t border-slate-800 pt-4">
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
            {view.name === "clients" && !limited && <ClientAccess />}
            {view.name === "home" && <Home me={me} onOpen={(id, tab) => setView({ name: "project", id, tab })} onAll={() => setView({ name: "projects" })} onReports={() => setView({ name: "reports" })} onPeople={() => setView({ name: "people" })} onTeam={() => setView({ name: "team" })} />}
            {view.name === "projects" && <ProjectList me={me} onOpen={(id) => setView({ name: "project", id })} />}
            {view.name === "project" && <ProjectRoom key={`${view.id}-${view.tab ?? ""}`} id={view.id} me={me} onProjects={() => setView({ name: "projects" })} initialOpenUpdate={view.tab === "updates"} onMessages={(id) => setView({ name: "messages", id })} />}
            {view.name === "messages" && <MessagesPage key={view.id ?? "all"} me={me} initialId={view.id} onOpenProject={(id) => setView({ name: "project", id })} onSeen={refreshUnread} />}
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
