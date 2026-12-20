import {saveSnapshot,readSnapshot} from './offline-store.js';
import {cloud} from './nuvem.js';
let activeRequests=0;
let cloudMode=false;
window.addEventListener('icomm:storage-mode',event=>{cloudMode=event.detail.cloud});
function networkStatus(){window.dispatchEvent(new CustomEvent('icomm:network',{detail:{active:activeRequests}}))}
function mode(detail){window.dispatchEvent(new CustomEvent('icomm:data-mode',{detail}))}
async function fetchWithTimeout(url,options,ms){
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),ms);
  try{return await fetch(url,{...options,signal:controller.signal})}finally{clearTimeout(timer)}
}
export async function request(path,body,method='POST',idempotencyKey){
  activeRequests++;networkStatus();
  const writing=body!==undefined;
  try{
    if(writing&&navigator.onLine===false){mode({offline:true});throw new Error('Sem conexão. Esta operação exige o servidor e não foi enviada.')}
    let r;
    try{r=cloud?await cloud.respond(path,writing?method:'GET',body,idempotencyKey||undefined):await fetchWithTimeout('/api/'+path,{method:writing?method:'GET',headers:writing?{'Content-Type':'application/json','Idempotency-Key':idempotencyKey||crypto.randomUUID()}:{},body:writing?JSON.stringify(body):undefined},['migrate/local','verify/cloud'].includes(path)?900000:path.startsWith('import/')||path.startsWith('sales/sheet')?240000:30000);if(r.status>=500)throw new Error('Servidor temporariamente indisponível')}
    catch(error){
      if(!cloudMode&&!writing&&path==='state'){
        const snapshot=await readSnapshot().catch(()=>null);
        if(snapshot&&snapshot.data.storage?.provider!=='supabase'){mode({offline:true,savedAt:snapshot.savedAt});return snapshot.data}
      }
      mode({offline:true});
      throw new Error(writing?'A conexão foi interrompida. Atualize os dados para conferir se a operação foi concluída antes de tentar novamente.':'Sem conexão com o servidor. Conecte-se para carregar esta consulta.');
    }
    const j=await r.json();if(!r.ok){const error=new Error(j.error||'Não foi possível concluir a operação');if(r.status===401){error.authenticationRequired=true;cloudMode=true;window.dispatchEvent(new CustomEvent('icomm:authentication-required'));}throw error;}
    if(!writing&&path==='state'){
      cloudMode=j.storage?.provider==='supabase';
      const snapshot=cloudMode?null:await saveSnapshot(j).catch(()=>null);
      mode({offline:false,savedAt:snapshot?.savedAt,cacheReady:Boolean(snapshot)});
    }
    return j;
  }finally{activeRequests--;networkStatus()}
}
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const money=v=>v===null||v===undefined||v===''?'—':new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(v));
export const pct=v=>v===null||v===undefined||v===''?'—':new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:2}).format(Number(v));
export const numeric=v=>String(v??'').includes(',')?String(v).replaceAll('.','').replace(',','.'):String(v??'');
export const rate=v=>String(Number(numeric(v))/100);
export const date=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'';

// Na versão hospedada como página não há servidor para gerar arquivos: o próprio aparelho monta e baixa.
export const hosted=Boolean(cloud);
if(cloud)document.addEventListener('click',async event=>{
  const link=event.target.closest?.('a[href^="/api/"]');if(!link)return;
  event.preventDefault();event.stopImmediatePropagation();if(link.dataset.busy)return;link.dataset.busy='true';
  try{
    const url=new URL(link.getAttribute('href'),location.origin),made=await cloud.file(url.pathname.slice(5),url.searchParams),target=URL.createObjectURL(new Blob([made.text],{type:made.type+';charset=utf-8'}));
    const a=Object.assign(document.createElement('a'),{href:target,download:made.name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(target),60000);
  }catch(error){window.dispatchEvent(new CustomEvent('icomm:job-error',{detail:{message:error instanceof TypeError?'Sem conexão. O arquivo não foi gerado.':error.message}}))}
  finally{delete link.dataset.busy}
},true);
