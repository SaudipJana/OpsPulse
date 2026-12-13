import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User, Incident } from './models.js';
import { credentials, incidentInput, statusInput, deadline, canTransition, isBreached } from './domain.js';

import monitorRoutes from './monitoring/routes.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '32kb' }));
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const fail = (res, status, message) => res.status(status).json({ message });
const validate = (schema, body, res) => {
  const parsed = schema.safeParse(body);
  if (!parsed.success) { fail(res, 400, parsed.error.issues[0].message); return null; }
  return parsed.data;
};
const tokenFor = user => jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, { expiresIn: '2h', algorithm: 'HS256' });
function authenticate(req, res, next) {
  try {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!mongoose.isValidObjectId(payload.sub)) throw new Error('Invalid subject');
    req.userId = payload.sub;
    next();
  } catch { fail(res, 401, 'Sign in to continue'); }
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.post('/api/auth/register', authLimit, async (req, res) => {
  const data = validate(credentials, req.body, res);
  if (!data) return;
  const user = await User.create({ email: data.email, passwordHash: await bcrypt.hash(data.password, 12) });
  res.status(201).json({ token: tokenFor(user), email: user.email });
});
app.post('/api/auth/login', authLimit, async (req, res) => {
  const data = validate(credentials, req.body, res);
  if (!data) return;
  const user = await User.findOne({ email: data.email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) return fail(res, 401, 'Invalid credentials');
  res.json({ token: tokenFor(user), email: user.email });
});

app.get('/api/auth/me', authenticate, async (req,res) => {
  const user = await User.findById(req.userId).select('email').lean();
  if (!user) return fail(res, 401, 'Sign in to continue');
  res.json({ email: user.email });
});

app.use('/api/monitors', authenticate, monitorRoutes);
app.use('/api/incidents', authenticate);
app.get('/api/incidents', async (req, res) => {
  const incidents = await Incident.find({ owner: req.userId }).sort({ createdAt: -1 }).limit(200).lean();
  res.json(incidents.map(i => ({ ...i, breached: isBreached(i) })));
});
app.post('/api/incidents', async (req, res) => {
  const data = validate(incidentInput, req.body, res);
  if (!data) return;
  const incident = await Incident.create({ ...data, owner: req.userId, dueAt: deadline(data.severity),
    activity: [{ message: 'Incident reported' }] });
  res.status(201).json(incident);
});
app.patch('/api/incidents/:id/status', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 400, 'Invalid incident ID');
  const data = validate(statusInput, req.body, res);
  if (!data) return;
  const incident = await Incident.findOne({ _id: req.params.id, owner: req.userId });
  if (!incident) return fail(res, 404, 'Incident not found');
  if (!canTransition(incident.status, data.status)) return fail(res, 409, 'Invalid status transition');
  if (data.status === 'resolved' && !data.resolution) return fail(res, 400, 'Resolution notes are required');
  const previous = incident.status;
  const changes = { status: data.status };
  if (data.status === 'resolved') { changes.resolvedAt = new Date(); changes.resolution = data.resolution; }
  if (data.status === 'open') { changes.resolvedAt = null; changes.resolution = ''; }
  const updated = await Incident.findOneAndUpdate(
    { _id: incident._id, owner: req.userId, status: previous },
    { $set: changes, $push: { activity: { message: previous + ' → ' + data.status, at: new Date() } } },
    { new: true, runValidators: true }
  );
  if (!updated) return fail(res, 409, 'Incident changed; refresh and try again');
  res.json(updated);
});
app.use((_req, res) => fail(res, 404, 'Route not found'));
app.use((err, _req, res, _next) => {
  if (err.code === 11000) return fail(res, 409, 'Email already registered');
  if (err.type === 'entity.parse.failed') return fail(res, 400, 'Invalid JSON');
  if (err.type === 'entity.too.large') return fail(res, 413, 'Request too large');
  if (err.name === 'ValidationError') return fail(res, 400, 'Invalid data');
  console.error(err);
  fail(res, 500, 'Unexpected server error');
});
export default app;
