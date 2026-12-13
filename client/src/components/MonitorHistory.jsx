import React from 'react';
const timestamp = value => value ? new Date(value).toLocaleString() : 'Not checked yet';

function outcome(s){return s.inconclusive?'Restricted':s.ok?'Success':'Failure';}
export default function MonitorHistory({ monitor }) {
  const samples = monitor.history || [];
  const recent=samples.slice(-40);
  const measured=recent.filter(s=>Number.isFinite(s.durationMs));
  const ceiling=Math.max(1,...measured.map(s=>s.durationMs));
  const first=measured.length?new Date(measured[0].at).getTime():0;
  const last=measured.length?new Date(measured.at(-1).at).getTime():0;
  const x=s=>last===first?165:36+(new Date(s.at).getTime()-first)/(last-first)*258;
  const y=s=>79-s.durationMs/ceiling*66;
  const time=s=>new Date(s.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  return <div className="monitor-history">
    <div className="history-heading"><strong>Recent checks</strong><small>{recent.length} shown / {samples.length} retained</small></div>
    <div className="check-strip" role="img" aria-label={recent.length?'Recent check outcomes: '+recent.map(outcome).join(', '):'No health checks yet'}>{recent.map((s,i)=><span key={i} className={s.inconclusive?'check-restricted':s.ok?'check-up':'check-down'} title={timestamp(s.at)+' · '+s.reason}/>)}{!recent.length&&<small>No checks yet</small>}</div>
    <div className="check-legend"><span><i className="check-up"/>Success</span><span><i className="check-down"/>Failure</span><span><i className="check-restricted"/>Restricted</span></div>
    {monitor.target!=='demo'&&<><div className="history-heading"><strong>Response time</strong><small>Last {measured.length} samples</small></div>{measured.length?<svg className="latency-chart" viewBox="0 0 304 105" role="img" aria-label="Response time in milliseconds over recent checks">
      {[0,.5,1].map(f=><g key={f}><line x1="36" x2="294" y1={79-f*66} y2={79-f*66} stroke="currentColor" opacity=".16"/><text x="31" y={82-f*66} textAnchor="end" fontSize="8" fill="currentColor">{Math.round(ceiling*f)}</text></g>)}
      <polyline points={measured.map(s=>x(s)+','+y(s)).join(' ')} stroke="#3159cb" strokeWidth="1.8" fill="none"/>
      {measured.map((s,i)=><circle key={i} cx={x(s)} cy={y(s)} r={measured.length===1?4:2.5} fill={s.inconclusive?'#b7791f':s.ok?'#3159cb':'#d64a56'}><title>{timestamp(s.at)} · {s.durationMs} ms · {s.reason}</title></circle>)}
      <text x="36" y="96" fontSize="8" fill="currentColor">{time(measured[0])}</text>{measured.length>1&&<text x="294" y="96" textAnchor="end" fontSize="8" fill="currentColor">{time(measured.at(-1))}</text>}
      <text x="3" y="8" fontSize="8" fill="currentColor">ms</text>
    </svg>:<small>No response time data</small>}</>}
    {monitor.target==='demo'&&<small>Simulation: no actual latency measurement.</small>}
    {samples.length>0&&<details><summary>View latest check results</summary><div className="sample-list">{samples.slice(-6).reverse().map((s,i)=><div key={i}><span className={'tag '+(s.inconclusive?'restricted':s.ok?'up':'down')}>{outcome(s)}</span><span>{s.reason}</span><small>{timestamp(s.at)}</small></div>)}</div></details>}
  </div>;
}
