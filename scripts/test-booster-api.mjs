import assert from 'node:assert/strict';
import {createHash,createHmac,generateKeyPairSync,randomUUID,sign} from 'node:crypto';
import {createRequire} from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';

const require=createRequire(import.meta.url);
const {Miniflare}=require(require.resolve('miniflare',{paths:[path.dirname(require.resolve('wrangler/package.json'))]}));
const root=path.resolve('dist/server');
const paths=(await fs.readdir(root,{recursive:true})).filter(p=>/\.(?:m?js)$/.test(p))
 .sort((a,b)=>a==='index.js'?-1:b==='index.js'?1:a.localeCompare(b));
const accountMode=process.argv.includes('--account');
const paused=process.argv.includes('--paused');
const instant=process.argv.includes('--instant');
const origin=accountMode?'https://k9digital.shop':'https://k9.test';
const oidcId='123450',oidcSecret='entirely-synthetic-oidc-secret',webCookies={};
const oidc=generateKeyPairSync('rsa',{modulusLength:2048});
const logins=new Map();
const base64=(object)=>Buffer.from(JSON.stringify(object)).toString('base64url');
const token='12345:mock-telegram-test';
const key='mock-booster-secret';
const ids={owner:90001,customer:90002,other:90003};
const pkg={service:319,type:'Default',name:'Telegram Public Channel Members',category:'Telegram Members',min:10,max:100000,rate:'6700.00'};
const outbound=[];
let loseProviderResponse=false;
const mf=new Miniflare({modulesRoot:root,modules:paths.map(p=>({type:'ESModule',path:path.join(root,p)})),
 compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:{DB:'booster-tests'},
 bindings:{BOT_TOKEN:token,BOT_USERNAME:'synthetic_k9_bot',OWNER_TELEGRAM_ID:String(ids.owner),K9_PUBLIC_ORIGIN:origin,SITE_URL:origin,
  TELEGRAM_WEBHOOK_SECRET:'fake-telegram-secret',KBZPAY_ENABLED:'1',KBZPAY_ACCOUNT_NAME:'Fake QA',KBZPAY_PHONE:'09000000000',
  K9_BOOSTER_API_KEY:key,K9_BOOSTER_CHECKOUT_ENABLED:'1',K9_BOOSTER_INSTANT_BUY:instant?'1':'0',K9_BOOSTER_FULFILL_ENABLED:'1',K9_BOOSTER_ACCOUNT_ENABLED:accountMode?'1':'0',K9_BOOSTER_WEB_CLIENT_ID:oidcId,K9_BOOSTER_WEB_CLIENT_SECRET:oidcSecret,...(paused?{}:{K9_BOOSTER_NEW_TOPUPS_PAUSED:'0'})},
 outboundService:async request=>{
  const url=new URL(request.url);
  if(url.hostname==='oauth.telegram.org'){
   if(url.pathname==='/.well-known/jwks.json')return Response.json({keys:[{...oidc.publicKey.export({format:'jwk'}),kid:'test-rsa',alg:'RS256'}]});
   assert.equal(url.pathname,'/token');
   assert.equal(request.headers.get('authorization'),'Basic '+Buffer.from(oidcId+':'+oidcSecret).toString('base64'));
   const body=new URLSearchParams(await request.text()),record=logins.get(body.get('code'));
   if(!record)return Response.json({error:'invalid_grant'},{status:400});
   logins.delete(body.get('code'));
   assert.equal(record.challenge,createHash('sha256').update(body.get('code_verifier')).digest('base64url'));
   const now=Math.floor(Date.now()/1000);
   const msg=base64({alg:'RS256',kid:'test-rsa'})+'.'+base64({iss:'https://oauth.telegram.org',aud:oidcId,sub:'qa:'+record.id,id:record.id,name:'QA',iat:now,exp:now+600});
   return Response.json({id_token:msg+'.'+sign('sha256',Buffer.from(msg),oidc.privateKey).toString('base64url')});
  }
  if(url.hostname==='api.telegram.org')return Response.json({ok:true,result:{message_id:1}});
  assert.equal(url.href,'https://socialboostmm.com/api/v2');
  const params=new URLSearchParams(await request.text());
  assert.equal(params.get('key'),key);
  const action=params.get('action');
  outbound.push(action);
  if(action==='balance')return Response.json({currency:'MMK',balance:'20000'});
  if(action==='services')return Response.json([pkg]);
  if(action==='status')return Response.json({status:'Completed'});
  if(action==='add'){
   assert.equal(params.get('service'),'319');
   assert.equal(params.get('quantity'),'10');
   assert.equal(params.get('link'),'https://t.me/synthetic_test_link');
   return loseProviderResponse?new Response('ambiguous', {status:504}):Response.json({order:3434});
  }
  throw new Error('Unexpected provider action');
 }});
