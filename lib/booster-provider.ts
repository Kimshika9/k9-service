import { normalizeBoostService, type BoostService } from './booster-model.ts';

const endpoint='https://socialboostmm.com/api/v2';
export class BoostProviderError extends Error {}
type ProviderAction='services'|'balance'|'add'|'status';
type Requester=(url: string, init: RequestInit)=>Promise<Response>;
const requestFromWorker:Requester=(url,init)=>fetch(url,init);

export async function boostCall(key:string,action:ProviderAction,values:Record<string,string>={},requester:Requester=requestFromWorker):Promise<unknown>{
 try{
  const response=await requester(endpoint,{method:'POST',body:new URLSearchParams({...values,key,action}).toString(),headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},redirect:'manual',signal:AbortSignal.timeout(action==='services'?25_000:9_000)});
  if(!response.ok)throw new Error();
  return await response.json();
 }catch{throw new BoostProviderError('The provider is temporarily unavailable.');}
}
export async function loadBoostServices(key:string,requester:Requester=requestFromWorker):Promise<BoostService[]>{
 const [balance,services]=await Promise.all([boostCall(key,'balance',{},requester),boostCall(key,'services',{},requester)]);
 if(!balance||typeof balance!=='object'||!('currency' in balance)||!('balance' in balance)||balance.currency!=='MMK'||!Array.isArray(services))
  throw new BoostProviderError('The provider could not confirm MMK prices.');
 const seen=new Set<number>();
 return services.slice(0,5000).flatMap(raw=>{const s=normalizeBoostService(raw);if(!s||seen.has(s.id))return [];seen.add(s.id);return [s];});
}
