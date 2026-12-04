import {catalogBoost,checkoutEnabled} from '../../../lib/booster-server';
import {boosterAccountEnabled} from '../../../lib/booster-account';
import {error,json} from '../../../lib/server';
export const dynamic='force-dynamic';
export async function GET(){
 try{return json({services:await catalogBoost(),checkoutEnabled:checkoutEnabled(),accountEnabled:boosterAccountEnabled()});}catch(cause){return error(cause);}
}
