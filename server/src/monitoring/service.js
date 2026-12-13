import { Monitor, Incident } from '../models.js';
import { deadline } from '../domain.js';
import { checkHealth, nextHealthState, summarize } from './health.js';

const inFlight = new Set();
export function presentMonitor(monitor) {
  const data = monitor.toObject ? monitor.toObject() : monitor;
  return { ...data, ...summarize(data.history) };
}

export async function runCheck(id, owner) {
  const key = String(id);
  if (inFlight.has(key)) return null;
  inFlight.add(key);
  try {
    const monitor = await Monitor.findOne({ _id: id, ...(owner ? { owner } : {}) });
    if (!monitor) return null;
    if (monitor.paused) return presentMonitor(monitor);
    if (monitor.lastCheckedAt && Date.now() - monitor.lastCheckedAt.getTime() < 5000) return presentMonitor(monitor);
    const sample = await checkHealth(monitor);
    const now = new Date();
    const next = nextHealthState(monitor, sample, now);
    if (next.outageKey) {
      // Unique monitor/outage index makes repeated failures idempotent.
      const query = { monitorId: monitor._id, outageKey: next.outageKey };
      try {
        await Incident.updateOne(query, { $setOnInsert: {
          owner: monitor.owner, title: ((monitor.target === 'demo' ? '[Demo] Service unavailable: ' : 'Service unavailable: ') + monitor.name).slice(0,120),
          service: monitor.name, description: 'Two consecutive failed health checks. Latest result: ' + sample.reason,
          severity: 'high', status: 'open', dueAt: deadline('high', now),
          activity: [{ message: 'Incident automatically created by monitor', at: now }]
        } }, { upsert: true, runValidators: true });
      } catch (err) { if (err.code !== 11000) throw err; }
    }
    if (sample.ok && monitor.failureSince) {
      await Incident.updateOne({
        monitorId: monitor._id, outageKey: monitor.failureSince.toISOString(),
        owner: monitor.owner, status: { $in: ['open','investigating'] }
      }, { $set: { status: 'resolved', resolvedAt: now, resolution: 'Service recovered during a health check.' },
        $push: { activity: { message: 'Automatically resolved after service recovery', at: now } } });
    }
    monitor.failures = next.failures;
    monitor.failureSince = next.failureSince;
    monitor.status = next.status;
    monitor.lastCheckedAt = now;
    monitor.history.push({ ...sample, at: now });
    if (monitor.history.length > 100) monitor.history = monitor.history.slice(-100);
    await monitor.save();
    return presentMonitor(monitor);
  } finally { inFlight.delete(key); }
}

export async function updateMonitor(id, owner, changes) {
  const key = String(id);
  if (inFlight.has(key)) return { busy:true };
  inFlight.add(key);
  try {
    const monitor = await Monitor.findOne({ _id:id, owner });
    if (!monitor) return { missing:true };
    if (changes.name !== undefined) monitor.name = changes.name;
    if (changes.paused !== undefined && changes.paused !== Boolean(monitor.paused)) {
      monitor.paused = changes.paused;
      // Resume is immediately due; keep the last outage identity and historical samples.
      if (!monitor.paused) monitor.lastCheckedAt = null;
    }
    await monitor.save();
    return { monitor:presentMonitor(monitor) };
  } finally { inFlight.delete(key); }
}

export async function removeMonitor(id, owner) {
  const key = String(id);
  if (inFlight.has(key)) return 'busy';
  inFlight.add(key);
  try {
    const monitor = await Monitor.findOneAndDelete({ _id: id, owner });
    return monitor ? 'removed' : 'missing';
  } finally { inFlight.delete(key); }
}

export function startScheduler() {
  let running = false, stopped = false;
  async function tick() {
    if (running || stopped) return;
    running = true;
    try {
      const due = await Monitor.find({ paused: { $ne:true }, $or: [{ lastCheckedAt: null },
        { lastCheckedAt: { $lte: new Date(Date.now() - 60000) } }] })
        .sort({ lastCheckedAt: 1 }).limit(30).select('_id').lean();
      for (let i = 0; i < due.length && !stopped; i += 5) {
        await Promise.allSettled(due.slice(i,i+5).map(async m => {
          try { await runCheck(m._id); } catch (err) { console.error('Monitor check failed:', err.message); }
        }));
      }
    } catch (err) { console.error('Scheduler failed:', err.message); }
    finally { running = false; }
  }
  const timer = setInterval(tick, 10000);
  void tick();
  return () => { stopped = true; clearInterval(timer); };
}
