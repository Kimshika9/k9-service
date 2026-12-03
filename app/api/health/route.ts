import {runtime,json} from '../../../lib/server';
import {configurationChecks} from '../../../lib/readiness';
import {hostingEnabled} from '../../../lib/hosting';
// A read-only readiness probe. It never creates tables or calls Telegram.
export async function GET(){
 const e=runtime(),checks:{[key:string]:boolean}={...configurationChecks(e),database:false,catalog:false};
 if(e.DB)try{
  // Check every runtime table and its expected columns, including migration 0002.
  // LIMIT 0 checks schema without reading customer records or receipts.
  await e.DB.batch([
   e.DB.prepare('SELECT key,value FROM settings LIMIT 0'),
   e.DB.prepare('SELECT id,data,updated_at FROM services LIMIT 0'),
   e.DB.prepare('SELECT id,amount,currency,service_snapshot,payment_status,version,internal_note,delivery_note,customer_key,customer,contact,service_id,service_name,details,budget,deadline,reference,source,status,history,telegram_chat,notification,notification_message,created_at,updated_at FROM orders LIMIT 0'),
   e.DB.prepare('SELECT chat_id,data,updated_at FROM bot_sessions LIMIT 0'),
   e.DB.prepare('SELECT id,created_at FROM webhook_updates LIMIT 0'),
   e.DB.prepare('SELECT id,order_id,provider,transaction_id,payer_name,amount,status,proof_key,proof_type,reason,created_at,verified_at,verified_by FROM payments LIMIT 0'),
   e.DB.prepare('SELECT id,order_id,actor_id,actor_role,event,from_status,to_status,reason,metadata,created_at FROM order_events LIMIT 0'),
   e.DB.prepare('SELECT key,content_type,size,created_at FROM receipt_images LIMIT 0'),
   e.DB.prepare('SELECT image_key,position,data FROM receipt_chunks LIMIT 0'),
  ]);checks.database=true;
 }catch{ /* Report readiness only; do not expose SQL or customer data. */ }
 // Report the shop schema separately so a missed migration is visible before launch.
 if(e.DB)try{
  await e.DB.batch([
   e.DB.prepare('SELECT id,service_id,slug,content,amount,state,position,revision FROM packages LIMIT 0'),
   e.DB.prepare('SELECT id,content,amount,quantity_limit,state,revision FROM add_ons LIMIT 0'),
   e.DB.prepare('SELECT package_id,add_on_id,position FROM package_add_ons LIMIT 0'),
   e.DB.prepare('SELECT order_id,snapshot FROM order_selections LIMIT 0'),
   e.DB.prepare('SELECT id,rate_key,service_name,name,contact,method,brief,deadline,reference,snapshot,state,created_at FROM inquiries LIMIT 0'),
   e.DB.prepare('SELECT id,actor,kind,item_id,state,revision,created_at FROM catalog_activity LIMIT 0'),
   e.DB.prepare('SELECT id,title,description,price,state,revision,delivery_type,delivery_value,updated_at FROM products LIMIT 0'),
   e.DB.prepare('SELECT order_id,product_id,delivery_type,delivery_value FROM product_purchases LIMIT 0'),
  ]);checks.catalog=true;
 }catch{ /* Leave the catalog unready without exposing schema or inquiry contents. */ }
 if(e.K9_HOSTING_SECRET!==undefined){
  checks.hostingQueue=false;
  if(hostingEnabled(e.K9_HOSTING_SECRET)&&e.K9_HOSTING_SECRET!==e.TELEGRAM_WEBHOOK_SECRET&&e.DB)try{
   await e.DB.prepare('SELECT id,payload,created_at,lease_until,lease FROM hosting_jobs LIMIT 0').run();
   checks.hostingQueue=true;
  }catch{ /* Disabled until the hosting migration is available. */ }
 }
 if(e.K9_WIDGETS_ENABLED==='1'){
  checks.widgets=false;
  if(e.DB)try{
   await e.DB.batch([
    e.DB.prepare('SELECT chat_id,message_id,user_id,kind,resource_id,locale,template_version,fallback_message_id,widget_available,active,created_at,expires_at FROM telegram_widget_messages LIMIT 0'),
    e.DB.prepare('SELECT id,update_id,user_id,created_at FROM telegram_widget_queries LIMIT 0'),
    e.DB.prepare('SELECT owner_id,runtime,projects,running,unknown,received_at FROM hosting_health LIMIT 0'),
   ]);checks.widgets=true;
  }catch{ /* Widgets remain unready until the additive migration is applied. */ }
 }
 const ready=Object.values(checks).every(Boolean);
 return json({service:'k9-service',ready,checks},ready?200:503);
}
