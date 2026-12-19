import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import api, { extractError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner } from '../../components/StatusBadge';

export default function ChairTracks() {
  const { showToast } = useToast();
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ track_name: '', description: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadTracks = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/tracks');
      setTracks(data.data || []);
    } catch (err) {
      showToast(extractError(err).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTracks();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ track_name: '', description: '' });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (track) => {
    setEditing(track);
    setForm({ track_name: track.track_name, description: track.description || '' });
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await api.put(`/tracks/${editing.id}`, form);
        showToast('Track updated successfully.', 'success');
      } else {
        await api.post('/tracks', form);
        showToast('Track created successfully.', 'success');
      }
      setModalOpen(false);
      loadTracks();
    } catch (err) {
      setError(extractError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (track) => {
    if (!window.confirm(`Delete track "${track.track_name}"?`)) return;
    try {
      await api.delete(`/tracks/${track.id}`);
      showToast('Track deleted.', 'success');
      loadTracks();
    } catch (err) {
      showToast(extractError(err).message, 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Track Management</h1>
          <p className="page-subtitle">Create, update, and organize academic conference tracks.</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> New Track
        </button>
      </div>

      <div className="card card-flush">
        {loading ? (
          <LoadingSpinner label="Loading tracks..." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Track Name</th>
                  <th>Description</th>
                  <th>Submissions</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tracks.map((t) => (
                  <tr key={t.id}>
                    <td style={{ fontWeight: 600 }}>{t.track_name}</td>
                    <td style={{ color: 'var(--text-secondary)', maxWidth: 460 }}>{t.description || '—'}</td>
                    <td><span className="badge badge-neutral">{t.paper_count} paper(s)</span></td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => openEdit(t)}>
                          <Pencil size={13} /> Edit
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--danger)' }}
                          onClick={() => handleDelete(t)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: 14 }}>{editing ? 'Edit Track' : 'Create Track'}</h3>
            {error && (
              <div className="alert alert-error">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}
            <form onSubmit={handleSave}>
              <div className="form-group">
                <label className="form-label">Track Name *</label>
                <input
                  className="form-input"
                  value={form.track_name}
                  onChange={(e) => setForm({ ...form, track_name: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea
                  className="form-textarea"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Track'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
