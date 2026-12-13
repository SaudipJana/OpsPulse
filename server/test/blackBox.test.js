import test from 'node:test';
import assert from 'node:assert/strict';
import {beginEvidence,appendEvidence,buildPostmortem,CONTEXT_LIMIT,SAMPLE_LIMIT} from '../src/monitoring/blackBox.js';
const at=n=>new Date(Date.UTC(2026,11,13,10,0,n));
const sample=(n,ok=true,extra={})=>({at:at(n),ok,statusCode:ok?200:503,durationMs:ok?120:450,reason:ok?'HTTP 200':'HTTP 503',...extra});
const makeBox=()=>beginEvidence({target:'https://example.com/',failures:1,history:[sample(0),sample(10),sample(20,false)]},at(20).toISOString(),sample(30,false));
test('capture separates pre-failure context from outage samples',()=>{
  const box=makeBox();
  assert.equal(box.baseline.length,2);
  assert.equal(box.samples.length,2);
  assert.equal(box.failedChecks,2);
  assert.equal(box.totalChecks,2);
  assert.equal(box.peakMs,450);
  assert.equal(box.incompleteAtStart,false);
  assert.equal(box.recoveredAt,null);
});
test('pre-outage context is bounded; missing early failures are acknowledged',()=>{
  const box=beginEvidence({target:'demo',failures:3,history:Array.from({length:20},(_,i)=>sample(i,true,{durationMs:null}))},at(20).toISOString(),sample(30,false,{durationMs:null}));
  assert.equal(box.baseline.length,CONTEXT_LIMIT);
  assert.equal(box.incompleteAtStart,true);
  assert.equal(box.peakMs,null);
  assert.equal(box.mode,'demo');
});
test('restricted samples increment only restricted count and never prove recovery',()=>{
  const update=appendEvidence(sample(40,false,{inconclusive:true,statusCode:403}));
  assert.equal(update.$inc['blackBox.failedChecks'],0);
  assert.equal(update.$inc['blackBox.restrictedChecks'],1);
  assert.equal(update.$set,undefined);
  assert.equal(update.$push['blackBox.samples'].$slice,-SAMPLE_LIMIT);
  const recovery=appendEvidence(sample(50));
  assert.deepEqual(recovery.$set,{'blackBox.recoveredAt':at(50)});
});
test('report distinguishes detection delay, observed recovery and manual resolution',()=>{
  const blackBox=makeBox();
  const incident={monitorId:'one',status:'resolved',resolvedAt:at(35),blackBox,activity:[{at:at(30),message:'Incident created'}]};
  const initial=buildPostmortem(incident);
  assert.equal(initial.observedMs,null);
  assert.equal(initial.detectionMs,10000);
  assert.ok(initial.findings.some(f=>f.includes('HTTP 5xx')));
  blackBox.recoveredAt=at(50);blackBox.samples.push(sample(50));blackBox.totalChecks++;
  const report=buildPostmortem(incident);
  assert.equal(report.observedMs,30000);
  assert.equal(report.events.at(-1).phase,'Recovery');
  assert.match(report.limitation,/not the underlying root cause/);
});
test('truncated timeline preserves captured totals and demo reports never infer real faults',()=>{
  const box=makeBox();box.totalChecks=130;box.failedChecks=129;box.mode='demo';box.peakMs=null;
  const report=buildPostmortem({blackBox:box,activity:[]});
  assert.equal(report.omittedChecks,128);
  assert.equal(report.failedChecks,129);
  assert.equal(report.peakMs,null);
  assert.equal(report.findings.length,1);
  assert.match(report.findings[0],/simulated/);
});
test('manual and legacy incidents have explicit unavailable reports',()=>{
  assert.equal(buildPostmortem({activity:[]}).available,false);
  assert.match(buildPostmortem({monitorId:'old',activity:[]}).reason,/predates/);
});
