import { useState } from "react";
import {
  Brain,
  Compass,
  FlaskConical,
  Globe,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/contexts/ToastContext";
import type { UserRole } from "@/types";

export function LoginPage() {
  const { login, register, loginDemo } = useAuth();
  const { lang, toggleLang, t } = useLanguage();
  const { notify } = useToast();
  const ar = lang === "ar";

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("expert@humanmemory.ai");
  const [password, setPassword] = useState("Expert@2026");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register({ email, full_name: fullName, password });
      }
      notify(ar ? "مرحبًا بك في HUMAN MEMORY AI" : "Welcome to HUMAN MEMORY AI", "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleExploreDemo = async (role: UserRole = "expert") => {
    setBusy(true);
    try {
      await loginDemo(role);
      notify(
        ar ? "تم تفعيل وضع العرض التوضيحي للمحكّمين" : "Demo Mode activated for judges",
        "success"
      );
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0B1120] px-4 py-10">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none absolute -top-40 start-1/4 h-96 w-96 rounded-full bg-[#2563EB]/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 end-1/4 h-96 w-96 rounded-full bg-[#38BDF8]/10 blur-3xl" />

      <div className="absolute top-4 end-4">
        <button
          type="button"
          onClick={toggleLang}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111C32] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-[#38BDF8]"
        >
          <Globe className="h-4 w-4 text-[#38BDF8]" />
          {ar ? "English" : "العربية"}
        </button>
      </div>

      <div className="relative z-10 grid w-full max-w-5xl items-center gap-8 lg:grid-cols-12">
        {/* Left Hero / Value Proposition */}
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/30 bg-[#111C32] px-3.5 py-1.5 text-xs font-medium text-[#38BDF8]">
            <Sparkles className="h-3.5 w-3.5" />
            {ar ? "هاكاثون شراع 2026 — منصة الذاكرة المعرفية المؤسسية" : "Sheraa Hackathon 2026 — Institutional Cognitive Memory"}
          </div>

          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#38BDF8] text-white shadow-xl shadow-[#2563EB]/30">
              <Brain className="h-8 w-8" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                HUMAN MEMORY AI
              </h1>
              <p className="text-sm font-medium text-[#38BDF8]">{t.brandArabic}</p>
            </div>
          </div>

          <p className="text-base leading-relaxed text-slate-300">
            {ar
              ? "منصة ذكاء اصطناعي تحوّل الخبرات العملية الموجودة في عقول الخبراء إلى أصول معرفية منظمة ومترابطة ومعتمدة بشريًا، مع مساعد معرفي يجيب بالمصادر فقط ويمنع الهلوسة."
              : "An enterprise AI platform transforming undocumented operational expertise into structured, human-approved institutional memory with strictly source-grounded RAG."}
          </p>

          <p className="text-xs font-semibold tracking-wider text-slate-400">
            Every Experience Becomes Knowledge. Every Knowledge Saves Time.
          </p>

          {/* Primary Explore Demo CTA */}
          <div className="rounded-2xl border border-[#2563EB]/40 bg-gradient-to-br from-[#111C32] to-[#182745] p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Compass className="h-5 w-5 text-[#38BDF8]" />
                {ar ? "تجربة فورية للجنة التحكيم (بدون تسجيل)" : "Instant Judge Access (No Setup Required)"}
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] text-amber-300">
                <FlaskConical className="h-3 w-3" />
                Demo Mode
              </span>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleExploreDemo("expert")}
              className="btn-primary w-full py-3 text-base"
            >
              <Sparkles className="h-5 w-5" />
              {t.exploreDemo}
            </button>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExploreDemo("expert")}
                className="btn-secondary py-2 text-xs"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
                {ar ? "دخول كخبير" : "Expert Demo"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExploreDemo("employee")}
                className="btn-secondary py-2 text-xs"
              >
                <Users className="h-3.5 w-3.5 text-emerald-400" />
                {ar ? "دخول كموظف" : "Employee Demo"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExploreDemo("admin")}
                className="btn-secondary py-2 text-xs"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                {ar ? "دخول كمدير" : "Admin Demo"}
              </button>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="card-surface p-6 lg:col-span-5">
          <div className="mb-5 flex rounded-xl bg-[#0B1120] p-1">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                mode === "login" ? "bg-[#2563EB] text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              {ar ? "تسجيل الدخول" : "Sign In"}
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                mode === "register" ? "bg-[#2563EB] text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              {ar ? "حساب جديد (موظف)" : "Register (Employee)"}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  {ar ? "الاسم الكامل" : "Full Name"}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="input-dark"
                  placeholder={ar ? "م. محمد العلي" : "Eng. Mohammed Al-Ali"}
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {ar ? "البريد الإلكتروني" : "Email Address"}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-dark"
                dir="ltr"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {ar ? "كلمة المرور" : "Password"}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-dark"
                dir="ltr"
              />
            </div>

            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
              <Lock className="h-4 w-4" />
              {busy ? t.common.loading : mode === "login" ? (ar ? "دخول" : "Sign In") : ar ? "إنشاء الحساب" : "Create Account"}
            </button>
          </form>

          <div className="mt-5 rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3 text-[11px] text-slate-400">
            <div className="mb-1 font-semibold text-slate-300">
              {ar ? "بيانات الدخول التجريبية:" : "Demo Credentials:"}
            </div>
            <div dir="ltr" className="space-y-0.5 font-mono">
              <div>expert@humanmemory.ai / Expert@2026</div>
              <div>employee@humanmemory.ai / Employee@2026</div>
              <div>admin@humanmemory.ai / Admin@2026</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
