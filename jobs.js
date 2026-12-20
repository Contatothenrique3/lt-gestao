import {request,esc} from './api.js';
let config=null,records=[],timer=null,active=false,loading=false;
const labels={import_preview:'Revisão da planilha',import_commit:'Confirmação da importação',export:'Exportação / backup'};
const panel=document.createElement('details');panel.className='job-panel';panel.hidden=true;
panel.innerHTML='<summary>Histórico de importações e backups <span id="job-count"></span></summary><div id="job-list" aria-live="polite"></div><p class="hint">Após uma interrupção do servidor, use Retomar. Downloads ficam privados na sua conta.</p>';
export function mountJobHistory(container){
  if(backgroundEnabled()){
    panel.open=false;
    container.append(panel);
  }
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

export async function connectBackend(){
  const main=document.querySelector('#main');
  for(let attempt=0;attempt<7;attempt++){
    try{config=await request('config');return config;}catch(error){
      if(navigator.onLine===false||attempt===6)throw error;
      const message=main.querySelector('#loading-message');
      if(message)message.textContent='Conectando à operação… O servidor gratuito pode levar cerca de um minuto para iniciar.';
      await delay(2000);
    }
  }
}
export const backgroundEnabled=()=>config?.background_jobs===true;
function storageURL(value){
  const url=new URL(value),allowed=new URL(config.storage_origin);
  if(url.origin!==allowed.origin||url.protocol!=='https:'||!url.pathname.startsWith('/storage/v1/'))throw new Error('Endereço de arquivo não autorizado.');
  return url.href;
}
function paint(){
  panel.hidden=!active||!records.length;
  panel.querySelector('#job-count').textContent=records.some(t=>['queued','running'].includes(t.status))?'· em andamento':'';
  panel.querySelector('#job-list').innerHTML=records.map(t=>`<div class="job-row"><div><b>${esc(labels[t.kind])}</b><small>${esc(t.interrupted?'Processamento interrompido. Retome para conferir o resultado.':t.message)}</small></div><div class="actions">${t.status==='succeeded'&&t.kind==='export'?`<button class="btn small" data-job-download="${esc(t.id)}">Baixar arquivo</button>`:''}${t.status==='succeeded'&&t.kind==='import_preview'?`<button class="btn small" data-job-preview="${esc(t.result.batch_id)}">Ver revisão</button>`:''}${t.interrupted||t.status==='failed'?`<button class="btn small" data-job-resume="${esc(t.id)}">Retomar</button>`:''}</div></div>`).join('');
}
async function sync(){
  if(!active||loading)return;loading=true;
  try{
    records=await request('jobs');
    for(const task of records.filter(t=>t.status==='queued'))await request('jobs/'+task.id);
    paint();
  }finally{
    loading=false;clearTimeout(timer);
    if(active&&records.some(t=>['queued','running'].includes(t.status)))timer=setTimeout(()=>sync().catch(()=>{}),5000);
  }
}
export async function initializeJobs(){if(!backgroundEnabled())return;active=true;await sync();}
async function waitFor(id){
  try{for(;;){
    if(!active)throw new Error('Entre novamente para acompanhar a tarefa.');
    const task=await request('jobs/'+id);records=[task,...records.filter(t=>t.id!==id)].slice(0,30);paint();
    if(task.status==='succeeded')return task;
    if(task.status==='failed'||task.interrupted)throw new Error(task.message+' Para retomar, abra o histórico em Configurações.');
    await delay(3000);
  }}catch(error){clearTimeout(timer);if(active)timer=setTimeout(()=>sync().catch(()=>{}),5000);throw error;}
}
async function submit(kind,input){
  const id=crypto.randomUUID();await request('jobs',{id,kind,input});return waitFor(id);
}
export async function previewWorkbook(file){
  if(!backgroundEnabled()){
    const buffer=new Uint8Array(await file.arrayBuffer());let binary='';
    for(let i=0;i<buffer.length;i+=32768)binary+=String.fromCharCode(...buffer.subarray(i,i+32768));
    return request('import/preview',{filename:file.name,content:btoa(binary)});
  }
  const buffer=await file.arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',buffer);
  const sha256=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
  const input={filename:file.name,size:file.size,sha256};const upload=await request('uploads/prepare',input);
  if(!upload.existing){
    const body=new FormData();body.append('cacheControl','3600');body.append('file',file,file.name);
    const response=await fetch(storageURL(upload.url),{method:'PUT',body,credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(240000)});
    if(!response.ok){
      // A simultaneous immutable upload may have won. The worker verifies hash/size.
      const detail=await response.json().catch(()=>({}));
      if(!['Duplicate','409','400'].includes(String(detail.error||detail.statusCode)))throw new Error('O envio do arquivo não foi confirmado. Tente novamente.');
    }
  }
  const task=await submit('import_preview',input);return request('import/batch/'+task.result.batch_id);
}
export async function commitWorkbook(input){return backgroundEnabled()?(await submit('import_commit',input)).result:request('import/commit',input);}
async function download(id){
  const task=await request('jobs/'+id+'?download=1');const link=document.createElement('a');
  link.href=storageURL(task.download_url);link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';document.body.append(link);link.click();link.remove();
}
document.addEventListener('click',async event=>{
  const link=event.target.closest('a[href^="/api/export?"]'),control=event.target.closest('[data-job-download],[data-job-resume],[data-job-preview]');
  if(!active||(!link&&!control))return;event.preventDefault();
  const target=control||link;if(target.dataset.busy)return;target.dataset.busy='true';
  try{
    if(link){
      const query=new URL(link.href).searchParams;const task=await submit('export',{kind:query.get('kind'),entity:query.get('entity')||'scenarios'});await download(task.id);
    }else if(control.dataset.jobDownload)await download(control.dataset.jobDownload);
    else if(control.dataset.jobResume){await request('jobs/'+control.dataset.jobResume+'/resume',{});await waitFor(control.dataset.jobResume);window.dispatchEvent(new CustomEvent('icomm:job-complete'));}
    else window.dispatchEvent(new CustomEvent('icomm:job-preview',{detail:{id:control.dataset.jobPreview}}));
  }catch(error){window.dispatchEvent(new CustomEvent('icomm:job-error',{detail:{message:error.message}}));}
  finally{delete target.dataset.busy;}
});
window.addEventListener('icomm:authentication-required',()=>{active=false;records=[];clearTimeout(timer);paint();});
window.addEventListener('online',()=>{if(active)sync().catch(()=>{});});
