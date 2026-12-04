import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { installUi } from './dsh-ui.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const home=path.join(os.homedir(),'.dsh','dsh-pet');
const rt=JSON.parse(fs.readFileSync(path.join(home,'standalone-runtime.json'),'utf8'));
const gateway=JSON.parse(fs.readFileSync(path.join(root,'.runtime/gateway.json'),'utf8'));
const token=fs.readFileSync(path.join(root,'.runtime/gateway-token'),'utf8').trim();
const file=path.join(home,'standalone-ai.json');
const backup=path.join(home,'standalone-ai.before-codex.json');
if(fs.existsSync(file)&&!fs.existsSync(backup)){
  fs.copyFileSync(file,backup);
  const identity=execFileSync('whoami.exe',['/user','/fo','csv','/nh'],{windowsHide:true,encoding:'utf8'});
  const sid=identity.match(/\bS-1-\d+(?:-\d+)+\b/)[0];
  execFileSync('icacls.exe',[backup,'/inheritance:r','/grant:r',`*${sid}:F`],{windowsHide:true,stdio:'ignore'});
}
const version=JSON.parse(fs.readFileSync(path.join(rt.pluginRoot,'package.json'),'utf8')).version;
const profile={protocol:'openai-compatible',baseUrl:`http://127.0.0.1:${gateway.port}/v1`,model:'codex-local'};
const settings=version==='0.3.8'?{...profile,apiKey:token,enabled:true,automaticWhispers:false,timeoutMs:60000}:{service:'custom',profiles:{custom:profile},keys:{CUSTOM_API_KEY:token},automaticWhispers:false,timeoutMs:60000};
const res=await fetch(`http://127.0.0.1:${rt.port}/standalone-ai/settings`,{method:'POST',headers:{'Content-Type':'application/json','X-DSH-Pet-Token':rt.token},body:JSON.stringify(settings)});
const result=await res.json();
if(!res.ok)throw Error(result.error||'DSH settings save failed');
if(installUi(rt.pluginRoot))await fetch(`http://127.0.0.1:${rt.port}/dsh-pet-7340/reload`,{method:'POST',headers:{'Content-Type':'application/json','X-DSH-Pet-Token':rt.token},body:'{}'});
console.log('DSH chat now routes to the signed-in local Codex; automatic AI whispers disabled.');
