/**
 * End-to-end smoke test. Runs the whole API against a throw-away in-memory MongoDB:
 *   npm run smoke
 * No real Cloudinary / Gemini / Brevo / WAHA / n8n calls are made (those are "off"),
 * so it is safe to run anywhere. It exercises every main route.
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_SECRET = 'smoke-test-secret-smoke-test-secret-123456';
process.env.N8N_API_KEY = 'smoke-n8n-key';
process.env.WAHA_WEBHOOK_TOKEN = 'smoke-waha-token';
['CLOUDINARY_CLOUD_NAME', 'GEMINI_API_KEY', 'BREVO_API_KEY', 'WAHA_URL', 'N8N_WEBHOOK_URL'].forEach((k) => {
  process.env[k] = '';
});

// Downloads a temporary MongoDB binary the first time it runs (~65 MB, cached afterwards).
const { MongoMemoryServer } = require('mongodb-memory-server-core');

/** Builds a tiny but valid text PDF (so pdf-parse has real text to extract). */
function makePdf(lines) {
  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT /F1 11 Tf 50 760 Td 14 TL ${lines.map((l) => `(${esc(l)}) Tj T*`).join(' ')} ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => {
    pdf += `${String(o).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

const RESUME_LINES = [
  'Ayesha Khan - Full Stack Developer',
  'Email: ayesha@example.com | Lahore, Pakistan',
  'Summary: Full stack developer with 2 years of experience building MERN applications.',
  'Skills: JavaScript, React, Node.js, Express, MongoDB, REST API, Git, Tailwind CSS',
  'Experience: Software Engineer at CodeCraft (2 years) - built a job portal with React and Express.',
  'Projects: E-commerce dashboard (React, Node.js, MongoDB), Chat app with Socket.io.',
  'Education: BS Computer Science, COMSATS University Islamabad.',
];

let passed = 0;
let failed = 0;
const check = (name, condition, extra = '') => {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${name} ${extra}`);
  }
};

