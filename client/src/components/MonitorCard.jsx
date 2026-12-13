import React,{useEffect,useRef,useState} from 'react';
import { Globe2, FlaskConical, Clock, RefreshCw, MoreHorizontal, Pencil, Pause, Play, Trash2 } from 'lucide-react';
import MonitorHistory from './MonitorHistory.jsx';
const labels={up:'Operational',down:'Down',degraded:'Degraded',restricted:'Restricted',pending:'Pending'};
export default function MonitorCard({monitor:m,busy,disabled,onCheck,onEdit,onPause,onRemove,onSimulate}){
  const [open,setOpen]=useState(false);
  const menu=useRef(null),trigger=useRef(null);
  useEffect(()=>{
    if(!open)return;
    const close=e=>{if(!menu.current?.contains(e.target))setOpen(false);};
    document.addEventListener('pointerdown',close);
    return()=>document.removeEventListener('pointerdown',close);
  },[open]);
  const demo=m.target==='demo', latest=m.history.at(-1), state=m.paused?'pending':m.status;
  const Icon=demo?FlaskConical:Globe2;
  function choose(action){setOpen(false);trigger.current?.focus();action();}
  return <article className="panel monitor-card">
    <div className="monitor-card-head">
      <span className="monitor-icon"><Icon size={21} aria-hidden="true"/></span>
      <div className="monitor-identity"><h3>{m.name}</h3><small className="monitor-target">{demo?'Simulation only':m.target}</small></div>
      <span className={'tag '+state}>{m.paused?'Paused':labels[state]||state}</span>
      <div className="action-popover" ref={menu} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setOpen(false);trigger.current?.focus();}}}>
        <button type="button" ref={trigger} className="icon-button" disabled={disabled} aria-label={'Actions for '+m.name} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><MoreHorizontal size={21}/></button>
        {open&&<div className="action-list">
          <button onClick={()=>choose(onEdit)}><Pencil size={15}/> Edit monitor</button>
          <button onClick={()=>choose(onPause)}>{m.paused?<Play size={15}/>:<Pause size={15}/>} {m.paused?'Resume':'Pause'}</button>
          <button className="red" onClick={()=>choose(onRemove)}><Trash2 size={15}/> Remove monitor</button>
        </div>}
      </div>
    </div>
    <div className="monitor-stats">
      <div><small>{demo?'Simulated success':'Confirmed success'}</small><strong>{m.successRate==null?'—':m.successRate.toFixed(1)+'%'}</strong></div>
      <div><small>Avg. latency</small><strong>{m.averageMs==null?'—':m.averageMs+' ms'}</strong></div>
      <div><small>Confirmed failures</small><strong>{m.failures}</strong></div>
    </div>
    <div className="last-check"><div><small><Clock size={13}/> {m.lastCheckedAt?new Date(m.lastCheckedAt).toLocaleString():'Not checked yet'}</small><span className="tag">{latest?.statusCode!=null?(demo?'Simulated ':'HTTP ')+latest.statusCode:'No HTTP status'}</span></div>
      <p>{latest?.reason||'Waiting for the first check'}</p>
      {m.status==='restricted'&&<small>Availability unconfirmed. Open outages stay open until a successful check.</small>}
      {m.paused&&<small>Monitoring paused. Historical checks are retained.</small>}
    </div>
    <MonitorHistory monitor={m}/>
    <div className="monitor-footer">
      {demo&&<small>Next simulated result: {m.demoHealthy?'success':'failure'}. Two failed checks open an incident.</small>}
      <div className="filters">
        <button className="secondary" disabled={disabled||m.paused} onClick={onCheck}>{busy?<span className="spinner"/>:<RefreshCw size={15}/>} {busy?'Working…':'Check now'}</button>
        {demo&&<button className="secondary" disabled={disabled} onClick={onSimulate}>{m.demoHealthy?'Simulate failure':'Simulate recovery'}</button>}
      </div>
    </div>
  </article>;
}
