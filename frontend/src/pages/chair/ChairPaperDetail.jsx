import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, Download, UserPlus, Trash2, Gavel } from 'lucide-react';
import api, { extractError, downloadProtectedFile, openProtectedPdf } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner, StatusBadge, formatDate, formatBytes } from '../../components/StatusBadge';

export default function ChairPaperDetail() {
  const { id } = useParams();
  const { showToast } = useToast();

  const [paper, setPaper] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const [reviewsData, setReviewsData] = useState({ reviews: [], average_score: null, review_count: 0 });
  const [existingDecision, setExistingDecision] = useState(null);

  const [selectedReviewer, setSelectedReviewer] = useState('');
  const [decisionValue, setDecisionValue] = useState('accepted');
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingDecision, setSavingDecision] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [pRes, aRes, rUsersRes, revRes, decRes] = await Promise.all([
        api.get(`/papers/${id}`),
        api.get(`/assignments?paper_id=${id}`),
        api.get('/auth/reviewers'),
        api.get(`/reviews/paper/${id}`),
        api.get(`/decisions/paper/${id}`),
      ]);
      setPaper(pRes.data.data);
      setAssignments(aRes.data.data || []);
      setReviewers(rUsersRes.data.data || []);
      setReviewsData(revRes.data.data || { reviews: [], average_score: null, review_count: 0 });

      const d = decRes.data.data;
      if (d && d.id) {
        setExistingDecision(d);
        setDecisionValue(d.decision);
        setRemarks(d.remarks || '');
      } else {
        setExistingDecision(null);
      }
      setError('');
    } catch (err) {
      setError(extractError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAssign = async () => {
    if (!selectedReviewer) return;
    try {
      await api.post('/assignments', { paper_id: id, reviewer_id: selectedReviewer });
      showToast('Reviewer assigned!', 'success');
      setSelectedReviewer('');
      loadAll();
    } catch (err) {
      showToast(extractError(err).message, 'error');
    }
  };

  const handleUnassign = async (assignmentId) => {
    if (!window.confirm('Remove this reviewer assignment? Any submitted review for this assignment will also be removed.')) {
      return;
    }
    try {
      await api.delete(`/assignments/${assignmentId}`);
      showToast('Reviewer removed.', 'success');
      loadAll();
    } catch (err) {
      showToast(extractError(err).message, 'error');
    }
  };

  const handleSaveDecision = async (e) => {
    e.preventDefault();
    setSavingDecision(true);
    try {
      if (existingDecision) {
        await api.put(`/decisions/${existingDecision.id}`, { decision: decisionValue, remarks });
        showToast('Decision updated!', 'success');
      } else {
        await api.post('/decisions', { paper_id: id, decision: decisionValue, remarks });
        showToast('Final decision recorded!', 'success');
      }
      loadAll();
    } catch (err) {
      showToast(extractError(err).message, 'error');
    } finally {
      setSavingDecision(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading paper management view..." />;
  if (error || !paper) return <div className="alert alert-error">{error || 'Paper not found'}</div>;

  const assignedReviewerIds = new Set(assignments.map((a) => String(a.reviewer_id)));
  const availableReviewers = reviewers.filter((r) => !assignedReviewerIds.has(String(r.id)));

  return (
    <div>
      <Link to="/chair/papers" className="btn btn-ghost btn-sm" style={{ marginBottom: 14 }}>
        <ArrowLeft size={14} /> Back to All Papers
      </Link>

      <div className="page-header">
        <div>
          <h1>{paper.title}</h1>
          <p className="page-subtitle">
            Author: <strong>{paper.author_name}</strong> ({paper.author_email}) • Track: <strong>{paper.track_name}</strong> • Submitted {formatDate(paper.submitted_at)}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {reviewsData.average_score !== null && (
            <span className="badge badge-purple" style={{ padding: '4px 10px' }}>
              Avg Score: {Number(reviewsData.average_score).toFixed(2)} / 10
            </span>
          )}
          <StatusBadge value={paper.decision || paper.status} />
        </div>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: '1.35fr 1fr', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <h3 style={{ marginBottom: 10 }}>Abstract</h3>
            <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7 }}>{paper.abstract}</p>
            <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border)', display: 'flex', gap: 10 }}>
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

          <div className="card">
            <div className="card-header">
              <h3>Confidential Peer Reviews ({reviewsData.review_count})</h3>
            </div>
            {reviewsData.reviews.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                No reviews have been submitted for this manuscript yet.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {reviewsData.reviews.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      padding: 14,
                      background: 'var(--surface-muted)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                      <div>
                        <strong>{r.reviewer_name}</strong>{' '}
                        <span className="form-hint">({r.reviewer_email})</span>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span className="badge badge-neutral">Score: {r.score} / 10</span>
                        <StatusBadge value={r.recommendation} />
                      </div>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.6 }}>
                      {r.comments}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <h3 style={{ marginBottom: 12 }}>Reviewer Assignments ({assignments.length})</h3>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <select
                className="form-select"
                value={selectedReviewer}
                onChange={(e) => setSelectedReviewer(e.target.value)}
              >
                <option value="">Select reviewer to assign...</option>
                {availableReviewers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.assigned_count} assigned)
                  </option>
                ))}
              </select>
              <button className="btn btn-primary btn-sm" onClick={handleAssign} disabled={!selectedReviewer}>
                <UserPlus size={14} /> Assign
              </button>
            </div>

            {assignments.length === 0 ? (
              <p className="form-hint">No reviewers assigned yet.</p>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {assignments.map((a) => (
                  <div
                    key={a.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{a.reviewer_name}</div>
                      <div className="form-hint">
                        {a.review_id ? `Reviewed: ${a.score}/10` : 'Review pending'}
                      </div>
                    </div>
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--danger)' }}
                      onClick={() => handleUnassign(a.id)}
                      title="Remove assignment"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h3>Final Decision</h3>
              {existingDecision && <StatusBadge value={existingDecision.decision} />}
            </div>
            <form onSubmit={handleSaveDecision}>
              <div className="form-group">
                <label className="form-label">Decision Outcome</label>
                <select
                  className="form-select"
                  value={decisionValue}
                  onChange={(e) => setDecisionValue(e.target.value)}
                >
                  <option value="accepted">Accepted</option>
                  <option value="revision_required">Revision Required</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Chair Remarks (visible to author)</label>
                <textarea
                  className="form-textarea"
                  placeholder="Provide summary rationale or revision instructions..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={savingDecision}>
                <Gavel size={15} />
                {savingDecision ? 'Saving...' : existingDecision ? 'Update Decision' : 'Record Decision'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
