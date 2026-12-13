import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models.js';
import { credentials } from '../domain.js';
import { fail, validate } from '../middleware/http.js';
import { authenticate } from '../middleware/auth.js';
const router = Router();
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const tokenFor = user => jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, { expiresIn: '2h', algorithm: 'HS256' });
router.post('/register', authLimit, async (req, res) => {
  const data = validate(credentials, req.body, res);
  if (!data) return;
  const user = await User.create({ email: data.email, passwordHash: await bcrypt.hash(data.password, 12) });
  res.status(201).json({ token: tokenFor(user), email: user.email });
});
router.post('/login', authLimit, async (req, res) => {
  const data = validate(credentials, req.body, res);
  if (!data) return;
  const user = await User.findOne({ email: data.email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) return fail(res, 401, 'Invalid credentials');
  res.json({ token: tokenFor(user), email: user.email });
});

router.get('/me', authenticate, async (req,res) => {
  const user = await User.findById(req.userId).select('email').lean();
  if (!user) return fail(res, 401, 'Sign in to continue');
  res.json({ email: user.email });
});

export default router;
