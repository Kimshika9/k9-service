export const boosterId='k9-booster';
export const boosterName='K9 Booster';
export const platforms=['TikTok','Telegram','Facebook','Instagram'] as const;
export type BoostPlatform=typeof platforms[number];
export type BoostService={id:number;name:string;category:string;platform:BoostPlatform;min:number;max:number;rateUnits:number};
export type PublicBoostService=Omit<BoostService,'rateUnits'>;
export type BoostPrice={cost:number;markup:100|200|300;total:number};
export type BoostSnapshot={boosterOrder:true;service:PublicBoostService;quantity:number;cost:number;markup:number;total:number};

export function normalizeBoostService(raw:unknown):BoostService|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(x.type!=='Default'||typeof x.name!=='string'||typeof x.category!=='string')return null;
 if(!x.name.trim()||!x.category.trim())return null;
 const label=x.name+' '+x.category;
 const platform=platforms.find(name=>new RegExp('\\b'+name+'\\b','i').test(label));
 if(!platform||!/\b(likes?|views?|followers?|members?|reactions?|shares?)\b/i.test(label)||
 /moneti[sz]|watch\s*time|private|future|\bauto\b|bot[\s-]*(?:start|data)|verification|bypass|account|deleted|outline|vpn|test service|custom comments|ton views|official promote/i.test(label))return null;
 const id=Number(x.service),min=Number(x.min),max=Math.min(Number(x.max),1000000);
 if(![id,min,max].every(Number.isSafeInteger)||id<1||min<1||max<min||max===1)return null;
 const parsed=/^(\d{1,7})(?:\.(\d{1,6}))?$/.exec(String(x.rate));
 if(!parsed)return null;
 const rateUnits=Number(parsed[1])*1000000+Number((parsed[2]||'').padEnd(6,'0'));
 if(!Number.isSafeInteger(rateUnits)||rateUnits<1)return null;
 return {id,min,max,rateUnits,platform,name:x.name.trim().slice(0,220),category:x.category.trim().slice(0,120)};
}
export function boostPrice(service:BoostService,quantity:number):BoostPrice|null{
 if(!Number.isSafeInteger(quantity)||quantity<service.min||quantity>service.max)return null;
 const numerator=service.rateUnits*quantity;
 if(!Number.isSafeInteger(numerator))return null;
 const cost=Math.ceil(numerator/1_000_000_000);
 const markup=cost<=1000?100:cost<=5000?200:300;
 const total=cost+markup;
 if(total>1000000000)return null;
 return {cost,markup,total};
}
export function boostTarget(value:unknown,platform:BoostPlatform){
 if(typeof value!=='string'||value.length>500)return null;
 const domains:Record<BoostPlatform,string[]>={TikTok:['tiktok.com','www.tiktok.com','m.tiktok.com','vm.tiktok.com','vt.tiktok.com'],Telegram:['t.me'],Facebook:['facebook.com','www.facebook.com','m.facebook.com','fb.watch'],Instagram:['instagram.com','www.instagram.com']};
 try{
  const url=new URL(value.trim());
  if(url.protocol!=='https:'||url.port||url.username||url.password||!domains[platform].includes(url.hostname)||url.pathname==='/')return null;
  if(platform==='Telegram'&&!/^\/[A-Za-z][A-Za-z0-9_]{3,31}(?:\/\d+)?\/?$/.test(url.pathname))return null;
  if(platform==='Facebook'&&/^\/(?:login|checkpoint|recover|messages)(?:\/|\.|$)/i.test(url.pathname))return null;
  if(platform==='Instagram'&&/^\/(?:accounts|direct)(?:\/|$)/i.test(url.pathname))return null;
  url.hash='';
  return url.href;
 }catch{return null;}
}
export function boostSnapshot(value:string):BoostSnapshot|null{
 try{const s=JSON.parse(value) as BoostSnapshot;return s?.boosterOrder===true&&Number.isSafeInteger(s.service?.id)?s:null;}catch{return null;}
}
