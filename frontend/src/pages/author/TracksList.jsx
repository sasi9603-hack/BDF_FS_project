import { useEffect, useState } from 'react';
import { FolderKanban, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import api, { extractError } from '../../api/client';
import { LoadingSpinner } from '../../components/StatusBadge';

export default function TracksList() {
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/tracks')
      .then((res) => setTracks(res.data.data || []))
      .catch((err) => setError(extractError(err).message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading conference tracks..." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Conference Tracks</h1>
          <p className="page-subtitle">Explore research topics currently accepting manuscript submissions.</p>
        </div>
        <Link to="/author/submit" className="btn btn-primary">Submit to a Track</Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-2">
        {tracks.map((track) => (
          <div key={track.id} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="kpi-icon"><FolderKanban size={18} /></div>
                <div>
                  <h3>{track.track_name}</h3>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <FileText size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                    {track.paper_count} submission{track.paper_count === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
              <Link to={`/author/submit?track=${track.id}`} className="btn btn-secondary btn-sm">
                Submit
              </Link>
            </div>
            <p style={{ marginTop: 14, color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
              {track.description || 'General research submissions for this track.'}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
