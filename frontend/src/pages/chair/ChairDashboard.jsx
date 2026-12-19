import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Users, MessageSquareQuote, CheckCircle2, FileCheck2, FolderKanban, ArrowRight } from 'lucide-react';
import api, { extractError } from '../../api/client';
import { LoadingSpinner, StatusBadge } from '../../components/StatusBadge';

export default function ChairDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/reports/overview')
      .then((res) => setData(res.data.data))
      .catch((err) => setError(extractError(err).message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading Program Chair overview..." />;
  if (error) return <div className="alert alert-error">{error}</div>;

  const s = data?.summary || {};
  const byTrack = data?.by_track || [];
  const maxTrackCount = Math.max(1, ...byTrack.map((t) => Number(t.paper_count || 0)));
  const topPapers = data?.top_ranked_papers || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Program Chair Dashboard</h1>
          <p className="page-subtitle">Conference-wide monitoring of tracks, reviews, decisions, and ranked reports.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link to="/chair/papers" className="btn btn-secondary">Browse All Papers</Link>
          <Link to="/chair/reports" className="btn btn-primary">
            <FileCheck2 size={16} /> Ranked CSV Report
          </Link>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Total Papers</div>
            <div className="kpi-value">{s.total_papers || 0}</div>
          </div>
          <div className="kpi-icon"><FileText size={18} /></div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Reviewers</div>
            <div className="kpi-value">{s.total_reviewers || 0}</div>
          </div>
          <div className="kpi-icon"><Users size={18} /></div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Reviews Completed</div>
            <div className="kpi-value">{s.total_reviews || 0}</div>
          </div>
          <div className="kpi-icon"><MessageSquareQuote size={18} /></div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Accepted Papers</div>
            <div className="kpi-value">{s.accepted_papers || 0}</div>
          </div>
          <div className="kpi-icon" style={{ color: 'var(--success)' }}><CheckCircle2 size={18} /></div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Active Tracks</div>
            <div className="kpi-value">{s.total_tracks || 0}</div>
          </div>
          <div className="kpi-icon"><FolderKanban size={18} /></div>
        </div>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: '1fr 1.45fr', alignItems: 'start' }}>
        <div className="card">
          <div className="card-header">
            <h3>Submissions by Track</h3>
            <Link to="/chair/tracks" className="btn btn-ghost btn-sm">Manage</Link>
          </div>
          <div style={{ display: 'grid', gap: 14 }}>
            {byTrack.map((t) => (
              <div key={t.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: '0.86rem' }}>
                  <span style={{ fontWeight: 600 }}>{t.track_name}</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {t.paper_count} {Number(t.paper_count) === 1 ? 'paper' : 'papers'}
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{ width: `${(Number(t.paper_count || 0) / maxTrackCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card card-flush">
          <div className="card-header" style={{ padding: '18px 20px 12px', marginBottom: 0 }}>
            <h3>Top Ranked Papers</h3>
            <Link to="/chair/papers?sort=averageScore&order=desc" className="btn btn-ghost btn-sm">
              Full list <ArrowRight size={14} />
            </Link>
          </div>
          {topPapers.length === 0 ? (
            <div className="empty-state">No completed reviews yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Title</th>
                    <th>Track</th>
                    <th>Avg Score</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {topPapers.slice(0, 6).map((p, idx) => (
                    <tr key={p.id}>
                      <td><strong>#{idx + 1}</strong></td>
                      <td>
                        <Link to={`/chair/papers/${p.id}`} style={{ fontWeight: 600 }}>
                          {p.title}
                        </Link>
                      </td>
                      <td><span className="badge badge-neutral">{p.track_name}</span></td>
                      <td>
                        <strong>{Number(p.average_score).toFixed(2)}</strong>
                        <span className="form-hint"> ({p.review_count})</span>
                      </td>
                      <td><StatusBadge value={p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
