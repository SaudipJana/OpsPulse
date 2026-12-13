import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeIncidents } from '../src/domain.js';

test('MTTR uses completed incidents only and overdue counts active breaches',()=>{
  const now=new Date('2026-12-13T12:00:00Z');
  const data=[
    {severity:'high',status:'resolved',createdAt:'2026-12-13T00:00:00Z',resolvedAt:'2026-12-13T02:00:00Z',dueAt:'2026-12-13T08:00:00Z'},
    {severity:'critical',status:'open',createdAt:'2026-12-13T00:00:00Z',resolvedAt:null,dueAt:'2026-12-13T04:00:00Z'},
    {severity:'low',status:'closed',createdAt:'2026-12-13T00:00:00Z',resolvedAt:'2026-12-13T04:00:00Z',dueAt:'2026-12-13T03:00:00Z'}
  ];
  const result=summarizeIncidents(data,now);
  assert.equal(result.mttrMinutes,180);
  assert.equal(result.resolvedSamples,2);
  assert.equal(result.breached,2);
  assert.equal(result.overdue,1);
  assert.equal(result.bySeverity.critical,1);
  assert.equal(result.byStatus.closed,1);
});
test('empty analytics return null MTTR rather than false zero',()=>{
  const result=summarizeIncidents([]);
  assert.equal(result.mttrMinutes,null);
  assert.equal(result.total,0);
  assert.equal(result.overdue,0);
});
