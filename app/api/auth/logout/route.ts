import {clearBoosterWeb} from '../../../../lib/booster-web-login';
import {clearTelegramCookie} from '../../../../lib/telegram-session';
import {sameOrigin,error} from '../../../../lib/server';
export async function POST(request:Request){try{sameOrigin(request);const headers=new Headers({'Cache-Control':'no-store'});headers.append('Set-Cookie',clearTelegramCookie());headers.append('Set-Cookie',clearBoosterWeb());return new Response(null,{status:204,headers})}catch(e){return error(e)}}
