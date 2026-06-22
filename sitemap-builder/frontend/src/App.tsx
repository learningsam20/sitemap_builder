import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useStore } from './store';
import Layout from './components/Layout';
import { History } from './pages/History';
import { GraphView } from './pages/GraphView';
import { PageExplorer } from './pages/PageExplorer';
import { SearchView } from './pages/SearchView';
import { DiffView } from './pages/DiffView';
import { SettingsView } from './pages/SettingsView';

export default function App() {
  const loadCrawls = useStore((s) => s.loadCrawls);
  const theme = useStore((s) => s.theme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    loadCrawls();
  }, [loadCrawls]);

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/history" replace />} />
          <Route path="history" element={<History />} />
          <Route path="graph" element={<GraphView />} />
          <Route path="explorer" element={<PageExplorer />} />
          <Route path="search" element={<SearchView />} />
          <Route path="diff" element={<DiffView />} />
          <Route path="settings" element={<SettingsView />} />
          <Route path="*" element={<Navigate to="/history" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
