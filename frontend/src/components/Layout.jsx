import React, { useCallback, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import api from '../api/client';
import { useToast } from './Toast';
import { extractErrorMessage } from '../utils/format';

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [headerStats, setHeaderStats] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const { showToast } = useToast();

  const fetchHeaderStats = useCallback(async () => {
    try {
      const res = await api.get('/dashboard/summary');
      setHeaderStats({
        ...res.data.kpis,
        warningThreshold: res.data.festival?.lowBudgetWarningPct ?? 80,
        criticalThreshold: res.data.festival?.lowBudgetCriticalPct ?? 92,
      });
    } catch {
      // handled silently in shell; individual pages surface errors
    }
  }, []);

  useEffect(() => {
    fetchHeaderStats();
  }, [fetchHeaderStats, refreshTick]);

  const notifyDataChanged = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const handleQuickScan = async () => {
    setScanning(true);
    try {
      const res = await api.post('/alerts/scan');
      showToast(
        `Crisis scan complete: ${res.data.criticalCount} Critical, ${res.data.warningCount} Warning, ${res.data.infoCount} Info.`,
        res.data.criticalCount > 0 ? 'warning' : 'success'
      );
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to run crisis scan.'), 'error');
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] flex">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        criticalCount={headerStats?.criticalAlerts || 0}
        activeAlerts={headerStats?.activeAlerts || 0}
      />

      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <Topbar
          onMenuClick={() => setSidebarOpen(true)}
          headerStats={headerStats}
          onQuickScan={handleQuickScan}
          scanning={scanning}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet context={{ refreshTick, notifyDataChanged, onQuickScan: handleQuickScan }} />
        </main>
      </div>
    </div>
  );
}
