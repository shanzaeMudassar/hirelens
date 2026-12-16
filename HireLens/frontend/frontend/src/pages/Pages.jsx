import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { applications, auth, jobs, analytics } from '../api/hirelens';

const STAGES = ['Applied', 'Shortlisted', 'Interview', 'Offered', 'Hired', 'Rejected'];
const EMPLOYMENT = ['Full-time', 'Part-time', 'Internship', 'Contract', 'Temporary'];
const MODES = ['On-site', 'Remote', 'Hybrid'];
const LEVELS = ['Intern', 'Junior', 'Mid', 'Senior', 'Lead'];
const JOB_STATES = ['draft', 'open', 'closed'];
const errorText = (e) => e?.message || 'Something went wrong. Please try again.';
const items = (res) => Array.isArray(res?.data?.items) ? res.data.items : [];
const dateText = (date) => date && !Number.isNaN(new Date(date).getTime()) ? new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const idOf = (obj) => obj?._id || obj?.id;
const initials = (str) => (str || 'HireLens').trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase();
const readable = (s) => s ? s[0].toUpperCase() + s.slice(1) : '';
const safeUrl = (url) => typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null;

function Alert({ children, success = false }) {
  return <div className={`alert ${success ? 'alert-ok' : 'alert-err'}`} role={success ? 'status' : 'alert'}>{children}</div>;
}
function Loading({ children = 'Loading…' }) {
  return <div className="empty-state" role="status"><span className="spinner" aria-hidden="true" />{children}</div>;
}
function Empty({ title, children, action }) {
  return <div className="empty-state"><span className="empty-symbol" aria-hidden="true">⌕</span><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>;
}
function Field({ label, id, children, hint }) {
  return <div className="form-group"><label htmlFor={id}>{label}</label>{children}{hint && <small className="muted">{hint}</small>}</div>;
}
function Select({ id, label, options, value, onChange, empty = 'All', required = false, disabled = false }) {
  return <Field id={id} label={label}><select id={id} value={value} onChange={(e) => onChange(e.target.value)} required={required} disabled={disabled}>
    {empty !== null && <option value="">{empty}</option>}{options.map(o => <option key={o} value={o}>{readable(o)}</option>)}
  </select></Field>;
}
function Tags({ values = [], tone = '' }) {
  return <div className="badges">{values.filter(Boolean).map((value, i) => <span key={`${value}-${i}`} className={`badge ${tone}`}>{value}</span>)}</div>;
}
function Stage({ value }) {
  return <span className={`stage stage-${(value || '').toLowerCase()}`}><span aria-hidden="true" />{value || 'Unknown'}</span>;
}
function Score({ ai }) {
  const score = ai?.status === 'completed' && typeof ai.score === 'number' ? Math.min(100, Math.max(0, ai.score)) : null;
  return score === null ? <span className="badge">{readable(ai?.status || 'pending')}</span> : <div className="score"><strong>{score}%</strong><span className="score-track"><span style={{ width: `${score}%` }} /></span></div>;
}
function Pagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  return <div className="pagination"><button className="btn btn-outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>← Previous</button><span>Page {page} of {totalPages}</span><button className="btn btn-outline" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next →</button></div>;
}

