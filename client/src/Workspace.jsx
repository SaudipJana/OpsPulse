import React, { useEffect, useState } from 'react';
import { Activity, LayoutDashboard, LogOut, ListChecks, BarChart3, Globe2 } from 'lucide-react';
import OverviewPage from './OverviewPage.jsx';
import IncidentsPage from './IncidentsPage.jsx';
import MonitorPanel from './MonitorPanel.jsx';
import {PageBoundary,ToastProvider} from './components/Feedback.jsx';

const pages=[['overview','Overview',LayoutDashboard],['incidents','Incidents',ListChecks],['service-monitors','Service monitors',Globe2],['analytics','Analytics',BarChart3]];
const getPage=()=>{const value=window.location.hash.slice(1);return pages.some(p=>p[0]===value)?value:'overview';};
export default function Workspace({session,onLogout}){
  const [page,setPage]=useState(getPage);
  useEffect(()=>{const change=()=>{setPage(getPage());window.scrollTo(0,0);};window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
  return <ToastProvider><div className="shell"><aside><div className="brand"><span className="brand-mark"><Activity size={23}/></span><span>OpsPulse<small>OPERATIONS WORKSPACE</small></span></div>
    <nav className="side-nav" aria-label="Main navigation"><span className="nav-caption">WORKSPACE</span>{pages.map(([id,label,Icon])=><a key={id} href={'#'+id} className={'nav '+(page===id?'active':'')} aria-current={page===id?'page':undefined}><Icon size={18} aria-hidden="true"/>{label}</a>)}</nav>
    <div className="side-bottom"><div className="account-label"><span className="avatar">{session.email.slice(0,1).toUpperCase()}</span><div><small>Signed in as</small><strong>{session.email}</strong></div></div><button className="secondary" onClick={onLogout}><LogOut size={16}/> Sign out</button></div></aside>
    <main className="workspace"><div className="workspace-top"><span>Workspace / <strong>{pages.find(p=>p[0]===page)[1]}</strong></span><span className="workspace-live"><i/> Monitoring workspace</span></div>
    <div className="page-transition" key={page}><PageBoundary>{page==='overview'?<OverviewPage key={page} session={session} onLogout={onLogout}/>:page==='analytics'?<OverviewPage key={page} session={session} onLogout={onLogout} analyticsOnly/>:page==='incidents'?<IncidentsPage session={session} onLogout={onLogout}/>:<MonitorPanel session={session} onLogout={onLogout}/>}</PageBoundary></div>
    </main></div></ToastProvider>;
}
