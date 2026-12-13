import React,{useMemo,useRef,useState} from 'react';
import {Activity,Plus,RefreshCw,Globe2,AlertTriangle} from 'lucide-react';
import {useRequest} from './hooks/useRequest.js';
import {usePolling} from './hooks/usePolling.js';
import {Dialog,ConfirmDialog,Skeleton,useToast} from './components/Feedback.jsx';
import MonitorCard from './components/MonitorCard.jsx';

export default function MonitorPanel({session,onLogout}){
  const request=useRequest(session,onLogout),notify=useToast();
  const {data:monitors,loading,refreshing,error:loadError,refresh}=usePolling(signal=>request('/monitors',{signal}),[]);
  const [view,setView]=useState('live'),[form,setForm]=useState(null),[confirm,setConfirm]=useState(null);
  const [error,setError]=useState(''),[busy,setBusy]=useState(null);
  const lock=useRef(false);
  const real=useMemo(()=>monitors.filter(m=>m.target!=='demo'),[monitors]);
  const demo=useMemo(()=>monitors.filter(m=>m.target==='demo'),[monitors]);
  const visible=view==='live'?real:demo;
  const total=real.reduce((n,m)=>n+m.history.filter(s=>!s.inconclusive).length,0);
  const successes=real.reduce((n,m)=>n+m.history.filter(s=>s.ok&&!s.inconclusive).length,0);
  function openCreate(){setError('');setForm({name:'',target:'',mode:view==='demo'?'demo':'real',original:null});}
  function openEdit(m){setError('');setForm({name:m.name,target:m.target==='demo'?'':m.target,mode:m.target==='demo'?'demo':'real',original:m});}
  async function action(id,operation,message,after){
    if(lock.current)return;
    lock.current=true;setBusy(id);setError('');
    try{
      const value=await operation();after?.();
      notify(typeof message==='function'?message(value):message);
      await refresh({force:true});
    }catch(e){setError(e.message);notify(e.message,'error');}
    finally{lock.current=false;setBusy(null);}
  }
  function save(e){
    e.preventDefault();
    const raw=form.target.trim();
    let target=form.mode==='demo'?'demo':/^[a-z][a-z0-9+.-]*:/i.test(raw)?raw:'https://'+raw;
    if(form.mode!=='demo'){
      try{target=new URL(target).href;}catch{setError('Enter a valid public HTTPS URL.');return;}
    }
    const original=form.original;
    const perform=()=>action(original?original._id:'new',()=>request('/monitors'+(original?'/'+original._id:''),{method:original?'PATCH':'POST',body:{name:form.name.trim(),target}}),original?'Monitor updated.':'Monitor created.',()=>{setView(form.mode==='demo'?'demo':'live');setForm(null);setConfirm(null);});
    if(original&&target!==original.target){
      setConfirm({title:'Change endpoint?',description:'This resets check history. Active linked incidents must be resolved before changing the target.',label:'Save endpoint',perform});
    }else perform();
  }
  function remove(m){
    setError('');
    setConfirm({title:'Remove '+m.name+'?',description:'This deletes the monitor and its check history. Associated incidents are retained.',label:'Remove monitor',danger:true,perform:()=>action(m._id,()=>request('/monitors/'+m._id,{method:'DELETE'}),'Monitor removed.',()=>setConfirm(null))});
  }
  return <section className="monitor-section" id="service-monitors">
    <header className="monitor-title"><div><span className="eyebrow">OBSERVABILITY / SERVICE HEALTH</span><h1>Service monitors</h1><p>Health checks run about every minute. Data refreshes automatically.</p></div><div className="filters"><button className="secondary" disabled={refreshing} onClick={()=>refresh({force:true})}><RefreshCw size={16} className={refreshing?'spin':''}/> Refresh</button><button disabled={busy!==null} onClick={openCreate}><Plus size={18}/> Add monitor</button></div></header>
    {loadError&&<div className="error" role="alert">{loadError}<button className="secondary retry" onClick={()=>refresh({force:true})}>Retry loading</button></div>}
    {!form&&!confirm&&error&&<div className="error" role="alert">{error}</div>}
    {loading?<Skeleton count={3}/>:<div className="monitor-summary">
      {[[Globe2,'Live services configured',real.length],[Activity,'Live confirmed success rate',total?Math.round(successes/total*100)+'%':'—'],[AlertTriangle,'Live confirmed down',real.filter(m=>!m.paused&&m.status==='down').length]].map(([Icon,label,value])=><div className="panel metric" key={label}><Icon size={20}/><span>{label}</span><strong>{value}</strong></div>)}
    </div>}
    <div className="monitor-tabs" role="group" aria-label="Monitor type">
      <button className={view==='live'?'tab active':'tab'} aria-pressed={view==='live'} onClick={()=>{setView('live');setError('');}}>Live monitors <span>{real.length}</span></button>
      <button className={view==='demo'?'tab active':'tab'} aria-pressed={view==='demo'} onClick={()=>{setView('demo');setError('');}}>Demo monitors <span>{demo.length}</span></button>
    </div>
    {loading?<Skeleton count={2}/>:visible.length===0?<div className="panel empty-state empty"><Activity size={32}/><h3>{loadError?'Unable to load monitors':view==='demo'?'No demo monitors yet':'No live monitors yet'}</h3><p>{loadError?'Check your connection and retry.':view==='demo'?'Create a demo monitor to simulate an outage safely.':'Add a public HTTPS endpoint to start checking availability.'}</p><button onClick={loadError?()=>refresh({force:true}):openCreate}>{loadError?'Retry':'Add monitor'}</button></div>:<div className="monitor-grid">
      {visible.map(m=><MonitorCard key={m._id} monitor={m} busy={busy===m._id} disabled={busy!==null}
        onCheck={()=>action(m._id,()=>request('/monitors/'+m._id+'/check',{method:'POST'}),updated=>updated.lastCheckedAt===m.lastCheckedAt?'Recent check retained. Checks are at least five seconds apart.':'Health check completed.')}
        onEdit={()=>openEdit(m)} onPause={()=>action(m._id,()=>request('/monitors/'+m._id,{method:'PATCH',body:{paused:!m.paused}}),m.paused?'Monitoring resumed.':'Monitoring paused.')}
        onRemove={()=>remove(m)} onSimulate={()=>action(m._id,()=>request('/monitors/'+m._id+'/demo',{method:'PATCH',body:{healthy:!m.demoHealthy}}),'Next simulated result updated.')}/>)}
    </div>}
    {form&&<Dialog title={form.original?'Edit service monitor':'New service monitor'} onClose={()=>{setForm(null);setError('');}} busy={busy!==null}>
      <form className="dialog-form" onSubmit={save} aria-busy={busy!==null}>
        {error&&<div className="error" role="alert">{error}</div>}
        <label>Service name<input autoFocus required minLength={2} maxLength={100} placeholder="e.g. Checkout API" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
        <label>Monitoring mode<select value={form.mode} onChange={e=>setForm({...form,mode:e.target.value})}><option value="real">Live HTTPS website / API</option><option value="demo">Demo simulation</option></select></label>
        {form.mode==='real'?<><label>Website / API URL<input inputMode="url" autoComplete="url" spellCheck={false} required maxLength={500} placeholder="https://example.com/health" value={form.target} onChange={e=>setForm({...form,target:e.target.value})} aria-describedby="target-help"/></label><small id="target-help">Public HTTPS only. Do not include credentials or secret tokens. Monitor only endpoints you are authorized to check.</small></>:<p className="demo-notice">Demo checks are simulated; no website is contacted.</p>}
        <div className="dialog-actions"><button type="button" className="secondary" disabled={busy!==null} onClick={()=>{setForm(null);setError('');}}>Cancel</button><button disabled={busy!==null||!form.name.trim()||(form.mode==='real'&&!form.target.trim())}>{busy!==null?<><span className="spinner"/> Saving…</>:form.original?'Save changes':'Create monitor'}</button></div>
      </form>
    </Dialog>}
    {confirm&&<ConfirmDialog title={confirm.title} description={confirm.description} confirmLabel={confirm.label} danger={confirm.danger} busy={busy!==null} onConfirm={confirm.perform} onClose={()=>{setConfirm(null);setError('');}} error={error}/>}
  </section>;
}
