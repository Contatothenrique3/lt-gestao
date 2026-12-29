import {icon} from './icons.js';
import {quick,sectionOf} from './nav.js';
import {esc,date} from './api.js';
import {openDialog,closeDialog,showToast} from './motion.js';
import {readSnapshot} from './offline-store.js';
import {mountSound} from './som.js';
mountSound();

const main=document.querySelector('#main');
let cloudMode=false;
window.addEventListener('icomm:storage-mode',event=>{cloudMode=event.detail.cloud;cacheReady=false;lastSavedAt=null;});
let offline=false,lastSavedAt=null,cacheReady=false,registration=null,installPrompt=null,requestedUpdate=false;
const status=document.createElement('div');status.className='connection-banner';status.hidden=true;status.setAttribute('role','status');
document.querySelector('.topbar').after(status);
const update=document.createElement('div');update.className='pwa-update';update.hidden=true;
update.innerHTML=`<div>${icon('RefreshCw')}<span>Uma nova versão do aplicativo está pronta.</span></div><button class="btn small" id="apply-update">Atualizar aplicativo</button>`;
status.after(update);
const installButton=document.createElement('button');installButton.id='install-app';installButton.className='btn small install-button';installButton.type='button';installButton.title='Instalar ou gerenciar aplicativo';installButton.setAttribute('aria-label','Instalar ou gerenciar aplicativo');installButton.innerHTML=icon('Smartphone')+'<span>Instalar</span>';
document.querySelector('.topright').prepend(installButton);
const mobile=document.createElement('nav');mobile.className='mobile-navigation';mobile.setAttribute('aria-label','Navegação do aplicativo');
mobile.innerHTML=quick.map(x=>`<a href="#${x.route}" data-mobile-route="${x.route}">${icon(x.glyph)}<span>${x.label}</span>${x.badge?`<b class="nav-badge" data-badge="${x.badge}" hidden></b>`:''}</a>`).join('')+`<button type="button" data-mobile-menu>${icon('Menu')}<span>Menu</span></button>`;
document.body.append(mobile);
const help=document.createElement('dialog');help.id='pwa-help';help.className='pwa-help';help.setAttribute('aria-labelledby','pwa-title');document.body.append(help);

function notify(text,error=false){showToast(document.querySelector('#toast'),text,error)}
function installed(){return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}
function local(){return ['localhost','127.0.0.1','[::1]'].includes(location.hostname)}
function activeNavigation(){
  const first=sectionOf(main.dataset.view||'overview').routes[0][0];
  for(const link of mobile.querySelectorAll('[data-mobile-route]')){
    if(link.dataset.mobileRoute===first)link.setAttribute('aria-current','true');else link.removeAttribute('aria-current');
  }
}
function responsiveTables(){
  for(const table of main.querySelectorAll('.tablewrap table')){
    if(table.closest('.comparison')||table.dataset.adapted)continue;
    const headers=[...table.querySelectorAll('thead th')].map(el=>el.textContent.trim());
    if(headers.length<3)continue;
    table.dataset.adapted='true';table.classList.add('mobile-records');
    table.setAttribute('role','table');
    for(const th of table.querySelectorAll('thead th')){th.scope='col';th.setAttribute('role','columnheader')}
    for(const row of table.querySelectorAll('tbody tr'))for(const [i,cell] of [...row.children].entries()){
      row.setAttribute('role','row');cell.setAttribute('role','cell');
      if(cell.colSpan>1)continue;
      cell.dataset.label=headers[i]||'';
      if(cell.querySelector('.rowactions,[data-action]'))cell.classList.add('record-actions');
    }
  }
  for(const wrap of main.querySelectorAll('.tablewrap')){wrap.tabIndex=0;wrap.setAttribute('aria-label','Dados da consulta')}
}
const writeSelectors='[data-action^="new-"],[data-action^="edit-"],[data-action^="delete-"],[data-action="save-quote"],[data-action="commit-import"],[data-action="preview-import"],[data-action="tariffs"],[data-action="audit"],#main form button[type="submit"],#main form button:not([type])';
function applyAvailability(){
  document.documentElement.dataset.connection=offline?'offline':'online';
  for(const button of document.querySelectorAll(writeSelectors)){
    if(offline&&!button.disabled){button.disabled=true;button.dataset.pwaDisabled='true';button.dataset.previousTitle=button.title;button.title='Conecte-se ao servidor para usar esta ação.'}
    else if(!offline&&button.dataset.pwaDisabled){button.disabled=false;button.title=button.dataset.previousTitle||'';delete button.dataset.pwaDisabled;delete button.dataset.previousTitle}
  }
  const chip=document.querySelector('.local');
  if(chip){chip.innerHTML=`<span class="dot"></span>${offline?'Sem conexão':cloudMode?'Conectado':local()?'Local':'Conectado'}`;chip.title=offline?'Operações exigem conexão.':'Conectado ao servidor da operação'}
  status.hidden=!offline;
  if(offline)status.innerHTML=`${icon('WifiOff')}<div><strong>Você está em modo de consulta offline.</strong><span>${lastSavedAt?'Cópia de '+esc(date(lastSavedAt))+'. ':''}Conecte-se para cadastrar, calcular ou salvar alterações.</span></div>`;
}
let lastRoute=null;
new MutationObserver(()=>{activeNavigation();responsiveTables();applyAvailability();const route=main.dataset.view;if(route!==lastRoute){lastRoute=route;document.body.dataset.keyboard='closed'}}).observe(main,{childList:true,subtree:true});
window.addEventListener('icomm:data-mode',event=>{
  offline=event.detail.offline;
  if(event.detail.savedAt)lastSavedAt=event.detail.savedAt;
  if(event.detail.cacheReady!==undefined)cacheReady=event.detail.cacheReady;
  applyAvailability();if(help.open)renderHelp();
});
window.addEventListener('offline',()=>{offline=true;applyAvailability()});
window.addEventListener('online',()=>{notify('Conexão disponível. Atualize os dados para sincronizar a consulta.');checkConnection()});
async function checkConnection(){
  try{const response=await (window.LT_NUVEM?fetch(LT_NUVEM.url+'/auth/v1/health',{cache:'no-store',headers:{apikey:LT_NUVEM.key}}):fetch('/api/health',{cache:'no-store'}));if(response.ok&&offline){notify('Servidor disponível. Toque em atualizar para carregar os dados atuais.')}}catch{}
}

