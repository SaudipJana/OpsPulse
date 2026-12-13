import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeIncidents } from '../src/incidentAnalytics.js';
test('empty analytics do not claim perfect SLA or zero resolution time',()=>{
  const s=summarizeIncidents([]);assert.equal(s.meanMs,null);assert.equal(s.slaRate,null);
});
test('MTTR and SLA include resolved and closed, exclude open and invalid dates',()=>{
  const start='2026-12-13T00:00:00Z',due='2026-12-13T02:00:00Z';
  const s=summarizeIncidents([
    {severity:'high',status:'resolved',createdAt:start,dueAt:due,resolvedAt:'2026-12-13T01:00:00Z'},
    {severity:'critical',status:'closed',createdAt:start,dueAt:due,resolvedAt:'2026-12-13T03:00:00Z'},
    {severity:'low',status:'open',createdAt:start,dueAt:due,resolvedAt:null},
    {severity:'low',status:'resolved',createdAt:start,dueAt:due,resolvedAt:'bad'}
  ]);
  assert.equal(s.resolved,2);assert.equal(s.meanMs,7200000);assert.equal(s.slaRate,50);assert.equal(s.severity.low,2);
});
