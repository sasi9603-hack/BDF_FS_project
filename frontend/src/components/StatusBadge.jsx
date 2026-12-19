export function StatusBadge({ value }) {
  if (!value) return <span className="badge badge-neutral">Pending</span>;
  const v = String(value).toLowerCase();
  const label = v.replace(/_/g, ' ');

  if (['accepted', 'strong_accept', 'accept'].includes(v)) {
    return <span className="badge badge-success">{label}</span>;
  }
  if (['weak_accept', 'under_review', 'submitted'].includes(v)) {
    return <span className="badge badge-info">{label}</span>;
  }
  if (['revision_required', 'borderline'].includes(v)) {
    return <span className="badge badge-warning">{label}</span>;
  }
  if (['rejected', 'reject', 'strong_reject'].includes(v)) {
    return <span className="badge badge-danger">{label}</span>;
  }
  return <span className="badge badge-neutral">{label}</span>;
}

export function RoleBadge({ role }) {
  const labels = {
    chair: 'Program Chair',
    reviewer: 'Reviewer',
    author: 'Author',
  };
  const cls =
    role === 'chair' ? 'badge-purple' : role === 'reviewer' ? 'badge-info' : 'badge-neutral';
  return <span className={`badge ${cls}`}>{labels[role] || role}</span>;
}

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="spinner-wrap">
      <div className="spinner" />
      <span>{label}</span>
    </div>
  );
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
