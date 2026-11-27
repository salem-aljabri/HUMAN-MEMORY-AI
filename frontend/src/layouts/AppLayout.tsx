import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  Activity,
  Brain,
  Compass,
  Cpu,
  Database,
  FlaskConical,
  GitFork,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  PlusCircle,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/contexts/ToastContext";
import type { UserRole } from "@/types";
import { DemoWalkthroughDrawer } from "@/components/DemoWalkthroughDrawer";

export function AppLayout() {
  const { user, logout, loginDemo } = useAuth();
  const { lang, toggleLang, t } = useLanguage();
  const { notify } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);

  const ar = lang === "ar";
  const role = user?.role || "employee";

  const navItems = [
    { to: "/", label: t.nav.dashboard, icon: LayoutDashboard, roles: ["expert", "employee", "admin"] },
    { to: "/assistant", label: t.nav.assistant, icon: MessageSquareText, roles: ["expert", "employee", "admin"] },
    { to: "/knowledge", label: t.nav.knowledge, icon: Database, roles: ["expert", "employee", "admin"] },
    { to: "/capture", label: t.nav.capture, icon: PlusCircle, roles: ["expert", "admin"] },
    { to: "/extraction", label: t.nav.extraction, icon: Cpu, roles: ["expert", "admin"] },
    { to: "/related", label: t.nav.related, icon: GitFork, roles: ["expert", "employee", "admin"] },
    { to: "/evaluation", label: t.nav.evaluation, icon: Activity, roles: ["expert", "employee", "admin"] },
    { to: "/admin", label: t.nav.admin, icon: Settings, roles: ["admin"] },
  ].filter((item) => item.roles.includes(role));

  const handleRoleSwitch = async (newRole: UserRole) => {
    setSwitchingRole(true);
    try {
      await loginDemo(newRole);
      notify(
        ar ? `تم التبديل إلى حساب: ${t.roles[newRole]}` : `Switched to ${t.roles[newRole]} demo account`,
        "success"
      );
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setSwitchingRole(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#0B1120] text-slate-100">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 start-0 z-40 flex w-72 flex-col border-e border-slate-800/90 bg-[#111C32] transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : ar ? "translate-x-full lg:translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/90 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#38BDF8] text-white shadow-lg shadow-[#2563EB]/30">
              <Brain className="h-6 w-6" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-wide text-white">HUMAN MEMORY AI</div>
              <div className="text-[11px] text-[#38BDF8]">
                {ar ? "الذاكرة البشرية الذكية" : "Cognitive Memory"}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-[#2563EB] text-white shadow-md shadow-[#2563EB]/30"
                      : "text-slate-300 hover:bg-[#182745] hover:text-white"
                  }`
                }
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-800/90 p-4">
          <button
            type="button"
            onClick={() => setWalkthroughOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-2.5 text-xs font-semibold text-[#38BDF8] transition hover:bg-[#38BDF8]/20"
          >
            <Compass className="h-4 w-4" />
            {ar ? "جولة المحكّمين (7 خطوات)" : "7-Step Judge Tour"}
          </button>

          <div className="rounded-xl border border-slate-800 bg-[#0B1120]/80 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">{user?.full_name}</div>
                <div className="truncate text-[11px] text-slate-400">{user?.email}</div>
              </div>
              <span className="shrink-0 rounded-full border border-[#2563EB]/40 bg-[#2563EB]/15 px-2 py-0.5 text-[11px] font-semibold text-[#38BDF8]">
                {ar ? user?.role_display_ar : user?.role_display_en}
              </span>
            </div>

            {user?.is_demo_account && (
              <div className="mt-2.5 border-t border-slate-800 pt-2.5">
                <div className="mb-1.5 text-[10px] font-medium text-slate-400">{t.switchRole}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(["expert", "employee", "admin"] as UserRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={switchingRole || role === r}
                      onClick={() => handleRoleSwitch(r)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                        role === r
                          ? "bg-[#2563EB] text-white"
                          : "bg-slate-800/90 text-slate-300 hover:bg-slate-700"
                      }`}
                    >
                      {t.roles[r]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0B1120]/90 px-4 py-3 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-700 bg-[#111C32] p-2 text-slate-200 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-200 sm:flex">
              <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
              <span>
                {ar
                  ? "Demo Mode نشط: استرجاع دلالي محلي وبيانات تجريبية اصطناعية معلنة"
                  : "Demo Mode Active: Local semantic RAG & synthetic dataset"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-300 md:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" />
              {ar ? "مصادر معتمدة فقط" : "Verified Sources Only"}
            </span>

            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111C32] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-[#38BDF8]"
            >
              <Globe className="h-3.5 w-3.5 text-[#38BDF8]" />
              {ar ? "EN" : "عربي"}
            </button>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111C32] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/50 hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.logout}</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>

      <DemoWalkthroughDrawer open={walkthroughOpen} onClose={() => setWalkthroughOpen(false)} />
    </div>
  );
}
