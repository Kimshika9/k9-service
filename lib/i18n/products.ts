const en = {
  title: 'Products', subtitle: 'Buy ready-made digital products at a fixed price. Your purchase unlocks as soon as K9 verifies your KBZPay payment.',
  ready: 'Ready-made products', empty: 'No products are published yet.', busy: 'Loading…', retry: 'Try again',
  buy: 'Buy now', continue: 'Continue in Telegram', unavailable: 'KBZPay is currently unavailable.',
  checkingOut: 'Opening checkout…', available: 'Your product is ready', viewOrder: 'My orders',
  download: 'Download as text', copy: 'Copy content', copied: 'Copied', copyError: 'Could not copy.',
  open: 'Open product', verifying: 'Your product unlocks when your transfer is verified.',
  create: 'New product', edit: 'Edit', editProduct: 'Edit product', list: 'Products and delivery', name: 'Product name',
  description: 'Public description', price: 'Price in MMK', state: 'Publication state',
  deliveryType: 'Delivery format', text: 'Text or prompt', link: 'Private HTTPS link', delivery: 'Private delivery content',
  privateNote: 'Only buyers with a verified payment can access this delivery.',
  save: 'Save product', publish: 'Publish product', discard: 'Cancel', saving: 'Saving…', saved: 'Product saved.',
  states: {draft:'Draft',published:'Published',archived:'Archived'}
};
// New Burmese copy needs native review.
const my: typeof en = {
  title: 'ပစ္စည်းများ', subtitle: 'အသင့်သုံး ဒစ်ဂျစ်တယ်ပစ္စည်းတွေကို သတ်မှတ်ဈေးနဲ့ ဝယ်နိုင်ပါတယ်။ KBZPay ငွေလွှဲ အတည်ပြုပြီးတာနဲ့ ရယူနိုင်ပါတယ်။',
  ready: 'အသင့်သုံး ပစ္စည်းများ', empty: 'ရောင်းချနေတဲ့ ပစ္စည်း မရှိသေးပါ။', busy: 'ဖွင့်နေပါတယ်…', retry: 'ထပ်စမ်းရန်',
  buy: 'ဝယ်ယူရန်', continue: 'Telegram မှာ ဆက်ဝယ်ရန်', unavailable: 'လောလောဆယ် KBZPay နဲ့ ပေးချေလို့မရသေးပါ။',
  checkingOut: 'ငွေချေဖို့ ပြင်ဆင်နေပါတယ်…', available: 'ဝယ်ထားတဲ့ ပစ္စည်း ရယူနိုင်ပါပြီ', viewOrder: 'အော်ဒါများ',
  download: 'စာသားဖိုင် သိမ်းရန်', copy: 'စာသား ကူးရန်', copied: 'ကူးယူပြီးပါပြီ', copyError: 'ကူးယူမရပါ။',
  open: 'ပစ္စည်း ဖွင့်ရန်', verifying: 'ငွေလွှဲ အတည်ပြုပြီးတာနဲ့ ပစ္စည်းရယူနိုင်ပါမယ်။',
  create: 'ပစ္စည်းအသစ် ထည့်ရန်', edit: 'ပြင်ရန်', editProduct: 'ပစ္စည်း ပြင်ရန်', list: 'ပစ္စည်းများနှင့် ပေးပို့မှု', name: 'ပစ္စည်းအမည်',
  description: 'အများမြင် ဖော်ပြချက်', price: 'ဈေးနှုန်း (ကျပ်)', state: 'ထုတ်ပြမယ့် အခြေအနေ',
  deliveryType: 'ပေးပို့မယ့် ပုံစံ', text: 'စာသား သို့မဟုတ် Prompt', link: 'သီးသန့် HTTPS လင့်ခ်', delivery: 'ဝယ်သူရမယ့် အကြောင်းအရာ',
  privateNote: 'ငွေလွှဲ အတည်ပြုပြီးတဲ့ ဝယ်သူပဲ ဒီအကြောင်းအရာကို ကြည့်နိုင်ပါတယ်။',
  save: 'သိမ်းရန်', publish: 'ရောင်းချရန်', discard: 'ပယ်ဖျက်ရန်', saving: 'သိမ်းနေပါတယ်…', saved: 'သိမ်းပြီးပါပြီ။',
  states: {draft:'မူကြမ်း',published:'ရောင်းချနေသည်',archived:'ပိတ်ထားသည်'}
};
export const productCopy = {EN: en, MM: my};
