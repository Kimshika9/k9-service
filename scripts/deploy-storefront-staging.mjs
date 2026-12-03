import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { cloudflare } from './release-cloudflare.mjs';

const name = 'k9-service-storefront-preview';
const databaseName = 'k9-storefront-preview-db';
if (process.env.GITHUB_REF !== 'refs/heads/preview/k9-storefront') {
 throw new Error('This deploy command only runs on the isolated storefront preview branch.');
}
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const api = cloudflare({token:process.env.CLOUDFLARE_API_TOKEN,accountId});
const custom = await api('workers/subdomain',{label:'preview hostname lookup'});
if (!/^[a-z0-9-]+$/.test(custom?.subdomain ?? '')) throw new Error('No valid workers.dev subdomain.');
const host = 'https://' + name + '.' + custom.subdomain + '.workers.dev';
let db = (await api('d1/database?per_page=100',{label:'isolated database lookup'})).find(row=>row.name===databaseName);
db ??= await api('d1/database',{method:'POST',label:'isolated database creation',body:{name:databaseName}});
if (db.name !== databaseName || !/^[a-f0-9-]{36}$/i.test(db.uuid ?? '')) {
 throw new Error('Refusing to bind a database that is not the isolated storefront database.');
}
const config = {
 name, account_id:accountId, main:'index.js', compatibility_date:'2026-05-15',
 compatibility_flags:['nodejs_compat'], no_bundle:true,
 rules:[{type:'ESModule',globs:['**/*.js','**/*.mjs']}],
 assets:{directory:'../client'}, workers_dev:true, preview_urls:false,
 vars:{K9_PUBLIC_ORIGIN:host}, keep_vars:false,
 d1_databases:[{binding:'DB',database_name:databaseName,database_id:db.uuid,migrations_dir:'../../drizzle'}],
};
const p = path.resolve('dist/server/wrangler.staging.json');
await fs.access(path.resolve('dist/server/index.js'));
await fs.writeFile(p,JSON.stringify(config,null,2));
for (const args of [
 ['d1','migrations','apply','DB','--remote','--config',p],
 ['deploy','--config',p],
]) {
 const result = spawnSync('pnpm',['exec','wrangler',...args],{stdio:'inherit',env:{...process.env,CI:'true'}});
 if (result.error || result.status!==0) throw new Error('Isolated Wrangler staging command failed.');
}
for (const route of ['/', '/api/products', '/owner']) {
 const res = await fetch(host + route,{signal:AbortSignal.timeout(25000)});
 const body = await res.text();
 if (!res.ok || (route==='/'&&!body.includes('/products')) || (route==='/api/products'&&!res.headers.get('content-type')?.includes('application/json'))) {
  throw new Error('Staging verification failed for '+route+' (HTTP '+res.status+').');
 }
}
const health = await fetch(host + '/api/health',{signal:AbortSignal.timeout(25000)});
const state = await health.json();
if (state.checks?.database!==true || state.checks?.catalog!==true || state.checks?.botToken!==false) {
 throw new Error('Staging migrations are not ready: '+JSON.stringify(state.checks));
}
console.log('Staging storefront verified at '+host+' (no production credentials or data).');
if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'Staging storefront: '+host+'\n');
