import {env} from 'cloudflare:workers';
import {and,eq,gte} from 'drizzle-orm';
import {getDb} from '../db';
import {orders,orderEvents} from '../db/schema';
import {getPaymentConfig} from './payment-config';
import {boosterAccountEnabled,assertBoosterAccountReady} from './booster-account';
import {boosterAccountSource} from './booster-account-config';
import {ApiError,type Actor} from './server';
import {boostCall,loadBoostServices} from './booster-provider';
import {boosterId,boosterName,boostPrice,boostSnapshot,boostTarget,type BoostService,type PublicBoostService,type BoostSnapshot} from './booster-model';

type BoosterEnv={K9_BOOSTER_API_KEY?:string;K9_BOOSTER_CHECKOUT_ENABLED?:string;K9_BOOSTER_FULFILL_ENABLED?:string;K9_BOOSTER_INSTANT_BUY?:string};
const config=env as BoosterEnv;
const checkoutConfigured=()=>config.K9_BOOSTER_CHECKOUT_ENABLED==='1';
const instantConfigured=()=>config.K9_BOOSTER_INSTANT_BUY==='1';
const fulfillmentEnabled=()=>config.K9_BOOSTER_FULFILL_ENABLED==='1';
export const instantBuyEnabled=()=>instantConfigured()&&checkoutConfigured()&&boosterAccountEnabled()&&fulfillmentEnabled();
export const checkoutEnabled=()=>checkoutConfigured()&&(!instantConfigured()||instantBuyEnabled());
const providerKey=()=>{const key=config.K9_BOOSTER_API_KEY?.trim();if(!key)throw new ApiError(503,'K9 Booster is not connected yet.');return key;};
let cached:{at:number;rows:BoostService[]}|undefined;
async function providerServices(fresh=false){
 const key=providerKey();
 if(!fresh&&cached&&Date.now()-cached.at<300_000)return cached.rows;
 try{
  const rows=await loadBoostServices(key);
  cached={at:Date.now(),rows};
  return rows;
 }catch{throw new ApiError(503,'Live Booster prices are temporarily unavailable.');}
}
function sanitized(s:BoostService):PublicBoostService{
 const {id,name,category,platform,min,max}=s;return {id,name,category,platform,min,max};
}
export async function catalogBoost(){
 const rows=await providerServices();return rows.map(sanitized);
}
export async function quoteBoost(body:Record<string,unknown>,fresh=false){
 const row=(await providerServices(fresh)).find(s=>s.id===body.serviceId);
 if(!row)throw new ApiError(400,'Choose an available K9 Booster service.');
 const quantity=typeof body.quantity==='number'?body.quantity:NaN;
 const price=boostPrice(row,quantity);
 if(!price)throw new ApiError(400,'Enter a quantity within the listed range.');
 return {service:sanitized(row),quantity,...price};
}
type BoostPurchase={id:string;dispatch?:'submitted'|'confirming'|'check_manually'};
export async function buyBoost(a:Actor,b:Record<string,unknown>):Promise<BoostPurchase>{
 if(a.isOwner||!checkoutEnabled())throw new ApiError(403,'Booster checkout is not open.');
 if(typeof b.requestId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(b.requestId))throw new ApiError(400,'Reopen the order form.');
 const db=getDb(),id='K9-'+b.requestId,instant=instantBuyEnabled();
 const existing=await db.select().from(orders).where(eq(orders.id,id)).get();
 if(existing){
  if(existing.customerKey!==a.key||existing.serviceId!==boosterId)throw new ApiError(409,'Reopen the order form.');
  if(!instant||existing.source!==boosterAccountSource)return {id};
  return finishInstantBoost(a,existing);
 }
 const account=boosterAccountEnabled();
 if(account){
  if(b.paymentMode!=='balance')throw new ApiError(409,'Review the updated Booster balance payment before confirming.');
  await assertBoosterAccountReady();
 }else if(!(await getPaymentConfig()).enabled)throw new ApiError(503,'KBZPay checkout is temporarily unavailable.');
 const q=await quoteBoost(b,instant);
 if(q.total!==b.total)throw new ApiError(409,'The price changed. Get a new quote before confirming.');
 const link=boostTarget(b.link,q.service.platform);
 if(!link)throw new ApiError(400,'Enter a public HTTPS link for the selected platform.');
 const recent=await db.select({id:orders.id}).from(orders).where(and(eq(orders.customerKey,a.key),gte(orders.createdAt,new Date(Date.now()-60000).toISOString()))).limit(5);
 if(recent.length>=5)throw new ApiError(429,'Please wait a minute before creating another order.');
 const snapshot:BoostSnapshot={...q,boosterOrder:true};
 const now=new Date().toISOString(),status=account?'Approved':'Pending Payment';
 try{
  await db.batch([
   db.insert(orders).values({id,customerKey:a.key,customer:a.name||a.contact,contact:a.contact,serviceId:boosterId,
    serviceName:boosterName+' · '+q.service.name,serviceSnapshot:JSON.stringify(snapshot),amount:q.total,currency:'MMK',
    details:q.service.platform+' · '+q.quantity.toLocaleString('en-US')+' × '+q.service.name,reference:link,source:account?boosterAccountSource:boosterName,paymentStatus:account?'Paid':'Unpaid',
    status,history:JSON.stringify([{status,at:now}]),telegramChat:a.telegram,notification:'pending',createdAt:now,updatedAt:now}),
   db.insert(orderEvents).values({id:crypto.randomUUID(),orderId:id,actorId:a.key,actorRole:'customer',event:instant?'booster_balance_instant':account?'booster_balance_paid':'created',fromStatus:'',toStatus:status,createdAt:now}),
  ]);
 }catch(cause){
  const found=await db.select().from(orders).where(eq(orders.id,id)).get();
  if(!found&&cause instanceof Error&&/BOOSTER_INSUFFICIENT_BALANCE/.test(cause.message))throw new ApiError(409,'Not enough K9 Booster balance.');
  if(found?.customerKey!==a.key||found.serviceId!==boosterId)throw cause;
  return instant?finishInstantBoost(a,found):{id};
 }
 if(!instant)return {id};
 try{
  const paid=await db.select().from(orders).where(eq(orders.id,id)).get();
  if(paid)return await finishInstantBoost(a,paid,q);
 }catch{/* Preserve confirmation of the committed order. */}
 return {id,dispatch:'check_manually'};
}
type ProviderState={state:'submitting'|'submitted'|'check_manually';providerOrder?:string};
const statusKey=(id:string)=>'booster:provider:'+id;
export async function boostFulfillment(id:string):Promise<ProviderState|null>{
 const row=await getDb().select({meta:orderEvents.metadata}).from(orderEvents).where(eq(orderEvents.id,statusKey(id))).get();
 if(!row)return null;
 return JSON.parse(row.meta) as ProviderState;
}
type StoredOrder=typeof orders.$inferSelect;
type BoosterQuote=Awaited<ReturnType<typeof quoteBoost>>;
async function finishInstantBoost(a:Actor,o:StoredOrder,fresh?:BoosterQuote):Promise<BoostPurchase>{
 try{
  if(!instantBuyEnabled()||a.isOwner||o.customerKey!==a.key||o.serviceId!==boosterId||o.source!==boosterAccountSource)return {id:o.id};
  const db=getDb();
  // Only new, explicitly opted-in wallet orders qualify, including after a checkout retry.
  const enrolled=await db.select({id:orderEvents.id}).from(orderEvents).where(and(eq(orderEvents.orderId,o.id),eq(orderEvents.event,'booster_balance_instant'))).get();
  if(!enrolled)return {id:o.id};
  const result=await dispatchBoost(a,o,o.version,true,fresh);
  return {id:o.id,dispatch:result.state==='submitting'?'confirming':result.state};
 }catch{
  // The debit is committed; never imply the customer should buy again.
  return {id:o.id,dispatch:'check_manually'};
 }
}
export async function sendBoost(a:Actor,id:string,version:number){
 if(!a.isOwner||!fulfillmentEnabled())throw new ApiError(403,'Provider fulfillment is not open.');
 const o=await getDb().select().from(orders).where(eq(orders.id,id)).get();
 if(!o||o.serviceId!==boosterId)throw new ApiError(404,'Booster order not found.');
 return dispatchBoost(a,o,version,false);
}
async function dispatchBoost(a:Actor,o:StoredOrder,version:number,instant:boolean,fresh?:BoosterQuote){
 const db=getDb(),id=o.id;
 const prior=await boostFulfillment(id);if(prior)return prior;
 if(o.version!==version||o.paymentStatus!=='Paid'||!['Approved','Processing'].includes(o.status))
  throw new ApiError(409,'Refresh the order and verify its KBZPay payment first.');
 const snapshot=boostSnapshot(o.serviceSnapshot);
 if(!snapshot||o.amount!==snapshot.total)throw new ApiError(409,'Do not submit: the Booster price does not match this order.');
 const quote=fresh??await quoteBoost({serviceId:snapshot.service.id,quantity:snapshot.quantity},true);
 const key=providerKey(),link=boostTarget(o.reference,quote.service.platform);
 if(!link||quote.service.id!==snapshot.service.id||quote.quantity!==snapshot.quantity||quote.cost!==snapshot.cost||quote.total!==snapshot.total||quote.service.platform!==snapshot.service.platform)
  throw new ApiError(409,'The provider changed this service or price. Review the order manually.');
 const eventId=statusKey(id);
 const first={state:'submitting'} satisfies ProviderState;
 if(!env.DB)throw new ApiError(503,'Order storage is unavailable.');
 const instantGuard=instant?` AND customer_key=? AND source=? AND EXISTS (SELECT 1 FROM booster_credit_entries
   WHERE order_id=orders.id AND customer_key=orders.customer_key AND kind='purchase' AND delta=-orders.amount)`:'';
 const inserted=await env.DB.prepare(`INSERT OR IGNORE INTO order_events
 (id,order_id,actor_id,actor_role,event,from_status,to_status,reason,metadata,created_at)
 SELECT ?,id,?,?,'booster_provider_submit',status,status,?, ?,?
 FROM orders WHERE id=? AND version=? AND service_id=? AND currency='MMK' AND payment_status='Paid' AND status IN ('Approved','Processing')${instantGuard}`)
  .bind(eventId,a.key,instant?'customer':'owner',instant?'Instant wallet checkout':'',JSON.stringify(first),new Date().toISOString(),id,version,boosterId,
    ...(instant?[a.key,boosterAccountSource]:[])).run();
 if(inserted.meta.changes!==1){const prior=await boostFulfillment(id);if(prior)return prior;throw new ApiError(409,'This order changed. Refresh it and try again.');}
 let record:ProviderState={state:'check_manually'};
 try{
  const result=await boostCall(key,'add',{service:String(quote.service.id),link,quantity:String(quote.quantity)});
  if(result&&typeof result==='object'&&'order' in result&&/^\d{1,22}$/.test(String(result.order)))
   record={state:'submitted',providerOrder:String(result.order)};
 }catch{/* If the provider may have charged us, never retry automatically. */}
 if(instant&&record.state==='submitted'){
  const now=new Date().toISOString();
  await env.DB.batch([
   env.DB.prepare('UPDATE order_events SET metadata=? WHERE id=?').bind(JSON.stringify(record),eventId),
   env.DB.prepare(`UPDATE orders SET status='Processing',history=json_insert(history,'$[#]',json(?)),version=version+1,updated_at=?
    WHERE id=? AND status='Approved' AND payment_status='Paid'`)
    .bind(JSON.stringify({status:'Processing',at:now}),now,id),
  ]);
 }else await db.update(orderEvents).set({metadata:JSON.stringify(record)}).where(eq(orderEvents.id,eventId));
 return record;
}

export async function providerBoostStatus(id:string){
 const row=await boostFulfillment(id);
 if(!row?.providerOrder)throw new ApiError(409,'No provider order is confirmed.');
 try{
  const incoming=await boostCall(providerKey(),'status',{order:row.providerOrder});
  if(!incoming||typeof incoming!=='object'||!('status' in incoming)||typeof incoming.status!=='string')throw new Error();
  const status=['Pending','Processing','In progress','Completed','Partial','Canceled','Cancelled','Refunded'].find(s=>s.toLowerCase()===String(incoming.status).toLowerCase());
  return {status:status||'Unknown',providerOrder:row.providerOrder};
 }catch{throw new ApiError(503,'The provider status is temporarily unavailable.');}
}
