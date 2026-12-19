import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from './StatusBadge';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading, getHomePath } = useAuth();

  if (loading) {
    return <LoadingSpinner label="Verifying session..." />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getHomePath(user.role)} replace />;
  }
  return children;
}
