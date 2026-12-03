import {boostFulfillment,providerBoostStatus,sendBoost} from '../../../../lib/booster-server';
import {ApiError,error,json,owner,readBody,textField} from '../../../../lib/server';
const orderId=(value:unknown)=>{
 const id=textField(value,39,true);
 if(!/^K9-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))throw new ApiError(400,'Invalid order.');
 return id;
};
export async function GET(request:Request){
 try{
  await owner(request);
  const query=new URL(request.url).searchParams;
  const id=orderId(query.get('id'));
  return json(query.get('status')==='provider'?await providerBoostStatus(id):{fulfillment:await boostFulfillment(id)});
 }catch(cause){return error(cause);}
}
export async function POST(request:Request){
 try{
  const a=await owner(request),b=await readBody(request),id=orderId(b.id);
  if(b.confirmProviderCharge!==true||!Number.isSafeInteger(b.version))throw new ApiError(400,'Confirm provider submission explicitly.');
  return json({fulfillment:await sendBoost(a,id,Number(b.version))});
 }catch(cause){return error(cause instanceof ApiError?cause:new Error('Booster provider submission could not be confirmed.'));}
}
