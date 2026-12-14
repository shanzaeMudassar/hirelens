/** HTML email templates (inline styles so they render in Gmail/Outlook). All values are escaped. */
const { env } = require('../config/env');
const { escapeHtml: e } = require('../utils/helpers');

const BRAND = '#4F46E5';

function layout({ title, preheader = '', bodyHtml, ctaText, ctaUrl }) {
  const cta =
    ctaText && ctaUrl
      ? `<p style="margin:28px 0 8px"><a href="${e(ctaUrl)}" style="background:${BRAND};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;display:inline-block">${e(ctaText)}</a></p>`
      : '';
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title></head>
<body style="margin:0;padding:0;background:#f4f5fb;font-family:Segoe UI,Arial,sans-serif;color:#1f2937">
<span style="display:none;max-height:0;overflow:hidden">${e(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5fb;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb">
<tr><td style="background:${BRAND};padding:20px 28px;color:#ffffff;font-size:20px;font-weight:700">${e(env.companyName)} <span style="font-weight:400;opacity:.85">Careers</span></td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6">
<h1 style="font-size:20px;margin:0 0 16px;color:#111827">${e(title)}</h1>
${bodyHtml}
${cta}
</td></tr>
<tr><td style="padding:16px 28px;background:#f9fafb;color:#6b7280;font-size:12px">This is an automated message from ${e(env.appName)}. Please do not reply directly to this email.</td></tr>
</table></td></tr></table></body></html>`;
}

const statusLink = (applicationId, email) =>
  `${env.publicAppUrl}/application-status?id=${encodeURIComponent(applicationId)}&email=${encodeURIComponent(email)}`;

function applicationReceived({ candidateName, jobTitle, applicationId, email }) {
  return {
    subject: `We received your application - ${jobTitle}`,
    html: layout({
      title: 'Application received',
      preheader: `Thanks for applying for ${jobTitle}`,
      bodyHtml: `<p>Hi ${e(candidateName)},</p>
<p>Thank you for applying for the <strong>${e(jobTitle)}</strong> position at ${e(env.companyName)}. Our team will review your resume and get back to you soon.</p>
<p style="color:#6b7280;font-size:13px">Application ID: <code>${e(applicationId)}</code></p>`,
      ctaText: 'Track your application',
      ctaUrl: statusLink(applicationId, email),
    }),
  };
}

const STAGE_COPY = {
  Shortlisted: {
    subject: (job) => `Good news - you've been shortlisted for ${job}`,
    title: "You've been shortlisted!",
    text: (job) =>
      `Great news! After reviewing your resume, we have shortlisted you for the <strong>${e(job)}</strong> role. Our team will contact you shortly with the next steps.`,
  },
  Interview: {
    subject: (job) => `Interview invitation - ${job}`,
    title: "You're invited to an interview",
    text: (job) =>
      `We would like to invite you to an interview for the <strong>${e(job)}</strong> position. Our HR team will share the date, time and format with you soon. Please keep an eye on your email and WhatsApp.`,
  },
  Offered: {
    subject: (job) => `Job offer - ${job}`,
    title: 'Congratulations - we have an offer for you!',
    text: (job) =>
      `We are delighted to offer you the <strong>${e(job)}</strong> position. Our HR team will send you the offer details and next steps shortly.`,
  },
  Hired: {
    subject: (job) => `Welcome aboard - ${job}`,
    title: 'Welcome to the team!',
    text: (job) => `Congratulations on joining us as <strong>${e(job)}</strong>. We are excited to work with you!`,
  },
  Rejected: {
    subject: (job) => `Update on your application - ${job}`,
    title: 'Update on your application',
    text: (job) =>
      `Thank you for your interest in the <strong>${e(job)}</strong> role. After careful consideration we have decided to move forward with other candidates whose experience more closely matches our current needs. We encourage you to apply for future openings.`,
  },
};

function stageUpdate({ candidateName, jobTitle, stage, note, applicationId, email }) {
  const copy = STAGE_COPY[stage];
  if (!copy) return null; // "Applied" has no email
  return {
    subject: copy.subject(jobTitle),
    html: layout({
      title: copy.title,
      preheader: copy.subject(jobTitle),
      bodyHtml: `<p>Hi ${e(candidateName)},</p><p>${copy.text(jobTitle)}</p>${
        note ? `<p style="background:#f3f4f6;border-radius:8px;padding:12px 14px"><strong>Message from HR:</strong><br>${e(note)}</p>` : ''
      }<p>Best regards,<br>${e(env.companyName)} HR Team</p>`,
      ctaText: 'View application status',
      ctaUrl: statusLink(applicationId, email),
    }),
  };
}

/** WhatsApp texts for the same events (plain text, WhatsApp-style *bold*). */
const WHATSAPP_STAGE_TEXT = {
  Applied: (n, j) => `Hi ${n}! We received your application for *${j}* at ${env.companyName}. We'll keep you updated here.`,
  Shortlisted: (n, j) => `Hi ${n}, good news! You have been *shortlisted* for *${j}*. Our team will contact you soon.`,
  Interview: (n, j) => `Hi ${n}, you're invited to an *interview* for *${j}*. HR will share the schedule shortly.`,
  Offered: (n, j) => `Congratulations ${n}! We'd like to *offer* you the *${j}* position. Details are on their way by email.`,
  Hired: (n, j) => `Welcome aboard, ${n}! You're officially part of the team as *${j}*.`,
  Rejected: (n, j) => `Hi ${n}, thank you for applying for *${j}*. We've decided to move forward with other candidates this time. We wish you the best!`,
};

function contactMessage({ name, email, phone, message, source }) {
  return {
    subject: `New message from ${name} via ${source || 'website chatbot'}`,
    html: layout({
      title: 'New candidate message',
      bodyHtml: `<p><strong>Name:</strong> ${e(name)}<br><strong>Email:</strong> ${e(email)}${phone ? `<br><strong>Phone:</strong> ${e(phone)}` : ''}<br><strong>Source:</strong> ${e(source || 'website chatbot')}</p>
<p style="background:#f3f4f6;border-radius:8px;padding:12px 14px;white-space:pre-wrap">${e(message)}</p>`,
    }),
  };
}

function genericEmail({ title, html, text }) {
  return layout({ title, bodyHtml: html || `<p style="white-space:pre-wrap">${e(text || '')}</p>` });
}

module.exports = { applicationReceived, stageUpdate, WHATSAPP_STAGE_TEXT, contactMessage, genericEmail, layout };
