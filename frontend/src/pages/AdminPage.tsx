import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Building2,
  Cpu,
  Database,
  Plus,
  Settings,
  Shield,
  Users,
} from "lucide-react";
import { api } from "@/services/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/contexts/ToastContext";
import type { UserRole } from "@/types";
import { StatusBadge } from "@/components/StatusBadge";

export function AdminPage() {
  const { lang } = useLanguage();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const ar = lang === "ar";

  const [tab, setTab] = useState<"users" | "departments" | "experiences" | "logs" | "ai">("users");
  const [newDept, setNewDept] = useState({ name: "", name_ar: "", name_en: "", description: "" });

  const { data: users = [] } = useQuery({ queryKey: ["admin-users"], queryFn: api.getUsers });
  const { data: roles = [] } = useQuery({ queryKey: ["admin-roles"], queryFn: api.getRoles });
  const { data: departments = [] } = useQuery({ queryKey: ["departments"], queryFn: api.getDepartments });
  const { data: experiences = [] } = useQuery({ queryKey: ["experiences-all"], queryFn: () => api.listExperiences() });
  const { data: logs = [] } = useQuery({ queryKey: ["admin-logs"], queryFn: api.getActivityLogs });
  const { data: aiStatus } = useQuery({ queryKey: ["admin-ai-status"], queryFn: api.getAIStatus });

  const roleMut = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole }) =>
      api.updateUserRole(userId, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-logs"] });
      notify(ar ? "تم تحديث صلاحية المستخدم" : "User role updated", "success");
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const deptMut = useMutation({
    mutationFn: () => api.createDepartment(newDept),
    onSuccess: () => {
      setNewDept({ name: "", name_ar: "", name_en: "", description: "" });
      queryClient.invalidateQueries({ queryKey: ["departments"] });
      notify(ar ? "تمت إضافة القسم بنجاح" : "Department added", "success");
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const tabs = [
    { id: "users", label: ar ? "المستخدمون والأدوار" : "Users & Roles", icon: Users },
    { id: "departments", label: ar ? "الأقسام" : "Departments", icon: Building2 },
    { id: "experiences", label: ar ? "الخبرات" : "Experiences", icon: Database },
    { id: "logs", label: ar ? "سجلات الأنشطة" : "Activity Logs", icon: Activity },
    { id: "ai", label: ar ? "إعدادات الذكاء الاصطناعي" : "AI & Connectivity", icon: Cpu },
  ] as const;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white">
          <Settings className="h-6 w-6 text-[#38BDF8]" />
          {ar ? "إدارة النظام والحوكمة" : "System Administration"}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {ar
            ? "إدارة المستخدمين والأدوار والأقسام وسجلات التدقيق وحالة الاتصال بمزودي الذكاء الاصطناعي."
            : "Manage users, RBAC roles, departments, audit logs, and AI provider connectivity."}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-[#2563EB] text-white"
                  : "border border-slate-800 bg-[#111C32] text-slate-300 hover:border-[#38BDF8]/50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "users" && (
        <div className="space-y-6">
          <div className="card-surface overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-800 bg-[#0B1120]/60 text-xs text-slate-400">
                <tr>
                  <th className="p-4 text-start">{ar ? "الاسم" : "Name"}</th>
                  <th className="p-4 text-start">{ar ? "البريد الإلكتروني" : "Email"}</th>
                  <th className="p-4 text-start">{ar ? "الدور" : "Role"}</th>
                  <th className="p-4 text-start">{ar ? "الحالة" : "Status"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="p-4 font-semibold text-white">{u.full_name}</td>
                    <td className="p-4 font-mono text-xs text-slate-300" dir="ltr">{u.email}</td>
                    <td className="p-4">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          roleMut.mutate({ userId: u.id, role: e.target.value as UserRole })
                        }
                        className="input-dark w-36 py-1.5 text-xs"
                      >
                        <option value="expert">{ar ? "خبير" : "Expert"}</option>
                        <option value="employee">{ar ? "موظف" : "Employee"}</option>
                        <option value="admin">{ar ? "مدير" : "Admin"}</option>
                      </select>
                    </td>
                    <td className="p-4">
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs text-emerald-300">
                        {u.is_active ? (ar ? "نشط" : "Active") : ar ? "معطل" : "Inactive"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {roles.map((r) => (
              <div key={r.id} className="card-surface p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Shield className="h-4 w-4 text-[#38BDF8]" />
                  {ar ? r.display_name_ar : r.display_name_en} ({r.name})
                </div>
                <p className="mt-1.5 text-xs text-slate-400">{r.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "departments" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="card-surface space-y-3 p-5 lg:col-span-7">
            <h2 className="text-sm font-bold text-white">{ar ? "الأقسام المعتمدة" : "Departments"}</h2>
            {departments.map((d) => (
              <div key={d.id} className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3.5">
                <div className="text-sm font-bold text-white">
                  {d.name_ar} — <span className="text-[#38BDF8]">{d.name_en}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{d.description}</p>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              deptMut.mutate();
            }}
            className="card-surface space-y-3 p-5 lg:col-span-5"
          >
            <h2 className="text-sm font-bold text-white">{ar ? "إضافة قسم جديد" : "Add Department"}</h2>
            <input
              required
              placeholder="Slug (e.g. safety)"
              value={newDept.name}
              onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
              className="input-dark"
            />
            <input
              required
              placeholder={ar ? "الاسم بالعربية" : "Arabic Name"}
              value={newDept.name_ar}
              onChange={(e) => setNewDept({ ...newDept, name_ar: e.target.value })}
              className="input-dark"
            />
            <input
              required
              placeholder={ar ? "الاسم بالإنجليزية" : "English Name"}
              value={newDept.name_en}
              onChange={(e) => setNewDept({ ...newDept, name_en: e.target.value })}
              className="input-dark"
            />
            <textarea
              rows={2}
              placeholder={ar ? "الوصف" : "Description"}
              value={newDept.description}
              onChange={(e) => setNewDept({ ...newDept, description: e.target.value })}
              className="input-dark"
            />
            <button type="submit" disabled={deptMut.isPending} className="btn-primary w-full">
              <Plus className="h-4 w-4" />
              {ar ? "إضافة القسم" : "Create Department"}
            </button>
          </form>
        </div>
      )}

      {tab === "experiences" && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-slate-800 bg-[#0B1120]/60 text-xs text-slate-400">
              <tr>
                <th className="p-4 text-start">{ar ? "العنوان" : "Title"}</th>
                <th className="p-4 text-start">{ar ? "الخبير" : "Expert"}</th>
                <th className="p-4 text-start">{ar ? "القسم" : "Department"}</th>
                <th className="p-4 text-start">{ar ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {experiences.map((exp) => (
                <tr key={exp.id}>
                  <td className="p-4">
                    <Link
                      to={exp.status === "approved" ? `/knowledge/${exp.id}` : `/extraction/${exp.id}`}
                      className="font-semibold text-white hover:text-[#38BDF8]"
                    >
                      {exp.title}
                    </Link>
                  </td>
                  <td className="p-4 text-xs text-slate-300">{exp.expert_name}</td>
                  <td className="p-4 text-xs text-slate-400">
                    {ar ? exp.department_name_ar : exp.department_name_en}
                  </td>
                  <td className="p-4">
                    <StatusBadge status={exp.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "logs" && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-slate-800 bg-[#0B1120]/60 text-slate-400">
              <tr>
                <th className="p-3.5 text-start">{ar ? "الوقت" : "Time"}</th>
                <th className="p-3.5 text-start">{ar ? "المستخدم" : "User"}</th>
                <th className="p-3.5 text-start">{ar ? "الإجراء" : "Action"}</th>
                <th className="p-3.5 text-start">{ar ? "الكيان" : "Entity"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="p-3.5 text-slate-400" dir="ltr">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="p-3.5 text-slate-200" dir="ltr">{log.user_email || "system"}</td>
                  <td className="p-3.5 font-mono text-[#38BDF8]">{log.action}</td>
                  <td className="p-3.5 text-slate-300">{log.entity_type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "ai" && aiStatus && (
        <div className="card-surface grid gap-4 p-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
            <div className="text-xs text-slate-400">{ar ? "حالة المزود" : "Provider Connectivity"}</div>
            <div className="mt-2 flex items-center gap-2 text-lg font-bold text-white">
              <span
                className={`h-3 w-3 rounded-full ${aiStatus.connected ? "bg-emerald-400" : "bg-amber-400"}`}
              />
              {aiStatus.is_demo_mode
                ? ar ? "وضع المحاكاة التجريبية (Demo Mode)" : "Demo Local Simulation"
                : ar ? "متصل بمزود خارجي" : "Connected External Provider"}
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              {ar
                ? "لا يتم عرض مفاتيح API مطلقًا في الواجهة أو السجلات — يتم ضبطها عبر متغيرات البيئة فقط."
                : "API keys are strictly managed via environment variables and never exposed."}
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Provider:</span>
              <span className="font-mono text-white">{aiStatus.provider}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Chat / Synthesis Model:</span>
              <span className="font-mono text-[#38BDF8]">{aiStatus.chat_model}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Embedding Model:</span>
              <span className="font-mono text-[#38BDF8]">{aiStatus.embedding_model}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Speech-to-Text Model:</span>
              <span className="font-mono text-[#38BDF8]">{aiStatus.stt_model}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Database Engine:</span>
              <span className="font-mono text-emerald-300">{aiStatus.database_dialect}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">External API Key Present:</span>
              <span className="font-mono text-white">{aiStatus.has_api_key ? "Yes (hidden)" : "No (Demo Mode)"}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
