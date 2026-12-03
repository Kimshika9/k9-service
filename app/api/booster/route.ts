import {catalogBoost,checkoutEnabled} from '../../../lib/booster-server';
import {error,json} from '../../../lib/server';
export const dynamic='force-dynamic';
export async function GET(){
 try{return json({services:await catalogBoost(),checkoutEnabled:checkoutEnabled()});}catch(cause){return error(cause);}
}
