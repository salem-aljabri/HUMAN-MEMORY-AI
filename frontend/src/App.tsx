import { Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { AppLayout } from "@/layouts/AppLayout";
import { LoginPage } from "@/pages/LoginPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { CaptureExperiencePage } from "@/pages/CaptureExperiencePage";
import { ExtractionReviewPage } from "@/pages/ExtractionReviewPage";
import { KnowledgeMemoryPage } from "@/pages/KnowledgeMemoryPage";
import { AssistantPage } from "@/pages/AssistantPage";
import { RelatedExperiencesPage } from "@/pages/RelatedExperiencesPage";
import { EvaluationCenterPage } from "@/pages/EvaluationCenterPage";
import { AdminPage } from "@/pages/AdminPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function ProtectedRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1120] text-sm text-[#38BDF8]">
        HUMAN MEMORY AI...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/assistant" element={<AssistantPage />} />
        <Route path="/knowledge" element={<KnowledgeMemoryPage />} />
        <Route path="/knowledge/:id" element={<KnowledgeMemoryPage />} />
        <Route path="/related" element={<RelatedExperiencesPage />} />
        <Route path="/related/:id" element={<RelatedExperiencesPage />} />
        <Route path="/evaluation" element={<EvaluationCenterPage />} />
        {(user.role === "expert" || user.role === "admin") && (
          <>
            <Route path="/capture" element={<CaptureExperiencePage />} />
            <Route path="/extraction" element={<ExtractionReviewPage />} />
            <Route path="/extraction/:id" element={<ExtractionReviewPage />} />
          </>
        )}
        {user.role === "admin" && <Route path="/admin" element={<AdminPage />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <ProtectedRoutes />
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}
