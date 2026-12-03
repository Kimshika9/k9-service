import {boosterCopy} from '../../../../lib/i18n/booster';
import {boosterName} from '../../../../lib/booster-model';
import {miniEntryCopy} from '../../../../lib/i18n/mini-entry';
import { getDb } from '../../../../db';
import { orders,botSessions,webhookUpdates } from '../../../../db/schema';
import { eq,desc } from 'drizzle-orm';
import { runtime,catalog,json } from '../../../../lib/server';
import { telegram,notifyOwner,orderRichHtml,orderPlainText,sendPresented,editPresented } from '../../../../lib/telegram';
import { createOrder, getOrder, ownerAction } from '../../../../lib/order-engine';
import { enqueueHosting, hostingEnabled, hostingJob } from '../../../../lib/hosting';
import {emojiCommands} from '../../../../lib/emoji-commands';
import {webhookBody,validUpdate,isWidgetQuery} from '../../../../lib/telegram-webhook-validation';
import {handleWidgetQuery,widgetCommand,widgetsEnabled,sendK9Widget} from '../../../../lib/telegram-widgets';
import {widgetLocale,widgetCopy} from '../../../../lib/i18n/widgets';
async function session(chat:string,data:unknown){await getDb().insert(botSessions).values({chatId:chat,data:JSON.stringify(data),updatedAt:new Date().toISOString()}).onConflictDoUpdate({target:botSessions.chatId,set:{data:JSON.stringify(data),updatedAt:new Date().toISOString()}});}
async function say(chat:string,text:string,reply_markup?:unknown,role='order'){return sendPresented(chat,text,reply_markup,role);}
export async function POST(request:Request){const e=runtime();if(!e.TELEGRAM_WEBHOOK_SECRET||request.headers.get('x-telegram-bot-api-secret-token')!==e.TELEGRAM_WEBHOOK_SECRET)return json({error:'Unauthorized'},401);let updateId:number|undefined;let claimedUpdate=false;try{let update:unknown;try{update=await webhookBody(request);}catch{return json({ok:true});}if(!validUpdate(update))return json({ok:true});updateId=update.update_id;if(isWidgetQuery(update.widget_query))return handleWidgetQuery(updateId!,update.widget_query);const cb=update.callback_query;const msg=update.message||cb?.message;const from=update.message?.from||cb?.from;
if(!msg||!from||msg.chat.type!=='private')return json({ok:true});
const chat=String(msg.chat.id);const text=update.message?.text||'';const data=cb?.data||'';
const isOwner=String(from.id)===e.OWNER_TELEGRAM_ID;
const canHost=isOwner&&chat===e.OWNER_TELEGRAM_ID&&hostingEnabled(e.K9_HOSTING_SECRET)&&e.K9_HOSTING_SECRET!==e.TELEGRAM_WEBHOOK_SECRET;
const job=canHost&&hostingJob(update.message,cb);
if(job){
 await enqueueHosting(updateId!,chat,job);
 if(cb)await telegram('answerCallbackQuery',{callback_query_id:cb.id,text:'Sent to K9 Hosting'}).catch(()=>{});
 return json({ok:true});
}
const claimed=await getDb().insert(webhookUpdates).values({id:updateId!,createdAt:new Date().toISOString()}).onConflictDoNothing().returning();if(!claimed.length)return json({ok:true});claimedUpdate=true;
if(cb)await telegram('answerCallbackQuery',{callback_query_id:cb.id});
if(data==='emoji:preview')return json({ok:true});
if(data==='emoji:test'){await emojiCommands(chat,isOwner,{text:'/emojitest'});return json({ok:true});}
if(!cb&&update.message&&await emojiCommands(chat,isOwner,update.message))return json({ok:true});
if(await widgetCommand(chat,isOwner,text,data,from.language_code,msg.message_id))return json({ok:true});
if(data.startsWith('status:')){if(String(from.id)!==e.OWNER_TELEGRAM_ID)return json({ok:true});const [,id,action]=data.split(':');if(!['approve','process','done'].includes(action))return json({ok:true});try{const o=await getOrder(id);const next=await ownerAction({key:'tg:'+from.id,name:from.first_name||'Owner',contact:String(from.id),telegram:chat,isOwner:true},{id,action,version:o.version});await editPresented(chat,msg.message_id,orderPlainText(next),msg.reply_markup,'order',orderRichHtml(next));if(next.telegramChat)await say(next.telegramChat,`K9 Service · ${next.serviceName}\nStatus: ${next.status}`);}catch(err){await say(chat,(err as Error).message+' Open the Owner Page to review payment and order details.');}return json({ok:true});}
if(text==='/id'){await say(chat,'Your Telegram user ID: '+from.id+'\nUse this numeric ID as OWNER_TELEGRAM_ID only for your own owner account.');return json({ok:true});}
if(isOwner){
 const buttons=[];
 if(e.SITE_URL)buttons.push([{text:miniEntryCopy[widgetLocale(from.language_code)==='my'?'MM':'EN'].openOwner,web_app:{url:e.SITE_URL.replace(/\/$/,'')+'/owner'}}]);
 if(canHost)buttons.push([{text:'Hosting',callback_data:'h:menu'}]);
 if(widgetsEnabled()){const c=widgetCopy[widgetLocale(from.language_code)];buttons.push([{text:c.owner,callback_data:'w:owner'},{text:c.hosting,callback_data:'w:hosting'}]);}
 buttons.push([{text:'Test Premium emoji',callback_data:'emoji:test'}]);
 await say(chat,'K9 OWNER CONTROL\nManage customer orders, payment receipts, Processing and Done from the owner dashboard.\n\nEmoji tools\n/addemoji role — send an emoji to set it\n/emojis — view saved roles\n/delemoji role — remove a custom emoji\n/emojitest — preview every role',buttons.length?{inline_keyboard:buttons}:undefined);
 return json({ok:true});
}
if(text==='/start booster'&&e.SITE_URL){
 const words=boosterCopy[widgetLocale(from.language_code)==='my'?'MM':'EN'];
 await say(chat,words.intro,{inline_keyboard:[[{text:boosterName,web_app:{url:new URL('/booster',e.SITE_URL).href}}]]});
 return json({ok:true});
}
if(/^\/start (app|products)$/.test(text)&&e.SITE_URL){
 const words=miniEntryCopy[widgetLocale(from.language_code)==='my'?'MM':'EN'];
 const portal=text.endsWith(' products')?'/products':'/';
 const button=portal==='/products'?words.shop:words.open;
 await say(chat,words.welcome,{inline_keyboard:[[{text:button,web_app:{url:new URL(portal,e.SITE_URL).href}}]]});
 return json({ok:true});
}
if(text==='/cancel'||data==='cancel'){await getDb().delete(botSessions).where(eq(botSessions.chatId,chat));await say(chat,'Draft cancelled. Use /order whenever you’re ready.');return json({ok:true});}
const productHandoff=/^\/start product_([0-9a-f-]{36})$/.exec(text);
if(productHandoff&&e.SITE_URL){
 const path=new URL('/products',e.SITE_URL);
 path.searchParams.set('product',productHandoff[1]);
 await say(chat,'Open the product shop to continue checkout.',{inline_keyboard:[[{text:'Continue shopping',web_app:{url:path.href}}]]});
 return json({ok:true});
}
const inquiryHandoff=/^\/start inquiry_([0-9a-f-]{36})$/.exec(text);
if(inquiryHandoff){
 await say(chat,'Website inquiry reference: K9Q-'+inquiryHandoff[1]+'\nKeep this code handy when speaking with K9 support.');
 return json({ok:true});
}
if(/^\/(start|services|order)( |$)/.test(text)){const list=await catalog();await session(chat,{step:'pick'});const keyboard:{text:string;callback_data?:string;web_app?:{url:string}}[][]=list.map(s=>[{text:s.name,callback_data:`pick:${s.id}`}]);if(e.SITE_URL)keyboard.unshift([{text:'Open Mini App',web_app:{url:e.SITE_URL}},{text:'Shop products',web_app:{url:new URL('/products',e.SITE_URL).href}}],[{text:boosterName,web_app:{url:new URL('/booster',e.SITE_URL).href}}]);await say(chat,'K9 SERVICE\nOne identity. Many capabilities.\n\nChoose a service to start your direct order, or open the Mini App.',{inline_keyboard:keyboard},text.startsWith('/start')?'welcome':'order');return json({ok:true});}
if(text==='/orders'){const list=await getDb().select().from(orders).where(eq(orders.customerKey,`tg:${from.id}`)).orderBy(desc(orders.createdAt)).limit(10);await say(chat,list.length?list.map(o=>`${o.serviceName} · ${o.status}\n${o.id.slice(0,11)}`).join('\n\n'):'You have no orders yet. Use /order to start.',widgetsEnabled()?{inline_keyboard:list.map(o=>[{text:o.id.slice(0,11),callback_data:'w:order:'+o.id}])}:undefined);return json({ok:true});}
const saved=await getDb().select().from(botSessions).where(eq(botSessions.chatId,chat)).get();let draft=saved&&Date.now()-Date.parse(saved.updatedAt)<86400000?JSON.parse(saved.data):null;
if(data.startsWith('pick:')){const s=(await catalog()).find(s=>s.id===data.slice(5));if(!s)return json({ok:true});draft={step:'details',serviceId:s.id,requestId:crypto.randomUUID()};await session(chat,draft);await say(chat,`${s.name}\n\nTell us about your project in one message. Include requirements and reference links.\n\n${s.requirements.map(r=>'• '+r).join('\n')}\n\n/cancel to discard.`);await sendK9Widget(chat,'service',s.id,widgetLocale(from.language_code),true);return json({ok:true});}
if(data==='confirm'&&draft?.step==='confirm'){const s=(await catalog()).find(s=>s.id===draft.serviceId);if(!s){await say(chat,'This service is no longer available. Please use /order.');return json({ok:true});}const a={key:`tg:${from.id}`,name:[from.first_name,from.last_name].filter(Boolean).join(' '),contact:from.username?'@'+from.username:String(from.id),telegram:chat,isOwner:false};const created=await createOrder(a,{...draft,customer:a.name,contact:a.contact},'Direct Bot');const id=created.id;await notifyOwner(id);await getDb().delete(botSessions).where(eq(botSessions.chatId,chat));await say(chat,`Order received\n${s.name}\nOrder ${id.slice(0,11)}\n\nThe K9 owner will review your brief and confirm the quote. Use /orders to check progress.`);return json({ok:true});}
if(draft&&text&&!text.startsWith('/')){if(text.length>5000){await say(chat,'Please keep your message under 5,000 characters.');return json({ok:true});}if(draft.step==='details'){draft.details=text;draft.step='budget';await session(chat,draft);await say(chat,'What budget do you have in mind? Include a currency, or send “To discuss”.');}else if(draft.step==='budget'){if(text.length>100){await say(chat,'Please keep the budget under 100 characters.');return json({ok:true});}draft.budget=text;draft.step='deadline';await session(chat,draft);await say(chat,'When do you need it? Send a date or “Flexible”.');}else if(draft.step==='deadline'){if(text.length>100){await say(chat,'Please keep the deadline under 100 characters.');return json({ok:true});}draft.deadline=text;draft.step='confirm';await session(chat,draft);const s=(await catalog()).find(s=>s.id===draft.serviceId);await say(chat,`Review your order\n\nService: ${s?.name||'Custom'}\nBrief: ${draft.details.slice(0,2500)}\nBudget: ${draft.budget}\nDeadline: ${draft.deadline}\n\nA final quote is confirmed after review.`,{inline_keyboard:[[{text:'Confirm order',callback_data:'confirm'},{text:'Cancel',callback_data:'cancel'}]]});}return json({ok:true});}
await say(chat,'Use /services to browse, /order to start a project, or /orders to track your orders.');return json({ok:true});
}catch{console.error('K9 webhook handler failed');if(claimedUpdate&&updateId!==undefined)await getDb().delete(webhookUpdates).where(eq(webhookUpdates.id,updateId));return json({error:'Please retry'},500);}}
