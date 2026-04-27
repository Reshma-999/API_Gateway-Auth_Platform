// frontend/src/App.tsx
import React, { useState } from 'react';
import Sidebar from './components/Sidebar';
import Overview from './pages/Overview';
import AuthPage from './pages/AuthPage';
import { TenantsPage, RateLimitPage, ServicesPage } from './pages/OtherPages';

export default function App() {
  const [page, setPage] = useState('overview');
  const pages: Record<string, React.ReactNode> = {
    overview:  <Overview />,
    auth:      <AuthPage />,
    tenants:   <TenantsPage />,
    services:  <ServicesPage />,
    ratelimit: <RateLimitPage />,
  };
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar active={page} onNav={setPage} />
      <main style={{ flex: 1, overflowY: 'auto' }}>
        {pages[page]}
      </main>
    </div>
  );
}
