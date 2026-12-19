import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, FileText, CheckCircle2, Clock, FolderKanban, ArrowRight } from 'lucide-react';
import api, { extractError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { LoadingSpinner, StatusBadge, formatDate } from '../../components/StatusBadge';

export default function AuthorDashboard() {
  const { user } = useAuth();
  const [papers, setPapers] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const [pRes, tRes] = await Promise.all([
          api.get('/papers?limit=50'),
          api.get('/tracks'),
        ]);
        setPapers(pRes.data.data || []);
        setTracks(tRes.data.data || []);
      } catch (err) {
        setError(extractError(err).message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <LoadingSpinner label="Loading author dashboard..." />;

  const accepted = papers.filter((p) => p.decision === 'accepted').length;
  const underReview = papers.filter((p) => !p.decision).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Welcome, {user?.name?.split(' ')[0]}</h1>
          <p className="page-subtitle">Manage your conference submissions and track editorial decisions.</p>
        </div>
        <Link to="/author/submit" className="btn btn-primary">
          <FilePlus2 size={16} />
          Submit New Paper
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">My Submissions</div>
            <div className="kpi-value">{papers.length}</div>
          </div>
          <div className="kpi-icon"><FileText size={18} /></div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Pending / In Review</div>
            <div className="kpi-value">{underReview}</div>
          </div>
          <div className="kpi-icon"><Clock size={18} /></div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Accepted</div>
            <div className="kpi-value">{accepted}</div>
          </div>
          <div className="kpi-icon" style={{ color: 'var(--success)' }}><CheckCircle2 size={18} /></div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Open Tracks</div>
            <div className="kpi-value">{tracks.length}</div>
          </div>
          <div className="kpi-icon"><FolderKanban size={18} /></div>
        </div>
      </div>

      <div className="card card-flush">
        <div className="card-header" style={{ padding: '18px 20px 12px', marginBottom: 0 }}>
          <h3>Recent Submissions</h3>
          <Link to="/author/papers" className="btn btn-ghost btn-sm">
            View all <ArrowRight size={14} />
          </Link>
        </div>

        {papers.length === 0 ? (
          <div className="empty-state">
            <p style={{ marginBottom: 12 }}>You have not submitted any papers yet.</p>
            <Link to="/author/submit" className="btn btn-primary btn-sm">Submit your first paper</Link>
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
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {papers.slice(0, 6).map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600 }}>{p.title}</td>
                    <td><span className="badge badge-neutral">{p.track_name}</span></td>
                    <td style={{ color: 'var(--text-muted)' }}>{formatDate(p.submitted_at)}</td>
                    <td><StatusBadge value={p.status} /></td>
                    <td><StatusBadge value={p.decision} /></td>
                    <td style={{ textAlign: 'right' }}>
                      <Link to={`/author/papers/${p.id}`} className="btn btn-secondary btn-sm">
                        Details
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
