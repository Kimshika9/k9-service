import {catalogBoost,checkoutEnabled,instantBuyEnabled} from '../../../lib/booster-server';
import {boosterAccountEnabled} from '../../../lib/booster-account';
import {boosterWebReady,standaloneBooster} from '../../../lib/booster-web-login';
import {error,json} from '../../../lib/server';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{const accountEnabled=boosterAccountEnabled()&&boosterWebReady()&&standaloneBooster(request);return json({services:await catalogBoost(),checkoutEnabled:checkoutEnabled()&&(!boosterAccountEnabled()||accountEnabled),accountEnabled,instantBuy:accountEnabled&&instantBuyEnabled()});}catch(cause){return error(cause);}
}
