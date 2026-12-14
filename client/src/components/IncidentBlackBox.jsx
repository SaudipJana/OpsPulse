import React,{useState} from 'react';
import {Activity,Download,RefreshCw,ChevronRight} from 'lucide-react';
import {usePolling} from '../hooks/usePolling.js';
import {useRequest} from '../hooks/useRequest.js';
import {Skeleton} from './Feedback.jsx';

const date=value=>value?new Date(value).toLocaleString():'Not observed';
function duration(ms){
  if(ms==null)return 'Not observed';
  const seconds=Math.floor(ms/1000);
  return seconds<60?seconds+'s':Math.floor(seconds/60)+'m '+seconds%60+'s';
}
function outcome(event){return event.type==='activity'?'Incident':event.inconclusive?'Restricted':event.ok?'Success':'Failure';}
function classificationLabel(type){
  return ({dns:'DNS failure',http_5xx:'HTTP server error',timeout:'Timeout',
    network_tls:'Network/TLS error',restricted:'Restricted response',http_other:'Other HTTP response',
    simulated:'Simulated failure',unclassified:'Unclassified failure'})[type]||type;
}
function Latency({events}){
  const measured=events.filter(e=>e.type==='check'&&Number.isFinite(e.durationMs));
  if(!measured.length)return <p className="blackbox-note">No measured latency in the selected evidence.</p>;
  const first=Date.parse(measured[0].at),last=Date.parse(measured.at(-1).at);
  const max=Math.max(1,...measured.map(e=>e.durationMs));
  const x=e=>first===last?180:46+(Date.parse(e.at)-first)/(last-first)*302;
  const y=e=>100-e.durationMs/max*84;
  return <svg className="blackbox-chart" viewBox="0 0 360 126" role="img" aria-label="Measured check duration in milliseconds">
    {[0,.5,1].map(f=><g key={f}><line x1="46" x2="348" y1={100-f*84} y2={100-f*84} stroke="currentColor" opacity=".15"/><text x="40" y={103-f*84} textAnchor="end" fontSize="9" fill="currentColor">{Math.round(max*f)}</text></g>)}
    <polyline points={measured.map(e=>x(e)+','+y(e)).join(' ')} fill="none" stroke="#3159cb" strokeWidth="2"/>
    {measured.map((e,i)=><circle key={i} cx={x(e)} cy={y(e)} r="3" fill={e.inconclusive?'#b7791f':e.ok?'#26946a':'#d64a56'}><title>{date(e.at)} · {e.durationMs} ms · {e.reason}</title></circle>)}
    <text x="46" y="119" fontSize="9" fill="currentColor">{new Date(first).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</text>
    {last!==first&&<text x="348" y="119" textAnchor="end" fontSize="9" fill="currentColor">{new Date(last).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</text>}
  </svg>;
}
function downloadReport(incident,r){
  const analysis=r.analysis||{};
  const latency=analysis.latency||{};
  const flapping=analysis.flapping||{};
  const categories=analysis.failures?.categories||[];
  const lines=['# Incident postmortem: '+incident.title,'','Service: '+incident.service,'Mode: '+r.mode,'Incident status: '+incident.status,
    'First observed failure: '+date(r.firstFailureAt),'Incident detected: '+date(r.capturedAt),'Observed recovery: '+date(r.recoveredAt),
    'Observed failure-to-recovery interval: '+duration(r.observedMs),'Detection delay: '+duration(r.detectionMs),
    'Captured checks: '+r.totalChecks,'Confirmed failures: '+r.failedChecks,'Restricted checks: '+r.restrictedChecks,
    'Peak captured duration: '+(r.peakMs==null?'Not measured':r.peakMs+' ms'),
    'Omitted older captured checks: '+r.omittedChecks,'Pre-capture evidence incomplete: '+(r.incompleteAtStart?'Yes':'Not detected'),
    '','## Intelligent incident analysis','### Latency anomaly',
    latency.available
      ? 'Baseline: '+latency.baselineCount+' successful checks; median '+latency.medianMs+' ms; MAD '+latency.madMs+' ms; explainable threshold '+latency.thresholdMs+' ms ('+latency.thresholdExplanation+').'
      : 'Unavailable: '+(latency.reason||'Insufficient evidence.'),
    ...(latency.available?(latency.anomalies.length
      ? latency.anomalies.map(a=>'- Above threshold: '+date(a.at)+' | '+a.durationMs+' ms | '+a.reason)
      : ['- No captured check exceeded the calculated threshold.']):[]),
    '### Flapping',
    flapping.available
      ? (flapping.flapping?'Repeated health-state transitions detected':'No repeated health-state transitions detected')+
        ' across '+flapping.confirmedCheckCount+' confirmed checks; '+flapping.transitionCount+
        ' transition(s), threshold '+flapping.minimumTransitions+'. Mode: '+flapping.mode+'.'
      : 'Unavailable: '+(flapping.reason||'Insufficient evidence.'),
    ...(flapping.transitions||[]).map(t=>'- '+date(t.at)+' | '+t.from+' → '+t.to),
    '### Failure classifications',
    ...(categories.length?categories.flatMap(c=>[
      '- '+classificationLabel(c.type)+' ('+c.count+')',
      ...c.evidence.map(e=>'  - '+date(e.at)+' | '+(e.statusCode??'No HTTP status')+' | '+e.reason),
      ...(c.suggestion?['  - Suggested investigation: '+c.suggestion]:[])
    ]):['- No failure classifications in the captured evidence.']),
    '','## Findings and suggested investigation',...r.findings.map(f=>'- '+f),'','## Limitations',r.limitation,
    '','## Retained evidence and incident activity',...r.events.map(e=>'- '+date(e.at)+' | '+e.phase+' | '+outcome(e)+' | '+e.reason),
    '','## Recorded resolution',incident.resolution||'No resolution notes recorded.'];
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='opspulse-incident-'+incident._id+'.md';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function IncidentBlackBox({incident,session,onLogout}){
  const request=useRequest(session,onLogout);
  const {data:report,loading,error,refresh,refreshing}=usePolling(signal=>request('/incidents/'+incident._id+'/black-box',{signal}),null);
  const [cursor,setCursor]=useState(null);
  if(loading)return <Skeleton count={1}/>;
  if(!report)return <div className="error" role="alert">{error||'Evidence could not be loaded.'}<button className="secondary retry" onClick={()=>refresh({force:true})}>Retry</button></div>;
  if(!report.available)return <p className="blackbox-note">{report.reason}</p>;
  const r=report,limit=cursor===null?r.events.length:Math.min(cursor,r.events.length);
  const visible=r.events.slice(0,limit);
  const analysis=r.analysis||{},latency=analysis.latency||{},flapping=analysis.flapping||{};
  const categories=analysis.failures?.categories||[];
  return <section className="blackbox" aria-label="Incident Black Box">
    <div className="history-heading"><div><h3><Activity size={18}/> Incident Black Box</h3><small>{r.mode==='demo'?'Simulation evidence':'Captured monitoring evidence'}</small></div><span className={'tag '+(r.recoveredAt?'up':'pending')}>{r.recoveredAt?'Recovery observed':'Recovery not observed'}</span></div>
    {error&&<div role="alert" className="error">{error}</div>}
    <div className="blackbox-stats">{[['Observed interval',duration(r.observedMs)],['Detection delay',duration(r.detectionMs)],['Failed checks',r.failedChecks],['Peak duration',r.peakMs==null?'—':r.peakMs+' ms']].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    <p className="blackbox-note">First failure: {date(r.firstFailureAt)} · Recovery: {date(r.recoveredAt)}. Counts cover captured outage checks, not the pre-outage baseline.</p>
    {(r.omittedChecks>0||r.incompleteAtStart)&&<p className="demo-notice">{r.omittedChecks>0?r.omittedChecks+' older captured check(s) omitted from the rolling timeline. ':''}{r.incompleteAtStart?'Some early outage checks were unavailable at capture. ':''}Metrics cover captured evidence only.</p>}
    <div className="blackbox-replay">
      <div className="history-heading"><strong>Replay retained evidence</strong><small>{limit} / {r.events.length} events</small></div>
      <input type="range" min="0" max={r.events.length} value={limit} aria-label="Replay event count" onChange={e=>setCursor(Number(e.target.value))}/>
      <div className="filters"><button className="secondary" disabled={limit===0} onClick={()=>setCursor(0)}>Restart</button><button className="secondary" disabled={limit===r.events.length} onClick={()=>setCursor(limit+1)}>Next event <ChevronRight size={15}/></button><button className="secondary" onClick={()=>setCursor(null)}>Show all</button></div>
      {r.mode==='live'&&<Latency events={visible}/>}
      <ol className="blackbox-timeline" aria-label="Evidence timeline">{visible.map((e,i)=><li key={i}><span className={'tag '+(e.type==='activity'?'pending':e.inconclusive?'restricted':e.ok?'up':'down')}>{outcome(e)}</span><div><strong>{e.phase} · {e.reason}</strong><small>{date(e.at)}{e.durationMs!=null?' · '+e.durationMs+' ms':''}</small></div></li>)}</ol>
    </div>
    <div className="blackbox-findings"><h3>Evidence-based postmortem</h3><small>{r.recoveredAt?'Observed outage summary':'Preliminary report — recovery not observed'}</small><ul>{r.findings.map(f=><li key={f}>{f}</li>)}</ul><p className="blackbox-note">{r.limitation} {r.restrictedChecks} restricted check(s) captured.</p></div>
    <div className="blackbox-analysis">
      <h3>Intelligent incident analysis</h3>
      <article className="analysis-result">
        <h4>Latency anomaly</h4>
        {latency.available?<><p>Baseline: {latency.baselineCount} successful checks · median {latency.medianMs} ms · MAD {latency.madMs} ms.</p><p>Explainable threshold: <strong>{latency.thresholdMs} ms</strong> — {latency.thresholdExplanation}</p>{latency.anomalies.length?<ul>{latency.anomalies.map((a,i)=><li key={i}>{date(a.at)} · {a.durationMs} ms · {a.reason}</li>)}</ul>:<p className="blackbox-note">No captured check exceeded the calculated threshold.</p>}</>:<p className="blackbox-note">{latency.reason||'Not enough captured evidence to assess latency.'}</p>}
      </article>
      <article className="analysis-result">
        <h4>Flapping detection</h4>
        {flapping.available?<><p><strong>{flapping.flapping?'Repeated transitions detected':'No repeated transitions detected'}</strong> across {flapping.confirmedCheckCount} confirmed checks ({flapping.transitionCount} transitions; threshold {flapping.minimumTransitions}). Mode: {flapping.mode}.</p>{flapping.transitions.length>0&&<ul>{flapping.transitions.map((t,i)=><li key={i}>{date(t.at)} · {t.from} → {t.to}</li>)}</ul>}</>:<p className="blackbox-note">{flapping.reason||'Not enough confirmed checks to assess flapping.'}</p>}
      </article>
      <article className="analysis-result">
        <h4>Observed failure classifications</h4>
        {r.mode==='demo'&&<p className="blackbox-note">Simulation evidence only; these results do not describe an external service.</p>}
        {categories.length?<ul>{categories.map(category=><li key={category.type}><strong>{classificationLabel(category.type)} · {category.count}</strong><ul>{category.evidence.map((e,i)=><li key={i}>{date(e.at)} · {e.statusCode??'No HTTP status'} · {e.reason}</li>)}</ul>{category.suggestion&&<p><strong>Suggested investigation:</strong> {category.suggestion}</p>}</li>)}</ul>:<p className="blackbox-note">No failure classifications in the captured evidence.</p>}
      </article>
      <p className="blackbox-note">These are observed patterns and investigation suggestions, not a root-cause diagnosis. Restricted responses are not counted as confirmed failures.</p>
    </div>
    <div className="filters"><button onClick={()=>downloadReport(incident,r)}><Download size={16}/> Download postmortem</button><button className="secondary" disabled={refreshing} onClick={()=>refresh({force:true})}><RefreshCw size={15}/> Refresh evidence</button></div>
  </section>;
}
