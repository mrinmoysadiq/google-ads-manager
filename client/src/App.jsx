import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Component, useEffect } from 'react'
import { isNotionPath } from './utils/theme'
import { Toaster } from 'react-hot-toast'
import Navbar from './components/Navbar'
import TrkToday from './pages/tracking/TrkToday'
import TrkOverview from './pages/tracking/TrkOverview'
import TrkHistory from './pages/tracking/TrkHistory'
import TrkIssues from './pages/tracking/TrkIssues'
import TrkSettings from './pages/tracking/TrkSettings'
import ModuleHome from './pages/ModuleHome'
import SessionStart from './pages/SessionStart'
import ChecklistWrapper from './pages/ChecklistWrapper'
import SessionComplete from './pages/SessionComplete'
import ChangeLog from './pages/ChangeLog'
import Admin from './pages/Admin'
import OutreachHub from './pages/outreach/OutreachHub'
import OutreachHome from './pages/outreach/OutreachHome'
import OutreachAdmin from './pages/outreach/OutreachAdmin'
import LinkedInHome from './pages/outreach/linkedin/LinkedInHome'
import LinkedInAdmin from './pages/outreach/linkedin/LinkedInAdmin'
import FbHome from './pages/facebook/FbHome'
import GadsHome from './pages/google/GadsHome'
import GadsChangeLog from './pages/google/GadsChangeLog'
import GadsNav from './pages/google/shared/GadsNav'
import FbSessionStart from './pages/facebook/FbSessionStart'
import FbChecklist from './pages/facebook/FbChecklist'
import FbComplete from './pages/facebook/FbComplete'
import FbAdmin from './pages/facebook/FbAdmin'
import FbChangeLog from './pages/facebook/FbChangeLog'
import FbAuditLog from './pages/facebook/FbAuditLog'
import FbAccounts from './pages/facebook/FbAccounts'
import Login from './pages/auth/Login'
import Profile from './pages/auth/Profile'
import AppAdminPanel from './pages/auth/AppAdminPanel'

