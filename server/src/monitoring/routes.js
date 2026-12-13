import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { Monitor } from '../models.js';
import { allowedTargets } from './health.js';
import { presentMonitor, runCheck, removeMonitor, updateMonitor } from './service.js';

const router = Router();
const writeLimit = rateLimit({ windowMs: 60000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { message: 'Too many monitor changes; try again later' } });
const input = z.object({ name: z.string().trim().min(2).max(100), target: z.string().max(500) }).strict();
router.get('/targets', (_req,res) => res.json(['demo', ...allowedTargets()]));
router.get('/', async (req,res) => {
  const monitors = await Monitor.find({ owner: req.userId }).sort({ createdAt: -1 }).lean();
  res.json(monitors.map(presentMonitor));
});
router.post('/', writeLimit, async (req,res) => {
  const parsed = input.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Enter a valid monitor name and target' });
  if (!['demo', ...allowedTargets()].includes(parsed.data.target)) return res.status(400).json({ message: 'Target is not allowlisted' });
  if (await Monitor.countDocuments({ owner: req.userId }) >= 10) return res.status(409).json({ message: 'Limit of 10 monitors per account' });
  const monitor = await Monitor.create({ ...parsed.data, owner: req.userId });
  res.status(201).json(presentMonitor(monitor));
});
router.param('id', (req,res,next,id) => mongoose.isValidObjectId(id) ? next() : res.status(400).json({ message: 'Invalid monitor ID' }));
router.patch('/:id', writeLimit, async (req,res) => {
  const schema = z.object({ name:z.string().trim().min(2).max(100).optional(), paused:z.boolean().optional() }).strict().refine(v=>Object.keys(v).length>0);
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message:'Provide a valid name or paused state' });
  const result = await updateMonitor(req.params.id, req.userId, parsed.data);
  if (result.busy) return res.status(409).json({ message:'A check is running; retry shortly' });
  if (result.missing) return res.status(404).json({ message:'Monitor not found' });
  res.json(result.monitor);
});
router.post('/:id/check', writeLimit, async (req,res) => {
  if (!await Monitor.exists({ _id: req.params.id, owner: req.userId })) return res.status(404).json({ message: 'Monitor not found' });
  const monitor = await runCheck(req.params.id, req.userId);
  if (!monitor) return res.status(409).json({ message: 'A check is already running; try again shortly' });
  if (monitor.paused) return res.status(409).json({ message:'Resume the monitor before checking' });
  res.json(monitor);
});
router.patch('/:id/demo', writeLimit, async (req,res) => {
  const parsed = z.object({ healthy: z.boolean() }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Provide healthy: true or false' });
  const monitor = await Monitor.findOneAndUpdate({ _id: req.params.id, owner: req.userId, target: 'demo' },
    { $set: { demoHealthy: parsed.data.healthy } }, { new: true });
  if (!monitor) return res.status(404).json({ message: 'Demo monitor not found' });
  res.json(presentMonitor(monitor));
});
router.delete('/:id', writeLimit, async (req,res) => {
  const result = await removeMonitor(req.params.id, req.userId);
  if (result === 'busy') return res.status(409).json({ message: 'A check is running; retry removal shortly' });
  if (result === 'missing') return res.status(404).json({ message: 'Monitor not found' });
  res.json({ removed: true });
});
export default router;
