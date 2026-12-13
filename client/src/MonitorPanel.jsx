import React, { useEffect, useState } from 'react';
import { Activity, Plus, RefreshCw, Globe2, Clock, AlertTriangle } from 'lucide-react';
import { api } from './api.js';

const display = (value, suffix = '') => value == null ? '—' : value + suffix;
const timestamp = value => value ? new Date(value).toLocaleString() : 'Not checked yet';

function History({ monitor }) {
  const samples = monitor.history || [];
  const measured = samples.filter(s => Number.isFinite(s.durationMs));
  const ceiling = Math.max(1, ...measured.map(s => s.durationMs));
  const points = measured.map((s,i) => (measured.length === 1 ? 150 : 8 + i * 284 / (measured.length-1)) + ',' + (80 - s.durationMs / ceiling * 68)).join(' ');
  return <div className="monitor-history">
    <div className="history-heading"><strong>Recent checks</strong><small>{samples.length} of 100 retained</small></div>
    <div className="check-strip" aria-label="Recent health check outcomes">{samples.slice(-40).map((s,i) => <span key={i} className={s.ok?'check-up':'check-down'} title={timestamp(s.at)+' · '+s.reason} />)}{!samples.length&&<small>No checks yet</small>}</div>
    {monitor.target !== 'demo' && <><div className="history-heading"><strong>Response time</strong><small>Max {measured.length?ceiling+' ms':'—'}</small></div>{measured.length ? <svg className="latency-chart" viewBox="0 0 300 90" role="img" aria-label="Response time trend for recent samples"><path d="M8 80H292 M8 46H292 M8 12H292" stroke="currentColor" opacity=".12" fill="none"/><polyline points={points} stroke="#3159cb" strokeWidth="2.5" fill="none"/>{measured.length===1&&<circle cx="150" cy={80-measured[0].durationMs/ceiling*68} r="4" fill="#3159cb"/>}</svg>:<small>No response time data</small>}</>}
    {monitor.target === 'demo' && <small>Simulation: no actual latency measurement.</small>}
    {samples.length>0&&<details><summary>View latest check results</summary><div className="sample-list">{samples.slice(-6).reverse().map((s,i)=><div key={i}><span className={'tag '+(s.ok?'up':'down')}>{s.ok?'Success':'Failure'}</span><span>{s.reason}</span><small>{timestamp(s.at)}</small></div>)}</div></details>}
  </div>;
}
export default function MonitorPanel({session,onLogout,onIncidentChange}) {
  const [monitors,setMonitors]=useState([]), [targets,setTargets]=useState([]);
  const [name,setName]=useState(''), [target,setTarget]=useState('demo');
  const [error,setError]=useState(''), [loading,setLoading]=useState(true), [busy,setBusy]=useState(null), [showForm,setShowForm]=useState(false);
  async function request(path,options={}) {
    try { return await api('/monitors'+path,{...options,token:session.token}); }
    catch(e){if(e.status===401)onLogout();throw e;}
  }
  async function refresh(){try{setMonitors(await request(''));}catch(e){setError(e.message);}finally{setLoading(false);}}
  useEffect(()=>{
    let cancelled=false;
    request('/targets').then(data=>{if(!cancelled)setTargets(data);}).catch(e=>{if(!cancelled)setError(e.message);});
    refresh(); const timer=setInterval(refresh,10000);
    return ()=>{cancelled=true;clearInterval(timer);};
  },[]);
  async function action(id,fn){setBusy(id);setError('');try{await fn();await refresh();onIncidentChange?.();}catch(e){setError(e.message);}finally{setBusy(null);}}
  const total=monitors.reduce((n,m)=>n+m.samples,0);
  const successes=monitors.reduce((n,m)=>n+m.history.filter(s=>s.ok).length,0);
  return <section className="monitor-section" id="service-monitors">
    <div className="toolbar monitor-title"><div><span className="eyebrow">OBSERVABILITY / SERVICE HEALTH</span><h2>Service monitors</h2><p>Scheduled every minute while the backend is running. Dashboard refreshes every 10 seconds.</p></div><div className="filters"><button className="secondary" onClick={refresh}><RefreshCw size={16}/> Refresh</button><button onClick={()=>setShowForm(!showForm)}><Plus size={17}/> Add monitor</button></div></div>
    {error&&<div className="error" role="alert">{error}</div>}
    <div className="monitor-summary"><div className="panel metric"><Globe2 size={18}/><span>Services monitored</span><strong>{monitors.length}</strong></div><div className="panel metric"><Activity size={18}/><span>Successful checks (recent)</span><strong>{total?Math.round(successes/total*100)+'%':'—'}</strong></div><div className="panel metric"><AlertTriangle size={18}/><span>Down services</span><strong>{monitors.filter(m=>m.status==='down').length}</strong></div></div>
    {showForm&&<form className="panel monitor-form" onSubmit={e=>{e.preventDefault();action('new',async()=>{await request('',{method:'POST',body:{name,target}});setName('');setShowForm(false);});}}>
      <h3>New service monitor</h3><label>Service name<input required minLength={2} maxLength={100} placeholder="e.g. Checkout API" value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Target<select value={target} onChange={e=>setTarget(e.target.value)}>{(targets.length?targets:['demo']).map(t=><option value={t} key={t}>{t==='demo'?'Demo (simulate success and failure)':t}</option>)}</select></label>
      <p>Only server-approved HTTPS endpoints can be checked. Demo mode is deterministic and does not make network requests.</p>
      <button disabled={busy!==null}>Create monitor</button>
    </form>}
    {loading?<div className="panel empty">Loading monitors…</div>:monitors.length===0?<div className="panel empty"><Activity size={28}/><h3>No monitors yet</h3><p>Add a demo monitor to see automated incident detection and recovery.</p></div>:<div className="monitor-grid">{monitors.map(m=><article className="panel monitor-card" key={m._id}><div className="history-heading"><h3>{m.name}</h3><span className={'tag '+m.status}>{m.status}</span></div><small className="monitor-target">{m.target==='demo'?'Simulated service':m.target}</small><div className="monitor-stats"><div><small>Success rate</small><strong>{m.successRate==null?'—':m.successRate.toFixed(1)+'%'}</strong></div><div><small>Avg. latency</small><strong>{display(m.averageMs,' ms')}</strong></div><div><small>Consecutive failures</small><strong>{m.failures}</strong></div></div><small><Clock size={12}/> {timestamp(m.lastCheckedAt)}</small><History monitor={m}/><div className="filters"><button className="secondary" disabled={busy!==null} onClick={()=>action(m._id,()=>request('/'+m._id+'/check',{method:'POST'}))}><RefreshCw size={15}/> Check now</button>{m.target==='demo'&&<button className="secondary" disabled={busy!==null} onClick={()=>action(m._id,()=>request('/'+m._id+'/demo',{method:'PATCH',body:{healthy:!m.demoHealthy}}))}>{m.demoHealthy?'Simulate failure':'Simulate recovery'}</button>}</div>{m.target==='demo'&&<small>Next simulated result: {m.demoHealthy?'success':'failure'}. Two failed checks open an incident. Checks are at least 5 seconds apart.</small>}</article>)}</div>}
  </section>;
}
