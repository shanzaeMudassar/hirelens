import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { applications, auth, jobs } from '../api/hirelens';

function toArray(res, ...keys) {
  const payload = res?.data ?? res;
  if (Array.isArray(payload)) return payload;
  for (const k of [...keys, 'items', 'results', 'docs', 'list', 'data']) {
    if (Array.isArray(payload?.[k])) return payload[k];
  }
  return [];
}

export function JobBoard() {
  const [list, setList] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    setLoading(true);
    setErr('');
    jobs.list(q ? { q } : {})
      .then((res) => setList(toArray(res, 'jobs')))
      .catch((e) => {
        setErr(e?.response?.data?.message || e.message || 'Could not load jobs');
        setList([]);
      })
      .finally(() => setLoading(false));
  }, [q]);

  return (
    <div>
      <div className="hero">
        <h1>Find Your Next Role at HireLens</h1>
        <p>Upload your PDF resume and get instant AI-assisted screening.</p>
        <input
          style={{ marginTop: 14, padding: '10px 14px', width: '100%', maxWidth: 420, borderRadius: 8, border: 'none' }}
          placeholder="Search roles, skills, or locations..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {err && <div className="alert alert-err">{err}</div>}
      {loading ? <p>Loading open roles...</p> : list.length === 0 ? <p>No open jobs found.</p> : (
        <div className="grid">
          {list.map((j) => (
            <div className="card" key={j._id || j.id}>
              <h3>{j.title}</h3>
              <p style={{ color: '#64748b', fontSize: '0.9rem' }}>{j.department || 'Engineering'} • {j.location || 'Remote'}</p>
              <div className="badges">
                {j.employmentType && <span className="badge">{j.employmentType}</span>}
                {j.workMode && <span className="badge">{j.workMode}</span>}
                {j.experienceLevel && <span className="badge">{j.experienceLevel}</span>}
              </div>
              <Link className="btn" to={`/jobs/${j.slug || j._id || j.id}`}>View & Apply</Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function JobDetail() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', linkedin: '', coverLetter: '' });
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    jobs.get(id)
      .then((res) => setJob(res?.data?.job || res?.data || res))
      .catch((e) => setErr(e?.response?.data?.message || e.message));
  }, [id]);

  async function submit(e) {
    e.preventDefault();
    if (!file) return setErr('Please attach your resume as a PDF.');
    setBusy(true); setErr('');
    try {
      const res = await applications.apply({ ...form, jobId: job._id || job.id }, file, setProgress);
      setResult(res?.data?.application || res?.data || res);
    } catch (e) {
      setErr(e?.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!job) return <p>{err || 'Loading job details...'}</p>;

  return (
    <div className="grid" style={{ gridTemplateColumns: '1.1fr 0.9fr', alignItems: 'start' }}>
      <div className="card">
        <h2>{job.title}</h2>
        <p style={{ color: '#64748b', margin: '6px 0 14px' }}>{job.location} • {job.employmentType} • {job.workMode}</p>
        <p style={{ whiteSpace: 'pre-line', marginBottom: 16 }}>{job.description}</p>
        {Array.isArray(job.requiredSkills) && job.requiredSkills.length > 0 && (
          <>
            <h4>Key Skills</h4>
            <div className="badges">{job.requiredSkills.map((s) => <span className="badge" key={s}>{s}</span>)}</div>
          </>
        )}
      </div>

      <div className="card">
        <h3>Apply for this Role</h3>
        {result ? (
          <div className="alert alert-ok" style={{ marginTop: 12 }}>
            <strong>Application Submitted!</strong>
            <p style={{ marginTop: 6 }}>Save your Tracking ID: <code>{result.applicationId || result._id || result.id}</code></p>
            <p style={{ fontSize: '0.85rem', marginTop: 6 }}>Gemini AI is scoring your resume now. Check your progress anytime on the Track Status page.</p>
          </div>
        ) : (
          <form onSubmit={submit} style={{ marginTop: 12 }}>
            {err && <div className="alert alert-err">{err}</div>}
            <div className="form-group"><label>Full Name *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="form-group"><label>Email *</label><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="form-group"><label>Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="form-group"><label>LinkedIn URL</label><input value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} /></div>
            <div className="form-group"><label>Resume (PDF only) *</label><input required type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files[0])} /></div>
            <div className="form-group"><label>Short Note / Cover Letter</label><textarea rows={3} value={form.coverLetter} onChange={(e) => setForm({ ...form, coverLetter: e.target.value })} /></div>
            <button className="btn" type="submit" disabled={busy} style={{ width: '100%' }}>
              {busy ? `Uploading (${progress}%)...` : 'Submit Application'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function TrackStatus() {
  const [applicationId, setApplicationId] = useState('');
  const [email, setEmail] = useState('');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  async function check(e) {
    e.preventDefault(); setErr(''); setData(null);
    try {
      const res = await applications.status(applicationId.trim(), email.trim());
      setData(res?.data || res);
    } catch (e) {
      setErr(e?.response?.data?.message || e.message);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 500, margin: '0 auto' }}>
      <h2>Track Application Status</h2>
      <form onSubmit={check} style={{ marginTop: 14 }}>
        {err && <div className="alert alert-err">{err}</div>}
        <div className="form-group"><label>Application ID</label><input required placeholder="e.g. APP-..." value={applicationId} onChange={(e) => setApplicationId(e.target.value)} /></div>
        <div className="form-group"><label>Email Used to Apply</label><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <button className="btn" type="submit">Check Status</button>
      </form>
      {data && (
        <div className="alert alert-ok" style={{ marginTop: 16 }}>
          <p><strong>Candidate:</strong> {data.name}</p>
          <p><strong>Role:</strong> {data.job?.title}</p>
          <p><strong>Current Stage:</strong> <span className="badge badge-green">{data.stage}</span></p>
        </div>
      )}
    </div>
  );
}

export function HrLogin({ onLogin }) {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault(); setErr('');
    try {
      const user = await auth.login(email, password);
      onLogin(user);
      nav('/hr');
    } catch (e) {
      setErr(e?.response?.data?.message || 'Invalid login credentials');
    }
  }

  return (
    <div className="card" style={{ maxWidth: 420, margin: '0 auto' }}>
      <h2>HR Portal Login</h2>
      <form onSubmit={submit} style={{ marginTop: 14 }}>
        {err && <div className="alert alert-err">{err}</div>}
        <div className="form-group"><label>Email</label><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="form-group"><label>Password</label><input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <button className="btn" type="submit" style={{ width: '100%' }}>Sign In</button>
      </form>
    </div>
  );
}

export function HrDashboard() {
  const [allJobs, setAllJobs] = useState([]);
  const [selectedJob, setSelectedJob] = useState('');
  const [ranked, setRanked] = useState([]);

  useEffect(() => {
    jobs.listAll().then((res) => {
      const list = toArray(res, 'jobs');
      setAllJobs(list);
      if (list[0]) setSelectedJob(list[0]._id || list[0].id);
    });
  }, []);

  useEffect(() => {
    if (!selectedJob) return;
    jobs.ranking(selectedJob)
      .then((res) => setRanked(toArray(res, 'candidates', 'applications', 'ranking')))
      .catch(() => setRanked([]));
  }, [selectedJob]);

  async function moveStage(id, stage) {
    await applications.updateStage(id, stage);
    const res = await jobs.ranking(selectedJob);
    setRanked(toArray(res, 'candidates', 'applications', 'ranking'));
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <h2>AI Candidate Ranking Board</h2>
        <select style={{ padding: 9, borderRadius: 8, minWidth: 260 }} value={selectedJob} onChange={(e) => setSelectedJob(e.target.value)}>
          {allJobs.map((j) => <option key={j._id || j.id} value={j._id || j.id}>{j.title}</option>)}
        </select>
      </div>

      <table>
        <thead>
          <tr>
            <th>Candidate</th>
            <th>AI Match Score</th>
            <th>AI Summary</th>
            <th>Stage</th>
            <th>Resume</th>
          </tr>
        </thead>
        <tbody>
          {ranked.length === 0 ? (
            <tr><td colSpan="5">No applicants for this job yet.</td></tr>
          ) : ranked.map((c) => (
            <tr key={c._id || c.id}>
              <td><strong>{c.name}</strong><br /><small>{c.email}</small></td>
              <td><span className={`badge ${(c.aiScore ?? c.aiAnalysis?.score ?? 0) >= 70 ? 'badge-green' : 'badge-amber'}`}>
                {c.aiScore ?? c.aiAnalysis?.score ?? 'Pending'}%
              </span></td>
              <td style={{ maxWidth: 320 }}>{c.aiAnalysis?.summary || c.aiSummary || 'Analyzing...'}</td>
              <td>
                <select value={c.stage} onChange={(e) => moveStage(c._id || c.id, e.target.value)}>
                  {['applied', 'screening', 'interview', 'offer', 'hired', 'rejected'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </td>
              <td>{c.resumeUrl ? <a href={c.resumeUrl} target="_blank" rel="noreferrer">View PDF</a> : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
