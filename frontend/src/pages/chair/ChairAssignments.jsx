import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus, Trash2 } from 'lucide-react';
import api, { extractError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner, StatusBadge, formatDate } from '../../components/StatusBadge';

export default function ChairAssignments() {
  const { showToast } = useToast();
  const [assignments, setAssignments] = useState([]);
  const [papers, setPapers] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const [paperId, setPaperId] = useState('');
  const [reviewerId, setReviewerId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [aRes, pRes, rRes] = await Promise.all([
        api.get('/assignments'),
        api.get('/papers?limit=100'),
        api.get('/auth/reviewers'),
      ]);
      setAssignments(aRes.data.data || []);
      setPapers(pRes.data.data || []);
      setReviewers(rRes.data.data || []);
    } catch (err) {
      showToast(extractError(err).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!paperId || !reviewerId) return;
    setSubmitting(true);
    try {
      await api.post('/assignments', { paper_id: paperId, reviewer_id: reviewerId });
      showToast('Reviewer assigned successfully!', 'success');
      setPaperId('');
      setReviewerId('');
      loadAll();
    } catch (err) {
      showToast(extractError(err).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (id) => {
    if (!window.confirm('Remove this reviewer assignment?')) return;
    try {
      await api.delete(`/assignments/${id}`);
      showToast('Assignment removed.', 'success');
      loadAll();
    } catch (err) {
      showToast(extractError(err).message, 'error');
    }
  };

  if (loading) return <LoadingSpinner label="Loading reviewer assignments..." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Assign Reviewers</h1>
          <p className="page-subtitle">Match submitted papers with program committee reviewers for blind evaluation.</p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginBottom: 14 }}>Create New Assignment</h3>
        <form onSubmit={handleAssign} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          <div style={{ flex: '2 1 260px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: 4 }}>Paper</label>
            <select className="form-select" value={paperId} onChange={(e) => setPaperId(e.target.value)} required>
              <option value="">Select a paper...</option>
              {papers.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.track_name}] {p.title}
                </option>
              ))}
            </select>
          </div>
          <div style={{ flex: '1 1 220px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: 4 }}>Reviewer</label>
            <select className="form-select" value={reviewerId} onChange={(e) => setReviewerId(e.target.value)} required>
              <option value="">Select a reviewer...</option>
              {reviewers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} — {r.assigned_count} assigned
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ height: 38 }}>
            <UserPlus size={15} /> {submitting ? 'Assigning...' : 'Assign Reviewer'}
          </button>
        </form>
      </div>

      <div className="card card-flush">
        <div className="card-header" style={{ padding: '18px 20px 12px', marginBottom: 0 }}>
          <h3>Active Assignments ({assignments.length})</h3>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Paper</th>
                <th>Track</th>
                <th>Reviewer</th>
                <th>Assigned</th>
                <th>Review Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((a) => (
                <tr key={a.id}>
                  <td style={{ fontWeight: 600, maxWidth: 300 }}>
                    <Link to={`/chair/papers/${a.paper_id}`}>{a.paper_title}</Link>
                  </td>
                  <td><span className="badge badge-neutral">{a.track_name}</span></td>
                  <td>
                    <div>{a.reviewer_name}</div>
                    <div className="form-hint">{a.reviewer_email}</div>
                  </td>
                  <td style={{ color: 'var(--text-muted)' }}>{formatDate(a.assigned_at)}</td>
                  <td>
                    {a.review_id ? (
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <strong>{a.score}/10</strong>
                        <StatusBadge value={a.recommendation} />
                      </div>
                    ) : (
                      <span className="badge badge-warning">Pending</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--danger)' }}
                      onClick={() => handleRemove(a.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
