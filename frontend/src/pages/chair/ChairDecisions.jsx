import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { extractError } from '../../api/client';
import { LoadingSpinner, StatusBadge, formatDate } from '../../components/StatusBadge';

export default function ChairDecisions() {
  const [decisions, setDecisions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/decisions')
      .then((res) => setDecisions(res.data.data || []))
      .catch((err) => setError(extractError(err).message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading decisions..." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Editorial Decisions</h1>
          <p className="page-subtitle">Final accept, reject, and revision-required outcomes recorded by the Program Chair.</p>
        </div>
        <Link to="/chair/papers" className="btn btn-primary">Record / Update Decision</Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card card-flush">
        {decisions.length === 0 ? (
          <div className="empty-state">No final decisions have been recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Paper</th>
                  <th>Author</th>
                  <th>Track</th>
                  <th>Avg Score</th>
                  <th>Decision</th>
                  <th>Remarks</th>
                  <th>Decided</th>
                </tr>
              </thead>
              <tbody>
                {decisions.map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 600, maxWidth: 260 }}>
                      <Link to={`/chair/papers/${d.paper_id}`}>{d.paper_title}</Link>
                    </td>
                    <td>{d.author_name}</td>
                    <td><span className="badge badge-neutral">{d.track_name}</span></td>
                    <td>{d.average_score !== null ? <strong>{Number(d.average_score).toFixed(2)}</strong> : '—'}</td>
                    <td><StatusBadge value={d.decision} /></td>
                    <td style={{ maxWidth: 260, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                      {d.remarks || '—'}
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{formatDate(d.decided_at)}</td>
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
