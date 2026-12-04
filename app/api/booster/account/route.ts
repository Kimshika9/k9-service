import {boosterAccountEnabled,boosterNewTopUpsPaused,boosterBalance,startTopUp} from '../../../../lib/booster-account';
import {boosterWebIdentity,boosterWebReady,standaloneBooster} from '../../../../lib/booster-web-login';
import {ApiError,error,json,readBody} from '../../../../lib/server';

async function webCustomer(r:Request){
 const a=await boosterWebIdentity(r);
 if(!a)throw new ApiError(401,'Sign in from the standalone K9 website to use Booster balance.');
 return a;
}
export async function GET(request:Request){
 if(new URL(request.url).searchParams.get('availability')==='1')return json({enabled:boosterAccountEnabled()&&boosterWebReady()&&standaloneBooster(request),newTopUpsPaused:boosterNewTopUpsPaused()});
 try{return json(await boosterBalance(await webCustomer(request)));}catch(e){return error(e);}
}
export async function POST(request:Request){
 try{return json({order:await startTopUp(await webCustomer(request),await readBody(request))},201);}catch(e){return error(e);}
}
