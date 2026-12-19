import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, Eye, Trash2, ExternalLink } from 'lucide-react';
import api, { extractError, openProtectedPdf } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner, StatusBadge, formatDate } from '../../components/StatusBadge';

export default function MySubmissions() {
  const { showToast } = useToast();
  const [papers, setPapers] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [filters, setFilters] = useState({ search: '', track: '', decision: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadPapers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (filters.search.trim()) params.set('search', filters.search.trim());
      if (filters.track) params.set('track', filters.track);
      if (filters.decision) params.set('decision', filters.decision);
      const { data } = await api.get(`/papers?${params.toString()}`);
      setPapers(data.data || []);
      setError('');
    } catch (err) {
      setError(extractError(err).message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    api.get('/tracks').then((res) => setTracks(res.data.data || []));
  }, []);

  useEffect(() => {
    const t = setTimeout(loadPapers, 200);
    return () => clearTimeout(t);
  }, [loadPapers]);

  const handleWithdraw = async (paper) => {
    if (!window.confirm(`Withdraw "${paper.title}"? This action cannot be undone.`)) return;
    try {
      await api.delete(`/papers/${paper.id}`);
      showToast('Submission withdrawn successfully.', 'success');
      loadPapers();
    } catch (err) {
      showToast(extractError(err).message, 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>My Submissions</h1>
          <p className="page-subtitle">Track status and editorial decisions for papers you have submitted.</p>
        </div>
        <Link to="/author/submit" className="btn btn-primary">
          <FilePlus2 size={16} />
          Submit Paper
        </Link>
      </div>

      <div className="filter-bar">
        <input
          className="form-input"
          placeholder="Search title or keywords..."
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
        />
        <select
          className="form-select"
          value={filters.track}
          onChange={(e) => setFilters((f) => ({ ...f, track: e.target.value }))}
        >
          <option value="">All tracks</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.track_name}>{t.track_name}</option>
          ))}
        </select>
        <select
          className="form-select"
          value={filters.decision}
          onChange={(e) => setFilters((f) => ({ ...f, decision: e.target.value }))}
        >
          <option value="">All decisions</option>
          <option value="pending">Pending</option>
          <option value="accepted">Accepted</option>
          <option value="revision_required">Revision required</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card card-flush">
        {loading ? (
          <LoadingSpinner label="Loading submissions..." />
        ) : papers.length === 0 ? (
          <div className="empty-state">
            <p style={{ marginBottom: 12 }}>No matching submissions found.</p>
            <Link to="/author/submit" className="btn btn-primary btn-sm">Submit a paper</Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Track</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Decision</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {papers.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600, maxWidth: 320 }}>{p.title}</td>
                    <td><span className="badge badge-neutral">{p.track_name}</span></td>
                    <td style={{ color: 'var(--text-muted)' }}>{formatDate(p.submitted_at)}</td>
                    <td><StatusBadge value={p.status} /></td>
                    <td><StatusBadge value={p.decision} /></td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <Link to={`/author/papers/${p.id}`} className="btn btn-secondary btn-sm">
                          <Eye size={13} /> View
                        </Link>
                        <button
                          className="btn btn-ghost btn-sm"
                          title="Open PDF"
                          onClick={() => openProtectedPdf(p.id).catch((e) => showToast(extractError(e).message, 'error'))}
                        >
                          <ExternalLink size={13} />
                        </button>
                        {!p.decision && (
                          <button
                            className="btn btn-ghost btn-sm"
                            title="Withdraw submission"
                            style={{ color: 'var(--danger)' }}
                            onClick={() => handleWithdraw(p)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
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
