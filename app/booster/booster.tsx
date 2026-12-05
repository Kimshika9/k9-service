'use client';
import Link from 'next/link';
import Ton618Hero from './ton618-hero';
import {BoosterAccount} from './booster-account';
import {useRouter} from 'next/navigation';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,ArrowRight,ArrowUpRight,Check,Orbit,Search,ShieldCheck,Zap} from 'lucide-react';
import {readApiResponse} from '../../lib/api-client';
import {boosterName,boostTarget,platforms,type BoostPlatform,type PublicBoostService} from '../../lib/booster-model';
import {boosterCopy} from '../../lib/i18n/booster';
import {getLaunchData,loadTelegramSDK} from '../../lib/telegram-launch';

type Lang='MM'|'EN';
const amount=(value:number)=>new Intl.NumberFormat('en-US').format(value);
const headers=():Record<string,string>=>{
 const init=getLaunchData();
 return init?{'Content-Type':'application/json','x-telegram-init-data':init}:{'Content-Type':'application/json'};
};
export default function Booster(){
 const router=useRouter();
 const [lang,setLang]=useState<Lang>('MM'),[platform,setPlatform]=useState<BoostPlatform>('TikTok');
 const [all,setAll]=useState<PublicBoostService[]>([]),[query,setQuery]=useState(''),[limit,setLimit]=useState(6);
 const [catalog,setCatalog]=useState<'loading'|'ready'|'error'>('loading'),[checkout,setCheckout]=useState(false);
 const [instant,setInstant]=useState(false),[receipt,setReceipt]=useState<{id:string;dispatch:'submitted'|'confirming'|'check_manually'}|null>(null);
 const [account,setAccount]=useState(false),[walletCheckout,setWalletCheckout]=useState(false),[balance,setBalance]=useState<number|null>(null);
 const [signedIn,setSignedIn]=useState(false),[selected,setSelected]=useState<PublicBoostService|null>(null);
 const [quantity,setQuantity]=useState(''),[link,setLink]=useState(''),[quote,setQuote]=useState<number|null>(null);
 const [review,setReview]=useState(false),[busy,setBusy]=useState<'quote'|'order'|null>(null),[error,setError]=useState('');
 const [req,setReq]=useState(''),[refresh,setRefresh]=useState(0);
 const stage=useRef<HTMLElement>(null);
 const seeStage=useCallback(()=>requestAnimationFrame(()=>{stage.current?.scrollIntoView({block:'nearest',behavior:'instant'});stage.current?.focus({preventScroll:true});}),[]);
 const w=boosterCopy[lang];
 useEffect(()=>{
  const f=requestAnimationFrame(()=>{try{if(localStorage.getItem('k9-language')==='EN')setLang('EN');}catch{}});
  return ()=>cancelAnimationFrame(f);
 },[]);
 useEffect(()=>{
  const controller=new AbortController();
  void (async()=>{
   try{
    const d=await readApiResponse<{services:PublicBoostService[];checkoutEnabled:boolean;accountEnabled?:boolean;instantBuy?:boolean}>(await fetch('/api/booster',{signal:controller.signal}));
    if(controller.signal.aborted)return;
    setAll(d.services);setCheckout(d.checkoutEnabled);setWalletCheckout(d.accountEnabled===true);setInstant(d.instantBuy===true);setCatalog('ready');
    setPlatform(p=>d.services.some(x=>x.platform===p)?p:d.services[0]?.platform||p);
   }catch{if(!controller.signal.aborted)setCatalog('error');}
  })();
  return ()=>controller.abort();
 },[refresh]);
 useEffect(()=>{
  const controller=new AbortController();
  void (async()=>{
   try{
    const flag=await readApiResponse<{enabled:boolean}>(await fetch('/api/booster/account?availability=1',{signal:controller.signal}));
    if(!controller.signal.aborted)setAccount(flag.enabled===true&&!getLaunchData());
   }catch{/* Gate stays off if the account endpoint is unreachable. */}
  })();
  const check=async()=>{
   try{
    const d=await readApiResponse<{user:{isOwner:boolean}|null}>(await fetch('/api/bootstrap',{signal:controller.signal,headers:headers()}));
    if(!controller.signal.aborted){setSignedIn(Boolean(d.user&&!d.user.isOwner));if(getLaunchData()){setAccount(false);setWalletCheckout(false);setCheckout(false);}}
   }catch{}
  };
  void check(); void loadTelegramSDK().then(()=>{if(!controller.signal.aborted&&getLaunchData())void check();});
  return ()=>controller.abort();
 },[]);
 const changeLang=()=>{
  const next=lang==='MM'?'EN':'MM';setLang(next);
  try{localStorage.setItem('k9-language',next);}catch{}
 };
 const items=all.filter(s=>s.platform===platform&&`${s.name} ${s.category}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 function choose(s:PublicBoostService){
  setReceipt(null);setSelected(s);setQuantity(String(s.min));setLink('');setQuote(null);setReview(false);setError('');setReq(crypto.randomUUID());seeStage();
 }
 async function getQuote(e:FormEvent){
  e.preventDefault();if(!selected||busy)return;
  const n=Number(quantity);
  if(!Number.isSafeInteger(n)||n<selected.min||n>selected.max){setError(w.qtyError);return;}
  setBusy('quote');setError('');setQuote(null);
  try{
   const d=await readApiResponse<{total:number}>(await fetch('/api/booster/quote',{method:'POST',headers:headers(),body:JSON.stringify({serviceId:selected.id,quantity:n})}));
   if(!Number.isSafeInteger(d.total)||d.total<100)throw new Error();
   setQuote(d.total);
  }catch{setError(w.quoteFail);}finally{setBusy(null);}
 }
 async function createOrder(){
  if(!selected||busy||!signedIn||!checkout||quote==null||(walletCheckout&&(balance===null||balance<quote)))return;
  const target=boostTarget(link,selected.platform);
  if(!target){setError(w.verifyLink);return;}
  setError('');setBusy('order');
  try{
   const d=await readApiResponse<{order:{id:string;dispatch?:'submitted'|'confirming'|'check_manually'}}>(await fetch('/api/booster/checkout',{method:'POST',headers:headers(),body:
    JSON.stringify({serviceId:selected.id,quantity:Number(quantity),total:quote,link:target,requestId:req,paymentMode:walletCheckout?'balance':'receipt'})}));
   if(!/^K9-[a-f0-9-]{36}$/.test(d.order?.id))throw new Error();
   if(d.order.dispatch){
    setReceipt({id:d.order.id,dispatch:d.order.dispatch});setSelected(null);setReview(false);setQuote(null);setBalance(null);seeStage();
   }else router.push('/?track='+encodeURIComponent(d.order.id)+'#orders');
  }catch{setError(instant?w.instantFail:w.checkoutFail);}finally{setBusy(null);}
 }
 function resetQuote(){
  setQuote(null);setReview(false);setError('');
 }
 const locale=lang==='MM'?'my':'en';
 return <main className="boost-page shop-width" lang={locale}>
  <header className="boost-top">
   <Link href="/" className="shop-secondary"><ArrowLeft aria-hidden="true" size={18}/>{w.back}</Link>
   <div><Link href="/#orders" className="shop-secondary">{w.orders}<ArrowUpRight size={16} aria-hidden="true"/></Link>
   <button type="button" className="shop-secondary" onClick={changeLang}>{lang==='MM'?'English':'မြန်မာ'}</button></div>
  </header>
  <section className="boost-hero" aria-labelledby="boost-title">
   <div className="boost-atmosphere" aria-hidden="true"/><Ton618Hero/>
   <div className="boost-hero-copy"><p className="boost-tag"><Orbit size={20} aria-hidden="true"/>{w.tag}</p><h1 id="boost-title">{boosterName}</h1><p>{w.intro}</p>
    <a className="shop-primary boost-main-action" href="#boost-catalog">{w.browse}<ArrowRight size={19} aria-hidden="true"/></a>
   </div>
  </section>
  <p className="boost-notice"><ShieldCheck size={21} aria-hidden="true"/><span>{w.notice}</span></p>
  {(account||walletCheckout)&&<BoosterAccount lang={lang} signedIn={signedIn} checkout={checkout} onBalance={setBalance} refreshKey={receipt?.id}/>}
  <section id="boost-catalog" className="boost-catalog" aria-labelledby="boost-platform-title">
   <h2 id="boost-platform-title">{w.step1}</h2>
   <div className="boost-tabs" aria-label={w.platform}>
    {platforms.map(p=><button type="button" className="shop-secondary" aria-pressed={platform===p} key={p} disabled={Boolean(busy)}
      onClick={()=>{setPlatform(p);setLimit(6);setSelected(null);resetQuote();}}>{p}</button>)}
   </div>
   {catalog==='loading'&&<p role="status" className="boost-state">{w.loading}</p>}
   {catalog==='error'&&<div className="boost-state" role="status"><p>{w.unavailable}</p><button type="button" className="shop-secondary" onClick={()=>{setCatalog('loading');setRefresh(v=>v+1);}}>{w.retry}</button></div>}
   {catalog==='ready'&&<>
    <label className="boost-label boost-search">{w.search}<span><Search size={18} aria-hidden="true"/><input type="search" value={query} onChange={e=>{setQuery(e.target.value);setLimit(6);}} placeholder={w.searchHint}/></span></label>
    {items.length===0?<p className="boost-state">{w.empty}</p>:<div className="boost-grid">
      {items.slice(0,limit).map(s=><article key={s.id} className="boost-card">
       <span className="boost-chip"><Zap size={15} aria-hidden="true"/>{s.platform}</span>
       <h3>{s.name}</h3><p>{w.range}: {amount(s.min)} – {amount(s.max)}</p>
       <button type="button" className="shop-secondary" disabled={Boolean(busy)} aria-label={w.select+' '+s.name} onClick={()=>choose(s)}>{w.select}<ArrowRight size={17} aria-hidden="true"/></button>
      </article>)}
    </div>}
    {items.length>limit&&<button type="button" className="shop-secondary" onClick={()=>setLimit(n=>n+6)}>{w.more}</button>}
   </>}
  </section>
  {receipt&&<section className="boost-detail" ref={stage} tabIndex={-1} aria-labelledby="boost-receipt-title">
   <h2 id="boost-receipt-title">{w.savedOrder}</h2>
   <p role="status">{receipt.dispatch==='submitted'?w.sentOrder:receipt.dispatch==='confirming'?w.confirmingOrder:w.checkOrder}</p>
   <Link className="shop-primary" href={'/?track='+encodeURIComponent(receipt.id)+'#orders'}>{w.trackOrder}<ArrowRight size={18} aria-hidden="true"/></Link>
  </section>}
  {selected&&<section className="boost-detail" ref={stage} tabIndex={-1} aria-labelledby="boost-detail-title">
   <h2 id="boost-detail-title">{review?w.review:w.step2}</h2><h3>{selected.name}</h3>
   {!review?<form onSubmit={getQuote} className="boost-form">
    <label className="boost-label">{w.quantity}<input type="number" inputMode="numeric" value={quantity} min={selected.min} max={selected.max} step={1} required disabled={Boolean(busy)}
     onChange={e=>{setQuantity(e.target.value);resetQuote();setReq(crypto.randomUUID());}}/></label>
    {checkout&&<label className="boost-label">{w.link}<input type="url" value={link} placeholder="https://" maxLength={500} disabled={Boolean(busy)}
     onChange={e=>{setLink(e.target.value);setReq(crypto.randomUUID());setError('');}}/><small>{w.linkHint}</small></label>}
    {quote===null?<button className="shop-primary" type="submit" disabled={Boolean(busy)}>{busy==='quote'?w.quoting:w.price}<ArrowRight size={18} aria-hidden="true"/></button>:
    <div className="boost-total" aria-live="polite"><span>{w.priceLabel}</span><strong>{amount(quote)} {w.currency}</strong>
     {checkout?(signedIn?<button type="button" className="shop-primary" onClick={()=>{if(!boostTarget(link,selected.platform)){setError(w.verifyLink);return;}setError('');setReview(true);seeStage();}}>{w.review}<ArrowRight size={18} aria-hidden="true"/></button>:
     <><a className="shop-primary" href={walletCheckout?"/api/auth/booster-web":"/api/auth/login?mini=booster"}>{w.signIn}<ArrowUpRight size={17} aria-hidden="true"/></a><small>{w.signInNote}</small></>):<small>{w.preview}</small>}
    </div>}
   </form>:<>
    <dl className="boost-review"><div><dt>{w.platform}</dt><dd>{selected.platform}</dd></div><div><dt>{w.number}</dt><dd>{amount(Number(quantity))}</dd></div>
     <div><dt>{w.link}</dt><dd>{link}</dd></div><div><dt>{w.priceLabel}</dt><dd>{amount(quote??0)} {w.currency}</dd></div></dl>
    <p>{!walletCheckout?w.payNote:instant?w.instantNote:lang==='MM'?'အတည်ပြုလိုက်ရင် Booster လက်ကျန်ထဲက ဖြတ်ပါမယ်။':'Confirming will use your K9 Booster balance.'}</p>
    {walletCheckout&&balance!==null&&quote!==null&&balance<quote&&<p><a className="shop-secondary" href="#boost-account">{lang==='MM'?'လက်ကျန်မလောက်ပါ။ ငွေဖြည့်ရန်':'Insufficient balance. Add funds'}</a></p>}
    <div className="boost-review-actions"><button type="button" className="shop-secondary" disabled={Boolean(busy)} onClick={()=>{setReview(false);setError('');seeStage();}}>{w.cancel}</button>
     <button type="button" className="shop-primary" disabled={Boolean(busy)||(walletCheckout&&(balance===null||balance<(quote??0)))} onClick={()=>void createOrder()}>{busy==='order'?w.sending:walletCheckout?(instant?w.instantBuy:lang==='MM'?'လက်ကျန်ဖြင့် ဝယ်ရန်':'Pay with Booster balance'):w.next}<Check size={18} aria-hidden="true"/></button></div>
   </>}
   {error&&<p role="alert" className="boost-error">{error}</p>}
  </section>}
 </main>;
}
