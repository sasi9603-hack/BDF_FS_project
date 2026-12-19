import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractError } from '../api/client';

export default function Register() {
  const { register, getHomePath } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'author',
    affiliation: '',
  });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setFieldErrors((prev) => ({ ...prev, [e.target.name]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setSubmitting(true);
    try {
      const user = await register(form);
      navigate(getHomePath(user.role), { replace: true });
    } catch (err) {
      const parsed = extractError(err);
      setError(parsed.message);
      setFieldErrors(parsed.fields);
    } finally {
      setSubmitting(false);
    }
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
          <h1>Join the academic review community.</h1>
          <p>
            Register as an Author to submit manuscripts and track decisions, or as a Reviewer
            to receive blind peer-review assignments from the Program Chair.
          </p>
        </div>
        <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
          Program Chair accounts are provisioned directly by conference administrators.
        </div>
      </div>

      <div className="auth-form-panel">
        <div className="auth-card">
          <h2 style={{ fontSize: '1.55rem', marginBottom: 6 }}>Create account</h2>
          <p className="page-subtitle" style={{ marginBottom: 20 }}>
            Register with your institutional or personal email address.
          </p>

          {error && (
            <div className="alert alert-error">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="name">Full name</label>
              <input
                id="name"
                name="name"
                className="form-input"
                placeholder="Dr. Jane Doe"
                value={form.name}
                onChange={handleChange}
                required
              />
              {fieldErrors.name && <span className="form-error">{fieldErrors.name}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="email">Email address</label>
              <input
                id="email"
                name="email"
                type="email"
                className="form-input"
                placeholder="jane@university.edu"
                value={form.email}
                onChange={handleChange}
                required
              />
              {fieldErrors.email && <span className="form-error">{fieldErrors.email}</span>}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="role">Role</label>
                <select id="role" name="role" className="form-select" value={form.role} onChange={handleChange}>
                  <option value="author">Author</option>
                  <option value="reviewer">Reviewer</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="password">Password</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  className="form-input"
                  placeholder="Min. 6 characters"
                  value={form.password}
                  onChange={handleChange}
                  required
                />
                {fieldErrors.password && <span className="form-error">{fieldErrors.password}</span>}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="affiliation">Affiliation (optional)</label>
              <input
                id="affiliation"
                name="affiliation"
                className="form-input"
                placeholder="Department / University"
                value={form.affiliation}
                onChange={handleChange}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '10px 16px' }}
              disabled={submitting}
            >
              {submitting ? 'Creating account...' : 'Register'}
            </button>
          </form>

          <p style={{ marginTop: 16, fontSize: '0.84rem', color: 'var(--text-muted)', textAlign: 'center' }}>
            Already registered? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
