import {finishBoosterLogin} from '../../../../../lib/booster-web-login';
export async function GET(r:Request){return finishBoosterLogin(r);}
