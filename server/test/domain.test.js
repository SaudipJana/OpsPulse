import test from 'node:test';
import assert from 'node:assert/strict';
import { deadline, canTransition, isBreached, incidentInput, credentials } from '../src/domain.js';

test('critical incidents have a four-hour SLA', () => {
  const start = new Date('2026-12-13T00:00:00Z');
  assert.equal(deadline('critical', start).toISOString(), '2026-12-13T04:00:00.000Z');
});
test('closed incidents must be reopened before investigation', () => {
  assert.equal(canTransition('closed', 'investigating'), false);
  assert.equal(canTransition('closed', 'open'), true);
});
test('resolved incidents preserve their historical SLA result', () => {
  const i = { dueAt: '2026-12-13T04:00:00Z', resolvedAt: '2026-12-13T03:00:00Z' };
  assert.equal(isBreached(i, new Date('2026-12-14')), false);
  assert.equal(isBreached({ ...i, resolvedAt: null }, new Date('2026-12-14')), true);
});
test('invalid severity and unexpected fields are rejected', () => {
  assert.equal(incidentInput.safeParse({title:'API down',description:'Returns 500',service:'API',severity:'urgent'}).success,false);
  assert.equal(incidentInput.safeParse({title:'API down',description:'Returns 500',service:'API',severity:'high',owner:'someone'}).success,false);
});
test('password length is checked in bytes', () => {
  assert.equal(credentials.safeParse({email:'dev@example.com',password:'😀'.repeat(20)}).success,false);
});