class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  componentDidCatch(error, info) { console.error('App error:', error, info); }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: '100vh', background: '#191919', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px', padding: '24px' }}>
          <div style={{ color: '#ef4444', fontSize: '48px' }}>⚠</div>
          <h2 style={{ color: '#e3e2e0', fontSize: '18px', fontWeight: 700, margin: 0 }}>Something went wrong</h2>
          <p style={{ color: '#a6a5a1', fontSize: '13px', margin: 0, textAlign: 'center', maxWidth: '360px' }}>
            {this.state.error?.message || 'An unexpected error occurred.'}
          </p>
          <button
            onClick={() => { this.setState({ hasError: false, error: null }); window.location.href = '/'; }}
            style={{ marginTop: '8px', padding: '10px 24px', borderRadius: '10px', background: '#575ECF', color: '#fff', border: 'none', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}
          >
            Go to Home
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('app_token');
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

function AdminRoute({ children }) {
  const token = localStorage.getItem('app_token');
  let user = {};
  try { user = JSON.parse(localStorage.getItem('app_user') || '{}'); } catch { /* ignore */ }
  if (!token) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const location = useLocation();
  const isLogin = location.pathname === '/login';
  const notion = isNotionPath(location.pathname);
  useEffect(() => { document.body.classList.toggle('theme-notion', notion); }, [notion]);

  return (
    <ErrorBoundary>
    <div className="min-h-screen" style={{ background: '#191919' }}>
      {!isLogin && <Navbar />}
      <main className="pt-0">
        <Routes>
          {/* ── Public ────────────────────────────────────────────────── */}
          <Route path="/login" element={<Login />} />

          {/* ── Hub ───────────────────────────────────────────────────── */}
          <Route path="/" element={<ProtectedRoute><ModuleHome /></ProtectedRoute>} />

          {/* ── Google Ads Audit module ────────────────────────────────── */}
          {/* ── Google Ads module ──────────────────────────────────────── */}
          <Route path="/google" element={<ProtectedRoute><GadsHome /></ProtectedRoute>} />
          <Route path="/google/audit" element={<ProtectedRoute><GadsNav /><SessionStart /></ProtectedRoute>} />
          <Route path="/google/changelog" element={<ProtectedRoute><GadsChangeLog /></ProtectedRoute>} />
          <Route path="/google/actions" element={<ProtectedRoute><GadsChangeLog /></ProtectedRoute>} />
          <Route path="/google/audit-history" element={<ProtectedRoute><GadsNav /><ChangeLog /></ProtectedRoute>} />
          <Route path="/google/admin" element={<ProtectedRoute><GadsNav /><Admin /></ProtectedRoute>} />
          <Route path="/checklist/:sessionId" element={<ProtectedRoute><ChecklistWrapper /></ProtectedRoute>} />
          <Route path="/complete/:sessionId" element={<ProtectedRoute><SessionComplete /></ProtectedRoute>} />
          {/* Old Google audit addresses */}
          <Route path="/audit" element={<Navigate to="/google/audit" replace />} />
          <Route path="/changelog" element={<Navigate to="/google/audit-history" replace />} />
          <Route path="/admin" element={<Navigate to="/google/admin" replace />} />

          {/* ── LMS module ─────────────────────────────────────────────── */}

          {/* ── Outreach CRM module ────────────────────────────────────── */}
          <Route path="/outreach" element={<ProtectedRoute><OutreachHub /></ProtectedRoute>} />
          <Route path="/outreach/pipeline" element={<ProtectedRoute><OutreachHome /></ProtectedRoute>} />
          <Route path="/outreach/admin" element={<AdminRoute><OutreachAdmin /></AdminRoute>} />
          <Route path="/outreach/linkedin" element={<ProtectedRoute><LinkedInHome /></ProtectedRoute>} />
          <Route path="/outreach/linkedin/admin" element={<ProtectedRoute><LinkedInAdmin /></ProtectedRoute>} />

          {/* ── Facebook/Meta Ads module ───────────────────────────────── */}
          <Route path="/facebook" element={<ProtectedRoute><FbHome /></ProtectedRoute>} />
          <Route path="/facebook/start" element={<ProtectedRoute><FbSessionStart /></ProtectedRoute>} />
          <Route path="/facebook/checklist" element={<ProtectedRoute><FbChecklist /></ProtectedRoute>} />
          <Route path="/facebook/complete" element={<ProtectedRoute><FbComplete /></ProtectedRoute>} />
          <Route path="/facebook/admin" element={<ProtectedRoute><FbAdmin /></ProtectedRoute>} />
          <Route path="/facebook/changelog" element={<ProtectedRoute><FbChangeLog /></ProtectedRoute>} />
          <Route path="/facebook/actions" element={<ProtectedRoute><FbChangeLog /></ProtectedRoute>} />
          <Route path="/facebook/audit-log" element={<ProtectedRoute><FbAuditLog /></ProtectedRoute>} />
          <Route path="/facebook/accounts" element={<ProtectedRoute><FbAccounts /></ProtectedRoute>} />
          <Route path="/facebook/trash" element={<Navigate to="/facebook/admin?section=trash" replace />} />

          {/* ── Daily tracking check ──────────────────────────────────── */}
          <Route path="/tracking" element={<ProtectedRoute><TrkToday /></ProtectedRoute>} />
          <Route path="/tracking/overview" element={<ProtectedRoute><TrkOverview /></ProtectedRoute>} />
          <Route path="/tracking/history" element={<ProtectedRoute><TrkHistory /></ProtectedRoute>} />
          <Route path="/tracking/issues" element={<ProtectedRoute><TrkIssues /></ProtectedRoute>} />
          <Route path="/tracking/settings" element={<AdminRoute><TrkSettings /></AdminRoute>} />
          <Route path="/tracking/*" element={<Navigate to="/tracking" replace />} />
          <Route path="/learning/*" element={<Navigate to="/" replace />} />

          {/* ── Auth pages ─────────────────────────────────────────────── */}
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/admin-panel" element={<AdminRoute><AppAdminPanel /></AdminRoute>} />
        </Routes>
      </main>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3000,
          style: {
            background: '#252525',
            color: '#e3e2e0',
            boxShadow: 'rgba(255,255,255,0.094) 0 0 0 1px, rgba(0,0,0,0.5) 0 9px 24px',
            borderRadius: '8px',
            fontSize: '14px',
          },
          success: {
            iconTheme: { primary: '#22c55e', secondary: '#f9fafb' },
          },
          error: {
            iconTheme: { primary: '#ef4444', secondary: '#f9fafb' },
          },
        }}
      />
    </div>
    </ErrorBoundary>
  )
}
