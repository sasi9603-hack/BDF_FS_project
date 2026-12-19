import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { extractError } from '../../api/client';
import { LoadingSpinner, StatusBadge, formatDate } from '../../components/StatusBadge';

export default function ChairReviews() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/reviews')
      .then((res) => setReviews(res.data.data || []))
      .catch((err) => setError(extractError(err).message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading review overview..." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Review Overview</h1>
          <p className="page-subtitle">Confidential committee evaluations across all conference tracks.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card card-flush">
        {reviews.length === 0 ? (
          <div className="empty-state">No reviews submitted yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Paper</th>
                  <th>Track</th>
                  <th>Reviewer</th>
                  <th>Score</th>
                  <th>Recommendation</th>
                  <th>Comments</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600, maxWidth: 230 }}>
                      <Link to={`/chair/papers/${r.paper_id}`}>{r.paper_title}</Link>
                    </td>
                    <td><span className="badge badge-neutral">{r.track_name}</span></td>
                    <td>{r.reviewer_name}</td>
                    <td><strong>{r.score} / 10</strong></td>
                    <td><StatusBadge value={r.recommendation} /></td>
                    <td style={{ maxWidth: 300, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                      {r.comments}
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{formatDate(r.submitted_at)}</td>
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
