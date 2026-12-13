import React, { useEffect, useState } from 'react';
import { Activity, Plus, RefreshCw, Globe2, Clock, AlertTriangle } from 'lucide-react';
import { api } from './api.js';

const display = (value, suffix = '') => value == null ? '—' : value + suffix;
const timestamp = value => value ? new Date(value).toLocaleString() : 'Not checked yet';

function outcome(s){return s.inconclusive?'Restricted':s.ok?'Success':'Failure';}
function History({ monitor }) {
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
export default function MonitorPanel({session,onLogout,onIncidentChange}) {
  const [monitors,setMonitors]=useState([]), [view,setView]=useState('live');
  const [name,setName]=useState(''), [target,setTarget]=useState(''), [mode,setMode]=useState('real');
  const [error,setError]=useState(''), [loading,setLoading]=useState(true), [refreshing,setRefreshing]=useState(false), [busy,setBusy]=useState(null), [showForm,setShowForm]=useState(false), [editing,setEditing]=useState(null);
  function openCreate(){setEditing(null);setName('');setTarget('');setMode(view==='demo'?'demo':'real');setShowForm(true);}
  function openEdit(m){setEditing(m);setName(m.name);setMode(m.target==='demo'?'demo':'real');setTarget(m.target==='demo'?'':m.target);setShowForm(true);}
  async function request(path,options={}) {
    try { return await api('/monitors'+path,{...options,token:session.token}); }
    catch(e){if(e.status===401)onLogout();throw e;}
  }
  async function refresh(){setRefreshing(true);try{setMonitors(await request(''));}catch(e){setError(e.message||'Could not load service monitors. Try again.');}finally{setLoading(false);setRefreshing(false);}}
  useEffect(()=>{
    refresh(); const timer=setInterval(refresh,10000);
    return ()=>clearInterval(timer);
  },[]);
  async function action(id,fn){setBusy(id);setError('');try{await fn();await refresh();onIncidentChange?.();}catch(e){setError(e.message);}finally{setBusy(null);}}
  const realMonitors=monitors.filter(m=>m.target!=='demo');
  const demoMonitors=monitors.filter(m=>m.target==='demo');
  const visible=view==='live'?realMonitors:demoMonitors;
  const total=realMonitors.reduce((n,m)=>n+m.history.filter(s=>!s.inconclusive).length,0);
  const successes=realMonitors.reduce((n,m)=>n+m.history.filter(s=>s.ok).length,0);
  return <section className="monitor-section" id="service-monitors">
    <div className="toolbar monitor-title"><div><span className="eyebrow">OBSERVABILITY / SERVICE HEALTH</span><h1>Service monitors</h1><p>Scheduled every minute while the backend is running. Dashboard refreshes every 10 seconds.</p></div><div className="filters"><button className="secondary" aria-busy={refreshing} onClick={refresh}><RefreshCw size={16} aria-hidden="true"/> {refreshing?'Refreshing…':'Refresh monitors'}</button><button onClick={()=>showForm?setShowForm(false):openCreate()}><Plus size={17}/> Add monitor</button></div></div>
    {error&&<div className="error" role="alert"><span>{error}</span><button className="secondary retry" onClick={refresh}>Retry loading monitors</button></div>}
    <div className="monitor-summary"><div className="panel metric"><Globe2 size={18}/><span>Live services configured</span><strong>{realMonitors.length}</strong></div><div className="panel metric"><Activity size={18}/><span>Live confirmed success rate</span><strong>{total?Math.round(successes/total*100)+'%':'—'}</strong></div><div className="panel metric"><AlertTriangle size={18}/><span>Live confirmed down</span><strong>{realMonitors.filter(m=>!m.paused&&m.status==='down').length}</strong></div></div>
    <div className="monitor-tabs" role="group" aria-label="Monitor type"><button className={view==='live'?'':'secondary'} aria-pressed={view==='live'} onClick={()=>{setView('live');setShowForm(false);}}>Live monitors ({realMonitors.length})</button><button className={view==='demo'?'':'secondary'} aria-pressed={view==='demo'} onClick={()=>{setView('demo');setShowForm(false);}}>Demo monitors ({demoMonitors.length})</button></div>
    {showForm&&<form className="panel monitor-form" aria-busy={busy!==null} onSubmit={e=>{e.preventDefault();action(editing?editing._id:'new',async()=>{const raw=target.trim();const newTarget=mode==='demo'?'demo':/^[a-z][a-z0-9+.-]*:/i.test(raw)?raw:'https://'+raw;if(editing&&newTarget!==editing.target&&!window.confirm('Changing the target resets this monitor’s check history. Continue?'))return;await request(editing?'/'+editing._id:'',{method:editing?'PATCH':'POST',body:{name,target:newTarget}});setView(mode==='demo'?'demo':'live');setName('');setTarget('');setMode('real');setEditing(null);setShowForm(false);});}}>
      <h3>{editing?'Edit service monitor':'New service monitor'}</h3><label>Service name<input required minLength={2} maxLength={100} placeholder="e.g. Checkout API" value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Monitoring mode<select value={mode} onChange={e=>{setMode(e.target.value);setTarget('');}}><option value="real">Live HTTPS website / API</option><option value="demo">Demo simulation (no network requests)</option></select></label>
      {mode==='real'?<><label>Actual website / API URL<input type="text" inputMode="url" autoComplete="url" spellCheck={false} required maxLength={500} placeholder="https://example.com/health" value={target} onChange={e=>setTarget(e.target.value)} aria-describedby="target-help"/></label><p id="target-help">Enter a public HTTPS hostname or API URL you are authorized to monitor. Do not include secret tokens. HTTPS is assumed if omitted. Private networks, IP literals and credentials are blocked.</p></>:<p className="demo-notice">Demo only: simulated results do not indicate whether a real website exists or is online.</p>}
      <button disabled={busy!==null||(mode==='real'&&!target.trim())}>{editing?'Save changes':'Create '+(mode==='real'?'live':'demo')+' monitor'}</button>
    </form>}
    {loading?<div className="panel empty loading-state" role="status"><span className="spinner" aria-hidden="true"/> Loading monitors…</div>:visible.length===0?<div className="panel empty empty-state"><Activity size={28} aria-hidden="true"/><h3>{error?'Monitors could not be loaded':view==='demo'?'No demo monitors yet':'No live monitors yet'}</h3><p>{error?'Check your connection and retry.':'Add a live endpoint to check its availability, or explicitly select demo mode to simulate outages.'}</p>{error?<button className="secondary" onClick={refresh}>Retry</button>:<button onClick={openCreate}><Plus size={16}/> Add monitor</button>}</div>:<div className="monitor-grid">{visible.map(m=><article className="panel monitor-card" key={m._id}><div className="history-heading"><h3>{m.name}</h3><span className={'tag '+(m.paused?'pending':m.status)}>{m.target==='demo'?'Demo: ':''}{m.paused?'paused':m.status}</span></div><small className="monitor-target">{m.target==='demo'?'SIMULATION ONLY — no website is contacted':m.target}</small><div className="monitor-stats"><div><small>{m.target==='demo'?'Simulated success rate':'Confirmed success rate'}</small><strong>{m.successRate==null?'—':m.successRate.toFixed(1)+'%'}</strong></div><div><small>Avg. latency</small><strong>{display(m.averageMs,' ms')}</strong></div><div><small>Confirmed failures</small><strong>{m.failures}</strong></div></div><div className="last-check"><div><small><Clock size={12}/> {timestamp(m.lastCheckedAt)}</small><span className="tag">{m.history.at(-1)?.statusCode!=null?'HTTP '+m.history.at(-1).statusCode:'No HTTP status'}</span></div><p>{m.history.at(-1)?.reason||'Waiting for the first check'}</p>{m.status==='restricted'&&<small>Availability unconfirmed. Existing outages stay open until a successful check.</small>}</div><History monitor={m}/><div className="filters" aria-label={'Actions for '+m.name}><button className="secondary" aria-label={'Check '+m.name+' now'} disabled={busy!==null||m.paused} onClick={()=>action(m._id,()=>request('/'+m._id+'/check',{method:'POST'}))}><RefreshCw size={15}/> Check now</button>{m.target==='demo'&&<button className="secondary" aria-label={m.demoHealthy?'Simulate failure for '+m.name:'Simulate recovery for '+m.name} disabled={busy!==null} onClick={()=>action(m._id,()=>request('/'+m._id+'/demo',{method:'PATCH',body:{healthy:!m.demoHealthy}}))}>{m.demoHealthy?'Simulate failure':'Simulate recovery'}</button>}<button className="secondary" aria-label={'Edit '+m.name} disabled={busy!==null} onClick={()=>openEdit(m)}>Edit</button><button className="secondary" aria-label={(m.paused?'Resume ':'Pause ')+m.name} disabled={busy!==null} onClick={()=>action(m._id,()=>request('/'+m._id,{method:'PATCH',body:{paused:!m.paused}}))}>{m.paused?'Resume':'Pause'}</button><button className="secondary" aria-label={'Remove '+m.name} disabled={busy!==null} onClick={()=>{if(window.confirm('Remove this monitor and its check history? Incident records will be retained.'))action(m._id,()=>request('/'+m._id,{method:'DELETE'}));}}>Remove monitor</button></div>{m.paused&&<small>Monitoring paused. Historical checks are retained.</small>}{m.target==='demo'&&<small>Next simulated result: {m.demoHealthy?'success':'failure'}. Two failed checks open an incident. Checks are at least 5 seconds apart.</small>}</article>)}</div>}
  </section>;
}