function signed(id){
 const p=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:'booster-'+id,user:JSON.stringify({id,first_name:'Test',username:'qa_'+id})});
 const data=[...p].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');
 const secret=createHmac('sha256','WebAppData').update(token).digest();
 p.set('hash',createHmac('sha256',secret).update(data).digest('hex'));
 return p.toString();
}
async function call(role,route,method='GET',data){
 const headers=new Headers();if(role&&webCookies[role])headers.set('cookie',webCookies[role]);else if(role)headers.set('x-telegram-init-data',signed(ids[role]));
 let body;
 if(data instanceof FormData){const serialized=new Request(origin+route,{method,body:data});headers.set('Content-Type',serialized.headers.get('Content-Type'));body=await serialized.arrayBuffer();}
 else if(data){headers.set('Content-Type','application/json');body=JSON.stringify(data);}
 const r=await mf.dispatchFetch(origin+route,{method,headers,body,redirect:'manual'});
 return {status:r.status,data:await r.json()};
}
try{
 const db=await mf.getD1Database('DB');
 for(const file of (await fs.readdir('drizzle')).filter(p=>p.endsWith('.sql')).sort()){
  for(const sql of (await fs.readFile('drizzle/'+file,'utf8')).split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run();
 }
 const page=await mf.dispatchFetch(origin+'/booster');assert.equal(page.status,200);assert.match(await page.text(),/K9 Booster/);
 const login=await mf.dispatchFetch(origin+'/api/auth/login?mini=booster',{redirect:'manual'});
 assert.equal(login.headers.get('location'),'https://t.me/synthetic_k9_bot?start=booster');
 const catalog=await call(null,'/api/booster');
 assert.equal(catalog.status,200,JSON.stringify(catalog));assert.equal(catalog.data.services[0].id,319);assert.equal(catalog.data.instantBuy,instant&&accountMode);
 assert.doesNotMatch(JSON.stringify(catalog),/rateUnits|mock-booster-secret|20000/);
 const quote=await call(null,'/api/booster/quote','POST',{serviceId:319,quantity:10});
 assert.deepEqual(quote.data,{total:167,quantity:10,currency:'MMK'});
 const details={serviceId:319,quantity:10,total:167,link:'https://t.me/synthetic_test_link'};
 const body={...details,requestId:randomUUID()};
 if(accountMode){
  assert.deepEqual((await call(null,'/api/booster/account?availability=1')).data,{enabled:true,newTopUpsPaused:paused});
  assert.equal((await call(null,'/api/booster/account')).status,401);
  assert.equal((await call('owner','/api/booster/account')).status,401);
  assert.equal((await call('customer','/api/booster/account')).status,401);
  assert.deepEqual((await call('customer','/api/booster/account?availability=1')).data,{enabled:false,newTopUpsPaused:paused});
  for(const role of ['customer','other']){
   const open=await mf.dispatchFetch(origin+'/api/auth/booster-web',{redirect:'manual'});
   const url=new URL(open.headers.get('location')),cookie=open.headers.getSetCookie()[0].split(';')[0];
   assert.equal(url.origin,'https://oauth.telegram.org');
   const code=randomUUID();logins.set(code,{id:ids[role],challenge:url.searchParams.get('code_challenge')});
   const close=(state)=>mf.dispatchFetch(origin+'/api/auth/booster-web/callback?code='+code+'&state='+state,{redirect:'manual',headers:{cookie}});
   if(role==='customer')assert.match((await close('wrong-state')).headers.get('location'),/login=failed/);
   const back=await close(url.searchParams.get('state'));
   assert.equal(back.headers.get('location'),origin+'/booster');
   const returned=back.headers.getSetCookie().find(x=>x.startsWith('__Host-k9-boost-browser='));
   assert.ok(returned&&/HttpOnly/.test(returned)&&/SameSite=Strict/.test(returned));
   webCookies[role]=returned.split(';')[0];
  }
  const mine=()=>call('customer','/api/booster/account');
  assert.equal((await mine()).data.balance,0);
  const intent={amount:250,requestId:randomUUID()};
  assert.equal((await mine()).data.topUpEnabled,!paused);
  const started=await call('customer','/api/booster/account','POST',intent);
  let id;
  if(paused){
   assert.equal(started.status,503,JSON.stringify(started));
   assert.match(started.data.error,/temporarily paused/);
   assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM orders WHERE service_id='k9-booster-topup'").first()).n,0);
   // Seed an existing order under the exact verified account key.
   id='K9-'+intent.requestId;
   const customerKey='tg:'+ids.customer;
   const now=new Date().toISOString();
   await db.prepare("INSERT INTO orders (id,customer_key,customer,contact,service_id,service_name,details,source,status,history,payment_status,amount,currency,created_at,updated_at) VALUES (?,?, 'QA','QA','k9-booster-topup','K9 Top-up','Existing top-up fixture','K9 Booster Account','Pending Payment','[]','Unpaid',250,'MMK',?,?)").bind(id,customerKey,now,now).run();
   assert.equal((await mine()).data.pending[0]?.id,id);
  }else{
   assert.equal(started.status,201,JSON.stringify(started));
   id=started.data.order.id;
  }
  assert.equal((await call('customer','/api/booster/account','POST',intent)).data.order.id,id);
  assert.equal((await call('other','/api/orders/'+id)).status,404);
  assert.equal((await call('owner','/api/owner/orders','POST',{id,version:0,action:'quote',amount:300})).status,400);
  const form=new FormData();
  form.set('payerName','QA Person');form.set('transactionId','WALLET-QA-123');form.set('amount','250');form.set('version','0');
  form.set('receipt',new File([new Uint8Array([137,80,78,71,13,10,26,10,3])],'test.png',{type:'image/png'}));
  const proof=await call('customer','/api/orders/'+id+'/payment-proof','POST',form);
  assert.equal(proof.status,201,JSON.stringify(proof));
  assert.equal((await mine()).data.balance,0);
  const verify={paymentId:proof.data.order.payments[0].id,version:proof.data.order.version,action:'verify',checkedInKbzPay:true,amount:250};
  assert.equal((await call('owner','/api/owner/payments','POST',{...verify,amount:300})).status,400);
  const ok=await call('owner','/api/owner/payments','POST',verify);
  assert.equal(ok.status,200,JSON.stringify(ok));assert.equal(ok.data.order.status,'Done');
  assert.equal((await mine()).data.balance,250);
  assert.equal((await call('other','/api/booster/account')).data.balance,0);
  assert.equal((await call('customer','/api/booster/checkout','POST',body)).status,409);
  if(instant){
   assert.equal((await call(null,'/api/booster/checkout','POST',{...body,paymentMode:'balance'})).status,401);
   assert.equal((await call('other','/api/booster/checkout','POST',{...body,paymentMode:'balance'})).status,409);
   assert.equal((await call('customer','/api/booster/checkout','POST',{...body,paymentMode:'balance',total:166})).status,409);
   assert.equal((await call('customer','/api/booster/checkout','POST',{...body,paymentMode:'balance',link:'https://example.org'})).status,400);
   assert.ok(!outbound.includes('add'));
   const orderBody={...body,paymentMode:'balance'};
   if(paused)loseProviderResponse=true;
   const calls=await Promise.all([call('customer','/api/booster/checkout','POST',orderBody),call('customer','/api/booster/checkout','POST',orderBody)]);
   assert.deepEqual(calls.map(x=>x.status),[201,201],JSON.stringify(calls));
   assert.equal((await call('customer','/api/booster/checkout','POST',{...orderBody,requestId:randomUUID()})).status,409);
   const paid='K9-'+body.requestId;
   assert.equal(calls[0].data.order.id,paid);assert.equal(calls[1].data.order.id,paid);
   assert.equal((await call('other','/api/booster/checkout','POST',orderBody)).status,409);
   const replay=await call('customer','/api/booster/checkout','POST',orderBody);
   assert.deepEqual(replay.data.order,{id:paid,dispatch:paused?'check_manually':'submitted'});
   assert.equal((await mine()).data.balance,83);
   assert.equal(outbound.filter(x=>x==='add').length,1);
   const order=(await call('customer','/api/orders/'+paid)).data.order;
   assert.equal(order.status,paused?'Approved':'Processing');
   assert.equal(order.paymentStatus,'Paid');
   assert.doesNotMatch(JSON.stringify(replay.data),/3434|mock-booster-secret|markup/);
   const manual=await call('owner','/api/owner/booster','POST',{id:paid,version:order.version,confirmProviderCharge:true});
   assert.equal(manual.data.fulfillment.state,paused?'check_manually':'submitted');
   assert.equal(outbound.filter(x=>x==='add').length,1);
   const reject=await call('owner','/api/owner/orders','POST',{id:paid,version:order.version,action:'reject',reason:'Synthetic retry must not refund'});
   assert.equal(reject.status,paused?409:400,JSON.stringify(reject));
   assert.equal((await mine()).data.balance,83);
   console.log('Instant KBZPay-wallet checkout: authorization, atomic debit, provider outcome and duplicate prevention passed.');
  }else{
  const simultaneous=await Promise.all([body,{...body,requestId:randomUUID()}].map(b=>call('customer','/api/booster/checkout','POST',{...b,paymentMode:'balance'})));
  assert.deepEqual(simultaneous.map(x=>x.status).sort(),[201,409],JSON.stringify(simultaneous));
  assert.equal((await mine()).data.balance,83);
  const paid=simultaneous.find(x=>x.status===201).data.order.id;
  assert.equal((await call('customer','/api/orders/'+paid)).data.order.paymentStatus,'Paid');
  const reject=await call('owner','/api/owner/orders','POST',{id:paid,version:0,action:'reject',reason:'Synthetic pre-dispatch refund'});
  assert.equal(reject.status,200,JSON.stringify(reject));
  assert.equal((await mine()).data.balance,250);
  assert.ok(!outbound.includes('add'));
  console.log('Booster Account Worker API: authenticated deposits, exact verification, atomic checkout, safe refund and no provider orders passed.');
  }
 }else{

 assert.equal((await call(null,'/api/booster/checkout','POST',body)).status,401);
 assert.equal((await call('customer','/api/booster/checkout','POST',{...body,total:1})).status,409);
 assert.equal((await call('customer','/api/booster/checkout','POST',{...body,link:'https://t.me.example.org/other'})).status,400);
 const created=await call('customer','/api/booster/checkout','POST',body);assert.equal(created.status,201,JSON.stringify(created));
 const id=created.data.order.id;
 assert.equal((await call('customer','/api/booster/checkout','POST',body)).data.order.id,id);
 assert.equal((await call('other','/api/orders/'+id)).status,404);
 const customerOrder=await call('customer','/api/orders/'+id);
 assert.equal(customerOrder.data.order.amount,167);
 assert.doesNotMatch(customerOrder.data.order.serviceSnapshot,/"(?:cost|markup|rateUnits)"/);
 assert.equal((await call('owner','/api/owner/orders','POST',{id,version:0,action:'quote',amount:1})).status,400);
 const provider=(role,id,version,confirm=true)=>call(role,'/api/owner/booster','POST',{id,version,confirmProviderCharge:confirm});
 assert.equal((await provider('customer',id,0)).status,403);
 assert.equal((await provider('owner',id,0)).status,409);
 assert.ok(!outbound.includes('add'));
 const form=new FormData();
 form.set('payerName','QA Person');form.set('transactionId','QA-BOOSTER-123');form.set('amount','167');form.set('version','0');
 form.set('receipt',new File([new Uint8Array([137,80,78,71,13,10,26,10,3])],'test.png',{type:'image/png'}));
 const proof=await call('customer','/api/orders/'+id+'/payment-proof','POST',form);
 assert.equal(proof.status,201,JSON.stringify(proof));
 let order=proof.data.order;
 const verified=await call('owner','/api/owner/payments','POST',{paymentId:order.payments[0].id,version:order.version,action:'verify',checkedInKbzPay:true,amount:167});
 assert.equal(verified.status,200,JSON.stringify(verified));order=verified.data.order;
 if(order.status==='Pending Approval'){
  const approved=await call('owner','/api/owner/orders','POST',{id,version:order.version,action:'approve'});
  assert.equal(approved.status,200,JSON.stringify(approved));order=approved.data.order;
 }
 assert.equal((await provider('owner',id,order.version,false)).status,400);
 const sends=await Promise.all([provider('owner',id,order.version),provider('owner',id,order.version)]);
 assert.ok(sends.every(r=>r.status===200),JSON.stringify(sends));
 assert.equal(outbound.filter(s=>s==='add').length,1);
 const status=await call('owner','/api/owner/booster?id='+id+'&status=provider');
 assert.deepEqual(status.data,{status:'Completed',providerOrder:'3434'});
 // Set up a second synthetic verified order directly to simulate a lost response after submitting.
 const second=(await call('customer','/api/booster/checkout','POST',{...details,requestId:randomUUID()})).data.order.id;
 await db.prepare("UPDATE orders SET payment_status='Paid',status='Approved' WHERE id=?").bind(second).run();
 loseProviderResponse=true;
 assert.deepEqual((await provider('owner',second,0)).data.fulfillment,{state:'check_manually'});
 assert.deepEqual((await provider('owner',second,0)).data.fulfillment,{state:'check_manually'});
 assert.equal(outbound.filter(s=>s==='add').length,2);
 }
}finally{await mf.dispose();}
console.log('Booster Worker API: MMK pricing, signed checkout, receipt verification, owner approval, concurrency and uncertain provider outcome passed.');
