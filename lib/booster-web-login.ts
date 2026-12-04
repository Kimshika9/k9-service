import {env} from 'cloudflare:workers';
const cfg=env as Cloudflare.Env&{K9_BOOSTER_WEB_CLIENT_ID?:string;K9_BOOSTER_WEB_CLIENT_SECRET?:string;TELEGRAM_WEBHOOK_SECRET?:string;OWNER_TELEGRAM_ID?:string};
const origin='https://k9digital.shop', issuer='https://oauth.telegram.org';
export const boosterLoginCallback=origin+'/api/auth/booster-web/callback';
const stateCookie='__Host-k9-boost-oidc', sessionCookie='__Host-k9-boost-browser';
const encoder=new TextEncoder(),decoder=new TextDecoder();
type Flow={state:string;verifier:string;exp:number};
type Identity={id:string;name:string;contact:string;exp:number};
type PublicKey=JsonWebKey&{kid?:string;alg?:string};
const unix=()=>Math.floor(Date.now()/1000);
const base64url=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const unbase64=(s:string)=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0));
const random=()=>base64url(crypto.getRandomValues(new Uint8Array(32)));
const object=(s:string)=>JSON.parse(decoder.decode(unbase64(s))) as Record<string,unknown>;
const plain=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):'';
export const boosterWebReady=()=>Boolean(/^\d{5,20}$/.test(cfg.K9_BOOSTER_WEB_CLIENT_ID||'')&&cfg.K9_BOOSTER_WEB_CLIENT_SECRET&&cfg.TELEGRAM_WEBHOOK_SECRET);
export const standaloneBooster=(r:Request)=>new URL(r.url).origin===origin&&!r.headers.has('x-telegram-init-data')&&
 !(r.headers.get('cookie')||'').split(';').some(c=>c.trim().startsWith('__Host-k9-telegram='))&&
 !/Telegram/i.test(r.headers.get('user-agent')||'');
