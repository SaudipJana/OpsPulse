import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';

async function start() {
  if (!process.env.MONGODB_URI || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 ||
      process.env.JWT_SECRET.startsWith('replace-with')) {
    throw new Error('Set MONGODB_URI and a random JWT_SECRET (32+ characters) in .env');
  }
  await mongoose.connect(process.env.MONGODB_URI);
  const server = app.listen(process.env.PORT || 5000, () => console.log('OpsPulse API ready'));
  const stop = () => server.close(async () => { await mongoose.disconnect(); process.exit(0); });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
start().catch(err => { console.error('Startup failed:', err.message); process.exit(1); });
