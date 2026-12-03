// New Burmese copy needs native review.
const copy = {
 home: 'k9digital.shop', language: 'ဘာသာစကား', explore: '3D ဖြင့် စူးစမ်းရန်', eyebrow: 'K9 စကြဝဠာ',
 title: 'K9 Orbit', intro: 'ဝန်ဆောင်မှု {count} မျိုးထဲက ကိုယ်လိုအပ်တာကို ရွေးပြီး ဘယ်လိုကူညီပေးနိုင်မလဲ ကြည့်ပါ။',
 edition: 'TON 618 အထူးပုံစံ',
 scene: 'TON 618 ကို အခြေခံထားတဲ့ တွင်းနက်နဲ့ ပတ်လည်က K9 ဝန်ဆောင်မှု အရာဝတ္ထုများ', enter: '3D ကို ချဲ့ရန်', close: '3D ပိတ်ရန်',
 zoomIn: 'ချဲ့ကြည့်ရန်', zoomOut: 'ချုံ့ကြည့်ရန်', reset: 'မူလမြင်ကွင်း', tour: 'လိုက်လံကြည့်ရှုရန်', next: 'နောက်တစ်ခု',
 finish: 'ပြီးဆုံးရန်', back: 'မူလမြင်ကွင်းသို့', quote: 'ဈေးနှုန်း မေးရန်', services: 'ဝန်ဆောင်မှု ရွေးပါ',
 defaultTitle: 'ဘယ်က စမလဲ', defaultCopy: 'အရာဝတ္ထုတစ်ခုကို နှိပ်ပါ သို့မဟုတ် စာရင်းထဲက ဝန်ဆောင်မှုကို ရွေးပါ။',
 fallback: 'ပုံသေမြင်ကွင်း။ အောက်ကစာရင်းမှ ဝန်ဆောင်မှုကို ရွေးနိုင်ပါသည်။',
 motion: 'လှုပ်ရှားမှု လျှော့ထားသဖြင့် ပုံသေမြင်ကွင်း ပြထားသည်။',
 instructions: 'လှည့်ရန် ဆွဲပါ။ ချဲ့ရန် ခလုတ်သုံးပါ။ လက်ချောင်းဖြင့် ချဲ့ချုံ့ရန် မြင်ကွင်းကို အရင်ချဲ့ပါ။',
 list: 'ဝန်ဆောင်မှုစာရင်း', catalogError: 'လက်ရှိ ဝန်ဆောင်မှုစာရင်းကို ရယူမရပါ။ ထပ်စမ်းကြည့်ပါ။',
 retry: 'ထပ်စမ်းရန်', empty: 'လောလောဆယ် ဝန်ဆောင်မှု မရှိပါ။',
 loading: '3D မြင်ကွင်း ပြင်ဆင်နေသည်…', count: (n:number,total:number)=>`အဆင့် ${n} / ${total}`,
};
export default copy;
export const serviceCopy: Record<string, {name:string;description:string}> = {
 'telegram-bot': {name:'Telegram Bot',description:'Telegram တွင် မေးခွန်းဖြေခြင်း၊ အလုပ်များ အလိုအလျောက်လုပ်ခြင်းနှင့် ဖောက်သည်များကို ကူညီခြင်းအတွက်။'},
 website: {name:'Website နှင့် Tools',description:'မိတ်ဆက်စာမျက်နှာမှ လုပ်ငန်းသုံး Dashboard အထိ ကိုယ်လိုအပ်သလို ဖန်တီးပါ။'},
 'mini-app': {name:'Telegram Mini App',description:'Telegram ထဲမှာပဲ ကတ်တလောက်ကြည့်ရန်၊ အော်ဒါတင်ရန်နှင့် စီမံရန်။'},
 'video-editing': {name:'ဗီဒီယို တည်းဖြတ်ခြင်း',description:'ကိုယ့်ဗီဒီယိုကို ကြည့်လို့ကောင်းပြီး မျှဝေလို့ရတဲ့ ပုံစံအဖြစ် တည်းဖြတ်ပါ။'},
 'digital-products': {name:'ဒစ်ဂျစ်တယ် ပစ္စည်းများ',description:'Project အတွက် အသုံးဝင်သော ဖိုင်များ၊ ဒီဇိုင်းပစ္စည်းများနှင့် ကိရိယာများ။'},
 custom: {name:'ကိုယ်ပိုင် Project',description:'အထက်ပါအမျိုးအစားတွေနဲ့ မကိုက်ညီတဲ့ စိတ်ကူးကို ပြောပြပါ။'},
};