const cookie=(key:string,value:string,age:number,mode:'Strict'|'Lax')=>`${key}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=${mode}`;
const cookieValue=(req:Request,name:string)=>{
 const rows=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
 return rows.length===1?rows[0].slice(name.length+1):'';
};
export const clearBoosterWeb=()=>cookie(sessionCookie,'',0,'Strict');
const clearFlow=()=>cookie(stateCookie,'',0,'Lax');
async function macKey(kind:string){
 return crypto.subtle.importKey('raw',encoder.encode('k9-booster-browser-v1:'+kind+':'+cfg.TELEGRAM_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
async function seal(kind:string,data:Flow|Identity){
 const data64=base64url(encoder.encode(JSON.stringify(data)));
 const sig=await crypto.subtle.sign('HMAC',await macKey(kind),encoder.encode(data64));
 return data64+'.'+base64url(new Uint8Array(sig));
}
async function unseal(req:Request,kind:string,name:string){
 const token=cookieValue(req,name);
 if(!boosterWebReady()||token.length>1800)return null;
 const parts=token.split('.');
 if(parts.length!==2||!parts.every(x=>/^[\w-]+$/.test(x)))return null;
 try{
  if(!await crypto.subtle.verify('HMAC',await macKey(kind),unbase64(parts[1]),encoder.encode(parts[0])))return null;
  const data=object(parts[0]);
  return typeof data.exp==='number'&&Number.isSafeInteger(data.exp)&&data.exp>unix()?data:null;
 }catch{return null;}
}
export async function boosterWebIdentity(req:Request){
 if(!standaloneBooster(req))return null;
 const session=await unseal(req,'session',sessionCookie);
 if(!session||typeof session.id!=='string'||!/^[1-9][0-9]{0,15}$/.test(session.id)||session.id===cfg.OWNER_TELEGRAM_ID)return null;
 return {key:'tg:'+session.id,name:plain(session.name,100)||'Customer',contact:plain(session.contact,100)||session.id,telegram:session.id,isOwner:false as const};
}
function redirect(path:string,cookies:string[]=[]){
 const h=new Headers({Location:path,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
 for(const c of cookies)h.append('Set-Cookie',c);
 return new Response(null,{status:303,headers:h});
}
export async function startBoosterLogin(req:Request){
 if(!boosterWebReady()||!standaloneBooster(req))return redirect(origin+'/booster?login=unavailable#boost-login');
 const state=random(),verifier=random(),exp=unix()+300, challenge=base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(verifier))));
 const url=new URL(issuer+'/auth');
 url.search=new URLSearchParams({response_type:'code',client_id:cfg.K9_BOOSTER_WEB_CLIENT_ID!,redirect_uri:boosterLoginCallback,scope:'openid profile',
  state,code_challenge:challenge,code_challenge_method:'S256'}).toString();
 return redirect(url.href,[cookie(stateCookie,await seal('state',{state,verifier,exp}),300,'Lax')]);
}
let cached:{time:number;keys:PublicKey[]}|undefined;
async function keyFor(kid:string,alg:string){
 if(!cached||Date.now()-cached.time>=300_000||!cached.keys.some(x=>x.kid===kid)){
  const r=await fetch(issuer+'/.well-known/jwks.json',{redirect:'manual',signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw Error();
  const v=await r.json<{keys:PublicKey[]}>();
  if(!Array.isArray(v.keys)||v.keys.length>50)throw Error();
  cached={time:Date.now(),keys:v.keys};
 }
 return cached.keys.find(k=>k.kid===kid&&(!k.alg||k.alg===alg)&&((alg==='RS256'&&k.kty==='RSA')||(alg==='ES256'&&k.kty==='EC'&&k.crv==='P-256')||(alg==='EdDSA'&&k.kty==='OKP'&&k.crv==='Ed25519')));
}
async function verifiedIdToken(token:string){
 if(token.length>10000)throw Error();
 const [a,b,c,...extra]=token.split('.');
 if(extra.length||![a,b,c].every(x=>typeof x==='string'&&/^[\w-]+$/.test(x)))throw Error();
 const header=object(a);
 const alg=header.alg;
 if((alg!=='RS256'&&alg!=='ES256'&&alg!=='EdDSA')||typeof header.kid!=='string'||header.kid.length>120)throw Error();
 const key=await keyFor(header.kid,alg);if(!key)throw Error();
 const importAlg=alg==='RS256'?{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}:alg==='ES256'?{name:'ECDSA',namedCurve:'P-256'}:{name:'Ed25519'};
 const verifyAlg=alg==='ES256'?{name:'ECDSA',hash:'SHA-256'}:importAlg.name;
 const verifier=await crypto.subtle.importKey('jwk',key,importAlg,false,['verify']);
 if(!await crypto.subtle.verify(verifyAlg,verifier,unbase64(c),encoder.encode(a+'.'+b)))throw Error();
 const p=object(b),time=unix();
 if(p.iss!==issuer||p.aud!==cfg.K9_BOOSTER_WEB_CLIENT_ID||typeof p.sub!=='string'||!p.sub||
 !Number.isSafeInteger(p.iat)||!Number.isSafeInteger(p.exp)||(p.iat as number)>time+60||(p.iat as number)<time-600||(p.exp as number)<=time)throw Error();
 if(typeof p.id!=='number'||!Number.isSafeInteger(p.id)||p.id<=0)throw Error();
 const username=plain(p.preferred_username,32),id=String(p.id);
 return {id,name:plain(p.name,100)||'Customer',contact:/^[A-Za-z0-9_]{3,32}$/.test(username)?'@'+username:id,exp:Math.min(time+3600,p.exp as number)};
}
export async function finishBoosterLogin(req:Request){
 const outcome=(status:string,cookies:string[]=[])=>redirect(origin+'/booster?login='+status+'#boost-login',[clearFlow(),...cookies]);
 const fail=()=>outcome('failed');
 if(!boosterWebReady()||!standaloneBooster(req))return outcome('unavailable');
 const q=new URL(req.url).searchParams,flow=await unseal(req,'state',stateCookie);
 const code=q.get('code');
 if(!code||code.length>512||!flow||q.get('state')!==flow.state||typeof flow.verifier!=='string')return outcome('retry');
 try{
  const r=await fetch(issuer+'/token',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),
   headers:{Authorization:'Basic '+btoa(cfg.K9_BOOSTER_WEB_CLIENT_ID+':'+cfg.K9_BOOSTER_WEB_CLIENT_SECRET),'Content-Type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:boosterLoginCallback,client_id:cfg.K9_BOOSTER_WEB_CLIENT_ID!,code_verifier:flow.verifier})});
  if(!r.ok)throw Error();
  const v=await r.json<{id_token?:string}>();if(typeof v.id_token!=='string')throw Error();
  const account=await verifiedIdToken(v.id_token);
  if(account.id===cfg.OWNER_TELEGRAM_ID)return outcome('owner',[clearBoosterWeb()]);
  return outcome('complete',[cookie(sessionCookie,await seal('session',account),Math.max(1,account.exp-unix()),'Strict')]);
 }catch{return fail();}
}
