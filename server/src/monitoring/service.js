import { Monitor, Incident } from '../models.js';
import { deadline } from '../domain.js';
import { checkHealth, nextHealthState, summarize } from './health.js';
import { beginEvidence, appendEvidence } from './blackBox.js';

const inFlight = new Set();
export function presentMonitor(monitor) {
  const data = monitor.toObject ? monitor.toObject() : monitor;
  return { ...data, ...summarize(data.history) };
}

export async function escalateOverdueIncidents(now = new Date()) {
  const result = await Incident.updateMany(
    { status: { $in: ['open', 'investigating'] }, dueAt: { $lt: now }, escalatedAt: null },
    { $set: { escalatedAt: now },
      $push: { activity: { message: 'Incident automatically escalated after exceeding SLA deadline', at: now } } }
  );
  return result.modifiedCount;
}

export async function runCheck(id, owner) {
  const key = String(id);
  if (inFlight.has(key)) return null;
  inFlight.add(key);
  try {
    const monitor = await Monitor.findOne({ _id: id, ...(owner ? { owner } : {}) });
    if (!monitor || monitor.paused) return null;
    if (monitor.lastCheckedAt && Date.now() - monitor.lastCheckedAt.getTime() < 5000) return presentMonitor(monitor);
    const sample = await checkHealth(monitor);
    const now = new Date();
    const next = nextHealthState(monitor, sample, now);
    if (next.outageKey) {
      // Unique monitor/outage index makes repeated failures idempotent.
      const query = { monitorId: monitor._id, outageKey: next.outageKey, owner: monitor.owner };
      try {
        await Incident.updateOne(query, { $setOnInsert: {
          owner: monitor.owner, title: ((monitor.target === 'demo' ? '[Demo] Service unavailable: ' : 'Service unavailable: ') + monitor.name).slice(0,120),
          service: monitor.name, description: 'Two confirmed failed health checks. Latest result: ' + sample.reason,
          severity: 'high', status: 'open', dueAt: deadline('high', now),
          activity: [{ message: 'Incident automatically created by monitor', at: now }],
          blackBox: beginEvidence(monitor, next.outageKey, { ...sample, at: now })
        } }, { upsert: true, runValidators: true });
      } catch (err) { if (err.code !== 11000) throw err; }
    }
    const evidenceKey = next.outageKey || monitor.failureSince?.toISOString();
    if (evidenceKey) {
      await Incident.updateOne({
        monitorId: monitor._id, outageKey: evidenceKey, owner: monitor.owner,
        blackBox: { $exists: true }, 'blackBox.recoveredAt': null,
        'blackBox.samples.at': { $ne: now }
      }, appendEvidence({ ...sample, at: now }));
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

export async function removeMonitor(id, owner) {
  const key = String(id);
  if (inFlight.has(key)) return 'busy';
  inFlight.add(key);
  try {
    const monitor = await Monitor.findOneAndDelete({ _id: id, owner });
    return monitor ? 'removed' : 'missing';
  } finally { inFlight.delete(key); }
}

// Serialize configuration changes with checks in the single-process scheduler.
export async function updateMonitor(id, owner, changes) {
  const key = String(id);
  if (inFlight.has(key)) return { error: 'busy' };
  inFlight.add(key);
  try {
    const monitor = await Monitor.findOne({ _id: id, owner });
    if (!monitor) return { error: 'missing' };
    if (changes.target !== undefined && changes.target !== monitor.target) {
      if (await Incident.exists({ monitorId: id, owner, status: { $in: ['open','investigating'] } })) {
        return { error: 'outage' };
      }
      // Never mix samples from different endpoints.
      monitor.target = changes.target;
      monitor.status = 'pending';
      monitor.failures = 0;
      monitor.failureSince = null;
      monitor.lastCheckedAt = null;
      monitor.history = [];
      monitor.demoHealthy = true;
    }
    if (changes.name !== undefined) monitor.name = changes.name;
    if (changes.paused !== undefined) monitor.paused = changes.paused;
    await monitor.save();
    return { monitor: presentMonitor(monitor) };
  } finally { inFlight.delete(key); }
}

export function startScheduler() {
  let running = false, stopped = false;
  async function tick() {
    if (running || stopped) return;
    running = true;
    try {
      try {
        await escalateOverdueIncidents();
      } catch (err) {
        console.error('Incident escalation failed:', err.message);
      }
      const due = await Monitor.find({ paused: { $ne: true }, $or: [{ lastCheckedAt: null },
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