// Tela cheia no celular: esconde a faixa de gestos, que em alguns aparelhos o Android pinta de branco.
// O navegador só aceita entrar em tela cheia depois de um toque; por isso ela volta no primeiro toque de cada abertura.
const wideKey='lt-tela-cheia';let leftByUser=false;
// Ligada por padrão no aplicativo instalado; no navegador, só para quem marcar. A escolha da pessoa sempre vale.
const openedAsApp=installed();if(openedAsApp)installButton.hidden=true;
const wants=()=>{let choice=null;try{choice=localStorage.getItem(wideKey)}catch{/* usa o padrão */}return choice===null?openedAsApp:choice==='1'};
const goWide=()=>document.documentElement.requestFullscreen({navigationUI:'hide'});
window.ltTelaCheia={possible:()=>Boolean(document.fullscreenEnabled)&&matchMedia('(pointer:coarse)').matches,on:wants,async set(on){
  try{localStorage.setItem(wideKey,on?'1':'0')}catch{/* vale só até fechar */}
  leftByUser=false;
  try{if(on)await goWide();else if(document.fullscreenElement)await document.exitFullscreen()}catch{notify('Este celular não permitiu a tela cheia.',true)}
}};
document.addEventListener('click',()=>{if(wants()&&!leftByUser&&!document.fullscreenElement&&window.ltTelaCheia.possible())goWide().catch(()=>{})},true);
// Quem sair com o gesto de voltar continua fora até abrir o aplicativo de novo.
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&!document.hidden)leftByUser=true});

