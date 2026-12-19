import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, Download, ShieldAlert } from 'lucide-react';
import api, { extractError, downloadProtectedFile, openProtectedPdf } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner, StatusBadge, formatDate, formatBytes } from '../../components/StatusBadge';

export default function AuthorPaperDetail() {
  const { id } = useParams();
  const { showToast } = useToast();
  const [paper, setPaper] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/papers/${id}`)
      .then((res) => setPaper(res.data.data))
      .catch((err) => setError(extractError(err).message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingSpinner label="Loading paper details..." />;
  if (error) {
    return (
      <div>
        <Link to="/author/papers" className="btn btn-ghost btn-sm" style={{ marginBottom: 14 }}>
          <ArrowLeft size={14} /> Back to My Submissions
        </Link>
        <div className="alert alert-error">{error}</div>
      </div>
    );
  }

  return (
    <div>
      <Link to="/author/papers" className="btn btn-ghost btn-sm" style={{ marginBottom: 14 }}>
        <ArrowLeft size={14} /> Back to My Submissions
      </Link>

      <div className="page-header">
        <div>
          <h1>{paper.title}</h1>
          <p className="page-subtitle">
            Track: <strong>{paper.track_name}</strong> • Submitted {formatDate(paper.submitted_at)}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <StatusBadge value={paper.status} />
          <StatusBadge value={paper.decision} />
        </div>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: '1.5fr 1fr' }}>
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>Abstract</h3>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, whiteSpace: 'pre-line' }}>
            {paper.abstract}
          </p>

          {paper.keywords && (
            <div style={{ marginTop: 18 }}>
              <div className="form-label" style={{ marginBottom: 6 }}>Keywords</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {paper.keywords.split(',').map((k) => k.trim()).filter(Boolean).map((kw) => (
                  <span key={kw} className="badge badge-neutral">{kw}</span>
                ))}
              </div>
            </div>
          )}

          <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => openProtectedPdf(paper.id).catch((e) => showToast(extractError(e).message, 'error'))}
            >
              <FileText size={14} /> View PDF
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() =>
                downloadProtectedFile(`/papers/${paper.id}/pdf`, paper.original_filename || `paper-${paper.id}.pdf`)
                  .catch((e) => showToast(extractError(e).message, 'error'))
              }
            >
              <Download size={14} /> Download ({formatBytes(paper.file_size)})
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginBottom: 12 }}>Editorial Decision</h3>
            {paper.decision ? (
              <div>
                <div style={{ marginBottom: 10 }}>
                  <StatusBadge value={paper.decision} />
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.6 }}>
                  {paper.decision_remarks || 'No additional remarks provided by the Program Chair.'}
                </p>
                <div className="form-hint" style={{ marginTop: 10 }}>
                  Decided on {formatDate(paper.decided_at)}
                </div>
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Your manuscript is currently awaiting a final decision from the Program Chair.
              </p>
            )}
          </div>

          <div className="alert alert-info" style={{ marginBottom: 0 }}>
            <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span style={{ fontSize: '0.82rem' }}>
              Individual reviewer scores and confidential comments are kept private under the conference double-blind policy.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
