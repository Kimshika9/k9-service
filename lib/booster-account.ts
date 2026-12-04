import {env} from 'cloudflare:workers';
import {getDb} from '../db';
import {orderEvents,orders} from '../db/schema';
import {and,eq,gte} from 'drizzle-orm';
import {ApiError,type Actor} from './server';
import {getPaymentConfig} from './payment-config';
import {boosterTopUpId} from './booster-account-config';

const cfg=env as Cloudflare.Env&{K9_BOOSTER_ACCOUNT_ENABLED?:string;K9_BOOSTER_NEW_TOPUPS_PAUSED?:string};
export const boosterAccountEnabled=()=>cfg.K9_BOOSTER_ACCOUNT_ENABLED==='1';
// An explicit '0' is required to resume new deposits. Existing orders do not use this flag.
export const boosterNewTopUpsPaused=()=>cfg.K9_BOOSTER_NEW_TOPUPS_PAUSED!=='0';
export async function assertBoosterAccountReady(){
 if(!cfg.DB)throw new ApiError(503,'Booster balance storage is not ready.');
 try{
  const result=await cfg.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='trigger' AND name IN ('booster_credit_purchase','booster_credit_no_overdraft','booster_credit_verified_receipt','booster_credit_refund','booster_credit_dispatch_guard')").first<{n:number}>();
  if(result?.n!==5)throw Error();
 }catch{throw new ApiError(503,'Booster balance storage is not ready.');}
}
export async function boosterBalance(a:Actor){
 if(!boosterAccountEnabled()||a.isOwner||!cfg.DB)throw new ApiError(403,'Booster accounts are not open.');
 const [balance,pending,pay]=await Promise.all([
  cfg.DB.prepare('SELECT COALESCE(SUM(delta),0) AS balance FROM booster_credit_entries WHERE customer_key=?').bind(a.key).first<{balance:number}>(),
  cfg.DB.prepare(`SELECT id,amount,status FROM orders WHERE customer_key=? AND service_id=?
    AND status IN ('Pending Payment','Pending Approval','On Hold') ORDER BY created_at DESC LIMIT 5`).bind(a.key,boosterTopUpId).all<{id:string;amount:number;status:string}>(),
  getPaymentConfig()
 ]);
 return {balance:balance?.balance??0,currency:'MMK',pending:pending.results,topUpEnabled:pay.enabled&&!boosterNewTopUpsPaused()};
}
export async function startTopUp(a:Actor,b:Record<string,unknown>){
 if(!boosterAccountEnabled()||a.isOwner)throw new ApiError(403,'Booster accounts are not open.');
 const amount=typeof b.amount==='number'?b.amount:NaN;
 if(!Number.isSafeInteger(amount)||amount<100||amount>100000)throw new ApiError(400,'Enter a whole amount from 100 to 100,000 MMK.');
 if(typeof b.requestId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(b.requestId))throw new ApiError(400,'Please reopen the deposit form.');
 await assertBoosterAccountReady();
 const db=getDb(),id='K9-'+b.requestId;
 const load=()=>db.select().from(orders).where(eq(orders.id,id)).get();
 const prior=await load();
 if(prior){
  if(prior.customerKey!==a.key||prior.serviceId!==boosterTopUpId||prior.amount!==amount)throw new ApiError(409,'Please reopen the deposit form.');
  return {id};
 }
 if(boosterNewTopUpsPaused())throw new ApiError(503,'New K9 Booster top-ups are temporarily paused. Existing top-ups can still be reviewed.');
 if(!(await getPaymentConfig()).enabled)throw new ApiError(503,'KBZPay deposits are unavailable.');
 const recent=await db.select({id:orders.id}).from(orders).where(and(eq(orders.customerKey,a.key),
  eq(orders.serviceId,boosterTopUpId),gte(orders.createdAt,new Date(Date.now()-60_000).toISOString()))).limit(3);
 if(recent.length>=3)throw new ApiError(429,'Wait a minute before creating another deposit.');
 const now=new Date().toISOString(),status='Pending Payment';
 try{await db.batch([
  db.insert(orders).values({id,customerKey:a.key,customer:a.name||a.contact,contact:a.contact,
   serviceId:boosterTopUpId,serviceName:'K9 Booster · Balance top-up',details:'K9 Booster balance only',
   status,history:JSON.stringify([{status,at:now}]),paymentStatus:'Unpaid',amount,currency:'MMK',
   source:'K9 Booster Account',telegramChat:a.telegram,notification:'pending',createdAt:now,updatedAt:now}),
  db.insert(orderEvents).values({id:crypto.randomUUID(),orderId:id,actorId:a.key,actorRole:'customer',
    event:'created',fromStatus:'',toStatus:status,createdAt:now})
 ]);}catch(cause){
  const found=await load();
  if(found?.customerKey!==a.key||found.serviceId!==boosterTopUpId||found.amount!==amount)throw cause;
 }
 return {id};
}
