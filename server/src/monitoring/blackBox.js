// Retain a fixed pre-outage window and a bounded rolling incident window.
// All evidence is copied from actual health checks, not inferred service logs.
export const CONTEXT_LIMIT=10;
export const SAMPLE_LIMIT=120;
const time=value=>new Date(value).getTime();
const isFailure=s=>!s.ok&&!s.inconclusive;
const plain=s=>({at:new Date(s.at),ok:Boolean(s.ok),inconclusive:Boolean(s.inconclusive),
  statusCode:s.statusCode??null,durationMs:s.durationMs??null,reason:s.reason||'Unknown result'});
function peak(samples){
  const values=samples.map(s=>s.durationMs).filter(Number.isFinite);
  return values.length?Math.max(...values):null;
}
export function beginEvidence(monitor,outageKey,sample){
  const onset=new Date(outageKey);
  const history=monitor.history.map(plain);
  const baseline=history.filter(s=>time(s.at)<time(onset)).slice(-CONTEXT_LIMIT);
  const observed=[...history.filter(s=>time(s.at)>=time(onset)),plain(sample)];
  return {
    mode:monitor.target==='demo'?'demo':'live',firstFailureAt:onset,
    capturedAt:new Date(sample.at),recoveredAt:null,baseline,
    samples:observed.slice(-SAMPLE_LIMIT),totalChecks:observed.length,
    failedChecks:observed.filter(isFailure).length,
    restrictedChecks:observed.filter(s=>s.inconclusive).length,
    peakMs:peak(observed),
    incompleteAtStart:observed.filter(isFailure).length<monitor.failures+1
  };
}
// Atomic append, counter updates and observed recovery timestamp. The caller
// filters by owner, outage key, evidence existence, and unseen sample timestamp.
export function appendEvidence(sample){
  const s=plain(sample);
  const update={
    $push:{'blackBox.samples':{$each:[s],$slice:-SAMPLE_LIMIT}},
    $inc:{'blackBox.totalChecks':1,'blackBox.failedChecks':Number(isFailure(s)),
      'blackBox.restrictedChecks':Number(s.inconclusive)}
  };
  if(Number.isFinite(s.durationMs))update.$max={'blackBox.peakMs':s.durationMs};
  if(s.ok&&!s.inconclusive)update.$set={'blackBox.recoveredAt':s.at};
  return update;
}

export function buildPostmortem(incident){
  const box=incident.blackBox;
  if(!box)return {available:false,reason:incident.monitorId?
    'This incident predates evidence capture. Its activity timeline remains available.':
    'Manually reported incidents do not have linked monitoring evidence.'};
  const observedMs=box.recoveredAt?Math.max(0,time(box.recoveredAt)-time(box.firstFailureAt)):null;
  const detectionMs=Math.max(0,time(box.capturedAt)-time(box.firstFailureAt));
  const failures=box.samples.filter(isFailure);
  const codes=[...new Set(failures.map(s=>s.statusCode).filter(Number.isFinite))].sort((a,b)=>a-b);
  const hints=[];
  if(box.mode==='demo')hints.push('This was a simulated outage; no external service was contacted.');
  else {
    if(codes.some(c=>c>=500&&c<600))hints.push('Retained checks include HTTP 5xx responses. Inspect upstream/service logs and recent deployments.');
    if(codes.includes(404))hints.push('HTTP 404 was observed. Verify the monitored endpoint path and routing configuration.');
    if(failures.some(s=>s.reason?.includes('DNS lookup failed')))hints.push('DNS lookup failure was observed. Check DNS records and resolver availability.');
    if(failures.some(s=>s.reason?.includes('timed out')))hints.push('A timeout was observed. Inspect network connectivity, upstream latency and capacity.');
    if(box.restrictedChecks)hints.push('Restricted responses were observed; those checks do not prove outage or recovery.');
    if(!hints.length)hints.push('Inspect the recorded failure reasons and correlate with service logs before attributing a cause.');
  }
  const events=[
    ...box.baseline.map(s=>({type:'check',phase:'Before',...s})),
    ...box.samples.map(s=>({type:'check',phase:s.ok&&!s.inconclusive?'Recovery':'Outage',...s})),
    ...incident.activity.map(a=>({type:'activity',phase:'Incident',at:a.at,reason:a.message}))
  ].sort((a,b)=>time(a.at)-time(b.at));
  return {available:true,mode:box.mode,firstFailureAt:box.firstFailureAt,
    capturedAt:box.capturedAt,recoveredAt:box.recoveredAt,observedMs,detectionMs,
    totalChecks:box.totalChecks,failedChecks:box.failedChecks,restrictedChecks:box.restrictedChecks,
    peakMs:box.peakMs,baselineCount:box.baseline.length,
    omittedChecks:Math.max(0,box.totalChecks-box.samples.length),
    incompleteAtStart:box.incompleteAtStart,events,
    findings:hints,
    limitation:'External checks show observed symptoms, not the underlying root cause or exact outage boundaries.'};
}
