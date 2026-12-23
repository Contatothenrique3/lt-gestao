import {request,esc} from './api.js';
import {logo} from './marcas.js';
import {clearSnapshot,readSnapshot} from './offline-store.js';
import {connectBackend} from './jobs.js';

let loaded=false;
function screen(content){document.querySelector('#main').innerHTML=`<section class="card cardpad auth-card">${content}</section>`;document.body.dataset.auth='required';}
function fail(text){const target=document.querySelector('#auth-error');if(target)target.textContent=text;}
function loginScreen(){screen(`<div class="auth-mark">${logo(212,55)}</div><h1>Entre no LT Gestão</h1><form id="cloud-login"><label for="auth-user">Usuário</label><input id="auth-user" name="email" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required><label for="auth-password">Senha</label><input id="auth-password" name="password" type="password" autocomplete="current-password" required><p id="auth-error" role="alert"></p><button class="btn primary" type="submit">Entrar</button></form><p class="hint">Sua senha não é guardada neste aplicativo.</p>`);}
function workspaceScreen(data){screen(`<span class="eyebrow">${esc(data.email)}</span><h1>Escolha sua operação</h1><p class="subtitle">Cada empresa mantém seus cadastros e histórico separados.</p><div class="workspace-choices">${data.workspaces.map(w=>`<button class="btn" data-workspace="${esc(w.id)}">${esc(w.name)}</button>`).join('')}</div><details ${data.workspaces.length?'':'open'}><summary>Criar uma operação</summary><form id="cloud-workspace"><label for="workspace-name">Nome da empresa ou operação</label><input id="workspace-name" name="name" maxlength="150" required><button type="submit" class="btn primary">Criar operação</button></form></details><p id="auth-error" role="alert"></p><button class="btn" id="cloud-logout">Sair da conta</button>`);}
async function loadSession(){
  try{
    const data=await request('auth/session');
    if(data.mode==='sqlite'){document.body.dataset.auth='local';return true;}
    window.dispatchEvent(new CustomEvent('icomm:storage-mode',{detail:{cloud:true}}));
    await clearSnapshot().catch(()=>{}); // Never expose an earlier local/user snapshot to a cloud identity.
    if(!data.workspace_id){workspaceScreen(data);return false;}
    document.body.dataset.auth='ready';
    document.querySelector('.workspace div').firstChild.textContent=(data.workspaces.find(w=>w.id===data.workspace_id)?.name||'Minha operação');
    document.querySelector('.workspace small').textContent=data.email;
    const switcher=document.querySelector('.workspace');switcher.setAttribute('role','button');switcher.tabIndex=0;switcher.setAttribute('aria-label','Escolher operação');switcher.title='Trocar de operação';
    let account=document.querySelector('#cloud-account');
    if(!account){account=document.createElement('button');account.id='cloud-account';account.className='btn small side-exit';account.type='button';account.textContent='Sair';account.title='Sair de '+data.email;document.querySelector('.side-foot').append(account);account.addEventListener('click',logout);}
    return true;
  }catch(error){if(error.authenticationRequired){window.dispatchEvent(new CustomEvent('icomm:storage-mode',{detail:{cloud:true}}));await clearSnapshot().catch(()=>{});loginScreen();return false;}const snapshot=await readSnapshot().catch(()=>null);if(snapshot&&snapshot.data.storage?.provider==='sqlite'){document.body.dataset.auth='local';return true;}throw error;}
}
async function logout(){await request('auth/logout',{});await clearSnapshot().catch(()=>{});location.reload();}
async function enter(id,create=false,name=''){await request('auth/workspace',{id,create,name});location.reload();}
document.addEventListener('submit',async event=>{
  if(!['cloud-login','cloud-workspace'].includes(event.target.id))return;
  event.preventDefault();event.stopImmediatePropagation();const form=event.target,button=form.querySelector('button');if(button.disabled)return;button.disabled=true;const fields=Object.fromEntries(new FormData(form));
  try{if(form.id==='cloud-login'){await request('auth/login',fields);form.reset();location.reload();}else await enter(null,true,fields.name);}catch(error){fail(error.message);}finally{button.disabled=false;}
},true);
document.addEventListener('click',event=>{const button=event.target.closest('[data-workspace],#cloud-logout');if(!button)return;if(button.disabled)return;button.disabled=true;(button.id==='cloud-logout'?logout():enter(button.dataset.workspace)).catch(error=>{button.disabled=false;fail(error.message);});});
document.addEventListener('click',event=>{if(event.target.closest('.workspace[role=button]'))request('auth/session').then(workspaceScreen).catch(error=>fail(error.message));});
document.addEventListener('keydown',event=>{if(event.target.matches('.workspace[role=button]')&&['Enter',' '].includes(event.key)){event.preventDefault();event.target.click();}});
window.addEventListener('icomm:authentication-required',()=>{if(loaded)loginScreen();});
export async function initializeSession(){await connectBackend();const ready=await loadSession();loaded=true;return ready;}
