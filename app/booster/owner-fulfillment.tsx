'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,CheckCircle2} from 'lucide-react';
import type {Api} from '../../lib/api-types';
import type {Order} from '../../lib/catalog';
import {boosterOwnerCopy as w} from '../../lib/i18n/booster';
import {ActionButton,Notice} from '../workspace-ui';
type Fulfillment={state:'submitting'|'submitted'|'check_manually';providerOrder?:string};

export default function OwnerBoostFulfillment({o,api}:{o:Order;api:Api}){
 const [data,setData]=useState<Fulfillment|null>(null),[read,setRead]=useState(false);
 const [approved,setApproved]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('');
 const url='/api/owner/booster?id='+encodeURIComponent(o.id);
 useEffect(()=>{
  const controller=new AbortController();
  api<{fulfillment:Fulfillment|null}>(url,{signal:controller.signal})
   .then(r=>{if(!controller.signal.aborted){setData(r.fulfillment);setRead(true);}})
   .catch(()=>{if(!controller.signal.aborted)setError(w.error);});
  return ()=>controller.abort();
 },[api,url]);
 async function submit(){
  if(!approved||busy||data||!read)return;
  setBusy(true);setError('');
  try{
   const r=await api<{fulfillment:Fulfillment}>('/api/owner/booster',{method:'POST',
    body:JSON.stringify({id:o.id,version:o.version,confirmProviderCharge:true})});setData(r.fulfillment);
  }catch(e){
   setError(e instanceof Error?e.message:w.error);
   try{const r=await api<{fulfillment:Fulfillment|null}>(url);setData(r.fulfillment);}catch{setRead(false);}
  }finally{setBusy(false);setApproved(false);}
 }
 async function refresh(){
  setBusy(true);setError('');
  try{
   const row=await api<{fulfillment:Fulfillment|null}>(url);
   setData(row.fulfillment);setRead(true);
   if(row.fulfillment?.providerOrder){
    const d=await api<{status:string}>(url+'&status=provider');setStatus(d.status);
   }
  }catch{setError(w.error);}finally{setBusy(false);}
 }
 return <section className="owner-action-box" aria-label={w.title}>
  <h3>{w.title}</h3>
  {data?.state==='submitted'&&<Notice><CheckCircle2 size={18}/>{w.submitted} · #{data.providerOrder}{status?' · '+status:''}</Notice>}
  {data?.state==='check_manually'&&<Notice error>{w.checkManually}</Notice>}
  {data?.state==='submitting'&&<Notice>{w.submitting}</Notice>}
  {read&&!data&&<><p>{w.ready}</p>{o.paymentStatus==='Paid'&&['Approved','Processing'].includes(o.status)&&<>
   <label className="verification-checkbox"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>{w.check}</label>
   <ActionButton disabled={!approved||busy} onClick={()=>void submit()}>{w.send}<ArrowUpRight size={16}/></ActionButton>
  </>}</>}
  {(data||error)&&<ActionButton secondary disabled={busy} onClick={()=>void refresh()}>{w.status}</ActionButton>}
  {error&&<Notice error>{error}</Notice>}
 </section>;
}
