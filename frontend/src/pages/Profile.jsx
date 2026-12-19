import { useNavigate } from 'react-router-dom';
import { LogOut, Mail, Building2, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { RoleBadge, formatDate } from '../components/StatusBadge';

export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Account Profile</h1>
          <p className="page-subtitle">Your conference identity and access boundary.</p>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 640 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 22 }}>
          <div>
            <h2>{user?.name}</h2>
            <p className="page-subtitle">Member since {formatDate(user?.created_at)}</p>
          </div>
          <RoleBadge role={user?.role} />
        </div>

        <div style={{ display: 'grid', gap: 14, borderTop: '1px solid var(--border)', paddingTop: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Mail size={16} color="var(--text-muted)" />
            <span style={{ color: 'var(--text-secondary)' }}>{user?.email}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Building2 size={16} color="var(--text-muted)" />
            <span style={{ color: 'var(--text-secondary)' }}>{user?.affiliation || 'No affiliation provided'}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Shield size={16} color="var(--text-muted)" />
            <span style={{ color: 'var(--text-secondary)' }}>
              {user?.role === 'chair'
                ? 'Full Program Chair access: tracks, assignments, confidential reviews, decisions, and reports.'
                : user?.role === 'reviewer'
                  ? 'Blind Reviewer access: assigned papers and own reviews only. Author identities are hidden.'
                  : 'Author access: manage own paper submissions and view final decisions. Confidential reviews are restricted.'}
            </span>
          </div>
        </div>

        <div style={{ marginTop: 24, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
          <button className="btn btn-danger" onClick={handleLogout}>
            <LogOut size={15} />
            Sign out of this device
          </button>
        </div>
      </div>
    </div>
  );
}
