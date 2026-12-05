'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {readApiResponse} from '../../lib/api-client';

const copy={
 MM:{title:'Booster လက်ကျန်',signIn:'Telegram ဖြင့် ဝင်ရန်',needLogin:'လက်ကျန်ကြည့်ရန် Telegram နဲ့ ဝင်ပါ။',
  pending:'မပြီးသေးသော ငွေသွင်းမှုများ',amount:'ငွေသွင်းမည့်ပမာဏ (ကျပ်)',deposit:'KBZPay ဖြင့် ငွေသွင်းရန်',
  notice:'အမှန်တကယ် ငွေဝင်ပြီးမှ owner က အတည်ပြုပေးပါမယ်။ Booster မှာပဲ သုံးနိုင်ပါတယ်။',
  closed:'Package ဝယ်တာ မဖွင့်သေးပါ။ အခုဖြည့်ထားတဲ့ လက်ကျန်ကို checkout ဖွင့်ပြီးမှ သုံးနိုင်ပါမယ်။',unavailable:'ငွေသွင်းမှုအသစ် ခေတ္တရပ်ထားပါတယ်။ ရှိပြီးသား ငွေသွင်းမှုကို အောက်မှာ ဆက်ကြည့်နိုင်ပါတယ်။',load:'လက်ကျန် စစ်နေပါတယ်…',retry:'ပြန်စစ်ရန်',
  error:'လုပ်ဆောင်ချက် မအောင်မြင်ပါ။ ထပ်မံငွေလွှဲမလုပ်ခင် အော်ဒါကို ပြန်စစ်ပါ။',continue:'ဆက်လုပ်ရန်'},
 EN:{title:'Booster balance',signIn:'Sign in with Telegram',needLogin:'Sign in with Telegram to see your balance.',
  pending:'Pending top-ups',amount:'Top-up amount (MMK)',deposit:'Top up with KBZPay',
  notice:'Your balance updates after K9 verifies the deposit. This credit is for Booster only.',
  closed:'Package checkout is closed. Credit cannot be spent until checkout opens.',unavailable:'New top-ups are temporarily unavailable. You can still continue any existing top-up listed below.',load:'Checking your balance…',retry:'Refresh balance',
  error:'That didn’t work. Check your orders before making another transfer.',continue:'Continue'},
};
export type BoosterAccountData={balance:number;topUpEnabled:boolean;pending:{id:string;status:string;amount:number}[]};
const headers=()=>({'Content-Type':'application/json'});
const track=(id:string)=>'/?track='+encodeURIComponent(id)+'#orders';
const format=(x:number)=>x.toLocaleString('en-US');

export function BoosterAccount({lang,signedIn,checkout,onBalance,refreshKey}:{lang:'MM'|'EN';signedIn:boolean;checkout:boolean;onBalance:(balance:number|null)=>void;refreshKey?:string}){
 const t=copy[lang],[data,setData]=useState<BoosterAccountData|null>(null),[amount,setAmount]=useState(''),[error,setError]=useState(false),[busy,setBusy]=useState(false),[seq,check]=useState(0);
 const pendingId=useRef<{amount:number;id:string}|null>(null);
 useEffect(()=>{
  if(!signedIn){onBalance(null);return;}
  const c=new AbortController();
  async function refresh(){
   try{
    const reply=await readApiResponse<BoosterAccountData>(await fetch('/api/booster/account',{headers:headers(),signal:c.signal}));
    if(!c.signal.aborted){setData(reply);onBalance(reply.balance);setError(false);}
   }catch{if(!c.signal.aborted){setError(true);setData(null);onBalance(null);}}
  }
  void refresh(); addEventListener('focus',refresh);
  return ()=>{c.abort();removeEventListener('focus',refresh);};
 },[signedIn,onBalance,seq,refreshKey]);
 async function start(e:FormEvent){
  e.preventDefault();
  const value=Number(amount);
  if(!signedIn||busy||!data?.topUpEnabled||!Number.isSafeInteger(value)||value<100||value>100000)return;
  if(pendingId.current?.amount!==value)pendingId.current={amount:value,id:crypto.randomUUID()};
  setBusy(true);setError(false);
  try{
   const r=await readApiResponse<{order:{id:string}}>(await fetch('/api/booster/account',{method:'POST',headers:headers(),body:JSON.stringify({amount:value,requestId:pendingId.current.id})}));
   if(!/^K9-[a-f0-9-]{36}$/.test(r.order.id))throw Error();
   location.assign(track(r.order.id));
  }catch{setError(true);}finally{setBusy(false);}
 }
 return <section className="boost-detail" id="boost-account" aria-labelledby="boost-account-title">
  <h2 id="boost-account-title">{t.title}</h2>
  {!signedIn?<><p>{t.needLogin}</p><a className="shop-primary" href="/api/auth/booster-web">{t.signIn}</a></>:<>
   {data?<p aria-live="polite"><strong>{format(data.balance)} Ks</strong></p>:!error&&<p role="status">{t.load}</p>}
   {data&&<p>{t.notice}</p>}
   {data&&!checkout&&<p role="note">{t.closed}</p>}
   {data?.topUpEnabled?<form className="boost-form" onSubmit={start}>
    <label className="boost-label">{t.amount}<input type="number" inputMode="numeric" min={100} max={100000} step={1} required value={amount} onChange={e=>setAmount(e.target.value)} disabled={busy}/></label>
    <button className="shop-primary" type="submit" disabled={busy}>{t.deposit}</button>
   </form>:data&&<p>{t.unavailable}</p>}
   {data?.pending.length? <><h3>{t.pending}</h3><ul>{data.pending.map(p=><li key={p.id}>
    <a className="shop-secondary" href={track(p.id)}>{t.continue} · {format(p.amount)} Ks · {p.id.slice(3,11).toUpperCase()}</a>
   </li>)}</ul></>:null}
   {error&&<p role="alert" className="boost-error">{t.error}</p>}
   <button className="shop-secondary" type="button" disabled={busy} onClick={()=>check(x=>x+1)}>{t.retry}</button>
  </>}
 </section>;
}
