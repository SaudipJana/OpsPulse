import React,{useMemo,useRef,useState} from 'react';
import {Activity,Plus,RefreshCw,Search} from 'lucide-react';
import {useRequest} from './hooks/useRequest.js';
import {usePolling} from './hooks/usePolling.js';
import {Dialog,Skeleton,useToast} from './components/Feedback.jsx';
import IncidentBlackBox from './components/IncidentBlackBox.jsx';

const severity=['critical','high','medium','low'];
const statuses=['open','investigating','resolved','closed'];
const transitions={open:['investigating','resolved'],investigating:['open','resolved'],resolved:['closed','open'],closed:['open']};
const blank={title:'',description:'',service:'',severity:'medium'};
const date=value=>new Date(value).toLocaleString();

export default function IncidentsPage({session,onLogout}){
  const request=useRequest(session,onLogout),notify=useToast();
  const {data:items,loading,refreshing,error:loadError,refresh}=usePolling(signal=>request('/incidents',{signal}),[]);
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[form,setForm]=useState(null);
  const [showEvidence,setShowEvidence]=useState(false);
  const [selected,setSelected]=useState(null),[next,setNext]=useState(''),[resolution,setResolution]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const lock=useRef(false);
  const current=items.find(i=>i._id===selected);
  const filtered=useMemo(()=>items.filter(i=>(filter==='all'||i.status===filter)&&[i.title,i.service,i.severity].some(v=>v.toLowerCase().includes(query.trim().toLowerCase()))),[items,filter,query]);
  function openCreate(){setForm({...blank});setSelected(null);setError('');}
  function openDetails(id){setShowEvidence(false);setSelected(id);setForm(null);setNext('');setResolution('');setError('');}
  async function perform(operation,message,after){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try{await operation();after();notify(message);await refresh({force:true});}
    catch(e){setError(e.message);notify(e.message,'error');}
    finally{lock.current=false;setBusy(false);}
  }
  function create(e){
    e.preventDefault();
    perform(()=>request('/incidents',{method:'POST',body:form}),'Incident created.',()=>setForm(null));
  }
  function update(e){
    e.preventDefault();
    if(!current||!transitions[current.status].includes(next))return;
    perform(()=>request('/incidents/'+selected+'/status',{method:'PATCH',body:{status:next,...(next==='resolved'?{resolution}:{})}}),'Incident status updated.',()=>{setNext('');setResolution('');});
  }
  return <section className="page">
    <header><div><span className="eyebrow">OPERATIONS / INCIDENTS</span><h1>Incidents</h1><p>Report, investigate and resolve service incidents.</p></div><button disabled={busy} onClick={openCreate}><Plus size={18}/> Report incident</button></header>
    {loadError&&<div role="alert" className="error">{loadError}<button className="secondary retry" onClick={()=>refresh({force:true})}>Retry loading</button></div>}
    <section className="panel table-panel" aria-labelledby="incidents-heading">
      <div className="toolbar"><h2 id="incidents-heading">Incidents <small className="count-pill">{filtered.length}</small></h2>
        <div className="filters">
          <label className="search"><Search size={16} aria-hidden="true"/><input aria-label="Search incidents" placeholder="Search incidents" value={query} onChange={e=>setQuery(e.target.value)}/></label>
          <select aria-label="Filter incident status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option>{statuses.map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select>
          <button className="secondary" aria-label="Refresh incidents" disabled={refreshing} onClick={()=>refresh({force:true})}><RefreshCw size={16} className={refreshing?'spin':''}/> Refresh</button>
        </div>
      </div>
      {loading?<Skeleton count={2}/>:filtered.length===0?<div className="empty empty-state"><Activity size={30}/><h3>{loadError?'Unable to load incidents':items.length===0?'No incidents yet':'No incidents match your search'}</h3><p>{loadError?'Check your connection and retry.':items.length===0?'Report an incident to start tracking service issues.':'Try another search or status filter.'}</p>{loadError?<button onClick={()=>refresh({force:true})}>Retry</button>:items.length===0?<button onClick={openCreate}>Report incident</button>:<button className="secondary" onClick={()=>{setQuery('');setFilter('all');}}>Clear filters</button>}</div>:
      <div className="table-scroll" tabIndex="0" role="region" aria-label="Incident list; scroll horizontally for all columns"><table><thead><tr><th scope="col">Incident</th><th scope="col">Severity</th><th scope="col">Status</th><th scope="col">SLA deadline</th></tr></thead><tbody>
        {filtered.map(i=><tr key={i._id}><td><button className="link" onClick={()=>openDetails(i._id)}>{i.title}</button><small>{i.service}{i.monitorId?' · Automated':' · Manual'}</small></td><td><span className={'tag '+i.severity}>{i.severity}</span></td><td><span className={'tag incident-'+i.status}>{i.status}</span></td><td>{date(i.dueAt)}{i.breached&&<small className="red">Breached</small>}{i.escalatedAt&&<small className="red">Escalated {date(i.escalatedAt)}</small>}</td></tr>)}
      </tbody></table></div>}
    </section>
    {form&&<Dialog title="Report an incident" busy={busy} onClose={()=>setForm(null)}>
      <form className="dialog-form" onSubmit={create} aria-busy={busy}>
        {error&&<div className="error" role="alert">{error}</div>}
        <label>Title<input autoFocus required minLength={3} maxLength={120} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
        <label>Service<input required maxLength={100} value={form.service} onChange={e=>setForm({...form,service:e.target.value})}/></label>
        <label>Description<textarea required minLength={3} maxLength={2000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
        <label>Severity<select value={form.severity} onChange={e=>setForm({...form,severity:e.target.value})}>{severity.map(s=><option key={s}>{s}</option>)}</select></label>
        <div className="dialog-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>setForm(null)}>Cancel</button><button disabled={busy}>{busy?'Creating…':'Create incident'}</button></div>
      </form>
    </Dialog>}
    {current&&<Dialog title={current.title} busy={busy} wide onClose={()=>setSelected(null)}>
      <div className="incident-detail"><div className="filters"><span className={'tag '+current.severity}>{current.severity}</span><span className={'tag incident-'+current.status}>{current.status}</span></div>
        <p className="description">{current.description}</p><small>Service: {current.service} · SLA: {date(current.dueAt)}</small>
        {current.escalatedAt&&<p className="red">Escalated at {date(current.escalatedAt)}</p>}{current.resolution&&<p>Resolution: {current.resolution}</p>}
        <form className="dialog-form" onSubmit={update} aria-busy={busy}>{error&&<div role="alert" className="error">{error}</div>}
          <label>Change status<select required value={transitions[current.status].includes(next)?next:''} onChange={e=>setNext(e.target.value)}><option value="">Choose status</option>{transitions[current.status].map(s=><option key={s}>{s}</option>)}</select></label>
          {next==='resolved'&&transitions[current.status].includes(next)&&<label>Resolution notes<textarea required minLength={3} maxLength={2000} value={resolution} onChange={e=>setResolution(e.target.value)}/></label>}
          <button disabled={busy||!transitions[current.status].includes(next)}>{busy?'Updating…':'Update status'}</button>
        </form>
        {current.monitorId&&<><button type="button" className="secondary evidence-toggle" aria-expanded={showEvidence} onClick={()=>setShowEvidence(v=>!v)}><Activity size={17}/> {showEvidence?'Hide':'Open'} Incident Black Box</button>{showEvidence&&<IncidentBlackBox key={current._id} incident={current} session={session} onLogout={onLogout}/>}</>}
        <h3>Activity timeline</h3><ul className="timeline">{current.activity.map((a,i)=><li key={i}>{a.message}<small>{date(a.at)}</small></li>)}</ul>
      </div>
    </Dialog>}
  </section>;
}
