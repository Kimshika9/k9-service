import {env} from 'cloudflare:workers';
import {isProductOrder} from './product-types';
import {boosterId,boostSnapshot} from './booster-model';
import {boosterTopUpId,boosterAccountSource} from './booster-account-config';
import {getDb} from '../db';
import {orders,orderEvents,payments,orderSelections} from '../db/schema';
import {eq,desc,and,gte} from 'drizzle-orm';
import {ApiError,catalog,textField,type Actor} from './server';
import {normalizeStatus} from './catalog';
import {assertOwnerAction,actionStatus,validateAmount} from './order-policy';
import {selectedOffer} from './packages-server';
import {referenceUrl,type PackageSnapshot} from './package-model';
import {sendOrderWidget,syncOrderWidgets} from './telegram-widgets';
export async function getOrder(id:string){const o=await getDb().select().from(orders).where(eq(orders.id,id)).get();if(!o)throw new ApiError(404,'Order not found.');return {...o,status:normalizeStatus(o.status)};}
export function presentOrder(o:typeof orders.$inferSelect,owner=false){const {customerKey,notificationMessage,internalNote,...safe}=o;if(!owner&&o.serviceId===boosterId){const snapshot=boostSnapshot(o.serviceSnapshot);safe.serviceSnapshot=JSON.stringify(snapshot?{boosterOrder:true,service:snapshot.service,quantity:snapshot.quantity,total:snapshot.total}:{boosterOrder:true});}return {...safe,status:normalizeStatus(o.status),...(owner?{internalNote}: {})};}
export async function detailOrder(id:string,a:Actor){const o=await getOrder(id);if(!a.isOwner&&o.customerKey!==a.key)throw new ApiError(404,'Order not found.');const attempts=await getDb().select().from(payments).where(eq(payments.orderId,id)).orderBy(desc(payments.createdAt));const safePayments=attempts.map(({proofKey,proofType,verifiedBy,...p})=>({...p,proofPath:`/api/payments/proofs/${p.id}`}));const events=a.isOwner?await getDb().select().from(orderEvents).where(eq(orderEvents.orderId,id)).orderBy(desc(orderEvents.createdAt)):undefined;const hasSelection=o.serviceSnapshot.includes('"packageOrder":true');const selected=hasSelection?await getDb().select().from(orderSelections).where(eq(orderSelections.orderId,id)).get():null;return {...presentOrder(o,a.isOwner),payments:safePayments,events,selection:selected?JSON.parse(selected.snapshot) as PackageSnapshot:null};}
export async function createOrder(a:Actor,b:Record<string,unknown>,source?:string){
 if(a.isOwner)throw new ApiError(403,'Owner accounts cannot place customer orders.');
 const key=textField(b.requestId,36,true);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(key))throw new ApiError(400,'Please reopen the order form.');
 const id='K9-'+key,db=getDb();const existing=await db.select().from(orders).where(eq(orders.id,id)).get();if(existing){if(existing.customerKey!==a.key)throw new ApiError(409,'Please try again.');return presentOrder(existing);}
 const service=(await catalog()).find(s=>s.id===b.serviceId);if(!service)throw new ApiError(400,'This service is not available.');
 const selection=await selectedOffer(b.selection,service.id);
 const reference=textField(b.reference,1500);
 if(selection&&referenceUrl(reference)===null)throw new ApiError(400,'Use a valid website or reference link.');
 const recent=await db.select({id:orders.id}).from(orders).where(and(eq(orders.customerKey,a.key),gte(orders.createdAt,new Date(Date.now()-60000).toISOString())));if(recent.length>=5)throw new ApiError(429,'Please wait a minute before creating another order.');
 const now=new Date().toISOString(),amount=selection?selection.total:service.priceMmk==null?null:validateAmount(service.priceMmk),status=amount==null?'Pending Review':'Pending Payment';
 const data={id,customerKey:a.key,customer:textField(b.customer||a.name,100,true),contact:textField(b.contact||a.contact,150,true),serviceId:service.id,serviceName:service.name,serviceSnapshot:JSON.stringify(selection?{...service,packageOrder:true}:service),amount,currency:'MMK',paymentStatus:'Unpaid',version:0,details:textField(b.details,5000,true),budget:textField(b.budget,100),deadline:textField(b.deadline,100),reference,source:source||(a.telegram?'Mini App':'Website'),status,history:JSON.stringify([{status,at:now}]),telegramChat:a.telegram,notification:'pending',createdAt:now,updatedAt:now};
 const savedOrder=db.insert(orders).values(data);
 const event=db.insert(orderEvents).values({id:crypto.randomUUID(),orderId:id,actorId:a.key,actorRole:'customer',event:'created',fromStatus:'',toStatus:status,createdAt:now});
 try{
  if(selection)await db.batch([savedOrder,event,db.insert(orderSelections).values({orderId:id,snapshot:JSON.stringify(selection)})]);
  else await db.batch([savedOrder,event]);
 }catch(cause){
  const found=await db.select().from(orders).where(eq(orders.id,id)).get();
  if(!found)throw cause;
  if(found.customerKey!==a.key)throw new ApiError(409,'Please try again.');
  return presentOrder(found);
 }
 const order=await getOrder(id);
 await sendOrderWidget(id,order.telegramChat);
 await syncOrderWidgets(order);
 return {...presentOrder(order),selection};
}
const columns:Record<string,string>={status:'status',amount:'amount',paymentStatus:'payment_status',internalNote:'internal_note',deliveryNote:'delivery_note',history:'history',updatedAt:'updated_at'};
export async function commitOrder(o:Awaited<ReturnType<typeof getOrder>>,a:Actor,event:string,patch:Record<string,unknown>,reason='',extra:((eventId:string)=>D1PreparedStatement[])=()=>[]){
 if(!env.DB)throw new ApiError(503,'Order storage is unavailable.');const now=new Date().toISOString(),eventId=crypto.randomUUID(),nextStatus=String(patch.status||o.status);const fields:Record<string,unknown>={...patch,updatedAt:now};
 if(patch.status&&patch.status!==o.status)fields.history=JSON.stringify([...JSON.parse(o.history),{status:nextStatus,at:now,...(reason?{reason}:{})}]);
 const keys=Object.keys(fields);if(keys.some(k=>!columns[k]))throw new Error('Invalid order update');
 const eventStatement=env.DB.prepare('INSERT INTO order_events (id,order_id,actor_id,actor_role,event,from_status,to_status,reason,metadata,created_at) SELECT ?,?,?,?,?,?,?,?,?,? FROM orders WHERE id=? AND version=?').bind(eventId,o.id,a.key,a.isOwner?'owner':'customer',event,o.status,nextStatus,reason,'{}',now,o.id,o.version);
 const update=env.DB.prepare(`UPDATE orders SET ${keys.map(k=>columns[k]+'=?').join(',')},version=version+1 WHERE id=? AND version=? RETURNING id`).bind(...keys.map(k=>fields[k as keyof typeof fields]),o.id,o.version);
 const results=await env.DB.batch([eventStatement,update,...extra(eventId)]);if(results[1].results.length!==1)throw new ApiError(409,'This order changed. Refresh it and try again.');const next=await getOrder(o.id);await syncOrderWidgets(next);return next;
}
export async function ownerAction(a:Actor,b:Record<string,unknown>){if(!a.isOwner)throw new ApiError(403,'Owner access is required.');const o=await getOrder(textField(b.id,70,true));if(Number(b.version)!==o.version)throw new ApiError(409,'This order changed. Refresh it and try again.');const action=textField(b.action,30,true),reason=textField(b.reason,1000);if([boosterId,boosterTopUpId].includes(o.serviceId)&&action==='quote')throw new ApiError(400,'Booster orders keep the original checked price.');if(isProductOrder(o)&&!['note','reject'].includes(action))throw new ApiError(400,'Product orders use a fixed price and are completed through payment verification.');try{assertOwnerAction(action,o,reason);}catch(e){throw new ApiError(400,(e as Error).message);}const patch:Record<string,unknown>={};if(actionStatus[action])patch.status=actionStatus[action];if(action==='quote'){try{patch.amount=validateAmount(b.amount);}catch(e){throw new ApiError(400,(e as Error).message);}patch.paymentStatus='Unpaid';}if(action==='note')patch.internalNote=textField(b.note,3000);if(action==='deliver'||action==='done')patch.deliveryNote=textField(b.deliveryNote,3000);try{return await commitOrder(o,a,action,patch,reason);}
catch(cause){if(o.source===boosterAccountSource&&cause instanceof Error&&/BOOSTER_PROVIDER_REVIEW_REQUIRED/.test(cause.message))throw new ApiError(409,'A provider submission was attempted. Reconcile it before refunding.');throw cause;}}
