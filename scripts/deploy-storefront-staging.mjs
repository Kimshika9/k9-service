import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { cloudflare } from './release-cloudflare.mjs';

const name = 'k9-service-storefront-preview';
const databaseName = 'k9-service-stage-20261110045452';
const expectedDatabaseId = 'f7fd5f66-5307-448b-a631-a23e6ecafcc7';
if (process.env.GITHUB_REF !== 'refs/heads/preview/k9-storefront') {
 throw new Error('This deploy command only runs on the isolated storefront preview branch.');
}
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const api = cloudflare({token:process.env.CLOUDFLARE_API_TOKEN,accountId});
const custom = await api('workers/subdomain',{label:'preview hostname lookup'});
if (!/^[a-z0-9-]+$/.test(custom?.subdomain ?? '')) throw new Error('No valid workers.dev subdomain.');
const host = 'https://' + name + '.' + custom.subdomain + '.workers.dev';
let db = (await api('d1/database?per_page=100',{label:'isolated database lookup'})).find(row=>row.name===databaseName);
if (db?.name !== databaseName || db.uuid !== expectedDatabaseId) {
 throw new Error('Refusing to bind a database that is not the isolated storefront database.');
}
const live = await api('workers/scripts/k9-service/settings',{label:'read production binding metadata'});
if (!live.bindings?.some(x=>x.type==='d1' && x.name==='DB' && x.id && x.id!==db.uuid)) throw new Error('Could not prove staging and production D1 are separate.');
const queries = async sql => api('d1/database/'+db.uuid+'/query',{method:'POST',label:'isolated staging SQL',body:{sql}});
const orderCount = await queries('SELECT COUNT(*) AS n FROM orders');
if (orderCount[0]?.results?.[0]?.n !== 0) throw new Error('Refusing to reuse staging while it contains orders.');
for(const file of ['0006_pretty_vengeance.sql','0007_ready_made_products.sql']) {
 const sql = await fs.readFile(path.join('drizzle',file),'utf8');
 for (const stmt of sql.split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean)) {
  const safe = stmt.replace(/^CREATE (TABLE|(?:UNIQUE )?INDEX) /,'CREATE $1 IF NOT EXISTS ').replace(/^INSERT INTO products /,'INSERT OR IGNORE INTO products ');
  if (!/^(CREATE (TABLE|(?:UNIQUE )?INDEX) IF NOT EXISTS |INSERT OR IGNORE INTO products )/.test(safe)) throw new Error('Unexpected storefront migration statement.');
  await queries(safe);
 }
}
const config = {
 name, account_id:accountId, main:'storefront-preview.js', compatibility_date:'2026-05-15',
 compatibility_flags:['nodejs_compat'], no_bundle:true,
 rules:[{type:'ESModule',globs:['**/*.js','**/*.mjs']}],
 assets:{directory:'../client'}, workers_dev:true, preview_urls:false,
 vars:{K9_PUBLIC_ORIGIN:host}, keep_vars:false,
 d1_databases:[{binding:'DB',database_name:databaseName,database_id:db.uuid,migrations_dir:'../../drizzle'}],
};
const p = path.resolve('dist/server/wrangler.staging.json');
await fs.access(path.resolve('dist/server/index.js'));
await fs.writeFile(path.resolve('dist/server/storefront-preview.js'),`
import app from './index.js';
export default {
 async fetch(request,env,ctx) {
  const noIndex = {"x-robots-tag":"noindex, nofollow"};
  if (!['GET','HEAD'].includes(request.method)) return Response.json({error:'This staging preview does not accept submissions or payments.'},{status:405,headers:{...noIndex,allow:'GET, HEAD'}});
  const response=await app.fetch(request,env,ctx);
  const headers=new Headers(response.headers);
  headers.set("x-robots-tag","noindex, nofollow");
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
 }
};`);
await fs.writeFile(p,JSON.stringify(config,null,2));
for (const args of [
 ['deploy','--config',p],
]) {
 const result = spawnSync('pnpm',['exec','wrangler',...args],{stdio:'inherit',env:{...process.env,CI:'true'}});
 if (result.error || result.status!==0) throw new Error('Isolated Wrangler staging command failed.');
}
for (const route of ['/', '/api/products', '/owner']) {
 let res;
 for(let attempt=0;attempt<12;attempt++) {
  try {res=await fetch(host + route,{signal:AbortSignal.timeout(10000)});} catch {res=undefined;}
  if(res?.ok || (res && ![404,502,503,504].includes(res.status))) break;
  if(attempt<11) await new Promise(resolve=>setTimeout(resolve,3000));
 }
 if(!res) throw new Error('Could not reach the staging rollout.');
 const body = await res.text();
 if (!res.ok || (route==='/'&&!body.includes('/products')) || (route==='/api/products'&&!res.headers.get('content-type')?.includes('application/json'))) {
  throw new Error('Staging verification failed for '+route+' (HTTP '+res.status+').');
 }
}
const write = await fetch(host + '/api/inquiries',{method:'POST',signal:AbortSignal.timeout(15000)});
if(write.status!==405 || !write.headers.get('x-robots-tag')?.includes('noindex')) throw new Error('Staging must stay read-only and unindexed.');
const health = await fetch(host + '/api/health',{signal:AbortSignal.timeout(25000)});
const state = await health.json();
if (state.checks?.database!==true || state.checks?.catalog!==true || state.checks?.botToken!==false) {
 throw new Error('Staging migrations are not ready: '+JSON.stringify(state.checks));
}
console.log('Staging storefront verified at '+host+' (no production credentials or data).');
if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'Staging storefront: '+host+'\n');
