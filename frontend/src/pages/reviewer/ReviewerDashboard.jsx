import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import api, { extractError } from '../../api/client';
import { LoadingSpinner, StatusBadge, formatDate } from '../../components/StatusBadge';

export default function ReviewerDashboard() {
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/assignments/my')
      .then((res) => setAssignments(res.data.data || []))
      .catch((err) => setError(extractError(err).message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading assigned manuscripts..." />;

  const completed = assignments.filter((a) => Boolean(a.review_id)).length;
  const pending = assignments.length - completed;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Assigned Papers</h1>
          <p className="page-subtitle">Double-blind peer review queue — author identities are concealed.</p>
        </div>
        <span className="badge badge-info" style={{ padding: '5px 12px' }}>
          <ShieldCheck size={14} /> Blind Review Active
        </span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Total Assigned</div>
            <div className="kpi-value">{assignments.length}</div>
          </div>
          <div className="kpi-icon"><ClipboardList size={18} /></div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Pending Review</div>
            <div className="kpi-value">{pending}</div>
          </div>
          <div className="kpi-icon" style={{ color: 'var(--warning)' }}><Clock size={18} /></div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Reviews Submitted</div>
            <div className="kpi-value">{completed}</div>
          </div>
          <div className="kpi-icon" style={{ color: 'var(--success)' }}><CheckCircle2 size={18} /></div>
        </div>
      </div>

      <div className="card card-flush">
        <div className="card-header" style={{ padding: '18px 20px 12px', marginBottom: 0 }}>
          <h3>Review Queue</h3>
        </div>
        {assignments.length === 0 ? (
          <div className="empty-state">
            No papers have been assigned to you yet. Check back once the Program Chair assigns submissions.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Paper Title</th>
                  <th>Track</th>
                  <th>Assigned</th>
                  <th>My Score</th>
                  <th>Recommendation</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => (
                  <tr key={a.assignment_id}>
                    <td style={{ fontWeight: 600, maxWidth: 340 }}>
                      {a.title}
                      <div className="form-hint">Anonymized ID: #{String(a.paper_id).slice(-6)}</div>
                    </td>
                    <td><span className="badge badge-neutral">{a.track_name}</span></td>
                    <td style={{ color: 'var(--text-muted)' }}>{formatDate(a.assigned_at)}</td>
                    <td>
                      {a.score ? (
                        <strong>{a.score} / 10</strong>
                      ) : (
                        <span className="badge badge-warning">Pending</span>
                      )}
                    </td>
                    <td>{a.recommendation ? <StatusBadge value={a.recommendation} /> : '—'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <Link to={`/reviewer/papers/${a.paper_id}`} className="btn btn-primary btn-sm">
                        {a.review_id ? 'Edit Review' : 'Review Paper'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
