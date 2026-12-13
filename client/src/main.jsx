import React, { useEffect, useState, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity } from 'lucide-react';
import { api } from './api.js';
import './styles.css';
import Workspace from './Workspace.jsx';
import { readSession, saveSession, clearSession } from './session.js';

function Auth({onSuccess}) {
  const [register,setRegister] = useState(false), [email,setEmail] = useState(''), [password,setPassword] = useState('');
  const [error,setError] = useState(''), [busy,setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { onSuccess(await api('/auth/'+(register?'register':'login'),{method:'POST',body:{email,password}})); }
    catch(e){if(register&&e.status===409){setRegister(false);setError('This email is already registered. Sign in with your existing password.');}else setError(e.status===401?'Email or password is incorrect. Use the email and password you registered with.':e.message);} finally{setBusy(false);}
  }
  return <main className="auth"><div className="auth-intro"><span className="brand-mark"><Activity size={26}/></span><span className="eyebrow">OPSPULSE / OPERATIONS WORKSPACE</span><h1>Stay ahead of service interruptions.</h1><p>Track service health, manage incidents and resolve issues in one workspace.</p><div className="auth-visual" aria-hidden="true"><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/></div></div><form className="panel auth-panel" onSubmit={submit} aria-busy={busy}><Brand/><h1>{register?'Create your account':'Welcome back'}</h1><p>Manage technical incidents in one workspace.</p><div className="auth-tabs" role="group" aria-label="Account access"><button type="button" disabled={busy} aria-pressed={!register} className={register?"secondary":""} onClick={()=>{setRegister(false);setError("");}}>Sign in</button><button type="button" disabled={busy} aria-pressed={register} className={register?"":"secondary"} onClick={()=>{setRegister(true);setError("");}}>Create account</button></div>{error&&<div role="alert" className="error">{error}</div>}<label>Email<input type="email" autoComplete="username" required maxLength={254} aria-invalid={Boolean(error)} value={email} onChange={e=>setEmail(e.target.value)} /></label><label>Password<input type="password" autoComplete={register?"new-password":"current-password"} required minLength={register?8:undefined} maxLength={72} value={password} onChange={e=>setPassword(e.target.value)} /></label><button disabled={busy}>{busy?<><span className="spinner" aria-hidden="true"/>Please wait…</>:register?'Create account':'Sign in'}</button><button type="button" className="secondary" disabled={busy} onClick={()=>{setRegister(!register);setError('');}}>{register?'Already have an account? Sign in':'New here? Create account'}</button></form></main>;
}
function Brand(){return <div className="brand"><span className="brand-mark"><Activity size={23}/></span><span>OpsPulse</span></div>}
function App(){
  const [session,setSession]=useState(()=>readSession());
  const signIn=useCallback(value=>{saveSession(value);setSession(value);},[]);
  const signOut=useCallback(()=>{clearSession();setSession(null);},[]);
  useEffect(()=>{
    if(!session)return;
    const controller=new AbortController();
    api('/auth/me',{token:session.token,signal:controller.signal}).catch(e=>{if(e.status===401&&!controller.signal.aborted)signOut();});
    return ()=>controller.abort();
  },[session?.token,signOut]);
  return session?<Workspace session={session} onLogout={signOut}/>:<Auth onSuccess={signIn}/>;
}
createRoot(document.getElementById('root')).render(<App/>);
