import test from 'node:test';
import assert from 'node:assert/strict';
import { Incident } from '../src/models.js';
import { escalateOverdueIncidents } from '../src/monitoring/service.js';

test('overdue unresolved incidents are escalated once with a timestamped activity', async t => {
  const now = new Date('2026-12-13T15:00:00Z');
  const update = t.mock.method(Incident, 'updateMany', async () => ({ modifiedCount: 2 }));

  assert.equal(await escalateOverdueIncidents(now), 2);
  assert.deepEqual(update.mock.calls[0].arguments, [
    { status: { $in: ['open', 'investigating'] }, dueAt: { $lt: now }, escalatedAt: null },
    { $set: { escalatedAt: now },
      $push: { activity: { message: 'Incident automatically escalated after exceeding SLA deadline', at: now } } }
  ]);
});