async function main() {
  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri('hirelens');

  const mongoose = require('mongoose');
  const { connectDB } = require('../src/config/db');
  const app = require('../src/app');
  const { whenIdle } = require('../src/services/analysis.service');
  await connectDB(process.env.MONGODB_URI);
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));

  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, { body, token, form, headers = {} } = {}) => {
    const opts = { method, headers: { ...headers } };
    if (token) opts.headers.Authorization = `Bearer ${token}`;
    if (form) opts.body = form;
    else if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(base + path, opts);
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
  };

  try {
    console.log('\nHireLens API smoke test\n');

    let r = await call('GET', '/health');
    check('GET /health returns ok', r.status === 200 && r.json.database === 'connected');

    r = await call('GET', '/meta');
    check('GET /meta returns pipeline stages', r.json.data?.stages?.includes('Shortlisted'));

    r = await call('POST', '/auth/register', { body: { name: 'Admin User', email: 'admin@test.dev', password: 'Password123!' } });
    check('First registration becomes admin', r.status === 201 && r.json.data.user.role === 'admin');
    check('Password is never returned', r.json.data && !('password' in r.json.data.user));

    r = await call('POST', '/auth/register', { body: { name: 'Someone', email: 'x@test.dev', password: 'Password123!' } });
    check('Second public sign-up is blocked (403)', r.status === 403);

    r = await call('POST', '/auth/login', { body: { email: 'admin@test.dev', password: 'wrong-password' } });
    check('Wrong password rejected (401)', r.status === 401);

    r = await call('POST', '/auth/login', { body: { email: 'ADMIN@test.dev', password: 'Password123!' } });
    const token = r.json.data?.token;
    check('Login returns JWT', r.status === 200 && Boolean(token));

    r = await call('GET', '/applications');
    check('HR route without token -> 401', r.status === 401);

    r = await call('POST', '/users', { token, body: { name: 'Hina HR', email: 'hr@test.dev', password: 'Password123!', role: 'hr' } });
    check('Admin creates HR user', r.status === 201 && r.json.data.role === 'hr');

    r = await call('POST', '/jobs', {
      token,
      body: {
        title: 'MERN Stack Developer',
        description: 'Build React frontends and Node/Express APIs backed by MongoDB for our clients.',
        requiredSkills: 'JavaScript, React, Node.js, Express, MongoDB, Docker',
        niceToHaveSkills: ['Tailwind CSS', 'TypeScript'],
        minExperienceYears: 1,
        workMode: 'Hybrid',
      },
    });
    const job = r.json.data;
    check('HR creates job (skills from comma string)', r.status === 201 && job.requiredSkills.length === 6);

    r = await call('POST', '/jobs', { token, body: { title: 'x', description: 'short' } });
    check('Invalid job rejected with validation details', r.status === 400 && Array.isArray(r.json.details));

    r = await call('GET', '/jobs?q=mern');
    check('Public job search finds the job', r.status === 200 && r.json.data.total === 1);

    r = await call('GET', `/jobs/${job.slug}`);
    check('Public job by slug', r.status === 200 && r.json.data.title === job.title && !r.json.data.createdBy);

    const pdf = makePdf(RESUME_LINES);
    const form = new FormData();
    form.append('jobId', job._id);
    form.append('name', 'Ayesha Khan');
    form.append('email', 'ayesha@example.com');
    form.append('phone', '0300-1234567');
    form.append('linkedin', 'linkedin.com/in/ayesha');
    form.append('resume', new Blob([pdf], { type: 'application/pdf' }), 'ayesha-resume.pdf');
    r = await call('POST', '/applications', { form });
    const applicationId = r.json.data?.applicationId;
    check('Candidate applies with PDF resume', r.status === 201 && Boolean(applicationId), JSON.stringify(r.json));
    check('PDF text was extracted', r.json.data?.textExtracted === true);

    const dup = new FormData();
    dup.append('jobId', job._id);
    dup.append('name', 'Ayesha Khan');
    dup.append('email', 'ayesha@example.com');
    dup.append('resume', new Blob([pdf], { type: 'application/pdf' }), 'again.pdf');
    r = await call('POST', '/applications', { form: dup });
    check('Duplicate application rejected (409)', r.status === 409);

    const bad = new FormData();
    bad.append('jobId', job._id);
    bad.append('name', 'Bad File');
    bad.append('email', 'bad@example.com');
    bad.append('resume', new Blob(['hello'], { type: 'text/plain' }), 'resume.txt');
    r = await call('POST', '/applications', { form: bad });
    check('Non-PDF upload rejected (400)', r.status === 400);

    const fake = new FormData();
    fake.append('jobId', job._id);
    fake.append('name', 'Fake Pdf');
    fake.append('email', 'fake@example.com');
    fake.append('resume', new Blob(['not really a pdf'], { type: 'application/pdf' }), 'fake.pdf');
    r = await call('POST', '/applications', { form: fake });
    check('Renamed non-PDF rejected by magic-byte check (400)', r.status === 400);

    await whenIdle();
    r = await call('GET', `/applications/${applicationId}`, { token });
    const ai = r.json.data?.ai || {};
    check('AI analysis completed (keyword fallback)', ai.status === 'completed' && ai.source === 'fallback', JSON.stringify(ai));
    check('Match score between 0 and 100', typeof ai.score === 'number' && ai.score >= 0 && ai.score <= 100);
    check('Matched skills include React', ai.matchedSkills?.includes('React'));
    check('Missing skills include Docker', ai.missingSkills?.includes('Docker'));
    check('Exactly 5 interview questions', ai.interviewQuestions?.length === 5);
    check('Phone normalised to international format', r.json.data?.candidate?.phone === '923001234567');
    check('LinkedIn URL normalised', r.json.data?.candidate?.linkedin === 'https://linkedin.com/in/ayesha');
    check('Resume URL stored (not a local file)', /^https:\/\//.test(r.json.data?.resume?.url || ''));
    check('Resume text not exposed in API', !('resumeText' in (r.json.data || {})));

    r = await call('GET', `/jobs/${job._id}/ranking`, { token });
    check('AI ranking board lists candidate', r.status === 200 && r.json.data.items[0]?.rank === 1);

    r = await call('PATCH', `/applications/${applicationId}/stage`, { token, body: { stage: 'Shortlisted', note: 'Strong React skills' } });
    check('HR moves candidate to Shortlisted', r.status === 200 && r.json.data.stage === 'Shortlisted');

    r = await call('PATCH', `/applications/${applicationId}/stage`, { token, body: { stage: 'Shortlisted' } });
    check('Same-stage move rejected', r.status === 400);

    r = await call('POST', `/applications/${applicationId}/notes`, { token, body: { text: 'Call on Monday' } });
    check('HR adds a team note', r.status === 201 && r.json.data.length === 1);

    r = await call('GET', `/applications/status?applicationId=${applicationId}&email=ayesha@example.com`);
    check('Candidate checks status publicly', r.status === 200 && r.json.data.stage === 'Shortlisted' && !r.json.data.ai);

    r = await call('GET', `/applications/status?applicationId=${applicationId}&email=wrong@example.com`);
    check('Status check with wrong email -> 404', r.status === 404);

    r = await call('GET', '/applications?sort=-score&minScore=0', { token });
    check('HR lists applications', r.status === 200 && r.json.data.total === 1);

    r = await call('GET', '/analytics/overview', { token });
    check(
      'Analytics overview',
      r.status === 200 && r.json.data.applications.total === 1 && r.json.data.stageDistribution.find((s) => s.stage === 'Shortlisted').count === 1,
    );

    r = await call('POST', '/chat', { body: { message: 'What jobs are open?' } });
    const sessionId = r.json.data?.sessionId;
    check('Chatbot lists open jobs (rule-based)', r.status === 200 && r.json.data.reply.includes('MERN Stack Developer'));

    r = await call('POST', '/chat', { body: { message: `status ${applicationId} ayesha@example.com`, sessionId } });
    check('Chatbot finds status by ID + email', r.json.data?.reply?.includes('Shortlisted') && r.json.data.sessionId === sessionId);

    r = await call('GET', `/chat/history/${sessionId}`);
    check('Chat history stored in MongoDB', r.status === 200 && r.json.data.messages.length === 4);

    r = await call('POST', '/chat/contact', { body: { name: 'Ali', email: 'ali@example.com', message: 'Do you offer remote internships?' } });
    check('Chatbot "contact HR" accepted', r.status === 201);

    r = await call('POST', '/chat/hr', { token, body: { message: 'Who is the best candidate?', jobId: job._id } });
    check('HR Copilot answers with pipeline data', r.status === 200 && r.json.data.reply.includes('Ayesha Khan'));

    r = await call('POST', '/webhooks/waha?token=wrong', { body: { event: 'message', payload: {} } });
    check('WAHA webhook rejects wrong token', r.status === 401);

    r = await call('POST', '/webhooks/waha?token=smoke-waha-token', {
      body: { event: 'message', session: 'default', payload: { id: 'abc', from: '923001234567@c.us', fromMe: false, body: 'status?' } },
    });
    check('WAHA webhook accepts valid token', r.status === 200);

    r = await call('GET', '/integrations/n8n/summary?hours=24');
    check('n8n endpoint without API key -> 401', r.status === 401);

    r = await call('GET', '/integrations/n8n/summary?hours=24&minScore=0', { headers: { 'X-Api-Key': 'smoke-n8n-key' } });
    check('n8n daily summary with API key', r.status === 200 && r.json.data.totals.newApplications === 1);

    r = await call('POST', '/integrations/n8n/email', {
      headers: { 'X-Api-Key': 'smoke-n8n-key' },
      body: { to: 'hr@test.dev', subject: 'Digest', text: 'Hello <b>HR</b>' },
    });
    check('n8n send-email action (console mode)', r.status === 200 && r.json.data.provider === 'console');

    r = await call('GET', '/integrations/status', { token });
    check('Admin integration status', r.status === 200 && r.json.data.features.cloudinary === false);

    r = await call('POST', `/applications/${applicationId}/reanalyze`, { token });
    await whenIdle();
    const again = await call('GET', `/applications/${applicationId}`, { token });
    check('Re-analysis works', r.status === 202 && again.json.data.ai.status === 'completed');

    r = await call('PATCH', `/jobs/${job._id}/status`, { token, body: { status: 'closed' } });
    check('Close job', r.status === 200 && r.json.data.status === 'closed');

    r = await call('GET', '/jobs');
    check('Closed job hidden from public list', r.json.data.total === 0);

    r = await call('DELETE', `/applications/${applicationId}`, { token });
    check('Delete application', r.status === 200);

    r = await call('DELETE', `/jobs/${job._id}`, { token });
    check('Delete job', r.status === 200);

    r = await call('GET', '/does-not-exist');
    check('Unknown route -> 404 JSON', r.status === 404 && r.json.success === false);
  } finally {
    server.close();
    await mongoose.disconnect();
    await mongo.stop();
  }

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
