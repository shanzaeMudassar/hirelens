/**
 * Seeds the database with an admin account and 3 sample jobs.
 *   npm run seed
 * Uses MONGODB_URI from .env (point it at MongoDB Atlas to seed the live database).
 * Admin credentials come from SEED_ADMIN_NAME / SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.
 */
const { env } = require('../src/config/env');
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const User = require('../src/models/User');
const Job = require('../src/models/Job');

const SAMPLE_JOBS = [
  {
    title: 'MERN Stack Developer',
    department: 'Engineering',
    location: 'Lahore, Pakistan',
    employmentType: 'Full-time',
    workMode: 'Hybrid',
    experienceLevel: 'Junior',
    minExperienceYears: 1,
    description:
      'We are looking for a MERN stack developer to build and maintain web applications for our clients. You will work with React on the frontend and Node.js/Express with MongoDB on the backend, integrate REST APIs and ship features end-to-end.',
    responsibilities: ['Build React components and pages', 'Design REST APIs with Express', 'Model data in MongoDB', 'Write clean, tested code'],
    requiredSkills: ['JavaScript', 'React', 'Node.js', 'Express', 'MongoDB', 'REST API', 'Git'],
    niceToHaveSkills: ['TypeScript', 'Tailwind CSS', 'Docker'],
    salary: { min: 80000, max: 150000, currency: 'PKR', visible: true },
  },
  {
    title: 'UI/UX Design Intern',
    department: 'Design',
    location: 'Islamabad, Pakistan',
    employmentType: 'Internship',
    workMode: 'On-site',
    experienceLevel: 'Intern',
    minExperienceYears: 0,
    description:
      'Join our design team for a 3-month paid internship. You will create wireframes, prototypes and polished UI designs for web and mobile products, and help run usability tests.',
    requiredSkills: ['Figma', 'Wireframing', 'Prototyping', 'UI/UX'],
    niceToHaveSkills: ['Adobe Illustrator', 'HTML', 'CSS'],
  },
  {
    title: 'Python Data Analyst',
    department: 'Data',
    location: 'Remote',
    employmentType: 'Contract',
    workMode: 'Remote',
    experienceLevel: 'Mid',
    minExperienceYears: 2,
    description:
      'We need a data analyst to clean, analyse and visualise business data, build dashboards and present insights to stakeholders. Experience with SQL and Python data libraries is required.',
    requiredSkills: ['Python', 'SQL', 'Pandas', 'Data Visualization', 'Excel'],
    niceToHaveSkills: ['Power BI', 'Machine Learning'],
  },
];

async function seed() {
  await connectDB(env.mongoUri, { retries: 2 });

  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@hirelens.dev').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  let admin = await User.findOne({ email });
  if (!admin) {
    if (!password || password.length < 8) {
      throw new Error('Set SEED_ADMIN_PASSWORD (8+ characters) in .env before running the seed.');
    }
    admin = await User.create({ name: process.env.SEED_ADMIN_NAME || 'HireLens Admin', email, password, role: 'admin', company: env.companyName });
    console.log(`Created admin account: ${email}`);
  } else {
    console.log(`Admin ${email} already exists - skipped.`);
  }

  if ((await Job.countDocuments()) === 0) {
    for (const job of SAMPLE_JOBS) await Job.create({ ...job, createdBy: admin._id, status: 'open' });
    console.log(`Created ${SAMPLE_JOBS.length} sample jobs.`);
  } else {
    console.log('Jobs already exist - skipped sample jobs.');
  }

  await mongoose.disconnect();
  console.log('Seed complete.');
}

seed().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
