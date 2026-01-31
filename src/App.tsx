import { useEffect, useMemo, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import Index from "./pages/Index";
import Marketplace from "./pages/Marketplace";
import Farms from "./pages/Farms";
import Weather from "./pages/Weather";
import Profile from "./pages/Profile";
import NotFound from "./pages/NotFound";
import Intro from "./pages/Intro";
import { supabase } from "@/integrations/supabase/client";

const queryClient = new QueryClient();

const ONBOARDING_DONE_KEY = "farmwise.onboarding_done";

const RouterShell = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [showExitPrompt, setShowExitPrompt] = useState(false);

  const rootRoutes = useMemo(
    () => new Set<string>(["/", "/marketplace", "/farms", "/weather", "/profile"]),
    []
  );

  useEffect(() => {
    const isOnboardingDone = localStorage.getItem(ONBOARDING_DONE_KEY) === "1";
    if (!isOnboardingDone && location.pathname !== "/intro") {
      navigate("/intro", { replace: true });
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      const isRoot = rootRoutes.has(window.location.pathname);
      if (!isRoot) return;

      const idx = typeof e.state?.idx === "number" ? (e.state.idx as number) : undefined;
      const canGoBack = typeof idx === "number" ? idx > 0 : window.history.length > 1;
      if (canGoBack) return;

      window.history.pushState(e.state, "", window.location.href);
      setShowExitPrompt(true);
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [rootRoutes]);

  return (
    <>
      <Routes>
        <Route path="/intro" element={<Intro />} />
        <Route path="/" element={<Index />} />
        <Route path="/marketplace" element={<Marketplace />} />
        <Route path="/farms" element={<Farms />} />
        <Route path="/weather" element={<Weather />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="*" element={<NotFound />} />
      </Routes>

      <AlertDialog open={showExitPrompt} onOpenChange={setShowExitPrompt}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Exit FarmWise?</AlertDialogTitle>
            <AlertDialogDescription>
              You are on the last page. Do you want to leave the app?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                try {
                  window.close();
                } catch {
                  // ignore
                }
              }}
            >
              Exit
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

const App = () => {
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let alive = true;

    supabase.auth.getSession().finally(() => {
      if (alive) setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      if (alive) setAuthReady(true);
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <RouterShell />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
