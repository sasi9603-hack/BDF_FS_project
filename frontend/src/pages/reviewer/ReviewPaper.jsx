import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, FileText, Download, CheckCircle2, AlertCircle } from 'lucide-react';
import api, { extractError, downloadProtectedFile, openProtectedPdf } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner, formatBytes, formatDate } from '../../components/StatusBadge';

const RECOMMENDATIONS = [
  { value: 'strong_accept', label: 'Strong Accept' },
  { value: 'accept', label: 'Accept' },
  { value: 'weak_accept', label: 'Weak Accept' },
  { value: 'borderline', label: 'Borderline' },
  { value: 'revision_required', label: 'Revision Required' },
  { value: 'reject', label: 'Reject' },
  { value: 'strong_reject', label: 'Strong Reject' },
];

export default function ReviewPaper() {
  const { id } = useParams();
  const { showToast } = useToast();

  const [paper, setPaper] = useState(null);
  const [score, setScore] = useState(7);
  const [recommendation, setRecommendation] = useState('accept');
  const [comments, setComments] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [savedConfirm, setSavedConfirm] = useState(false);

  const loadPaper = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/papers/${id}`);
      const p = data.data;
      setPaper(p);
      if (p.my_review_id) {
        setScore(p.my_review_score || 7);
        setRecommendation(p.my_review_recommendation || 'accept');
        setComments(p.my_review_comments || '');
      }
      setError('');
    } catch (err) {
      setError(extractError(err).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPaper();
  }, [id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setSavedConfirm(false);
    setSaving(true);
    try {
      if (paper.my_review_id) {
        await api.put(`/reviews/${paper.my_review_id}`, {
          score: Number(score),
          recommendation,
          comments,
        });
        showToast('Review updated successfully!', 'success');
      } else {
        await api.post('/reviews', {
          assignment_id: paper.assignment_id,
          score: Number(score),
          recommendation,
          comments,
        });
        showToast('Review submitted successfully!', 'success');
      }
      setSavedConfirm(true);
      await loadPaper();
    } catch (err) {
      const parsed = extractError(err);
      setError(parsed.message);
      setFieldErrors(parsed.fields);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading blind manuscript..." />;
  if (!paper && error) {
    return (
      <div>
        <Link to="/reviewer/dashboard" className="btn btn-ghost btn-sm" style={{ marginBottom: 14 }}>
          <ArrowLeft size={14} /> Back to Assigned Papers
        </Link>
        <div className="alert alert-error">{error}</div>
      </div>
    );
  }

  return (
    <div>
      <Link to="/reviewer/dashboard" className="btn btn-ghost btn-sm" style={{ marginBottom: 14 }}>
        <ArrowLeft size={14} /> Back to Assigned Papers
      </Link>

      <div className="page-header">
        <div>
          <h1>{paper.title}</h1>
          <p className="page-subtitle">
            Track: <strong>{paper.track_name}</strong> • Submitted {formatDate(paper.submitted_at)} • Author: <em>Anonymized</em>
          </p>
        </div>
        <span className="badge badge-info" style={{ padding: '5px 12px' }}>
          <ShieldCheck size={14} /> Blind Review View
        </span>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: '1.15fr 1fr', alignItems: 'start' }}>
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>Manuscript Abstract</h3>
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
              <FileText size={14} /> Open Blinded PDF
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() =>
                downloadProtectedFile(`/papers/${paper.id}/pdf`, paper.original_filename || `blind-${paper.id}.pdf`)
                  .catch((e) => showToast(extractError(e).message, 'error'))
              }
            >
              <Download size={14} /> Download ({formatBytes(paper.file_size)})
            </button>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3>{paper.my_review_id ? 'Update Your Review' : 'Submit Peer Review'}</h3>
            {paper.my_review_id && <span className="badge badge-success">Submitted</span>}
          </div>

          {savedConfirm && (
            <div className="alert alert-success">
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>Your evaluation has been recorded confidentially for the Program Chair.</span>
            </div>
          )}

          {error && (
            <div className="alert alert-error">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Overall Score (1–10) *</label>
              <div className="score-grid">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                  <button
                    key={num}
                    type="button"
                    className={`score-btn ${Number(score) === num ? 'selected' : ''}`}
                    onClick={() => setScore(num)}
                  >
                    {num}
                  </button>
                ))}
              </div>
              {fieldErrors.score && <span className="form-error">{fieldErrors.score}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="recommendation">Recommendation *</label>
              <select
                id="recommendation"
                className="form-select"
                value={recommendation}
                onChange={(e) => setRecommendation(e.target.value)}
              >
                {RECOMMENDATIONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
              {fieldErrors.recommendation && <span className="form-error">{fieldErrors.recommendation}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="comments">Confidential Review Comments *</label>
              <textarea
                id="comments"
                className="form-textarea"
                style={{ minHeight: 150 }}
                placeholder="Evaluate novelty, technical rigor, clarity, strengths, and areas for improvement (min 10 characters)."
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                required
              />
              {fieldErrors.comments && <span className="form-error">{fieldErrors.comments}</span>}
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={saving}>
              {saving ? 'Saving Review...' : paper.my_review_id ? 'Update Review' : 'Submit Review'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
