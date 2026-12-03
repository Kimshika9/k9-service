'use client';
import {useState,useEffect,useRef,useCallback,type FormEvent,type ReactNode} from 'react';
import {ArrowUpRight,Check,CheckCircle2,ChevronDown,ChevronRight,Search,X,Menu,LayoutGrid,Globe,Bot,Smartphone,Video,Package,Sparkles,Gamepad2,BookOpen,ShieldCheck,Send,RefreshCw,Loader2,LogIn,Home,User,ShoppingBag,CheckCheck,AlertCircle,LogOut} from 'lucide-react';
import {defaultServices,categories,money,type PaymentConfig,type Service,type Order} from '../lib/catalog';
import {CustomerOrderPanel} from './payment-ui';
import HorizonCatalog from './horizon-catalog';
import ShopOrder from './shop-order';
import ShopProducts from './shop-products';
import {productCopy} from '../lib/i18n/products';
import {miniEntryCopy} from '../lib/i18n/mini-entry';
import {productIdPattern} from '../lib/product-types';
import {boosterName} from '../lib/booster-model';
import {shop,siteName} from '../lib/i18n/shop';
import MiniOrder from './mini-order/mini-order';
import {getMiniHost,type MiniHost} from './mini-order/telegram';
import {telegramDraftScope} from './mini-order/draft';
import {readApiResponse} from '../lib/api-client';
import type {Api,BootstrapResponse,OrderResponse,OrdersResponse,SessionUser,Integration} from '../lib/api-types';
import {getLaunchData,loadTelegramSDK,clearLaunchData,ownerLaunchPath,getTelegramWebApp} from '../lib/telegram-launch';
type View='home'|'services'|'products'|'orders'|'owner'|'profile';
const icons:Record<string,typeof Bot>={bot:Bot,globe:Globe,app:Smartphone,video:Video,package:Package,sparkles:Sparkles,game:Gamepad2,book:BookOpen};
const shortId=(id:string)=>id.replace('K9-','').slice(0,8).toUpperCase();
const statusClass=(s:string)=>['Done','Completed','Delivered','Paid'].includes(s)?'green':['Cancelled'].includes(s)?'red':['Processing','In Progress','Accepted','Approved'].includes(s)?'cyan':['Pending Approval','Proof Submitted','Reviewing'].includes(s)?'violet':'amber';
const fmt=(v:string)=>new Date(v).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
function Mark({large=false}:{large?:boolean}){return <span className={'brand-mark '+(large?'large':'')}><img src="/brand/k9-mark.png" alt="K9"/></span>}
function Button({children,onClick,secondary=false,className='',type='button',disabled=false}:{children:ReactNode;onClick?:()=>void;secondary?:boolean;className?:string;type?:'button'|'submit';disabled?:boolean}){return <button type={type} onClick={onClick} disabled={disabled} className={`${secondary?'button-secondary':'button-primary'} ${className}`}>{children}</button>}
function Icon({name,size=23}:{name:string;size?:number}){const I=icons[name]||Sparkles;return <I size={size} strokeWidth={1.6}/>}
export default function K9App({initialView='home'}:{initialView?:'home'|'products'}){
 const [view,setView]=useState<View>(initialView),[services,setServices]=useState<Service[]>(defaultServices.filter(s=>s.active)),[user,setUser]=useState<SessionUser|null>(null),[integration,setIntegration]=useState<Integration>({configured:false,botUsername:null}),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(''),[lang,setLang]=useState<'EN'|'MM'>('MM'),[mobileMenu,setMobileMenu]=useState(false),[filter,setFilter]=useState('All services'),[search,setSearch]=useState(''),[selected,setSelected]=useState<Service|null>(null),[orderService,setOrderService]=useState<Service|null>(null),[toast,setToast]=useState(''),[orders,setOrders]=useState<Order[]>([]),[orderLoading,setOrderLoading]=useState(false),[orderError,setOrderError]=useState(''),[activeOrder,setActiveOrder]=useState<Order|null>(null),[editService,setEditService]=useState<Service|null>(null);
 const menuButton=useRef<HTMLButtonElement>(null);
 const [resumeProduct,setResumeProduct]=useState<string>();
 const [initialPackage,setInitialPackage]=useState<string>();
 const [miniHost,setMiniHost]=useState<MiniHost>();
 const [draftScope,setDraftScope]=useState<string|null>(null);
 const [paymentConfig,setPaymentConfig]=useState<PaymentConfig>({enabled:false,accountName:'',phone:'',instructions:'',hasQr:false});
 const [authReady,setAuthReady]=useState(false);const initData=useRef('');const toastTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const authHeaders=useCallback(()=>{const h:Record<string,string>={};const raw=getLaunchData();if(raw)h['x-telegram-init-data']=raw;return h;},[]);
 const words=shop[lang], productWords=productCopy[lang];
 useEffect(()=>{document.documentElement.lang=lang==='MM'?'my':'en';},[lang]);
 const t=(en:string,mm:string)=>lang==='EN'?en:mm;
 function notify(message:string){setToast(message);if(toastTimer.current)clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),5000)}
 const api:Api=useCallback(async<T extends object=Record<string,unknown>,>(path:string,options:RequestInit={})=>{const headers=new Headers(options.headers);if(!(options.body instanceof FormData)&&!headers.has('Content-Type'))headers.set('Content-Type','application/json');for(const [k,v]of Object.entries(authHeaders()))headers.set(k,v);return readApiResponse<T>(await fetch(path,{...options,headers}));},[authHeaders]);
 const bootstrap=useCallback(async(signal?:AbortSignal)=>{
  setLoading(true);setLoadError('');const launch=getLaunchData();
  try{
   const d=await api<BootstrapResponse>('/api/bootstrap',{signal});if(signal?.aborted)return;
   setServices(d.services);setUser(d.user);setDraftScope(d.user?telegramDraftScope(launch):null);setPaymentConfig(d.paymentConfig);
   if(d.user?.isOwner){window.location.replace(ownerLaunchPath());return;}
   setIntegration(d.integration);const url=new URL(window.location.href),track=url.searchParams.get('track');
   const product=url.searchParams.get('product');if(product&&productIdPattern.test(product)){setResumeProduct(product);setView('products');url.searchParams.delete('product');window.history.replaceState(null,'','/products'+url.search);}
   if(track&&d.user&&!d.user.isOwner){url.searchParams.delete('track');window.history.replaceState(null,'',url.pathname+url.search+url.hash);setView('orders');const detail=await api<OrderResponse>('/api/orders/'+encodeURIComponent(track),{signal});if(signal?.aborted)return;setActiveOrder(detail.order);}
   const requested=url.searchParams.get('order');if(requested){const pack=url.searchParams.get('package');if(pack)setInitialPackage(pack);url.searchParams.delete('package');const service=d.services.find(item=>item.id===requested&&item.active);url.searchParams.delete('order');window.history.replaceState(null,'',url.pathname+url.search+url.hash);if(service)setOrderService(service);}
  }catch(e){if(!signal?.aborted)setLoadError((e as Error).message);}finally{if(!signal?.aborted)setLoading(false)}
 },[api]);
 useEffect(()=>{
  const controller=new AbortController();initData.current=getLaunchData();const tg=getTelegramWebApp();
  tg?.ready?.();tg?.expand?.();tg?.setHeaderColor?.('#08070c');tg?.setBackgroundColor?.('#08070c');
  // Read browser-only settings after the first paint, as the Orbit page does.
  const frame=requestAnimationFrame(()=>{setMiniHost(getMiniHost());setAuthReady(true);const hash=window.location.hash.slice(1);if(['services','products','orders','profile'].includes(hash))setView(hash as View);void bootstrap(controller.signal);try{if(localStorage.getItem('k9-language')==='EN')setLang('EN');}catch{}});
  return()=>{controller.abort();cancelAnimationFrame(frame);if(toastTimer.current)clearTimeout(toastTimer.current)};
 },[bootstrap]);
 useEffect(()=>{const controller=new AbortController();loadTelegramSDK().then(()=>{if(controller.signal.aborted)return;setMiniHost(getMiniHost());const raw=getLaunchData();if(raw&&raw!==initData.current){initData.current=raw;const tg=getTelegramWebApp();tg?.ready?.();tg?.expand?.();void bootstrap(controller.signal);}});return()=>controller.abort()},[bootstrap]);
 const refreshOrders=useCallback(async(all=false,signal?:AbortSignal)=>{setOrderLoading(true);setOrderError('');try{const d=await api<OrdersResponse>('/api/orders'+(all?'?all=1':''),{signal});if(!signal?.aborted)setOrders(d.orders);}catch(e){if(!signal?.aborted)setOrderError((e as Error).message);}finally{if(!signal?.aborted)setOrderLoading(false)}},[api]);
 useEffect(()=>{if(!authReady||view!=='orders'||user?.isOwner)return;const controller=new AbortController(),frame=requestAnimationFrame(()=>{void refreshOrders(false,controller.signal)});return()=>{controller.abort();cancelAnimationFrame(frame)}},[view,user?.isOwner,authReady,refreshOrders]);
 useEffect(()=>{const open=!!(selected||editService);const old=document.body.style.overflow;if(open)document.body.style.overflow='hidden';const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setSelected(null);setOrderService(null);setActiveOrder(null);setEditService(null)}};document.addEventListener('keydown',escape);return()=>{document.body.style.overflow=old;document.removeEventListener('keydown',escape)}},[selected,orderService,editService,miniHost]);
 function go(v:View){if(v==='owner'){window.location.assign(ownerLaunchPath());return;}setView(v);setMobileMenu(false);history.replaceState(null,'',v==='home'?'/':v==='products'?'/products':'/#'+v);window.scrollTo({top:0,behavior:'instant'});}
 const available=services.filter(s=>s.active),visible=available.filter(s=>(filter==='All services'||s.category===filter)&&`${s.name} ${s.description} ${s.category}`.toLowerCase().includes(search.toLowerCase()));
 const dynamicCategories=['All services',...Array.from(new Set(available.map(s=>s.category)))];
 const openOrder=useCallback((s:Service)=>{setSelected(null);setInitialPackage(undefined);setOrderService(s);if(miniHost){
  setView('home');history.replaceState(null,'','/');window.scrollTo(0,0);
 }},[miniHost]);
 function startCustom(){const s=available.find(s=>s.id==='custom')||available[0];if(s)openOrder(s);else notify('Services are being updated. Please check back soon.')}

 const nav=[{id:'home',label:t('Home','ပင်မ'),icon:Home},{id:'services',label:t('Services','ဝန်ဆောင်မှုများ'),icon:LayoutGrid},{id:'products',label:productWords.title,icon:Package},{id:'orders',label:t('My orders','အော်ဒါများ'),icon:ShoppingBag},{id:'profile',label:t('Profile','ကိုယ်ရေး'),icon:User}];
 const processLink=view==='home'?'#process':'/#process';
 const switchLanguage=()=>{const next=lang==='EN'?'MM':'EN';setLang(next);try{localStorage.setItem('k9-language',next)}catch{}};
 return <div className={view==='home'?(miniHost?'app-shell mini-shell':'app-shell horizon-shell'):'app-shell'}>
 <a className="skip-link" href="#main-content">Skip to content</a><div className="ambient" aria-hidden="true"/>
 <header className="site-header" onKeyDown={e=>{if(e.key==='Escape'&&mobileMenu){setMobileMenu(false);menuButton.current?.focus();}}}>
   <div className="header-inner">
     <button type="button" className="brand" onClick={()=>go('home')} aria-label={siteName}><Mark/><span className="brand-divider"/><span className="brand-word">{siteName}</span></button>
     <nav className="desktop-nav" aria-label="Main navigation">
       {nav.filter(n=>n.id!=='profile').map(n=><button type="button" className="shop-touch" key={n.id} aria-current={view===n.id?'page':undefined} onClick={()=>go(n.id as View)}>{n.label}</button>)}
       <a className="shop-touch" href="/packages">{words.packages}</a>
       <a className="shop-touch" href="/booster">{boosterName}</a>
       {!miniHost&&<a className="shop-touch" href={processLink}>{words.howItWorks}</a>}
     </nav>
     <div className="header-actions">
       <button type="button" className="language-button shop-touch" onClick={switchLanguage} aria-label={words.languageSwitch}>{lang==='MM'?'English':'မြန်မာ'}<ChevronDown size={12}/></button>
       <button type="button" ref={menuButton} className="menu-button shop-touch" onClick={()=>setMobileMenu(value=>!value)}
         aria-expanded={mobileMenu} aria-controls="k9-mobile-menu" aria-label={mobileMenu?words.closeMenu:words.menu}>{mobileMenu?<X size={20}/>:<Menu size={20}/>}</button>
     </div>
   </div>
   <nav id="k9-mobile-menu" className="mobile-menu" hidden={!mobileMenu} aria-label={words.menu}>
     {nav.map(n=><button type="button" className="shop-touch" key={n.id} aria-current={view===n.id?'page':undefined} onClick={()=>go(n.id as View)}><n.icon size={18} aria-hidden="true"/>{n.label}<ChevronRight size={16} aria-hidden="true"/></button>)}
     <a className="shop-touch" href="/packages"><Package size={18} aria-hidden="true"/>{words.packages}<ArrowUpRight size={16} aria-hidden="true"/></a>
     <a className="shop-touch" href="/booster"><Sparkles size={18} aria-hidden="true"/>{boosterName}<ArrowUpRight size={16} aria-hidden="true"/></a>
     {!miniHost&&<><a className="shop-touch" href="/orbit"><Globe size={18} aria-hidden="true"/>{words.orbit}<ArrowUpRight size={16} aria-hidden="true"/></a>
       <a className="shop-touch" href={processLink} onClick={()=>setMobileMenu(false)}><BookOpen size={18} aria-hidden="true"/>{words.howItWorks}<ChevronRight size={16} aria-hidden="true"/></a></>}
   </nav>
 </header>
 <main id="main-content">
 {view==='products'&&<ShopProducts api={api} lang={lang} user={user} authReady={authReady&&!loading} selectedId={resumeProduct}
  paymentEnabled={paymentConfig.enabled} onPurchase={order=>{go('orders');setActiveOrder(order);}}/>}
 {view==='home'&&miniHost&&<MiniOrder key={(draftScope??'guest')+':'+(orderService?.id??'')} host={miniHost}
  services={available} language={lang} scope={draftScope} authenticated={Boolean(user&&!user.isOwner)}
  loading={loading} error={loadError} requested={orderService?.id} username={integration.botUsername}
  setLanguage={value=>{setLang(value);try{localStorage.setItem('k9-language',value)}catch{}}}
  onRetry={()=>bootstrap()} onProducts={()=>go('products')} onOrders={()=>{setOrderService(null);go('orders')}}
  sendOrder={async body=>{const response=await api<OrderResponse>('/api/orders',{method:'POST',body:JSON.stringify(body)});
   if(typeof response.order?.id!=='string')throw new Error('Invalid order response.');
   return response.order.id;
  }}/>}
 {view==='home'&&!miniHost&&<>
 <HorizonCatalog services={available} lang={lang}
  error={loadError} onRetry={()=>bootstrap()} onOrder={openOrder}/>
 <section className="process-section wrap" id="process"><div className="section-top"><div><div className="eyebrow"><span className="section-index">02 /</span> THE PROCESS</div><h2>{t('Big ideas. Simple beginnings.','စတင်ဖို့ လွယ်ကူပါတယ်။')}</h2></div><p className="process-intro">{t('From the first spark to the final delivery.','စိတ်ကူးရဲ့ ပထမဆုံးအဆင့်ကနေ အပြီးသတ်အထိ။')}<br/>{t('Clear steps. Real conversations.','ရှင်းလင်းတဲ့အဆင့်များ၊ တိုက်ရိုက်ဆွေးနွေးမှုများ။')}</p></div><div className="process-grid">{[{no:'01',icon:Search,title:t('Find your service','Service ရွေးမယ်'),text:t('Explore what we do, or start with a custom idea. There’s a place for both.','လိုအပ်တဲ့ဝန်ဆောင်မှုကို ရွေးပါ။ Custom idea လည်း ရပါတယ်။')},{no:'02',icon:Send,title:t('Share your vision','စိတ်ကူးပြောပြမယ်'),text:t('Send your brief, references, and timeline. We’ll review the details and discuss a quote.','လိုအပ်ချက်၊ reference နဲ့ deadline ပေးပါ။ အသေးစိတ်နဲ့စျေးနှုန်း ပြန်ဆွေးနွေးမယ်။')},{no:'03',icon:CheckCheck,title:t('Watch it take shape','ရလဒ်ကို ရယူမယ်'),text:t('Stay in the loop with order updates, from the first step to your finished project.','လုပ်ငန်းစတင်ချိန်ကနေ ပြီးဆုံးချိန်အထိ order update တွေကို ကြည့်နိုင်မယ်။')}].map(s=><div className="process-card" key={s.no}><div className="process-top"><s.icon size={24}/><span>{s.no}</span></div><h3>{s.title}</h3><p>{s.text}</p></div>)}</div></section>
 <section className="shop-faq shop-width"><h2>{words.faq}</h2><details><summary>{words.howPrice}</summary><p>{words.priceAnswer}</p></details><details><summary>{words.howPay}</summary><p>{words.payAnswer}</p></details></section><section className="closing-section wrap" id="contact"><div className="closing-card"><div className="closing-orbit"/><span className="eyebrow">THE NEXT CHAPTER STARTS WITH YOU</span><h2>{t('Have a spark?','စိတ်ကူးရှိပြီလား?')}<br/><span className="gradient-text">{t('Let’s make it something.','အတူတူ ဖန်တီးကြမယ်။')}</span></h2><Button onClick={startCustom}>{t('Tell us your idea','စိတ်ကူးပြောပြရန်')}<ArrowUpRight size={18}/></Button><span className="closing-note">ONE PORTAL. INFINITE POSSIBILITIES.</span></div></section>
 </>}
 {view==='services'&&<section className="inner-page wrap"><div className="eyebrow"><span className="section-index">THE SERVICE UNIVERSE</span><span className="live-dot"/></div><div className="page-title-row"><div><h1>{t('What are we building?','ဘာဖန်တီးကြမလဲ?')}</h1><p>{t('Find your service. Bring your vision. We’ll take it from there.','လိုအပ်တဲ့ service ကိုရွေးပြီး ကိုကို့စိတ်ကူးကို ပြောပြပါ။')}</p></div><span className="available-pill"><span className="live-dot"/>{available.length} SERVICES</span></div><div className="catalog-toolbar"><div className="category-tabs">{dynamicCategories.map(c=><button key={c} className={filter===c?'active':''} onClick={()=>setFilter(c)}>{c}</button>)}</div><label className="search-field"><Search size={17}/><input aria-label="Search services" placeholder={t('Find a service…','Service ရှာရန်…')} value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button aria-label="Clear search" onClick={()=>setSearch('')}><X size={14}/></button>}</label></div>{loadError&&<div className="notice error"><AlertCircle size={18}/>{loadError}<button onClick={()=>bootstrap()}>Retry</button></div>}<div className="service-grid catalog-grid">{visible.map((s,i)=><ServiceCard service={s} index={i} key={s.id} onOpen={()=>setSelected(s)}/>)}</div>{!visible.length&&<Empty icon={Search} title="No services found" text="Try another search or explore all services." action={<Button secondary onClick={()=>{setSearch('');setFilter('All services')}}>Clear filters</Button>}/>}</section>}
 {view==='orders'&&<section className="inner-page wrap"><div className="eyebrow">YOUR PROJECTS, IN ORBIT</div><div className="page-title-row"><div><h1>{t('My orders','ကျွန်ုပ်၏အော်ဒါများ')}</h1><p>{t('Every brief, every milestone, all in one place.','အော်ဒါတစ်ခုချင်းစီရဲ့ လုပ်ဆောင်မှုတွေကို ဒီမှာကြည့်နိုင်မယ်။')}</p></div><Button secondary onClick={()=>refreshOrders()}><RefreshCw size={16} className={orderLoading?'spin':''}/>Refresh</Button></div>{orderError?<Empty icon={LogIn} title={user?'Orders couldn’t load':'Your projects belong here'} text={orderError} action={user?<Button secondary onClick={()=>refreshOrders()}>Try again</Button>:<a className="button-primary" href="/api/auth/login" target="_top">Open in Telegram<ArrowUpRight size={16}/></a>}/>:orderLoading?<div className="loading-state"><Loader2 className="spin"/>Loading your orders…</div>:orders.length?<div className="orders-list">{orders.map(o=><OrderCard key={o.id} order={o} onOpen={async()=>{try{const d=await api<OrderResponse>('/api/orders/'+o.id);setActiveOrder(d.order)}catch(e){notify((e as Error).message)}}}/>)}</div>:<Empty icon={ShoppingBag} title={t('A blank canvas. For now.','အော်ဒါ မရှိသေးပါ။')} text={t('Your next project starts with an idea. Explore our services to get started.','Service ကိုရွေးပြီး ပထမဆုံး project စတင်လိုက်ပါ။')} action={<Button onClick={()=>go('services')}>Explore services<ArrowUpRight size={17}/></Button>}/>}</section>}
 {view==='profile'&&<section className="inner-page wrap profile-page"><div className="eyebrow">YOUR K9 SPACE</div><h1>{t('Your profile','ကိုယ်ရေးအချက်အလက်')}</h1><div className="profile-card panel"><div className="avatar"><User size={30}/></div><h2>{user?.name||'Welcome to K9'}</h2><p>{user?.contact||'Sign in to keep your projects connected.'}</p>{!user?<a className="button-primary" href="/api/auth/login" target="_top">Open in Telegram<LogIn size={16}/></a>:<><button className="profile-row" onClick={()=>go('orders')}><ShoppingBag size={18}/>My orders<ChevronRight size={18}/></button><button className="profile-row" onClick={()=>{const l=lang==='EN'?'MM':'EN';setLang(l);try{localStorage.setItem('k9-language',l)}catch{}}}><Globe size={18}/>Language<span>{lang==='EN'?'English':'မြန်မာ'}</span></button><button className="profile-row" onClick={async()=>{clearLaunchData();await fetch('/api/auth/logout',{method:'POST'});window.location.assign('/')}}><LogOut size={18}/>Sign out<ArrowUpRight size={16}/></button></>}</div></section>}
 </main>
 <footer className="site-footer wrap">
   <div className="footer-main"><button type="button" className="brand" onClick={()=>go('home')} aria-label={siteName}><Mark/><span className="brand-divider"/><span className="brand-word">{siteName}</span></button>
     <p>One identity. Many capabilities.</p>
     <div className="footer-links">
       {!miniHost&&<a className="shop-touch" href="/api/auth/login?mini=shop" target="_top"><Smartphone size={16} aria-hidden="true"/>{miniEntryCopy[lang].open}</a>}
       <button type="button" className="shop-touch" onClick={()=>go('products')}>{productWords.title}</button>
       <a className="shop-touch" href="/packages">{words.packages}<ArrowUpRight size={15} aria-hidden="true"/></a>
       <button type="button" className="shop-touch" onClick={()=>go('services')}>{words.services}</button>
       <button type="button" className="shop-touch" onClick={()=>go('orders')}>{words.orders}</button>
       <button type="button" className="shop-touch" onClick={startCustom}>{words.contact}<ArrowUpRight size={15} aria-hidden="true"/></button>
       <a className="shop-touch" href="/owner" onClick={e=>{if(!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.shiftKey){e.preventDefault();window.location.assign(ownerLaunchPath())}}}>{words.owner}<ArrowUpRight size={15} aria-hidden="true"/></a>
     </div>
   </div>
   <div className="footer-bottom"><span>© {new Date().getFullYear()} K9 Service. Crafted with intention.</span><span><span className="live-dot"/> A LITTLE BEYOND ORDINARY.</span></div>
 </footer>
 <nav className="bottom-nav" aria-label="Mobile navigation">
   {nav.map(n=><button type="button" key={n.id} className="shop-touch" aria-current={view===n.id?'page':undefined} onClick={()=>go(n.id as View)}><n.icon size={21} strokeWidth={1.7} aria-hidden="true"/><span>{n.label}</span></button>)}
 </nav>
 {selected&&<Dialog title={selected.name} onClose={()=>setSelected(null)}><div className="detail-eyebrow"><span className="service-icon"><Icon name={selected.icon} size={30}/></span><span className="small-label">{selected.category}</span></div><h2 className="dialog-title">{selected.name}</h2><p className="detail-description">{selected.description}</p><div className="service-meta-grid"><div><small>PRICING</small><strong>{selected.price}</strong></div><div><small>TIMELINE</small><strong>{selected.delivery}</strong></div></div><h3 className="detail-heading">A great brief starts with</h3><ul className="requirements-list">{selected.requirements.map(r=><li key={r}><CheckCircle2 size={16}/>{r}</li>)}</ul><div className="notice"><ShieldCheck size={17}/>The scope, final price, and timeline are agreed before work starts.</div><Button className="full-width" onClick={()=>openOrder(selected)}>Start this project<ArrowUpRight size={18}/></Button></Dialog>}
 {orderService&&!miniHost&&<ShopOrder service={orderService} initialPackage={initialPackage} user={user} lang={lang} api={api} botUsername={integration.botUsername??null} onLanguage={value=>{setLang(value);try{localStorage.setItem('k9-language',value)}catch{}}} onClose={()=>{setOrderService(null);setInitialPackage(undefined)}} onDone={()=>{setOrderService(null);setInitialPackage(undefined);go('orders')}}/>}

 {activeOrder&&<CustomerOrderPanel key={activeOrder.id} order={activeOrder} lang={lang} config={paymentConfig} api={api} authHeaders={authHeaders} onClose={()=>setActiveOrder(null)} onUpdate={o=>{setActiveOrder(o);setOrders(list=>list.map(old=>old.id===o.id?o:old))}}/>}
 {toast&&<div className="toast" role="status"><CheckCircle2 size={18}/><span>{toast}</span><button onClick={()=>setToast('')} aria-label="Dismiss notification"><X size={15}/></button></div>}
 </div>
}
function ServiceCard({service:s,index,onOpen}:{service:Service;index:number;onOpen:()=>void}){return <button className={'service-card service-'+s.icon} onClick={onOpen}><div className="service-card-top"><span className="service-icon"><Icon name={s.icon}/></span><span className="card-number">/{String(index+1).padStart(2,'0')}</span></div><span className="card-tag">{s.tag}</span><h3>{s.name}</h3><p>{s.description}</p><div className="card-bottom"><span>{s.priceMmk==null?s.price:money(s.priceMmk)}</span><span className="round-arrow"><ArrowUpRight size={19}/></span></div><div className="card-glow"/></button>}
function Status({value}:{value:string}){const cls=value==='Live'?'green':['Hidden','Not connected'].includes(value)?'muted':value==='Ready'?'cyan':statusClass(value);return <span className={'status '+cls}><i/>{value}</span>}
function Empty({icon:I,title,text,action}:{icon:typeof Bot;title:string;text:string;action?:ReactNode}){return <div className="empty-state panel"><div className="empty-icon"><I size={29} strokeWidth={1.4}/></div><h2>{title}</h2><p>{text}</p>{action}</div>}
function OrderCard({order:o,onOpen}:{order:Order;onOpen:()=>void}){return <button className="order-card panel" onClick={onOpen}><span className="order-card-icon"><Package size={24}/></span><div className="order-card-main"><span className="small-label">#{shortId(o.id)} · {fmt(o.createdAt)}</span><h3>{o.serviceName}</h3><p>{o.details}</p></div><div className="order-card-badges"><Status value={o.status}/><span className="order-payment-small">{o.paymentStatus} · {money(o.amount)}</span></div><ChevronRight size={20}/></button>}
function Dialog({children,title,onClose}:{children:ReactNode;title:string;onClose:()=>void}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{ref.current?.showModal()},[]);return <dialog ref={ref} className="modal" onCancel={onClose} onClick={e=>{if(e.target===ref.current)onClose()}} aria-label={title}><div className="modal-inner"><div className="modal-top"><span className="small-label">K9 SERVICE</span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></div>{children}</div></dialog>}
export function ServiceEditor({service,api,onClose,onSaved}:{service:Service;api:Api;onClose:()=>void;onSaved:()=>void}){const [data,setData]=useState(service),[req,setReq]=useState(service.requirements.join('\n')),[busy,setBusy]=useState(false),[err,setErr]=useState('');const f=<K extends keyof Service,>(k:K,v:Service[K])=>setData(d=>({...d,[k]:v}));async function save(e:FormEvent){e.preventDefault();setBusy(true);setErr('');try{await api('/api/owner/services',{method:'POST',body:JSON.stringify({...data,requirements:req.split('\n').map(r=>r.trim()).filter(Boolean)})});onSaved()}catch(e){setErr((e as Error).message)}finally{setBusy(false)}}return <Dialog title={service.id?'Edit service':'Add service'} onClose={onClose}><span className="eyebrow">OWNER CATALOG</span><h2 className="dialog-title">{service.id?'Fine-tune your service.':'A new capability.'}</h2><form onSubmit={save}><label className="field">Service name<input required value={data.name} maxLength={80} onChange={e=>f('name',e.target.value)} placeholder="e.g. Brand Identity Design"/></label><div className="field-row"><label className="field">Category<input required list="category-options" value={data.category} maxLength={50} onChange={e=>f('category',e.target.value)}/><datalist id="category-options">{categories.slice(1).map(c=><option key={c}>{c}</option>)}</datalist></label><label className="field">Icon<select value={data.icon} onChange={e=>f('icon',e.target.value)}>{Object.keys(icons).map(i=><option key={i}>{i}</option>)}</select></label></div><label className="field">Description<textarea rows={3} required maxLength={500} value={data.description} onChange={e=>f('description',e.target.value)}/></label><div className="field-row"><label className="field">Price label<input required maxLength={80} value={data.price} onChange={e=>f('price',e.target.value)}/></label><label className="field">Delivery label<input required maxLength={80} value={data.delivery} onChange={e=>f('delivery',e.target.value)}/></label></div><label className="field">Fixed price in MMK <em>optional</em><input type="number" min={100} step={1} value={data.priceMmk??''} onChange={e=>f('priceMmk',e.target.value===''?null:Number(e.target.value))} placeholder="Leave blank for a custom quote"/><small>Used by the server at checkout. The price label is display text only.</small></label><label className="field">Short tag<input maxLength={40} value={data.tag} onChange={e=>f('tag',e.target.value)}/></label><label className="field">What should customers provide?<textarea rows={3} value={req} onChange={e=>setReq(e.target.value)} placeholder="One requirement per line"/></label><div className="checkbox-row"><label><input type="checkbox" checked={data.active} onChange={e=>f('active',e.target.checked)}/>Available in catalog</label><label><input type="checkbox" checked={data.featured} onChange={e=>f('featured',e.target.checked)}/>Featured on home</label></div>{err&&<div className="notice error">{err}</div>}<Button className="full-width" type="submit" disabled={busy}>{busy?<Loader2 className="spin" size={17}/>:<Check size={17}/>}Save service</Button></form></Dialog>}
