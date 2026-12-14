import test from 'node:test';
import assert from 'node:assert/strict';
import {beginEvidence,appendEvidence,analyzeIncidentEvidence,buildPostmortem,CONTEXT_LIMIT,SAMPLE_LIMIT} from '../src/monitoring/blackBox.js';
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
test('analysis without a captured evidence box is explicitly unavailable',()=>{
  const analysis=analyzeIncidentEvidence(null);
  assert.equal(analysis.latency.available,false);
  assert.match(analysis.latency.reason,/No captured/);
  assert.equal(analysis.flapping.available,false);
  assert.deepEqual(analysis.failures.categories,[]);
});
test('latency analysis uses successful baseline samples and explains the robust threshold',()=>{
  const baseline=[100,100,100,100,100,1000].map((durationMs,i)=>sample(i,true,{durationMs}));
  baseline[5]={...baseline[5],ok:false};
  const samples=[sample(30,false,{durationMs:150}),sample(40,false,{durationMs:151})];
  const latency=analyzeIncidentEvidence({mode:'live',baseline,samples}).latency;
  assert.equal(latency.available,true);
  assert.equal(latency.baselineCount,5);
  assert.equal(latency.medianMs,100);
  assert.equal(latency.madMs,0);
  assert.equal(latency.thresholdMs,150);
  assert.match(latency.thresholdExplanation,/3×MAD/);
  assert.deepEqual(latency.anomalies.map(a=>a.durationMs),[151]);
  assert.equal(latency.anomalies[0].reason,'HTTP 503');
});
test('latency anomaly analysis reports insufficient history and excludes restricted measurements',()=>{
  const baseline=[sample(0),sample(10),sample(20),sample(30,true,{durationMs:999})];
  baseline[3]={...baseline[3],inconclusive:true};
  const result=analyzeIncidentEvidence({mode:'live',baseline,samples:[sample(40,false,{durationMs:5000})]}).latency;
  assert.equal(result.available,false);
  assert.equal(result.baselineCount,3);
  assert.match(result.reason,/At least 5/);
});
test('simulated evidence never claims a real latency anomaly',()=>{
  const box={mode:'demo',baseline:Array.from({length:6},(_,i)=>sample(i)),
    samples:[sample(30,false,{durationMs:null})]};
  const analysis=analyzeIncidentEvidence(box);
  assert.equal(analysis.latency.available,false);
  assert.match(analysis.latency.reason,/Simulated/);
  assert.equal(analysis.flapping.mode,'simulated');
  assert.equal(analysis.failures.mode,'simulated');
  assert.equal(analysis.failures.categories[0].type,'simulated');
});
test('flapping requires six confirmed checks and four transitions; restricted checks are ignored',()=>{
  const checks=[true,false,true,false,true,true].map((ok,i)=>sample(i,ok));
  const withRestricted=[...checks.slice(0,3),sample(25,false,{inconclusive:true,statusCode:403}),...checks.slice(3)];
  const result=analyzeIncidentEvidence({mode:'live',baseline:[],samples:withRestricted}).flapping;
  assert.equal(result.available,true);
  assert.equal(result.flapping,true);
  assert.equal(result.confirmedCheckCount,6);
  assert.equal(result.transitionCount,4);
  assert.equal(result.transitions[0].from,'healthy');
  assert.equal(result.transitions[0].to,'unhealthy');
  const insufficient=analyzeIncidentEvidence({mode:'live',baseline:[],samples:checks.slice(0,5)}).flapping;
  assert.equal(insufficient.available,false);
  const stable=analyzeIncidentEvidence({mode:'live',baseline:[],samples:Array.from({length:6},(_,i)=>sample(i))}).flapping;
  assert.equal(stable.flapping,false);
  assert.equal(stable.transitionCount,0);
  const belowThreshold=analyzeIncidentEvidence({mode:'live',baseline:[],samples:[true,false,true,false,false,false].map((ok,i)=>sample(i,ok))}).flapping;
  assert.equal(belowThreshold.available,true);
  assert.equal(belowThreshold.transitionCount,3);
  assert.equal(belowThreshold.flapping,false);
});
test('failure classification reports observed DNS, HTTP 5xx, timeout, network and restricted evidence',()=>{
  const samples=[
    sample(1,false,{statusCode:null,reason:'DNS lookup failed: host not found or no IPv4 address'}),
    sample(2,false,{statusCode:503,reason:'HTTP 503'}),
    sample(3,false,{statusCode:null,reason:'Request timed out'}),
    sample(4,false,{statusCode:null,reason:'Network or TLS error'}),
    sample(5,false,{statusCode:403,inconclusive:true,reason:'HTTP 403: access restricted'})
  ];
  const failures=analyzeIncidentEvidence({mode:'live',baseline:[],samples}).failures;
  assert.deepEqual(failures.categories.map(c=>c.type),['dns','http_5xx','timeout','network_tls','restricted']);
  assert.ok(failures.categories.every(c=>c.count===1&&c.evidence.length===1&&c.suggestion));
  assert.equal(failures.categories.find(c=>c.type==='http_5xx').evidence[0].statusCode,503);
  assert.match(failures.categories.find(c=>c.type==='restricted').suggestion,/do not confirm an outage/);
});
test('postmortem returns structured analysis without adding unsupported root-cause claims',()=>{
  const report=buildPostmortem({blackBox:{mode:'live',baseline:[],samples:[sample(1,false,{reason:'Network or TLS error',statusCode:null})],
    firstFailureAt:at(0),capturedAt:at(1),recoveredAt:null,totalChecks:1,failedChecks:1,restrictedChecks:0,
    peakMs:450,incompleteAtStart:false},activity:[]});
  assert.equal(report.analysis.failures.categories[0].type,'network_tls');
  assert.match(report.analysis.failures.categories[0].evidence[0].reason,/Network or TLS/);
  assert.match(report.limitation,/not the underlying root cause/);
});
