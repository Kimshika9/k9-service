import {startBoosterLogin} from '../../../../lib/booster-web-login';
export async function GET(r:Request){return startBoosterLogin(r);}
