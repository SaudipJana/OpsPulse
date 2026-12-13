import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, AlertTriangle, CheckCircle2, Clock, LayoutDashboard, LogOut, Plus, RefreshCw, Search, X } from 'lucide-react';
import { api } from './api.js';
import './styles.css';
import MonitorPanel from './MonitorPanel.jsx';
import IncidentAnalytics from './IncidentAnalytics.jsx';
import { readSession, saveSession, clearSession } from './session.js';

const severity = ['critical','high','medium','low'];
const statuses = ['open','investigating','resolved','closed'];
const transitions = {open:['investigating','resolved'],investigating:['open','resolved'],resolved:['closed','open'],closed:['open']};
const blank = {title:'',description:'',service:'',severity:'medium'};
const date = value => new Date(value).toLocaleString();
function Auth({onSuccess}) {
  const [register,setRegister] = useState(false), [email,setEmail] = useState(''), [password,setPassword] = useState('');
  const [error,setError] = useState(''), [busy,setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { onSuccess(await api('/auth/'+(register?'register':'login'),{method:'POST',body:{email,password}})); }
    catch(e){if(register&&e.status===409){setRegister(false);setError('This email is already registered. Sign in with your existing password.');}else setError(e.status===401?'Email or password is incorrect. Use the email and password you registered with.':e.message);} finally{setBusy(false);}
  }
  return <main className="auth"><form className="panel auth-panel" onSubmit={submit}><Brand/><h1>{register?'Create your account':'Welcome back'}</h1><p>Manage technical incidents in one workspace.</p><div className="auth-tabs" aria-label="Account access"><button type="button" disabled={busy} aria-pressed={!register} className={register?"secondary":""} onClick={()=>{setRegister(false);setError("");}}>Sign in</button><button type="button" disabled={busy} aria-pressed={register} className={register?"":"secondary"} onClick={()=>{setRegister(true);setError("");}}>Create account</button></div>{error&&<div role="alert" className="error">{error}</div>}<label>Email<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} /></label><label>Password<input type="password" autoComplete={register?"new-password":"current-password"} required minLength={register?8:undefined} value={password} onChange={e=>setPassword(e.target.value)} /></label><button disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'}</button><button type="button" className="secondary" onClick={()=>{setRegister(!register);setError('');}}>{register?'Already have an account? Sign in':'New here? Create account'}</button></form></main>;
}
function Brand(){return <div className="brand"><Activity size={25}/><span>OpsPulse</span></div>}
function Dashboard({session,onLogout}) {
  const [analytics,setAnalytics]=useState(null);
  const [items,setItems]=useState([]), [loading,setLoading]=useState(true), [error,setError]=useState('');
  const [query,setQuery]=useState(''), [filter,setFilter]=useState('all'), [form,setForm]=useState(null);
  const [selected,setSelected]=useState(null), [next,setNext]=useState(''), [resolution,setResolution]=useState(''), [busy,setBusy]=useState(false);
  async function request(path,options){try{return await api(path,{...options,token:session.token});}catch(e){if(e.status===401)onLogout();throw e;}}
  async function refreshData(){const [incidents,summary]=await Promise.all([request('/incidents'),request('/incidents/analytics')]);setItems(incidents);setAnalytics(summary);}
  async function load(){setLoading(true);setError('');try{await refreshData();}catch(e){setError(e.message);}finally{setLoading(false);}}
  useEffect(()=>{load(); const timer=setInterval(async()=>{try{await refreshData();}catch(e){setError(e.message);}},10000);return()=>clearInterval(timer);},[]);
  async function create(e){e.preventDefault();setBusy(true);setError('');try{await request('/incidents',{method:'POST',body:form});setForm(null);await load();}catch(e){setError(e.message);}finally{setBusy(false);}}
  async function update(e){e.preventDefault();setBusy(true);setError('');try{await request('/incidents/'+selected+'/status',{method:'PATCH',body:{status:next,...(next==='resolved'?{resolution}:{})}});setNext('');setResolution('');await load();}catch(e){setError(e.message);}finally{setBusy(false);}}
  const active=items.filter(i=>['open','investigating'].includes(i.status));
  const current=items.find(i=>i._id===selected);
  const filtered=items.filter(i=>(filter==='all'||i.status===filter)&&[i.title,i.service,i.severity].some(v=>v.toLowerCase().includes(query.toLowerCase())));
  return <div className="shell"><aside><Brand/><nav className="side-nav"><a className="nav" href="#overview"><LayoutDashboard size={18}/> Overview</a><a className="nav" href="#service-monitors"><Activity size={18}/> Service monitors</a></nav><div className="side-bottom"><small>{session.email}</small><button className="secondary" onClick={onLogout}><LogOut size={16}/> Sign out</button></div></aside><main className="workspace"><header id="overview"><div><span className="eyebrow">OPERATIONS / INCIDENTS</span><h1>Incident overview</h1><p>Track service issues, response deadlines and resolutions.</p></div><button onClick={()=>{setForm({...blank});setSelected(null);}}><Plus size={18}/> Report incident</button></header>{error&&<div role="alert" className="error">{error}</div>}<section className="metrics">{[[Activity,'Active incidents',active.length],[AlertTriangle,'Critical incidents',active.filter(i=>i.severity==='critical').length],[Clock,'SLA breaches',items.filter(i=>i.breached).length],[CheckCircle2,'Resolved / closed',items.length-active.length]].map(([Icon,label,value])=><div className="panel metric" key={label}><Icon size={19}/><span>{label}</span><strong>{value}</strong></div>)}</section><IncidentAnalytics data={analytics}/><section className="panel table-panel"><div className="toolbar"><h2>Incidents <small>{filtered.length}</small></h2><div className="filters"><label className="search"><Search size={16}/><input aria-label="Search incidents" placeholder="Search incidents" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Filter status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option>{statuses.map(s=><option key={s}>{s}</option>)}</select><button className="secondary" aria-label="Refresh" onClick={load}><RefreshCw size={16}/></button></div></div>{loading?<p className="empty">Loading incidents…</p>:filtered.length===0?<p className="empty">No incidents found. Report an incident to get started.</p>:<div className="table-scroll"><table><thead><tr><th>Incident</th><th>Severity</th><th>Status</th><th>SLA deadline</th></tr></thead><tbody>{filtered.map(i=><tr key={i._id}><td><button className="link" onClick={()=>{setSelected(i._id);setForm(null);setNext('');setResolution('');}}>{i.title}</button><small>{i.service}{i.monitorId?' · Automated':' · Manual'}</small></td><td><span className={'tag '+i.severity}>{i.severity}</span></td><td><span className="tag">{i.status}</span></td><td>{date(i.dueAt)}{i.breached&&<small className="red">Breached</small>}</td></tr>)}</tbody></table></div>}</section>{form&&<section className="panel editor"><div className="toolbar"><h2>Report an incident</h2><button className="secondary" aria-label="Close form" onClick={()=>setForm(null)}><X size={18}/></button></div><form onSubmit={create}>{['title','service','description'].map(k=><label key={k}>{k}{k==='description'?<textarea required maxLength={2000} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/>:<input required maxLength={k==='title'?120:100} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/>}</label>)}<label>Severity<select value={form.severity} onChange={e=>setForm({...form,severity:e.target.value})}>{severity.map(s=><option key={s}>{s}</option>)}</select></label><button disabled={busy}>Create incident</button></form></section>}{current&&<section className="panel editor"><div className="toolbar"><h2>{current.title}</h2><button className="secondary" aria-label="Close details" onClick={()=>setSelected(null)}><X size={18}/></button></div><p className="description">{current.description}</p><p>Service: {current.service} · Status: {current.status}</p>{current.resolution&&<p>Resolution: {current.resolution}</p>}<form onSubmit={update}><label>Change status<select required value={next} onChange={e=>setNext(e.target.value)}><option value="">Choose status</option>{transitions[current.status].map(s=><option key={s}>{s}</option>)}</select></label>{next==='resolved'&&<label>Resolution notes<textarea required maxLength={2000} value={resolution} onChange={e=>setResolution(e.target.value)}/></label>}<button disabled={busy||!next}>Update status</button></form><h3>Activity timeline</h3><ul className="timeline">{current.activity.map((a,i)=><li key={i}>{a.message}<small>{date(a.at)}</small></li>)}</ul></section>}<MonitorPanel session={session} onLogout={onLogout} onIncidentChange={load}/></main></div>;
}
function App(){
  const [session,setSession]=useState(()=>readSession());
  function signIn(value){saveSession(value);setSession(value);}
  function signOut(){clearSession();setSession(null);}
  useEffect(()=>{
    if(!session)return;
    api('/auth/me',{token:session.token}).catch(e=>{if(e.status===401)signOut();});
  },[session?.token]);
  return session?<Dashboard session={session} onLogout={signOut}/>:<Auth onSuccess={signIn}/>;
}
createRoot(document.getElementById('root')).render(<App/>);
