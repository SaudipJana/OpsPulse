import { useCallback, useEffect, useRef, useState } from 'react';

// One read at a time. Manual/mutation refresh supersedes an older polling read.
export function usePolling(fetchData, initialData, {interval=10000}={}) {
  const [data,setData]=useState(initialData);
  const [loading,setLoading]=useState(true);
  const [refreshing,setRefreshing]=useState(false);
  const [error,setError]=useState('');
  const current=useRef(null);
  const mounted=useRef(false);
  const latest=useRef(fetchData);
  latest.current=fetchData;
  const refresh=useCallback(async ({force=false}={})=>{
    if(!mounted.current)return;
    if(current.current&&!force)return;
    current.current?.abort();
    const controller=new AbortController();
    current.current=controller;
    setRefreshing(true);
    try{
      const value=await latest.current(controller.signal);
      if(mounted.current&&!controller.signal.aborted){setData(value);setError('');}
    }catch(e){
      if(mounted.current&&!controller.signal.aborted)setError(e.message||'Unable to load data. Please retry.');
    }finally{
      if(mounted.current&&current.current===controller){
        current.current=null;setLoading(false);setRefreshing(false);
      }
    }
  },[]);
  useEffect(()=>{
    mounted.current=true;
    void refresh();
    const timer=setInterval(()=>{if(!document.hidden)void refresh();},interval);
    return ()=>{mounted.current=false;clearInterval(timer);current.current?.abort();current.current=null;};
  },[refresh,interval]);
  return {data,loading,refreshing,error,refresh};
}
