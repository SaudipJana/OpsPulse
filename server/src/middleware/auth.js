import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { fail } from './http.js';

export const tokenFor = user => jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, { expiresIn: '2h', algorithm: 'HS256' });
export function authenticate(req, res, next) {
  try {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!mongoose.isValidObjectId(payload.sub)) throw new Error('Invalid subject');
    req.userId = payload.sub;
    next();
  } catch { fail(res, 401, 'Sign in to continue'); }
}

