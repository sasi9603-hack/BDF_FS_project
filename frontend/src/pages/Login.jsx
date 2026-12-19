import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, ShieldCheck, FileText, Users, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractError } from '../api/client';

const DEMO_ACCOUNTS = [
  { label: 'Program Chair', email: 'chair@conference.edu', pass: 'Chair@123' },
  { label: 'Reviewer', email: 'reviewer1@conference.edu', pass: 'Reviewer@123' },
  { label: 'Author', email: 'author1@conference.edu', pass: 'Author@123' },
];

export default function Login() {
  const { login, getHomePath } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(getHomePath(user.role), { replace: true });
    } catch (err) {
      setError(extractError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (acc) => {
    setEmail(acc.email);
    setPassword(acc.pass);
    setError('');
  };

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div>
          <div className="brand-mark" style={{ marginBottom: 42 }}>
            <div className="brand-icon" style={{ width: 40, height: 40 }}>
              <BookOpen size={20} />
            </div>
            <div>
              <div className="brand-title" style={{ fontSize: '1.2rem' }}>LG-7 Conference Portal</div>
              <div className="brand-sub">International Research Symposium</div>
            </div>
          </div>

          <h1>Scholarly peer review, structured from submission to decision.</h1>
          <p>
            Submit research manuscripts, coordinate blind peer evaluations across conference tracks,
            and generate ranked committee reports backed by role-based access control.
          </p>

          <div style={{ marginTop: 38, display: 'grid', gap: 16, maxWidth: 420 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <FileText size={18} style={{ color: '#93c5fd', marginTop: 2, flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Author Submissions</div>
                <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
                  PDF validation, private dashboard, and real-time decision status.
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <ShieldCheck size={18} style={{ color: '#93c5fd', marginTop: 2, flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Blind Peer Review</div>
                <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
                  Author identity is strictly stripped from reviewer APIs and manuscripts.
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <Users size={18} style={{ color: '#93c5fd', marginTop: 2, flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Program Chair Controls</div>
                <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
                  Track CRUD, reviewer assignments, final decisions, and streaming CSV reports.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
          LG-7 Full-Stack Project • SQLite (Phase 1) &amp; MongoDB (Phase 2)
        </div>
      </div>

      <div className="auth-form-panel">
        <div className="auth-card">
          <h2 style={{ fontSize: '1.55rem', marginBottom: 6 }}>Sign in</h2>
          <p className="page-subtitle" style={{ marginBottom: 22 }}>
            Access your Author, Reviewer, or Program Chair workspace.
          </p>

          {error && (
            <div className="alert alert-error">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="email">Email address</label>
              <input
                id="email"
                type="email"
                className="form-input"
                placeholder="you@conference.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="form-input"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '10px 16px', marginTop: 4 }}
              disabled={submitting}
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p style={{ marginTop: 16, fontSize: '0.84rem', color: 'var(--text-muted)', textAlign: 'center' }}>
            New to the conference? <Link to="/register">Create an account</Link>
          </p>

          <div className="demo-creds">
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Quick-fill seeded demo account
            </div>
            <div className="demo-chip-row">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fillDemo(acc)}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
