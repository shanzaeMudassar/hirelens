import { useEffect, useState } from 'react';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { auth } from './api/hirelens';
import ChatWidget from './components/ChatWidget';
import { HrDashboard, HrLogin, JobBoard, JobDetail, TrackStatus } from './pages/Pages';
import './App.css';

function Brand() {
  return <Link className="brand" to="/" aria-label="HireLens home"><span className="brand-mark" aria-hidden="true"><span /></span><span>Hire<span className="brand-accent">Lens</span></span></Link>;
}

function Layout() {
  const [loggedIn, setLoggedIn] = useState(auth.isLoggedIn());
  const location = useLocation();
  const isHr = location.pathname.startsWith('/hr');

  useEffect(() => {
    const logout = () => setLoggedIn(false);
    window.addEventListener('hirelens:logout', logout);
    return () => window.removeEventListener('hirelens:logout', logout);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    const title = location.pathname === '/track' ? 'Track application' : location.pathname === '/login' ? 'HR sign in' : isHr ? 'HR workspace' : 'Careers';
    document.title = `${title} | HireLens`;
  }, [location.pathname, isHr]);

  function handleLogout() {
    auth.logout();
    setLoggedIn(false);
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <nav className="nav" aria-label="Main navigation">
          <Brand />
          <div className="nav-links">
            <NavLink to="/" end>Open jobs</NavLink>
            <NavLink to="/track">Track application</NavLink>
            {loggedIn ? (
              <><NavLink to="/hr">HR workspace</NavLink><button className="btn btn-outline nav-action" onClick={handleLogout}>Sign out</button></>
            ) : <NavLink className="btn nav-action" to="/login">HR sign in <span aria-hidden="true">↗</span></NavLink>}
          </div>
        </nav>
      </header>
      <main id="main" className={`container ${isHr ? 'workspace-container' : ''}`}>
        <Routes>
          <Route path="/" element={<JobBoard />} />
          <Route path="/jobs/:id" element={<JobDetail key={location.pathname} />} />
          <Route path="/track" element={<TrackStatus />} />
          <Route path="/login" element={loggedIn ? <Navigate to="/hr" replace /> : <HrLogin onLogin={() => setLoggedIn(true)} />} />
          <Route path="/hr" element={loggedIn ? <HrDashboard /> : <Navigate to="/login" replace />} />
          <Route path="*" element={<div className="empty-state"><h1>Page not found</h1><p>The page you requested is unavailable.</p><Link to="/" className="btn">Find open jobs</Link></div>} />
        </Routes>
      </main>
      <footer className="site-footer"><div className="footer-inner"><Brand /><span>AI-assisted recruitment platform</span><Link to="/track">Track an application →</Link></div></footer>
      {!isHr && <ChatWidget />}
    </>
  );
}

export default function App() {
  return <BrowserRouter><Layout /></BrowserRouter>;
}
