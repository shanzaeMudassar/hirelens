import { useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { auth } from './api/hirelens';
import ChatWidget from './components/ChatWidget';
import { HrDashboard, HrLogin, JobBoard, JobDetail, TrackStatus } from './pages/Pages';
import './App.css';

export default function App() {
  const [loggedIn, setLoggedIn] = useState(auth.isLoggedIn());

  function handleLogout() {
    auth.logout();
    setLoggedIn(false);
  }

  return (
    <BrowserRouter>
      <nav className="nav">
        <Link className="nav-brand" to="/">HireLens</Link>
        <div className="nav-links">
          <Link to="/">Open Jobs</Link>
          <Link to="/track">Track Status</Link>
          {loggedIn ? (
            <>
              <Link to="/hr">HR Dashboard</Link>
              <button onClick={handleLogout}>Logout</button>
            </>
          ) : (
            <Link to="/login">HR Login</Link>
          )}
        </div>
      </nav>

      <main className="container">
        <Routes>
          <Route path="/" element={<JobBoard />} />
          <Route path="/jobs/:id" element={<JobDetail />} />
          <Route path="/track" element={<TrackStatus />} />
          <Route path="/login" element={<HrLogin onLogin={() => setLoggedIn(true)} />} />
          <Route path="/hr" element={loggedIn ? <HrDashboard /> : <Navigate to="/login" />} />
        </Routes>
      </main>

      <ChatWidget />
    </BrowserRouter>
  );
}
