import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  ClipboardList,
  FileCheck2,
  FilePlus2,
  FileText,
  FolderKanban,
  Gavel,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareQuote,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { RoleBadge } from './StatusBadge';

const NAV_ITEMS = {
  author: [
    { to: '/author/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/author/submit', label: 'Submit Paper', icon: FilePlus2 },
    { to: '/author/papers', label: 'My Submissions', icon: FileText },
    { to: '/author/tracks', label: 'Conference Tracks', icon: FolderKanban },
  ],
  reviewer: [
    { to: '/reviewer/dashboard', label: 'Assigned Papers', icon: ClipboardList },
  ],
  chair: [
    { to: '/chair/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/chair/tracks', label: 'Tracks', icon: FolderKanban },
    { to: '/chair/papers', label: 'All Papers', icon: FileText },
    { to: '/chair/assignments', label: 'Assign Reviewers', icon: Users },
    { to: '/chair/reviews', label: 'Review Overview', icon: MessageSquareQuote },
    { to: '/chair/decisions', label: 'Decisions', icon: Gavel },
    { to: '/chair/reports', label: 'CSV Reports', icon: FileCheck2 },
  ],
};

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const items = NAV_ITEMS[user?.role] || [];
  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <div
        className={`overlay-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <div className="brand-icon">
              <BookOpen size={18} />
            </div>
            <div>
              <div className="brand-title">LG-7 Conference</div>
              <div className="brand-sub">Submission &amp; Review</div>
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">
            {user?.role === 'chair' ? 'Program Chair' : user?.role === 'reviewer' ? 'Blind Review' : 'Author Portal'}
          </div>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          <div className="nav-section-label" style={{ marginTop: 12 }}>
            Account
          </div>
          <NavLink
            to="/profile"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <User size={17} />
            <span>Profile</span>
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar">{initials}</div>
            <div className="user-meta">
              <div className="user-name">{user?.name}</div>
              <div className="user-role">
                {user?.role === 'chair' ? 'Program Chair' : user?.role}
              </div>
            </div>
          </div>
          <button className="btn btn-sidebar btn-sm" onClick={handleLogout}>
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label="Toggle navigation"
            >
              {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              Academic Conference Management System
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <RoleBadge role={user?.role} />
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
