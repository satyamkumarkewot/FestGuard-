import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import Layout from './components/Layout';
import LoadingSpinner from './components/LoadingSpinner';
import ErrorBoundary from './components/ErrorBoundary';

import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import BudgetPage from './pages/BudgetPage';
import EventsPage from './pages/EventsPage';
import VolunteersPage from './pages/VolunteersPage';
import ResourcesPage from './pages/ResourcesPage';
import CrisesPage from './pages/CrisesPage';
import RecommendationsPage from './pages/RecommendationsPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import VenuesPage from './pages/VenuesPage';
import CrisisPlannerPage from './pages/CrisisPlannerPage';
import ScoringPage from './pages/ScoringPage';

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <LoadingSpinner label="Verifying session..." fullHeight />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            }}
          >
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<DashboardPage />} />
                <Route path="planner" element={<CrisisPlannerPage />} />
                <Route path="scoring" element={<ScoringPage />} />
                <Route path="venues" element={<VenuesPage />} />
                <Route path="budget" element={<BudgetPage />} />
                <Route path="events" element={<EventsPage />} />
                <Route path="volunteers" element={<VolunteersPage />} />
                <Route path="resources" element={<ResourcesPage />} />
                <Route path="crises" element={<CrisesPage />} />
                <Route path="recommendations" element={<RecommendationsPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