export function JobBoard() {
  const [filters, setFilters] = useState({ q: '', workMode: '', employmentType: '', experienceLevel: '' });
  const [search, setSearch] = useState(filters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setErr('');
    const params = Object.fromEntries(Object.entries(search).filter(([, v]) => v.trim()));
    jobs.list({ ...params, page, limit: 12 })
      .then(res => { if (active) setData(res.data); })
      .catch(e => { if (active) { setErr(errorText(e)); setData(null); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, page, retry]);
  function change(key, value) { setFilters(prev => ({ ...prev, [key]: value })); }
  function submit(e) { e.preventDefault(); setPage(1); setSearch({ ...filters, q: filters.q.trim() }); }
  function reset() { const defaults = { q: '', workMode: '', employmentType: '', experienceLevel: '' }; setFilters(defaults); setSearch(defaults); setPage(1); }
  const cards = data?.items || [];

  return <>
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow"><span className="live-dot" /> Your next opportunity starts here</p>
        <h1>Find work that fits<br className="desktop-only" /> your ambition<span className="hero-period">.</span></h1>
        <p className="hero-description">Explore open roles, upload your resume, and stay informed at every step of the hiring process.</p>
        <a className="btn btn-light" href="#open-jobs">Explore open jobs <span aria-hidden="true">↓</span></a>
        <Link className="hero-link" to="/track">Already applied? Track your status →</Link>
      </div>
      <div className="hero-process">
        <div className="process-heading"><span className="process-icon" aria-hidden="true">✓</span><div><strong>Your application journey</strong><p>Three simple steps</p></div></div>
        {[['01', 'Discover', 'Find a role that matches your interests.'], ['02', 'Apply', 'Share your details and PDF resume.'], ['03', 'Stay updated', 'Track progress with your application ID.']].map(([n, title, desc]) => <div className="process-step" key={n}><span className="step-no">{n}</span><div><strong>{title}</strong><p>{desc}</p></div></div>)}
      </div>
    </section>
    <section id="open-jobs" className="section">
      <div className="section-heading"><div><p className="eyebrow">Careers</p><h2>Open opportunities</h2><p className="muted">Explore the roles currently accepting applications.</p></div>{!loading && !err && <span className="count-label">{data?.total ?? cards.length} open {data?.total === 1 ? 'role' : 'roles'}</span>}</div>
      <form className="filter-panel" onSubmit={submit}>
        <Field label="Search" id="job-search"><input id="job-search" type="search" placeholder="Job title, skill or location" maxLength={100} value={filters.q} onChange={e => change('q', e.target.value)} /></Field>
        <Select id="work-mode" label="Work mode" options={MODES} value={filters.workMode} onChange={v => change('workMode', v)} />
        <Select id="employment" label="Job type" options={EMPLOYMENT} value={filters.employmentType} onChange={v => change('employmentType', v)} />
        <Select id="level" label="Experience" options={LEVELS} value={filters.experienceLevel} onChange={v => change('experienceLevel', v)} />
        <button className="btn" type="submit">Search jobs</button>
        <button className="text-button" type="button" onClick={reset}>Clear</button>
      </form>
      {loading ? <Loading>Finding open roles…</Loading> : err ? <><Alert>{err}</Alert><button className="btn btn-outline" onClick={() => setRetry(r => r + 1)}>Try again</button></> : cards.length === 0 ? <Empty title="No matching opportunities" action={<button className="btn btn-outline" onClick={reset}>Clear filters</button>}>Try another keyword or remove your filters.</Empty> :
        <><div className="job-grid">{cards.map(j => <article className="card job-card" key={idOf(j)}>
          <div className="job-card-top"><span className="job-icon" aria-hidden="true">{initials(j.department || j.title)}</span><span className="open-tag"><span /> Open</span></div>
          <p className="small-label">{j.department || 'Careers'}</p><h3>{j.title}</h3><p className="muted">{j.location || 'Location not specified'}</p>
          <Tags values={[j.employmentType, j.workMode, j.experienceLevel]} />
          <p className="job-description">{j.description}</p>
          <Link className="job-link" to={`/jobs/${j.slug || idOf(j)}`}>View role & apply <span aria-hidden="true">↗</span></Link>
        </article>)}</div><Pagination page={page} totalPages={data?.totalPages || 1} onChange={setPage} /></>}
    </section>
  </>;
}

const initialApplication = { name: '', email: '', phone: '', location: '', linkedin: '', portfolio: '', coverLetter: '', whatsappOptIn: false };

export function JobDetail() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [form, setForm] = useState(initialApplication);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let active = true;
    jobs.get(id).then(res => { if (active) setJob(res.data); }).catch(e => { if (active) setErr(errorText(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  function update(k, value) { setForm(p => ({ ...p, [k]: value })); }
  async function submit(e) {
    e.preventDefault();
    if (!file || !file.name.toLowerCase().endsWith('.pdf')) return setErr('Please attach a PDF resume.');
    setBusy(true); setErr(''); setProgress(0);
    try {
      const res = await applications.apply({ ...form, jobId: idOf(job) }, file, setProgress);
      setResult(res.data);
    } catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  }
  if (loading) return <Loading>Loading job details…</Loading>;
  if (!job) return <><Link className="back-link" to="/">← All open jobs</Link><Alert>{err || 'Job not found.'}</Alert></>;
  const accepting = job.isAcceptingApplications ?? (job.status === 'open' && (!job.deadline || new Date(job.deadline) > new Date()));
  return <>
    <Link className="back-link" to="/">← All open jobs</Link>
    <div className="detail-header"><div><p className="eyebrow">{job.department || 'Career opportunity'}</p><h1>{job.title}</h1><p className="muted">{job.location}{job.deadline && ` · Apply by ${dateText(job.deadline)}`}</p><Tags values={[job.employmentType, job.workMode, job.experienceLevel]} /></div><span className="badge badge-green">{accepting ? 'Accepting applications' : 'Applications closed'}</span></div>
    <div className="detail-grid">
      <article className="card detail-card">
        {safeUrl(job.coverImage?.url) && <img className="job-cover" src={job.coverImage.url} alt="" />}
        <h2>About the role</h2><p className="prose">{job.description}</p>
        {!!job.responsibilities?.length && <><h3>What you will do</h3><ul className="prose-list">{job.responsibilities.map((r,i) => <li key={i}>{r}</li>)}</ul></>}
        {!!job.requiredSkills?.length && <><h3>Required skills</h3><Tags values={job.requiredSkills} tone="badge-green" /></>}
        {!!job.niceToHaveSkills?.length && <><h3>Nice to have</h3><Tags values={job.niceToHaveSkills} /></>}
        {!!job.minExperienceYears && <p className="muted">Minimum experience: {job.minExperienceYears} years</p>}
        <div className="info-box"><strong>What happens next?</strong><p>Your resume will be reviewed with AI assistance. The hiring team is responsible for the final decision.</p></div>
      </article>
      <section className="card form-card">
        <h2>Apply for this role</h2><p className="muted">Fields marked * are required.</p>
        {result ? <div className="success-panel"><span className="success-symbol">✓</span><h3>Application submitted</h3><p>Save this tracking ID to check your progress using your application email.</p><code className="tracking-id">{result.applicationId}</code><Link className="btn full-width" to="/track">Track application →</Link></div> : !accepting ? <Empty title="Applications are closed"><span>This role is no longer receiving applications.</span></Empty> :
          <form onSubmit={submit} className="stack-form">
            {err && <Alert>{err}</Alert>}
            <Field label="Full name *" id="app-name"><input id="app-name" autoComplete="name" required minLength={2} maxLength={100} value={form.name} onChange={e => update('name', e.target.value)} placeholder="Your full name" /></Field>
            <Field label="Email address *" id="app-email"><input id="app-email" autoComplete="email" required type="email" maxLength={120} value={form.email} onChange={e => update('email', e.target.value)} placeholder="name@example.com" /></Field>
            <Field label="Phone number" id="app-phone"><input id="app-phone" type="tel" autoComplete="tel" maxLength={30} value={form.phone} onChange={e => update('phone', e.target.value)} placeholder="+92…" /></Field>
            <Field label="Location" id="app-location"><input id="app-location" maxLength={120} value={form.location} onChange={e => update('location', e.target.value)} /></Field>
            <Field label="LinkedIn profile" id="app-linkedin"><input id="app-linkedin" maxLength={300} value={form.linkedin} onChange={e => update('linkedin', e.target.value)} placeholder="linkedin.com/in/yourname" /></Field>
            <Field label="Portfolio URL" id="app-portfolio"><input id="app-portfolio" maxLength={300} value={form.portfolio} onChange={e => update('portfolio', e.target.value)} placeholder="yourportfolio.com" /></Field>
            <div className="upload-box"><Field id="app-resume" label="Resume (PDF) *"><input id="app-resume" required type="file" accept="application/pdf,.pdf" onChange={e => setFile(e.target.files?.[0] || null)} /></Field><small className="muted">{file ? file.name : 'Upload your CV as a PDF file.'}</small></div>
            <Field label="Cover letter or short note" id="app-note"><textarea id="app-note" rows={4} maxLength={5000} value={form.coverLetter} onChange={e => update('coverLetter', e.target.value)} placeholder="Tell us a little about your experience…" /></Field>
            <label className="check-label"><input type="checkbox" checked={form.whatsappOptIn} onChange={e => update('whatsappOptIn', e.target.checked)} /> Receive application updates via WhatsApp when available.</label>
            {busy && <div role="status"><progress max="100" value={progress} /> <small>{progress}% uploaded</small></div>}
            <button type="submit" className="btn full-width" disabled={busy}>{busy ? 'Submitting…' : 'Submit application →'}</button>
          </form>}
      </section>
    </div>
  </>;
}

export function TrackStatus() {
  const [applicationId, setApplicationId] = useState('');
  const [email, setEmail] = useState('');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function check(e) {
    e.preventDefault(); setBusy(true); setErr(''); setData(null);
    try { const res = await applications.status(applicationId.trim(), email.trim()); setData(res.data); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  }
  return <div className="solo-layout"><section className="solo-intro"><p className="eyebrow">Candidate portal</p><h1>Know where you<br /> stand.</h1><p className="muted">Enter your tracking ID and the email you used when applying to see your latest application status.</p><div className="info-box"><strong>Where is my tracking ID?</strong><p>It is shown after you submit your application. You can use the same ID whenever you check for an update.</p></div><Link className="back-link" to="/">← Explore open jobs</Link></section>
      <section className="card form-card"><h2>Track application</h2><p className="muted">Your application details remain private.</p><form onSubmit={check} className="stack-form">
        {err && <Alert>{err}</Alert>}
        <Field id="track-id" label="Application ID *" hint="24-character ID from your submission."><input id="track-id" required pattern="[a-fA-F0-9]{24}" title="Enter the 24-character tracking ID" value={applicationId} onChange={e => setApplicationId(e.target.value)} placeholder="Enter application ID" /></Field>
        <Field id="track-email" label="Email address *"><input id="track-email" autoComplete="email" required type="email" maxLength={120} value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" /></Field>
        <button className="btn full-width" disabled={busy} type="submit">{busy ? 'Checking…' : 'Check status →'}</button>
      </form>
      {data && <div className="tracking-result" aria-live="polite"><p className="eyebrow">Current status</p><h3>{data.job?.title || 'Application'}</h3><p className="muted">{data.candidateName}</p><Stage value={data.stage} /><h4>Application history</h4><ol className="timeline">{(data.timeline || []).map((t,i) => <li key={i}><span className="timeline-dot" /><div><strong>{t.stage}</strong><small className="muted">{dateText(t.at)}</small></div></li>)}</ol><p className="muted">Last updated: {dateText(data.updatedAt)}</p></div>}
    </section></div>;
}

export function HrLogin({ onLogin }) {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const user = await auth.login(email.trim(), password); onLogin(user); nav('/hr', { replace: true }); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  }
  return <div className="solo-layout login-layout"><section className="login-intro"><p className="eyebrow"><span className="live-dot" /> HR workspace</p><h1>Recruit with<br /> clarity.</h1><p>Manage open roles, review resumes and track candidates throughout the hiring journey.</p><ul className="login-features"><li><span>✓</span> Job management and pipeline visibility</li><li><span>✓</span> AI-assisted resume review</li><li><span>✓</span> Candidate history and interview questions</li></ul></section><section className="card form-card"><h2>Welcome back</h2><p className="muted">Sign in with your authorized HR account.</p><form className="stack-form" onSubmit={submit}>
    {err && <Alert>{err}</Alert>}
    <Field id="login-email" label="Email address"><input id="login-email" autoComplete="username" required type="email" maxLength={120} placeholder="you@company.com" value={email} onChange={e => setEmail(e.target.value)} /></Field>
    <Field id="login-password" label="Password"><div className="password-field"><input id="login-password" required autoComplete="current-password" type={show ? 'text' : 'password'} maxLength={100} value={password} onChange={e => setPassword(e.target.value)} /><button className="text-button" type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(v => !v)}>{show ? 'Hide' : 'Show'}</button></div></Field>
    <button className="btn full-width" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in →'}</button>
  </form><p className="help-note">Need access? Contact your organization's HireLens administrator.</p><Link className="back-link" to="/">← Return to careers</Link></section></div>;
}

function CandidateDetail({ candidate, onClose, onUpdated }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState('');
  const [stage, setStage] = useState('');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const id = idOf(candidate);
  const panel = useRef(null);
  useEffect(() => { panel.current?.scrollIntoView({ block: 'start' }); panel.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    let active = true; setLoading(true); setErr('');
    applications.get(id).then(res => { if (active) { setData(res.data); setStage(res.data.stage); } }).catch(e => { if (active) setErr(errorText(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, reload]);
  useEffect(() => {
    function closeOnEscape(e) { if (e.key === 'Escape' && !busy) onClose(); }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose, busy]);
  async function move(e) {
    e.preventDefault();
    if (!data || stage === data.stage) return;
    if (!window.confirm(`Move this candidate to ${stage}?${notify ? ' Candidate notifications will be requested.' : ''}`)) return;
    setBusy(true); setErr(''); setMsg('');
    try { const res = await applications.updateStage(id, stage, '', notify); setMsg(res.message); onUpdated(); setReload(n => n + 1); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  }
  async function addNote(e) {
    e.preventDefault(); setBusy(true); setErr(''); setMsg('');
    try { await applications.addNote(id, note.trim()); setNote(''); setMsg('Team note added.'); setReload(n => n + 1); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  }
  return <section ref={panel} tabIndex={-1} className="card candidate-detail" aria-label="Candidate details">
    <div className="section-heading"><div><p className="eyebrow">Candidate details</p><h2>{candidate.candidate?.name || 'Candidate'}</h2></div><button className="btn btn-outline" onClick={onClose} disabled={busy}>Close ×</button></div>
    {err && <Alert>{err}</Alert>}{msg && <Alert success>{msg}</Alert>}
    {loading ? <Loading /> : !data ? <button className="btn btn-outline" onClick={() => setReload(n => n + 1)}>Try again</button> : <>
      <div className="candidate-meta"><div><span className="muted">Applied for</span><strong>{data.job?.title || '—'}</strong></div><div><span className="muted">Email</span><strong>{data.candidate?.email}</strong></div><div><span className="muted">Current stage</span><Stage value={data.stage} /></div>{safeUrl(data.resume?.url) && <a className="btn btn-outline" href={data.resume.url} target="_blank" rel="noreferrer">Open resume ↗</a>}</div>
      <div className="detail-grid candidate-grid"><div><h3>AI-assisted review</h3><Score ai={data.ai} /><p className="muted">{data.ai?.source === 'fallback' ? 'Keyword-based estimate' : data.ai?.source === 'gemini' ? 'Gemini analysis' : 'Analysis status'} · Verify against the resume.</p><p className="prose">{data.ai?.summary || 'Summary not available yet.'}</p><h4>Matched skills</h4><Tags values={data.ai?.matchedSkills || []} tone="badge-green" /><h4>Missing skills</h4><Tags values={data.ai?.missingSkills || []} />
        {!!data.ai?.interviewQuestions?.length && <><h4>Suggested interview questions</h4><ol className="prose-list">{data.ai.interviewQuestions.map((q,i) => <li key={i}>{q.question} <span className="muted">({q.type})</span></li>)}</ol></>}
      </div><div><form className="stack-form" onSubmit={move}><h3>Update pipeline</h3><Select id="move-stage" label="New stage" options={STAGES} value={stage} onChange={setStage} empty={null} disabled={busy} /><label className="check-label"><input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} /> Request candidate notification</label><button className="btn" disabled={busy || stage === data.stage} type="submit">Save stage</button></form>
      <form className="stack-form" onSubmit={addNote}><h3>Internal notes</h3><Field id="candidate-note" label="Add a team note"><textarea id="candidate-note" required maxLength={2000} rows={3} value={note} onChange={e => setNote(e.target.value)} /></Field><button type="submit" className="btn btn-outline" disabled={busy || !note.trim()}>Add note</button></form>
      {(data.notes || []).map((n,i) => <div className="note" key={n._id || i}><strong>{n.authorName || 'Team member'}</strong><small className="muted">{dateText(n.at)}</small><p>{n.text}</p></div>)}</div></div>
    </>}
  </section>;
}

const blankJob = { title: '', department: '', location: '', employmentType: 'Full-time', workMode: 'On-site', experienceLevel: 'Junior', status: 'draft', description: '', requiredSkills: '', niceToHaveSkills: '', responsibilities: '' };
function JobEditor({ existing, onClose, onSaved }) {
  const [form, setForm] = useState(existing ? { ...blankJob, ...Object.fromEntries(Object.keys(blankJob).filter(k => existing[k] != null).map(k => [k, Array.isArray(existing[k]) ? existing[k].join('\n') : existing[k]])) } : blankJob);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (k, v) => setForm(p => ({ ...p, [k]: v }));
  async function save(e) {
    e.preventDefault(); setBusy(true); setErr('');
    const split = s => s.split(/[,\n]/).map(v => v.trim()).filter(Boolean);
    const body = { ...form, requiredSkills: split(form.requiredSkills), niceToHaveSkills: split(form.niceToHaveSkills), responsibilities: form.responsibilities.split('\n').map(v => v.trim()).filter(Boolean) };
    if (!body.requiredSkills.length) { setBusy(false); return setErr('Enter at least one required skill.'); }
    try { if (existing) await jobs.update(idOf(existing), body); else await jobs.create(body); onSaved(); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  }
  return <section className="card job-editor"><div className="section-heading"><h2>{existing ? 'Edit job' : 'Create a job'}</h2><button className="btn btn-outline" disabled={busy} onClick={onClose}>Cancel</button></div><form className="stack-form" onSubmit={save}>
    {err && <Alert>{err}</Alert>}
    <div className="editor-grid">
      <Field id="edit-title" label="Job title *"><input required id="edit-title" minLength={3} maxLength={120} value={form.title} onChange={e => update('title', e.target.value)} /></Field>
      <Field id="edit-dept" label="Department"><input id="edit-dept" maxLength={80} value={form.department} onChange={e => update('department', e.target.value)} /></Field>
      <Field id="edit-loc" label="Location"><input id="edit-loc" maxLength={120} value={form.location} onChange={e => update('location', e.target.value)} /></Field>
      <Select id="edit-employment" label="Employment type" options={EMPLOYMENT} value={form.employmentType} onChange={v => update('employmentType', v)} empty={null} />
      <Select id="edit-mode" label="Work mode" options={MODES} value={form.workMode} onChange={v => update('workMode', v)} empty={null} />
      <Select id="edit-level" label="Experience level" options={LEVELS} value={form.experienceLevel} onChange={v => update('experienceLevel', v)} empty={null} />
      <Select id="edit-status" label="Publication status" options={JOB_STATES} value={form.status} onChange={v => update('status', v)} empty={null} />
    </div>
    <Field id="edit-desc" label="Job description *"><textarea id="edit-desc" required minLength={20} maxLength={10000} rows={5} value={form.description} onChange={e => update('description', e.target.value)} /></Field>
    <Field id="edit-skills" label="Required skills *" hint="Separate skills with commas or new lines."><textarea id="edit-skills" required rows={3} value={form.requiredSkills} onChange={e => update('requiredSkills', e.target.value)} /></Field>
    <Field id="edit-nice" label="Nice-to-have skills"><textarea id="edit-nice" rows={2} value={form.niceToHaveSkills} onChange={e => update('niceToHaveSkills', e.target.value)} /></Field>
    <Field id="edit-resp" label="Responsibilities" hint="Enter one responsibility per line."><textarea id="edit-resp" rows={3} value={form.responsibilities} onChange={e => update('responsibilities', e.target.value)} /></Field>
    <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : existing ? 'Save changes' : 'Create job'}</button>
  </form></section>;
}

export function HrDashboard() {
  const [tab, setTab] = useState('ranking');
  const [allJobs, setAllJobs] = useState([]);
  const [selectedJob, setSelectedJob] = useState('');
  const [ranked, setRanked] = useState([]);
  const [overview, setOverview] = useState(null);
  const [jobErr, setJobErr] = useState('');
  const [rankErr, setRankErr] = useState('');
  const [overviewErr, setOverviewErr] = useState('');
  const [jobsLoading, setJobsLoading] = useState(true);
  const [rankLoading, setRankLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [rankRevision, setRankRevision] = useState(0);
  const [stageFilter, setStageFilter] = useState('');
  const [query, setQuery] = useState('');
  const [candidate, setCandidate] = useState(null);
  const [editor, setEditor] = useState(null);
  const [notice, setNotice] = useState('');
  const [jobPageCount, setJobPageCount] = useState(0);
  useEffect(() => {
    let active = true;
    setJobsLoading(true); setJobErr('');
    jobs.listAll({ limit: 100 }).then(res => {
      if (!active) return;
      const list = items(res);
      setAllJobs(list); setJobPageCount(res.data.total ?? list.length);
      setSelectedJob(prev => list.some(j => idOf(j) === prev) ? prev : idOf(list[0]) || '');
    }).catch(e => { if (active) setJobErr(errorText(e)); }).finally(() => { if (active) setJobsLoading(false); });
    analytics.overview().then(res => { if (active) { setOverview(res.data); setOverviewErr(''); } }).catch(e => { if (active) { setOverview(null); setOverviewErr(errorText(e)); } });
    return () => { active = false; };
  }, [revision, rankRevision]);
  useEffect(() => {
    if (!selectedJob) { setRanked([]); setRankLoading(false); return; }
    let active = true;
    setRankLoading(true); setRankErr('');
    jobs.ranking(selectedJob, { limit: 500, ...(stageFilter ? { stage: stageFilter } : {}) })
      .then(res => { if (active) setRanked(items(res)); })
      .catch(e => { if (active) { setRankErr(errorText(e)); setRanked([]); } })
      .finally(() => { if (active) setRankLoading(false); });
    return () => { active = false; };
  }, [selectedJob, stageFilter, rankRevision, revision]);
  const visible = ranked.filter(c => `${c.candidate?.name || ''} ${c.candidate?.email || ''}`.toLowerCase().includes(query.toLowerCase().trim()));
  const stats = [
    ['Open jobs', overview?.jobs?.open, 'Active listings'],
    ['Applications', overview?.applications?.total, 'Across all jobs'],
    ['AI analyzed', overview?.applications?.analyzed, 'Completed analyses'],
    ['Interviews', overview?.applications?.interviews, 'Current interview stage'],
  ];
  return <div className="dashboard">
    <aside className="workspace-nav"><p className="eyebrow">HR workspace</p><h2>Recruitment</h2><button className={tab === 'ranking' ? 'workspace-tab active' : 'workspace-tab'} onClick={() => { setTab('ranking'); setEditor(null); }}>Candidate ranking</button><button className={tab === 'jobs' ? 'workspace-tab active' : 'workspace-tab'} onClick={() => { setTab('jobs'); setCandidate(null); }}>Manage jobs</button><Link to="/" className="workspace-tab">Public careers ↗</Link><div className="sidebar-note">AI insights support, but never replace, human review.</div></aside>
    <section className="workspace-content"><div className="section-heading"><div><p className="eyebrow">Recruitment overview</p><h1>{tab === 'ranking' ? 'Candidate ranking' : 'Manage jobs'}</h1><p className="muted">{tab === 'ranking' ? 'Review applications and manage candidates.' : 'Create and update positions in your careers portal.'}</p></div><button className="btn btn-outline" onClick={() => setRevision(n => n + 1)}>Refresh ↻</button></div>
      <div className="stat-grid">{stats.map(([label, n, caption]) => <article className="card stat" key={label}><span className="muted">{label}</span><strong>{n ?? '—'}</strong><small>{caption}</small></article>)}</div>
      {overviewErr && <Alert>Analytics unavailable: {overviewErr}</Alert>}
      {jobErr && <Alert>Could not load jobs: {jobErr}</Alert>}
      {notice && <Alert success>{notice}</Alert>}
      {jobPageCount > allJobs.length && <p className="muted">Showing the first {allJobs.length} of {jobPageCount} jobs.</p>}
      {tab === 'ranking' ? <>
        {!!overview?.stageDistribution?.length && <section className="card pipeline"><h3>Hiring pipeline</h3><div className="pipeline-grid">{overview.stageDistribution.map(({ stage, count }) => <div key={stage}><Stage value={stage} /><strong>{count}</strong><span className="pipeline-track"><span style={{ width: `${overview.applications.total ? 100 * count / overview.applications.total : 0}%` }} /></span></div>)}</div></section>}
        <section className="card ranking-card"><div className="section-heading"><div><h2>Applications</h2><p className="muted">AI scores are estimates, not hiring decisions.</p></div><span className="count-label">{rankLoading ? '…' : visible.length} shown</span></div>
          <div className="ranking-filters">
            <Field id="rank-job" label="Job"><select id="rank-job" value={selectedJob} onChange={e => { setSelectedJob(e.target.value); setCandidate(null); }} disabled={jobsLoading}><option value="" disabled>Select a job</option>{allJobs.map(j => <option key={idOf(j)} value={idOf(j)}>{j.title} ({j.status})</option>)}</select></Field>
            <Select id="rank-stage" label="Stage" options={STAGES} value={stageFilter} onChange={v => { setStageFilter(v); setCandidate(null); }} empty="All stages" />
            <Field id="rank-query" label="Find candidate"><input id="rank-query" type="search" placeholder="Name or email" value={query} onChange={e => setQuery(e.target.value)} /></Field>
          </div>
          {jobsLoading || rankLoading ? <Loading>Loading candidates…</Loading> : rankErr ? <Alert>{rankErr}</Alert> : !selectedJob || !visible.length ? <Empty title="No candidates to display">Select another role or change the filters.</Empty> : <div className="table-scroll"><table><thead><tr><th>Candidate</th><th>Match score</th><th>Summary</th><th>Stage</th><th>Review</th></tr></thead><tbody>{visible.map(c => <tr key={idOf(c)}><td><div className="candidate-name"><span className="candidate-avatar">{initials(c.candidate?.name)}</span><div><strong>{c.candidate?.name}</strong><small>{c.candidate?.email}</small></div></div></td><td><Score ai={c.ai} /></td><td className="summary-cell">{c.ai?.summary || 'Not available'}</td><td><Stage value={c.stage} /></td><td><button className="btn btn-outline btn-small" onClick={() => setCandidate(c)}>Review</button></td></tr>)}</tbody></table></div>}
          {ranked.length === 500 && <p className="muted">Showing up to 500 applications for this job.</p>}
        </section>
        {candidate && <CandidateDetail key={idOf(candidate)} candidate={candidate} onClose={() => setCandidate(null)} onUpdated={() => setRankRevision(n => n + 1)} />}
      </> : <>
        {editor ? <JobEditor key={editor === 'new' ? 'new' : idOf(editor)} existing={editor === 'new' ? null : editor} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); setNotice('Job saved successfully.'); setRevision(n => n + 1); }} /> : <section className="card ranking-card"><div className="section-heading"><div><h2>Job listings</h2><p className="muted">Draft, publish or close a position through Edit.</p></div><button className="btn" onClick={() => { setEditor('new'); setNotice(''); }}>+ New job</button></div>
          {jobsLoading ? <Loading>Loading jobs…</Loading> : !allJobs.length ? <Empty title="No jobs yet">Create your first job listing.</Empty> : <div className="table-scroll"><table><thead><tr><th>Job title</th><th>Location</th><th>Status</th><th>Applications</th><th>Action</th></tr></thead><tbody>{allJobs.map(j => <tr key={idOf(j)}><td><strong>{j.title}</strong><small>{j.department}</small></td><td>{j.location || '—'}</td><td><span className="badge">{readable(j.status)}</span></td><td>{j.applicationsCount ?? 0}</td><td><button className="btn btn-outline btn-small" onClick={() => { setEditor(j); setNotice(''); }}>Edit</button></td></tr>)}</tbody></table></div>}
        </section>}
      </>}
    </section></div>;
}
