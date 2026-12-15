import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import {
  auth,
  authFetch,
  getMemorySessionToken,
  logOutAll,
} from './lib/firebase';
import type {
  AppView,
  AuthUser,
  ComplaintCategory,
  Department,
  PublicStats,
  ToastNotice,
} from './types/grievance';
import { Navbar } from './components/Navbar';
import { LandingPage } from './components/LandingPage';
import { TrackPage } from './components/TrackPage';
import { AuthPage } from './components/AuthPage';
import { UserDashboard } from './components/UserDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import {
  ComplaintFormPage,
  type ComplaintDraft,
} from './components/ComplaintFormPage';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [stats, setStats] = useState<PublicStats | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [categories, setCategories] = useState<ComplaintCategory[]>([]);

  const [trackCode, setTrackCode] = useState('');
  const [dashboardTab, setDashboardTab] = useState<'list' | 'new' | 'profile'>('list');
  const [preselectedDeptId, setPreselectedDeptId] = useState<number | undefined>(undefined);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'admin'>('login');
  const [returnToSubmit, setReturnToSubmit] = useState(false);
  const [complaintDraft, setComplaintDraft] = useState<ComplaintDraft>({
    title: '',
    categoryId: '',
    departmentId: '',
    priority: 'Normal',
    location: '',
    description: '',
  });
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadReferenceAndStats = useCallback(async () => {
    try {
      const [statsRes, deptRes, catRes] = await Promise.all([
        fetch('/api/public/stats'),
        fetch('/api/departments'),
        fetch('/api/categories'),
      ]);
      if (statsRes.ok) setStats(await statsRes.json());
      if (deptRes.ok) {
        const d = await deptRes.json();
        setDepartments(d.departments ?? []);
      }
      if (catRes.ok) {
        const c = await catRes.json();
        setCategories(c.categories ?? []);
      }
    } catch {
      // Keep UI responsive even if initial background stats load fails
    }
  }, []);

  useEffect(() => {
    void loadReferenceAndStats();
  }, [loadReferenceAndStats]);

  // Listen for Firebase Auth sessions and synchronize with PostgreSQL user record
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const res = await authFetch('/api/auth/me');
          if (res.ok) {
            const data = await res.json();
            setUser(data.user);
          }
        } catch {
          // Ignore transient sync error
        }
      } else if (!getMemorySessionToken()) {
        setUser(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const handleNavigate = (
    nextView: AppView,
    opts?: { dashboardTab?: 'list' | 'new' | 'profile' },
  ) => {
    if (opts?.dashboardTab) {
      setDashboardTab(opts.dashboardTab);
    }
    if (nextView === 'admin' && user?.role !== 'admin') {
      setReturnToSubmit(false);
      setAuthMode('admin');
      setView('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (nextView === 'dashboard' && !user) {
      setReturnToSubmit(false);
      setAuthMode('login');
      setView('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartFiling = (departmentId?: number) => {
    if (departmentId) {
      setPreselectedDeptId(departmentId);
      setComplaintDraft((prev) => ({ ...prev, departmentId: String(departmentId) }));
    }
    setView('submit');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTrackCode = (code: string) => {
    setTrackCode(code.trim().toUpperCase());
    setView('track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthenticated = (
    authedUser: AuthUser,
    message: string,
    stayOnSubmit = false,
  ) => {
    setUser(authedUser);
    notify('success', message);
    if (stayOnSubmit || returnToSubmit) {
      setReturnToSubmit(false);
      setView('submit');
    } else if (authedUser.role === 'admin') {
      setView('admin');
    } else {
      setView('dashboard');
    }
    void loadReferenceAndStats();
  };

  const handleLogout = async () => {
    await logOutAll();
    setUser(null);
    setView('home');
    notify('success', 'You have been signed out.');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        currentView={view}
        user={user}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />

      {/* Global Accessible Notification Banner */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md w-[calc(100%-2.5rem)]">
          <div
            role="status"
            className={`flex items-start gap-3 p-4 rounded-lg border shadow-sm ${
              toast.type === 'success'
                ? 'bg-white border-emerald-300 text-slate-900'
                : 'bg-white border-red-300 text-slate-900'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2
                className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="h-5 w-5 text-red-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            <p className="text-sm flex-1">{toast.message}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {view === 'home' && (
          <LandingPage
            stats={stats}
            departments={departments}
            user={user}
            onStartFiling={handleStartFiling}
            onTrackCode={handleTrackCode}
            onOpenAuth={() => {
              setAuthMode('login');
              setView('auth');
            }}
          />
        )}

        {view === 'track' && <TrackPage initialCode={trackCode} stats={stats} />}

        {view === 'submit' && (
          <ComplaintFormPage
            user={user}
            departments={departments}
            categories={categories}
            draft={complaintDraft}
            onDraftChange={setComplaintDraft}
            onAuthenticated={handleAuthenticated}
            onRequireSignIn={() => {
              setReturnToSubmit(true);
              setAuthMode('login');
              setView('auth');
            }}
            onTrackCode={handleTrackCode}
            onOpenDashboard={() => {
              setDashboardTab('list');
              setView('dashboard');
            }}
            onNotify={notify}
            onDataChanged={() => void loadReferenceAndStats()}
          />
        )}

        {view === 'auth' && (
          <AuthPage initialMode={authMode} onAuthenticated={handleAuthenticated} />
        )}

        {view === 'dashboard' && authReady && user && (
          <UserDashboard
            user={user}
            departments={departments}
            categories={categories}
            initialTab={dashboardTab}
            onTabChange={setDashboardTab}
            preselectedDepartmentId={preselectedDeptId}
            onUserUpdated={setUser}
            onTrackCode={handleTrackCode}
            onNotify={notify}
            onDataChanged={() => void loadReferenceAndStats()}
          />
        )}

        {view === 'admin' && authReady && user?.role === 'admin' && (
          <AdminDashboard
            user={user}
            onNotify={notify}
            onDataChanged={() => void loadReferenceAndStats()}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            <span className="font-display font-semibold text-slate-900">Smart Grievance</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Online Public Complaint Management Portal</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('track')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Track Status
            </button>
            <button
              type="button"
              onClick={() => handleStartFiling()}
              className="hover:text-slate-900 cursor-pointer"
            >
              File Complaint
            </button>
            <button
              type="button"
              onClick={() => {
                if (user?.role === 'admin') {
                  handleNavigate('admin');
                } else {
                  setAuthMode('admin');
                  setView('auth');
                }
              }}
              className="hover:text-slate-900 cursor-pointer"
            >
              Admin Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
