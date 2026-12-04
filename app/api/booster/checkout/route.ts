import {boosterWebIdentity} from '../../../../lib/booster-web-login';
import {boosterAccountEnabled} from '../../../../lib/booster-account';
import {buyBoost} from '../../../../lib/booster-server';
import {ApiError,customer,error,json,readBody} from '../../../../lib/server';
import {notifyOwner} from '../../../../lib/telegram';
export async function POST(request:Request){
 try{
  const user=boosterAccountEnabled()?await boosterWebIdentity(request):await customer(request);
  if(!user)throw new ApiError(401,'Use the standalone K9 website to access Booster balance.');
  const order=await buyBoost(user,await readBody(request));
  try{await notifyOwner(order.id);}catch{/* existing owner dashboard still shows the order */}
  return json({order},201);
 }catch(cause){return error(cause instanceof ApiError?cause:new Error('Booster checkout failed.'));}
}
