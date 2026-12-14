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
const median=values=>{
  const sorted=[...values].sort((a,b)=>a-b);
  const middle=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
};
function analyzeLatency(baseline,samples,mode){
  const successful=baseline.filter(s=>s.ok&&!s.inconclusive&&Number.isFinite(s.durationMs)&&s.durationMs>=0);
  if(mode==='demo')return {available:false,reason:'Simulated monitors do not measure real network latency.',baselineCount:successful.length,anomalies:[]};
  if(successful.length<5)return {available:false,reason:'At least 5 successful pre-outage latency samples are required.',baselineCount:successful.length,anomalies:[]};
  const values=successful.map(s=>s.durationMs);
  const center=median(values),mad=median(values.map(value=>Math.abs(value-center)));
  const thresholdMs=center+Math.max(3*mad,center*.5,1);
  const anomalies=samples.filter(s=>!s.inconclusive&&Number.isFinite(s.durationMs)&&s.durationMs>=0&&s.durationMs>thresholdMs)
    .map(s=>({at:s.at,durationMs:s.durationMs,reason:s.reason,statusCode:s.statusCode}));
  return {available:true,baselineCount:values.length,medianMs:center,madMs:mad,
    thresholdMs,thresholdExplanation:'Baseline median + the larger of 3×MAD, 50% of the median, or 1 ms.',
    anomalies};
}
function analyzeFlapping(baseline,samples,mode){
  const checks=[...baseline,...samples].filter(s=>!s.inconclusive)
    .sort((a,b)=>time(a.at)-time(b.at));
  const transitions=[];
  for(let i=1;i<checks.length;i++){
    if(checks[i].ok!==checks[i-1].ok)transitions.push({
      at:checks[i].at,from:checks[i-1].ok?'healthy':'unhealthy',
      to:checks[i].ok?'healthy':'unhealthy'
    });
  }
  const enough=checks.length>=6;
  return {available:enough,flapping:enough&&transitions.length>=4,
    mode:mode==='demo'?'simulated':'live',confirmedCheckCount:checks.length,
    transitionCount:transitions.length,minimumChecks:6,minimumTransitions:4,
    reason:enough?null:'At least 6 confirmed health checks are required.',
    transitions};
}
function classifyFailures(samples,mode){
  if(mode==='demo')return {mode:'simulated',categories:[{type:'simulated',count:samples.filter(isFailure).length,
    evidence:samples.filter(isFailure).map(s=>({at:s.at,reason:s.reason,statusCode:s.statusCode}))}]};
  const groups=new Map();
  for(const sample of samples){
    let type;
    if(sample.inconclusive)type='restricted';
    else if(sample.ok)continue;
    else if(sample.reason?.includes('DNS lookup failed'))type='dns';
    else if(sample.reason?.toLowerCase().includes('timed out'))type='timeout';
    else if(sample.reason?.includes('Network or TLS error'))type='network_tls';
    else if(sample.statusCode>=500&&sample.statusCode<600)type='http_5xx';
    else if(Number.isFinite(sample.statusCode))type='http_other';
    else type='unclassified';
    if(!groups.has(type))groups.set(type,[]);
    groups.get(type).push({at:sample.at,statusCode:sample.statusCode,reason:sample.reason});
  }
  const suggestions={
    dns:'Check DNS records, authoritative responses and resolver availability.',
    timeout:'Compare observed latency with upstream capacity and network path measurements.',
    network_tls:'Inspect connectivity, TLS configuration and certificate validity.',
    http_5xx:'Correlate the observed server errors with service logs and recent deployments.',
    http_other:'Verify the endpoint path and expected HTTP response behavior.',
    restricted:'Review endpoint access controls; restricted responses do not confirm an outage.',
    unclassified:'Review the recorded response evidence; the available sample does not support a specific category.'
  };
  return {mode:'live',categories:[...groups].map(([type,evidence])=>({
    type,count:evidence.length,evidence,suggestion:suggestions[type]
  }))};
}
export function analyzeIncidentEvidence(box){
  if(!box)return {
    latency:{available:false,reason:'No captured monitoring evidence is available.',baselineCount:0,anomalies:[]},
    flapping:{available:false,flapping:false,mode:'live',confirmedCheckCount:0,transitionCount:0,
      minimumChecks:6,minimumTransitions:4,reason:'No captured monitoring evidence is available.',transitions:[]},
    failures:{mode:'live',categories:[]}
  };
  return {latency:analyzeLatency(box.baseline||[],box.samples||[],box.mode),
    flapping:analyzeFlapping(box.baseline||[],box.samples||[],box.mode),
    failures:classifyFailures(box.samples||[],box.mode)};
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
  const analysis=analyzeIncidentEvidence(box);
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
    findings:hints,analysis,
    limitation:'External checks show observed symptoms, not the underlying root cause or exact outage boundaries.'};
}
