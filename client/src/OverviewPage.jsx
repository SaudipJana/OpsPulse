import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock, Globe2, ArrowRight, RefreshCw } from 'lucide-react';
import { api } from './api.js';
import IncidentAnalytics from './IncidentAnalytics.jsx';

export default function OverviewPage({session,onLogout,analyticsOnly=false}) {
  const [items,setItems]=useState([]),[monitors,setMonitors]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  async function refresh(){
    try {
      const [incidents,services]=await Promise.all([api('/incidents',{token:session.token}),api('/monitors',{token:session.token})]);
      setItems(incidents);setMonitors(services);setError('');
    } catch(e){if(e.status===401)onLogout();else setError(e.message);}
    finally{setLoading(false);}
  }
  useEffect(()=>{refresh();const timer=setInterval(refresh,10000);return()=>clearInterval(timer);},[]);
  const active=items.filter(i=>['open','investigating'].includes(i.status));
  const live=monitors.filter(m=>m.target!=='demo'&&!m.paused);
  const down=live.filter(m=>m.status==='down').length;
  const up=live.filter(m=>m.status==='up').length;
  const degraded=live.filter(m=>m.status==='degraded').length;
  const restricted=live.filter(m=>m.status==='restricted').length;
  const pending=live.length-up-down-degraded-restricted;
  const stats=[[Activity,'Active incidents',active.length],[AlertTriangle,'Critical incidents',active.filter(i=>i.severity==='critical').length],[Clock,'Active SLA breaches',active.filter(i=>i.breached).length],[CheckCircle2,'Resolved / closed',items.length-active.length]];
  return <section className="page">
    <header><div><span className="eyebrow">WORKSPACE / {analyticsOnly?'INSIGHTS':'OVERVIEW'}</span><h1>{analyticsOnly?'Incident analytics':'Operations overview'}</h1><p>{analyticsOnly?'Understand incident severity and resolution performance.':'Monitor service availability and incident response at a glance.'}</p></div><button className="secondary" onClick={refresh}><RefreshCw size={16}/> Refresh</button></header>
    {error&&<div className="error" role="alert">{error}<button className="secondary retry" onClick={refresh}>Retry</button></div>}
    {loading?<div className="panel loading-state" role="status"><span className="spinner"/> Loading workspace…</div>:<>
    <section className="metrics" aria-label="Incident summary">{stats.map(([Icon,label,value])=><div className="panel metric" key={label}><Icon size={20} aria-hidden="true"/><span>{label}</span><strong>{value}</strong></div>)}</section>
    <IncidentAnalytics items={items}/>
    {!analyticsOnly&&<div className="overview-grid">
      <article className="panel overview-panel"><div className="history-heading"><h2><Globe2 size={18}/> Service health</h2><a className="text-link" href="#service-monitors">Manage <ArrowRight size={14}/></a></div>
        <p>Live, unpaused monitors only</p><div className="health-total"><strong>{live.length}</strong><span>active monitors</span></div>
        <div className="health-track" role="img" aria-label={up+' up, '+degraded+' degraded, '+down+' down, '+restricted+' restricted, '+pending+' pending'}>{[[up,'healthy'],[degraded,'warning'],[down,'unhealthy'],[restricted,'restricted-health'],[pending,'unknown']].map(([count,kind])=>count>0&&<span key={kind} className={kind} style={{flex:count}}/>)}</div>
        <div className="health-legend">{[[up,'Up','healthy'],[degraded,'Degraded','warning'],[down,'Down','unhealthy'],[restricted,'Restricted','restricted-health'],[pending,'Pending','unknown']].map(([count,label,kind])=><span key={label}><i className={kind}/>{label} <b>{count}</b></span>)}</div>
        {live.length===0&&<p>No active live monitors yet. Add a website to start.</p>}
      </article>
      <article className="panel overview-panel"><div className="history-heading"><h2><Activity size={18}/> Recent incidents</h2><a className="text-link" href="#incidents">View all <ArrowRight size={14}/></a></div>
        {items.length?items.slice(0,5).map(i=><a href="#incidents" className="recent-incident" key={i._id}><div><strong>{i.title}</strong><small>{i.service} · {i.status}</small></div><span className={'tag '+i.severity}>{i.severity}</span></a>):<p>No incidents reported yet.</p>}
      </article>
    </div>}
    </>}
  </section>;
}
