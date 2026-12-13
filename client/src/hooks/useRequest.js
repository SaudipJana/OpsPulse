import { api } from '../api.js';
export function useRequest(session,onLogout){
  return async (path,options={})=>{
    try{return await api(path,{...options,token:session.token});}
    catch(error){if(error.status===401&&!options.signal?.aborted)onLogout();throw error;}
  };
}
