import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Settings2 } from 'lucide-react';
import api, { extractError } from '../../api/client';
import { LoadingSpinner, StatusBadge, formatDate } from '../../components/StatusBadge';

export default function ChairPapers() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [papers, setPapers] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [query, setQuery] = useState({
    search: searchParams.get('search') || '',
    track: searchParams.get('track') || '',
    decision: searchParams.get('decision') || '',
    sort: searchParams.get('sort') || 'submitted_at',
    order: searchParams.get('order') || 'desc',
    page: Number(searchParams.get('page')) || 1,
    limit: 8,
  });

  const loadPapers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        sort: query.sort,
        order: query.order,
        page: String(query.page),
        limit: String(query.limit),
      });
      if (query.search.trim()) params.set('search', query.search.trim());
      if (query.track) params.set('track', query.track);
      if (query.decision) params.set('decision', query.decision);

      const { data } = await api.get(`/papers?${params.toString()}`);
      setPapers(data.data || []);
      setMeta(data.meta || { total: 0, page: 1, limit: query.limit, totalPages: 1 });
      setError('');
    } catch (err) {
      setError(extractError(err).message);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    api.get('/tracks').then((res) => setTracks(res.data.data || []));
  }, []);

  useEffect(() => {
    const t = setTimeout(loadPapers, 180);
    return () => clearTimeout(t);
  }, [loadPapers]);

  const updateFilter = (patch) => {
    setQuery((prev) => {
      const next = { ...prev, ...patch, page: patch.page ?? 1 };
      const sp = {};
      if (next.search) sp.search = next.search;
      if (next.track) sp.track = next.track;
      if (next.decision) sp.decision = next.decision;
      if (next.sort !== 'submitted_at') sp.sort = next.sort;
      if (next.order !== 'desc') sp.order = next.order;
      setSearchParams(sp, { replace: true });
      return next;
    });
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>All Submissions</h1>
          <p className="page-subtitle">
            Search, filter by track or decision, sort by average review score, and paginate results.
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <input
          className="form-input"
          placeholder="Search title, abstract, keywords..."
          value={query.search}
          onChange={(e) => updateFilter({ search: e.target.value })}
        />
        <select
          className="form-select"
          value={query.track}
          onChange={(e) => updateFilter({ track: e.target.value })}
        >
          <option value="">All tracks</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.track_name}>{t.track_name}</option>
          ))}
        </select>
        <select
          className="form-select"
          value={query.decision}
          onChange={(e) => updateFilter({ decision: e.target.value })}
        >
          <option value="">All decisions</option>
          <option value="pending">Pending</option>
          <option value="accepted">Accepted</option>
          <option value="revision_required">Revision required</option>
          <option value="rejected">Rejected</option>
        </select>
        <select
          className="form-select"
          value={query.sort}
          onChange={(e) => updateFilter({ sort: e.target.value })}
        >
          <option value="submitted_at">Sort: Date Submitted</option>
          <option value="averageScore">Sort: Average Score</option>
          <option value="title">Sort: Title</option>
        </select>
        <select
          className="form-select"
          style={{ minWidth: 120 }}
          value={query.order}
          onChange={(e) => updateFilter({ order: e.target.value })}
        >
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
        </select>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card card-flush">
        {loading ? (
          <LoadingSpinner label="Searching submissions..." />
        ) : papers.length === 0 ? (
          <div className="empty-state">No papers match the current search and filter criteria.</div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Paper &amp; Author</th>
                    <th>Track</th>
                    <th>Reviews</th>
                    <th>Avg Score</th>
                    <th>Decision</th>
                    <th>Submitted</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {papers.map((p) => (
                    <tr key={p.id}>
                      <td style={{ maxWidth: 320 }}>
                        <div style={{ fontWeight: 600 }}>{p.title}</div>
                        <div className="form-hint">{p.author_name} ({p.author_email})</div>
                      </td>
                      <td><span className="badge badge-neutral">{p.track_name}</span></td>
                      <td>{p.review_count} / {p.assignment_count}</td>
                      <td>
                        {p.average_score !== null ? (
                          <strong>{Number(p.average_score).toFixed(2)}</strong>
                        ) : (
                          <span className="form-hint">—</span>
                        )}
                      </td>
                      <td><StatusBadge value={p.decision || p.status} /></td>
                      <td style={{ color: 'var(--text-muted)' }}>{formatDate(p.submitted_at)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <Link to={`/chair/papers/${p.id}`} className="btn btn-primary btn-sm">
                          <Settings2 size={13} /> Manage
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pagination">
              <span>
                Showing page <strong>{meta.page}</strong> of <strong>{meta.totalPages}</strong> ({meta.total} total)
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={meta.page <= 1}
                  onClick={() => updateFilter({ page: meta.page - 1 })}
                >
                  <ChevronLeft size={14} /> Prev
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => updateFilter({ page: meta.page + 1 })}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
