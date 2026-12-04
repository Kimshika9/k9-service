import {boosterAccountEnabled,boosterBalance,startTopUp} from '../../../../lib/booster-account';
import {customer,error,json,readBody} from '../../../../lib/server';

export async function GET(request:Request){
 if(new URL(request.url).searchParams.get('availability')==='1')return json({enabled:boosterAccountEnabled()});
 try{return json(await boosterBalance(await customer(request)));}catch(e){return error(e);}
}
export async function POST(request:Request){
 try{return json({order:await startTopUp(await customer(request),await readBody(request))},201);}catch(e){return error(e);}
}
