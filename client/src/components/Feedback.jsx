import React,{createContext,useCallback,useContext,useEffect,useId,useRef,useState} from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

const ToastContext=createContext(()=>{});
export function useToast(){return useContext(ToastContext);}
export function ToastProvider({children}){
  const [toast,setToast]=useState(null);
  const count=useRef(0);
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(null),5000);return()=>clearTimeout(timer);},[toast]);
  const notify=useCallback((message,kind='success')=>setToast({message,kind,id:++count.current}),[]);
  return <ToastContext.Provider value={notify}>
    {children}<div className="toast-region" role="status" aria-live="polite">{toast&&<div className={'toast '+toast.kind}>
      {toast.kind==='error'?<AlertCircle size={20}/>:<CheckCircle2 size={20}/>}
      <span>{toast.message}</span><button className="icon-button" aria-label="Dismiss notification" onClick={()=>setToast(null)}><X size={16}/></button>
    </div>}</div>
  </ToastContext.Provider>;
}
export function Dialog({title,children,onClose,busy=false,wide=false}){
  const ref=useRef(null);
  const titleId=useId();
  useEffect(()=>{
    const dialog=ref.current;
    const previous=document.activeElement;
    dialog.showModal();
    return ()=>{dialog.close();if(previous?.isConnected)previous.focus();};
  },[]);
  return <dialog ref={ref} className={'dialog '+(wide?'dialog-wide':'')} aria-labelledby={titleId}
    onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
    <div className="dialog-heading"><h2 id={titleId}>{title}</h2><button type="button" className="icon-button" disabled={busy} onClick={onClose} aria-label="Close dialog"><X size={20}/></button></div>
    <div className="dialog-body">{children}</div>
  </dialog>;
}
export function ConfirmDialog({title,description,confirmLabel='Confirm',onConfirm,onClose,danger=false,busy=false,error=''}){
  return <Dialog title={title} onClose={onClose} busy={busy}>{error&&<div role="alert" className="error">{error}</div>}<p>{description}</p><div className="dialog-actions">
    <button type="button" autoFocus className="secondary" disabled={busy} onClick={onClose}>Cancel</button>
    <button type="button" className={danger?'danger-button':''} disabled={busy} onClick={onConfirm}>{confirmLabel}</button>
  </div></Dialog>;
}
export function Skeleton({count=3}){
  return <div className="skeleton-grid" role="status" aria-label="Loading content">{Array.from({length:count},(_,i)=><div className="panel skeleton-card" key={i} aria-hidden="true"><span/><span/><span/><span/></div>)}<span className="sr-only">Loading content…</span></div>;
}
export class PageBoundary extends React.Component{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<div className="panel empty-state"><AlertCircle size={28}/><h2>This page could not load</h2><p>Your saved data is unaffected. Try reopening the page.</p><button onClick={()=>this.setState({failed:false})}>Try again</button></div>:this.props.children;}
}
