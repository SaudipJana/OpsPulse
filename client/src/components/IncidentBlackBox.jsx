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
  const lines=['# Incident postmortem: '+incident.title,'','Service: '+incident.service,'Mode: '+r.mode,'Incident status: '+incident.status,
    'First observed failure: '+date(r.firstFailureAt),'Incident detected: '+date(r.capturedAt),'Observed recovery: '+date(r.recoveredAt),
    'Observed failure-to-recovery interval: '+duration(r.observedMs),'Detection delay: '+duration(r.detectionMs),
    'Captured checks: '+r.totalChecks,'Confirmed failures: '+r.failedChecks,'Restricted checks: '+r.restrictedChecks,
    'Peak captured duration: '+(r.peakMs==null?'Not measured':r.peakMs+' ms'),
    'Omitted older captured checks: '+r.omittedChecks,'Pre-capture evidence incomplete: '+(r.incompleteAtStart?'Yes':'Not detected'),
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
    <div className="filters"><button onClick={()=>downloadReport(incident,r)}><Download size={16}/> Download postmortem</button><button className="secondary" disabled={refreshing} onClick={()=>refresh({force:true})}><RefreshCw size={15}/> Refresh evidence</button></div>
  </section>;
}
