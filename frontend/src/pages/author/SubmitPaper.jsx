import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { UploadCloud, FileText, AlertCircle } from 'lucide-react';
import api, { extractError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { formatBytes } from '../../components/StatusBadge';

export default function SubmitPaper() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [tracks, setTracks] = useState([]);
  const [form, setForm] = useState({
    title: '',
    abstract: '',
    keywords: '',
    track_id: searchParams.get('track') || '',
  });
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get('/tracks').then((res) => {
      const list = res.data.data || [];
      setTracks(list);
      if (!form.track_id && list.length > 0) {
        setForm((prev) => ({ ...prev, track_id: String(list[0].id) }));
      }
    });
  }, []);

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFieldErrors((prev) => ({ ...prev, pdf: '' }));

    if (selected.type !== 'application/pdf' || !selected.name.toLowerCase().endsWith('.pdf')) {
      setFieldErrors((prev) => ({ ...prev, pdf: 'Only PDF (.pdf) files are accepted.' }));
      setFile(null);
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setFieldErrors((prev) => ({ ...prev, pdf: 'PDF must be smaller than 5 MB.' }));
      setFile(null);
      return;
    }
    setFile(selected);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    if (!file) {
      setFieldErrors({ pdf: 'Please attach your manuscript PDF file.' });
      return;
    }

    const formData = new FormData();
    formData.append('title', form.title);
    formData.append('abstract', form.abstract);
    formData.append('keywords', form.keywords);
    formData.append('track_id', form.track_id);
    formData.append('pdf', file);

    setSubmitting(true);
    try {
      const { data } = await api.post('/papers', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast('Paper submitted successfully!', 'success');
      navigate(`/author/papers/${data.data.id}`);
    } catch (err) {
      const parsed = extractError(err);
      setError(parsed.message);
      setFieldErrors(parsed.fields);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Submit Manuscript</h1>
          <p className="page-subtitle">Upload your research paper PDF for double-blind peer review.</p>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 760 }}>
        {error && (
          <div className="alert alert-error">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="title">Paper Title *</label>
            <input
              id="title"
              className="form-input"
              placeholder="e.g., Adaptive Query Optimization for Hybrid Cloud Databases"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
            {fieldErrors.title && <span className="form-error">{fieldErrors.title}</span>}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="track_id">Conference Track *</label>
              <select
                id="track_id"
                className="form-select"
                value={form.track_id}
                onChange={(e) => setForm({ ...form, track_id: e.target.value })}
                required
              >
                <option value="">Select a track</option>
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>{t.track_name}</option>
                ))}
              </select>
              {fieldErrors.track_id && <span className="form-error">{fieldErrors.track_id}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="keywords">Keywords</label>
              <input
                id="keywords"
                className="form-input"
                placeholder="machine learning, edge, optimization"
                value={form.keywords}
                onChange={(e) => setForm({ ...form, keywords: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="abstract">Abstract *</label>
            <textarea
              id="abstract"
              className="form-textarea"
              placeholder="Provide a concise summary of your research problem, methodology, and key findings (min 20 characters)."
              value={form.abstract}
              onChange={(e) => setForm({ ...form, abstract: e.target.value })}
              required
            />
            <div className="form-hint">{form.abstract.trim().length} characters</div>
            {fieldErrors.abstract && <span className="form-error">{fieldErrors.abstract}</span>}
          </div>

          <div className="form-group">
            <label className="form-label">Manuscript PDF * (max 5 MB)</label>
            <label className="dropzone">
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
              {file ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                  <FileText size={22} color="var(--navy)" />
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 600 }}>{file.name}</div>
                    <div className="form-hint">{formatBytes(file.size)} • Click to replace</div>
                  </div>
                </div>
              ) : (
                <div>
                  <UploadCloud size={26} color="var(--navy-soft)" style={{ marginBottom: 6 }} />
                  <div style={{ fontWeight: 600 }}>Click to choose a PDF file</div>
                  <div className="form-hint">For blind review, omit author names inside the PDF if possible.</div>
                </div>
              )}
            </label>
            {fieldErrors.pdf && <span className="form-error">{fieldErrors.pdf}</span>}
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
            <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Uploading & Submitting...' : 'Submit Paper'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