function renderHelp(){
  const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const ready=Boolean(registration?.active&&cacheReady);
  help.innerHTML=`<div class="drawer-heading"><div><h2 id="pwa-title">${installed()?'Aplicativo instalado':'Instalar aplicativo'}</h2></div><button type="button" class="iconbtn" data-close-pwa aria-label="Fechar instalação">${icon('X')}</button></div>
    <p class="subtitle">Acesse sua operação pela tela de início, com interface adaptada ao seu aparelho.</p>
    ${local()?'<div class="notice amber"><div>Você está na versão local deste computador. Para usar em outros aparelhos, será necessário publicar o sistema em um endereço HTTPS. Os arquivos de publicação já estão preparados.</div></div>':''}
    ${installed()?'<p class="install-state">O LT Gestão já está aberto como aplicativo.</p>':isIOS?`<ol class="install-steps"><li>Abra o endereço do sistema no Safari.</li><li>Toque em <strong>Compartilhar</strong>.</li><li>Escolha <strong>Adicionar à Tela de Início</strong> e mantenha a opção de abrir como aplicativo, quando exibida.</li></ol>`:`<ol class="install-steps"><li>Use Chrome ou Edge em uma versão atual.</li><li>Toque em <strong>Instalar aplicativo</strong>, quando disponível, ou abra o menu do navegador.</li><li>Selecione <strong>Instalar</strong> ou <strong>Adicionar à tela inicial</strong>.</li></ol>`}
    ${installPrompt&&!installed()?'<button type="button" class="btn primary" id="native-install">Instalar neste aparelho</button>':''}
    <div class="pwa-readiness">${icon(ready?'CircleCheck':'Info')}<div><strong>${cloudMode?'Acesso protegido pela sua conta':ready?'Consultas offline prontas':'Preparando o acesso offline'}</strong><span>${cloudMode?'Os dados da empresa são consultados com autenticação no Supabase.':lastSavedAt?'Última cópia: '+esc(date(lastSavedAt)): 'Abra a operação conectado para guardar a primeira cópia.'}</span></div></div>
    <p class="hint">${cloudMode?'Nesta configuração Supabase, é necessário estar conectado para consultar e alterar os dados. A cópia offline local é apagada para proteger contas diferentes.':'Sem conexão, você pode consultar a última cópia salva. Cálculos e gravações exigem o servidor conectado. As cópias offline não substituem o backup da operação.'}</p>`;
}
async function showInstall(){renderHelp();openDialog(help)}
installButton.addEventListener('click',showInstall);
help.addEventListener('cancel',event=>{event.preventDefault();closeDialog(help)});
document.addEventListener('click',event=>{
  const closer=event.target.closest('[data-close-pwa]');if(closer){closeDialog(closer.closest('dialog')).then(activeNavigation);return}
  if(event.target.closest('[data-install-pwa]')){showInstall();return}
  if(event.target.closest('[data-mobile-menu]')){window.dispatchEvent(new CustomEvent('icomm:menu'));return}
  const route=event.target.closest('[data-mobile-route]');
  if(route&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();window.dispatchEvent(new CustomEvent('icomm:navigate',{detail:{route:route.dataset.mobileRoute}}));return}
  const exportLink=event.target.closest('a[href^="/api/export"]');if(exportLink&&offline){event.preventDefault();notify('Conecte-se ao servidor para exportar dados ou criar um backup.',true);return}
  if(event.target.closest('#native-install')&&installPrompt){const prompt=installPrompt;installPrompt=null;prompt.prompt();prompt.userChoice.then(()=>{if(help.open)renderHelp()});return}
});
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;if(help.open)renderHelp()});
window.addEventListener('appinstalled',()=>{installPrompt=null;installButton.title='Aplicativo instalado';if(help.open)renderHelp();notify('Aplicativo instalado neste aparelho.')});

document.querySelector('#apply-update').addEventListener('click',()=>{
  const dirty=document.querySelector('#modal[open],#main form[data-dirty="true"]');
  if(dirty){notify('Conclua ou cancele o formulário aberto antes de atualizar o aplicativo.');return}
  if(registration?.waiting){requestedUpdate=true;registration.waiting.postMessage({type:'ACTIVATE_UPDATE'})}
});
document.addEventListener('input',event=>{const form=event.target.closest('#main form,#modal form');if(form&&event.target.id!=='search')form.dataset.dirty='true'});
function offerUpdate(){if(registration?.waiting)update.hidden=false}
// Aviso tocado no celular: abre a área certa. Os endereços antigos (?tab=) continuam valendo.
const tabRoutes={vendas:'orders',lucro:'sales',pedidos:'orders',estoque:'stock',ajustes:'alerts',anuncios:'ads',recuperar:'ads',promocoes:'promos'};
const goTab=url=>{const area=new URL(url,location.href).searchParams.get('tab'),route=tabRoutes[area];if(route)window.dispatchEvent(new CustomEvent('icomm:navigate',{detail:{route,area}}))};
navigator.serviceWorker?.addEventListener('message',event=>{if(event.data?.type==='navigate')goTab(event.data.url)});
if('serviceWorker'in navigator&&window.isSecureContext){
  navigator.serviceWorker.register('./service-worker.js',{scope:'./',updateViaCache:'none'}).then(async reg=>{
    registration=reg;offerUpdate();
    reg.addEventListener('updatefound',()=>{const installing=reg.installing;installing?.addEventListener('statechange',()=>{if(installing.state==='installed'&&navigator.serviceWorker.controller)offerUpdate();if(help.open)renderHelp()})});
    await navigator.serviceWorker.ready;
    document.documentElement.dataset.pwaReady='true';if(help.open)renderHelp();
  }).catch(()=>{document.documentElement.dataset.pwaReady='unavailable'});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(requestedUpdate)location.reload();else if(help.open)renderHelp()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){registration?.update().catch(()=>{});if(offline)checkConnection()}});
}
readSnapshot().then(snapshot=>{if(snapshot){lastSavedAt=snapshot.savedAt;cacheReady=true}}).catch(()=>{});

let baselineHeight=window.visualViewport?.height||innerHeight;
function viewportChanged(){
  const height=window.visualViewport?.height||innerHeight;
  const editing=document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');
  if(!editing)baselineHeight=height;
  document.documentElement.style.setProperty('--app-visual-height',height+'px');
  document.body.dataset.keyboard=editing&&baselineHeight-height>150?'open':'closed';
}
window.visualViewport?.addEventListener('resize',viewportChanged);
window.addEventListener('resize',viewportChanged);
document.addEventListener('focusin',viewportChanged);document.addEventListener('focusout',()=>setTimeout(viewportChanged,0));
viewportChanged();activeNavigation();applyAvailability();
