import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import { LoadingSpinner } from './components/StatusBadge';

import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/Profile';

import AuthorDashboard from './pages/author/AuthorDashboard';
import TracksList from './pages/author/TracksList';
import SubmitPaper from './pages/author/SubmitPaper';
import MySubmissions from './pages/author/MySubmissions';
import AuthorPaperDetail from './pages/author/AuthorPaperDetail';

import ReviewerDashboard from './pages/reviewer/ReviewerDashboard';
import ReviewPaper from './pages/reviewer/ReviewPaper';

import ChairDashboard from './pages/chair/ChairDashboard';
import ChairTracks from './pages/chair/ChairTracks';
import ChairPapers from './pages/chair/ChairPapers';
import ChairPaperDetail from './pages/chair/ChairPaperDetail';
import ChairAssignments from './pages/chair/ChairAssignments';
import ChairReviews from './pages/chair/ChairReviews';
import ChairDecisions from './pages/chair/ChairDecisions';
import ChairReports from './pages/chair/ChairReports';

function RootRedirect() {
  const { user, loading, getHomePath } = useAuth();
  if (loading) return <LoadingSpinner label="Loading portal..." />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomePath(user.role)} replace />;
}

const wrapRole = (roles, element) => (
  <ProtectedRoute allowedRoles={roles}>
    <Layout>{element}</Layout>
  </ProtectedRoute>
);

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/profile" element={wrapRole(['author', 'reviewer', 'chair'], <Profile />)} />

            {/* Author routes */}
            <Route path="/author/dashboard" element={wrapRole(['author'], <AuthorDashboard />)} />
            <Route path="/author/tracks" element={wrapRole(['author'], <TracksList />)} />
            <Route path="/author/submit" element={wrapRole(['author'], <SubmitPaper />)} />
            <Route path="/author/papers" element={wrapRole(['author'], <MySubmissions />)} />
            <Route path="/author/papers/:id" element={wrapRole(['author'], <AuthorPaperDetail />)} />

            {/* Reviewer routes */}
            <Route path="/reviewer/dashboard" element={wrapRole(['reviewer'], <ReviewerDashboard />)} />
            <Route path="/reviewer/papers/:id" element={wrapRole(['reviewer'], <ReviewPaper />)} />

            {/* Program Chair routes */}
            <Route path="/chair/dashboard" element={wrapRole(['chair'], <ChairDashboard />)} />
            <Route path="/chair/tracks" element={wrapRole(['chair'], <ChairTracks />)} />
            <Route path="/chair/papers" element={wrapRole(['chair'], <ChairPapers />)} />
            <Route path="/chair/papers/:id" element={wrapRole(['chair'], <ChairPaperDetail />)} />
            <Route path="/chair/assignments" element={wrapRole(['chair'], <ChairAssignments />)} />
            <Route path="/chair/reviews" element={wrapRole(['chair'], <ChairReviews />)} />
            <Route path="/chair/decisions" element={wrapRole(['chair'], <ChairDecisions />)} />
            <Route path="/chair/reports" element={wrapRole(['chair'], <ChairReports />)} />

            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
