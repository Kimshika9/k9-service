import {quoteBoost} from '../../../../lib/booster-server';
import {error,json,readBody} from '../../../../lib/server';
export async function POST(request:Request){
 try{
  const quote=await quoteBoost(await readBody(request));
  return json({total:quote.total,quantity:quote.quantity,currency:'MMK'});
 }catch(cause){return error(cause);}
}
