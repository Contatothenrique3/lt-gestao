// Pedidos, estoque e avisos: as mesmas regras do Olist Notifica, sobre as mesmas tabelas.
import {request,esc as e,money as brl,numeric} from './api.js';
import {icon} from './icons.js';

const zone='America/Sao_Paulo',DAY=86400000;
const situations={0:'Aberto',1:'Faturado',2:'Cancelado',3:'Aprovado',4:'Preparando envio',5:'Enviado',6:'Entregue',7:'Pronto para envio',8:'Dados incompletos',9:'Não entregue'};
const pendingSet=new Set([0,1,3,4,7,8]);
const whole=v=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(Number(v||0));
const plural=(n,one,many)=>`${whole(n)} ${n===1?one:many}`;
const dayOf=v=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date(v));
const hour=v=>new Intl.DateTimeFormat('pt-BR',{timeZone:zone,hour:'2-digit',minute:'2-digit'}).format(new Date(v));
const shortDay=v=>new Intl.DateTimeFormat('pt-BR',{timeZone:zone,day:'2-digit',month:'2-digit'}).format(new Date(v));
const longDay=v=>{const t=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,weekday:'long',day:'numeric',month:'long'}).format(new Date(v));return t[0].toUpperCase()+t.slice(1)};
const small=new Set(['da','de','do','das','dos','e']);
const pretty=n=>{const s=String(n||'').replace(/\s+/g,' ').trim();return !s||s!==s.toUpperCase()?s:s.toLowerCase().split(' ').map((w,i)=>i&&small.has(w)?w:w[0].toUpperCase()+w.slice(1)).join(' ')};
const plain=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const channel=v=>/mercado\s*livre|mercadolivre|\bmeli\b|\bml\b/i.test(v||'')?'Mercado Livre':/shopee/i.test(v||'')?'Shopee':/tik\s*tok/i.test(v||'')?'TikTok Shop':String(v||'').trim()||'Outro canal';
// A Olist manda zero quando o valor do pedido ainda não chegou.
const value=o=>Number(o.valor)>0?brl(o.valor):'<span class="ops-muted">Sem valor</span>';

export const isPending=o=>pendingSet.has(Number(o.situacao));
// Envio agendado: o prazo cai três dias ou mais depois da compra.
export const isScheduled=o=>Boolean(o.data_limite&&o.criado_em)&&(Date.parse(dayOf(o.data_limite))-Date.parse(dayOf(o.criado_em)))/DAY>=3;
export function urgency(o,now=Date.now()){
 if(!isPending(o)||!o.data_limite)return 'normal';
 if(new Date(o.data_limite)<now)return 'late';
 return dayOf(o.data_limite)===dayOf(now)?'today':'normal';
}
export function dueText(o,now=Date.now()){
 if(!o.data_limite)return 'A Olist não informou o prazo';
 const hours=(new Date(o.data_limite)-now)/3600000,when=urgency(o,now);
 if(hours<0){const h=-hours;return h<1?`Atrasado há ${Math.max(1,Math.round(h*60))} min`:h<48?`Atrasado há ${Math.round(h)} h`:`Atrasado há ${Math.round(h/24)} dias`}
 if(when==='today')return isScheduled(o)?`Liberado hoje, despachar até ${hour(o.data_limite)}`:hours<1?`Despachar em ${Math.max(1,Math.round(hours*60))} min`:`Despachar até ${hour(o.data_limite)}`;
 if(isScheduled(o))return `Agendado, libera em ${shortDay(o.data_limite)}`;
 return dayOf(o.data_limite)===dayOf(now+DAY)?`Despachar amanhã, até ${hour(o.data_limite)}`:`Despachar até ${shortDay(o.data_limite)}`;
}
export function split(orders,now=Date.now()){
 const pending=orders.filter(isPending).sort((a,b)=>(a.data_limite||'9').localeCompare(b.data_limite||'9')),pick=u=>pending.filter(o=>urgency(o,now)===u);
 return {pending,late:pick('late'),today:pick('today'),rest:pick('normal')};
}
function checked(status){
 if(!status.olist_connected)return {text:'Olist desconectada. Os pedidos novos não estão chegando',bad:true};
 if(!status.last_poll_at)return {text:'A primeira conferência da Olist ainda não terminou.',bad:false};
 const minutes=Math.round((Date.now()-new Date(status.last_poll_at))/60000);
 // A conferência roda a cada 2 minutos; passou de 10, algo parou.
 return {text:`Olist conferida ${minutes<1?'agora':minutes<60?`há ${minutes} min`:`às ${hour(status.last_poll_at)} de ${shortDay(status.last_poll_at)}`}`,bad:minutes>10};
}
const mercadoText=m=>{if(!m?.last_sync_at)return '';const minutes=Math.round((Date.now()-new Date(m.last_sync_at))/60000);return m.status==='connected'?`. Mercado Livre conferido ${minutes<1?'agora':minutes<60?`há ${minutes} min`:`às ${hour(m.last_sync_at)} de ${shortDay(m.last_sync_at)}`}`:'. Mercado Livre desconectado: confira em Vendas, Conexões'};
const table=(head,rows)=>`<div class="tablewrap"><table><thead><tr>${head.map(([label,right])=>`<th scope="col"${right?' class="right"':''}>${label}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const blank=(title,text)=>`<div class="empty"><h3>${title}</h3><p>${text}</p></div>`;
const metric=(label,number,hint,tone='')=>`<div class="metric ${tone}"><div class="metric-top">${label}</div><strong>${number}</strong><p>${hint}</p></div>`;
const shell=(id,tabs,current)=>`<div id="${id}">${tabs?`<div class="tabs" role="group" aria-label="O que mostrar">${tabs.map(([key,label])=>`<button type="button" data-ops-tab="${key}" aria-pressed="${key===current}" class="${key===current?'selected':''}">${label}</button>`).join('')}</div>`:''}<p class="ops-status" role="status">Buscando dados…</p><div class="ops-content"></div></div>`;

let orderTab='send',stockTab='refill',channelFilter='',stockSearch='';
export const renderOrders=header=>header('Pedidos','O que precisa sair, em que prazo, e o que vendeu hoje.')+shell('orders-view',[['send','Para enviar'],['week','Últimos 7 dias'],['news','Novidades']],orderTab);
export const renderStock=header=>header('Estoque','Saldo da Olist e o que está acabando.')+shell('stock-view',[['refill','Para repor'],['all','Todos os produtos'],['moves','Movimentos']],stockTab);
export const renderAlerts=header=>header('Avisos','Escolha o que chega no celular e quando.')+shell('alerts-view');

const orderRow=o=>{const when=urgency(o);return `<tr class="ops-${when}"><td><b>Pedido ${e(o.numero)}</b><small>${channel(o.canal)}, ${shortDay(o.criado_em)}</small></td><td>${e(pretty(o.cliente))||'—'}</td><td>${isPending(o)?`<span class="ops-due ${when}">${dueText(o)}</span>`:'—'}</td><td><span class="sales-tag ${Number(o.situacao)===2?'bad':isPending(o)?'':'good'}">${o.label?e(o.label):situations[o.situacao]||`Situação ${e(o.situacao)}`}</span>${channel(o.canal)==='Mercado Livre'?`<small>${o.from_ml?'pelo Mercado Livre':'pela Olist'}</small>`:''}</td><td class="right">${value(o)}</td></tr>`};
const orderHead=[['Pedido'],['Cliente'],['Prazo'],['Situação'],['Valor',1]];
const orderCard=(title,rows,id='')=>rows.length?`<section class="card" ${id?`id="${id}" tabindex="-1"`:''}><div class="cardhead"><h2>${title} <span class="ops-count">${rows.length}</span></h2></div>${table(orderHead,rows.map(orderRow))}</section>`:'';
function ordersView({orders,events}){
 const now=Date.now(),s=split(orders,now),sold=orders.filter(o=>o.criado_em&&dayOf(o.criado_em)===dayOf(now)&&Number(o.situacao)!==2),total=sold.reduce((sum,o)=>sum+Number(o.valor||0),0),priced=sold.filter(o=>Number(o.valor)>0).length;
 const top=`<div class="metrics">${metric('Atrasados',s.late.length,s.late.length?'Enviar primeiro':'Nenhum',s.late.length?'is-bad':'')}${metric('Despachar hoje',s.today.length,s.today.length?`Até ${hour(s.today.at(-1).data_limite)}`:'Nenhum com prazo hoje')}${metric('Pendentes no total',s.pending.length,'Ainda não enviados')}${metric('Vendido hoje',brl(total),sold.length?`${plural(sold.length,'venda','vendas')}${priced?`, média de ${brl(total/priced)}`:''}${priced<sold.length?`. ${sold.length-priced} sem valor na Olist`:''}`:'Nenhuma venda ainda')}</div>`;
 if(orderTab==='send')return top+(s.pending.length?orderCard('Atrasados',s.late)+orderCard('Despachar hoje',s.today)+orderCard('Próximos',s.rest):`<section class="card">${blank('Nenhum pedido esperando envio','Os pedidos novos aparecem aqui até serem despachados.')}</section>`);
 if(orderTab==='week'){
  const days=new Map(),since=dayOf(now-6*DAY);
  for(const o of orders.filter(o=>o.criado_em&&dayOf(o.criado_em)>=since).sort((a,b)=>b.criado_em.localeCompare(a.criado_em)||Number(b.id)-Number(a.id))){const key=dayOf(o.criado_em);if(!days.has(key))days.set(key,[]);days.get(key).push(o)}
  return top+([...days].map(([key,list])=>orderCard(key===dayOf(now)?'Hoje':longDay(list[0].criado_em),list)).join('')||`<section class="card">${blank('Nenhum pedido nos últimos 7 dias','Confira se a Olist está conectada.')}</section>`);
 }
 const names=[...new Set(events.filter(x=>x.kind==='sale').map(x=>channel(x.data?.canal)))].sort();if(channelFilter&&!names.includes(channelFilter))channelFilter='';
 const list=events.filter(x=>!channelFilter||(x.kind==='sale'&&channel(x.data?.canal)===channelFilter));
 return top+`<section class="card"><div class="cardhead"><h2>O que chegou</h2></div>${names.length>1?`<div class="sales-filters" role="group" aria-label="Filtrar por canal">${['',...names].map(n=>`<button type="button" class="btn small ${channelFilter===n?'primary':''}" aria-pressed="${channelFilter===n}" data-ops-channel="${e(n)}">${n||'Todos'}</button>`).join('')}</div>`:''}${list.length?`<ul class="ops-feed">${list.map(feed).join('')}</ul>`:blank('Nada por aqui','As vendas e os cancelamentos aparecem assim que entram.')}</section>`;
}
function feed(x){
 const d=x.data||{},name=t=>d.cliente?String(t||'').replace(d.cliente,pretty(d.cliente)):t;
 const title=x.kind==='sale'?`Venda ${d.numero?`do pedido ${e(d.numero)}`:'nova'}`:x.kind==='cancel'?`Pedido ${e(d.numero||'')} cancelado`:e(x.title);
 const text=x.kind==='sale'?[channel(d.canal),name(x.body)].filter(Boolean).join(', '):x.kind==='cancel'?[d.canal&&channel(d.canal),pretty(d.cliente)].filter(Boolean).join(', '):x.body;
 const amount=['sale','cancel'].includes(x.kind)?`<b class="${x.kind==='cancel'?'sales-negative':''}">${Number(d.valor)?brl(Math.abs(d.valor)):'Sem valor'}</b>`:'';
 return `<li class="feed-${e(x.kind)}"><div><strong>${title}</strong>${text?`<p>${e(text)}</p>`:''}</div><div class="ops-side">${amount}<time datetime="${e(x.created_at)}">${dayOf(x.created_at)===dayOf(Date.now())?hour(x.created_at):shortDay(x.created_at)}</time></div></li>`;
}
export const minimum=(item,settings)=>settings.use_product_minimum&&Number(item.minimo)>0?Number(item.minimo):Number(settings.low_stock_threshold||0);
function stockView({stock,events,settings}){
 const out=stock.filter(i=>i.level==='out').length,low=stock.filter(i=>i.level==='low').length;
 const top=`<div class="metrics ops-three">${metric('Zerados',whole(out),out?'Sem nada para vender':'Nenhum',out?'is-bad':'')}${metric('Estoque baixo',whole(low),'No mínimo ou abaixo')}${metric('Produtos',whole(stock.length),`${whole(stock.reduce((s,i)=>s+Math.max(0,Number(i.disponivel)),0))} unidades disponíveis`)}</div>`;
 if(stockTab==='moves')return top+`<section class="card"><div class="cardhead"><h2>Movimentos recentes</h2></div>${events.length?`<ul class="ops-feed">${events.map(feed).join('')}</ul>`:blank('Nenhum movimento recente','Quando um produto acabar, ficar baixo ou for reposto, aparece aqui.')}</section>`;
 return top+`<section class="card"><div class="cardhead"><h2>${stockTab==='all'?'Todos os produtos':'Para repor'}</h2></div><div class="sales-tools"><input type="search" id="ops-search" placeholder="Buscar produto ou SKU" aria-label="Buscar produto ou SKU" value="${e(stockSearch)}"></div><div id="ops-stock">${stockRows({stock,settings})}</div></section>`;
}
// Ritmo dos últimos 30 dias. Sem venda no período, não há como prever.
export const daysLeft=i=>Number(i.sold)>0?Math.floor(Math.max(0,Number(i.disponivel))/(Number(i.sold)/30)):null;
export const refill=i=>Math.max(0,Math.ceil(Number(i.sold||0)-Math.max(0,Number(i.disponivel))));
const lasts=i=>{const d=daysLeft(i);return d===null?'—':d===0?'<span class="sales-negative">Acabou</span>':d>90?'Mais de 90 dias':`<span class="${d<=7?'sales-negative':''}">${plural(d,'dia','dias')}</span>`};
function stockRows({stock,settings}){
 const words=plain(stockSearch).split(/\s+/).filter(Boolean),rows=stock.filter(i=>(stockTab==='all'||['low','out'].includes(i.level)||(daysLeft(i)??99)<=15)&&words.every(w=>plain(`${i.nome} ${i.sku}`).includes(w)));
 if(!rows.length)return words.length?blank('Nenhum produto encontrado','Confira o nome ou o SKU.'):blank('Nada para repor','Todos estão acima do mínimo e duram mais de 15 dias.');
 if(stockTab!=='all')rows.sort((a,b)=>(daysLeft(a)??(a.level==='out'?0:60))-(daysLeft(b)??(b.level==='out'?0:60)));
 const label={out:['Zerado','bad'],low:['Baixo',''],ok:['Em dia','good'],ignored:['Sem controle','neutral']};
 return table([['Produto'],['Disponível',1],['Mínimo',1],['Vendeu em 30 dias',1],['Dura',1],['Repor para 30 dias',1],['Situação']],rows.map(i=>`<tr><td><b>${e(i.sku||'Sem SKU')}</b><small>${e(i.nome)}</small></td><td class="right"><b>${whole(i.disponivel)}</b></td><td class="right">${whole(minimum(i,settings))}</td><td class="right">${Number(i.sold)?whole(i.sold):'—'}</td><td class="right">${lasts(i)}</td><td class="right">${refill(i)?`<b>${whole(refill(i))}</b>`:'—'}</td><td>${i.level==='ok'&&(daysLeft(i)??99)<=15?'<span class="sales-tag">Acaba logo</span>':`<span class="sales-tag ${label[i.level]?.[1]??''}">${label[i.level]?.[0]||e(i.level)}</span>`}</td></tr>`));
}
function alertsView({settings:s}){
 const flag=(name,label)=>`<label class="ops-switch"><input type="checkbox" name="${name}" ${s[name]?'checked':''}><span>${label}</span></label>`;
 const input=(name,label,hint='',extra='inputmode="decimal"')=>`<div><label for="ops-${name}">${label}</label><input id="ops-${name}" name="${name}" value="${e(extra.includes('time')?s[name]||'':String(s[name]??'').replace('.',','))}" ${extra}>${hint?`<p class="hint">${hint}</p>`:''}</div>`;
 return `<section class="card cardpad" id="ops-device"><h2>Este aparelho</h2><p class="subtitle" id="ops-device-text">Conferindo…</p><div class="settings-tools"><button type="button" class="btn primary" data-ops-push="subscribe" hidden>${icon('Bell')}<span>Receber avisos aqui</span></button><button type="button" class="btn" data-ops-push="test-push" hidden>Enviar um teste</button><button type="button" class="btn" data-ops-push="unsubscribe" hidden>Parar de receber aqui</button></div></section>
 <form id="ops-alerts" class="card cardpad" novalidate><h2>Avisar quando</h2>${flag('notify_sales','Entrar uma venda')}${flag('notify_cancel','Um pedido for cancelado')}${flag('notify_low_stock','O estoque ficar baixo')}${flag('notify_out_of_stock','O estoque zerar')}${flag('notify_pending','Houver pedidos esperando envio')}${flag('notify_ads_hour','Começar o melhor horário para aumentar a verba dos anúncios')}${flag('notify_low_margin','Uma venda ficar abaixo da margem mínima ou der prejuízo')}${flag('notify_promo_end','Uma promoção ou inscrição estiver acabando (3 dias, 1 dia e 3 horas antes)')}<p class="hint">Faltando 3 horas para o prazo de despacho, o aviso chega separado.</p>
 <hr class="divider"><div class="formgrid">${input('pending_remind_hours','Resumo dos pendentes a cada (horas)')}${input('min_sale_value','Avisar vendas a partir de (R$)')}${input('low_stock_threshold','Estoque baixo com até (unidades)','Vale para produtos sem mínimo cadastrado na Olist.')}<div class="full">${flag('use_product_minimum','Usar o estoque mínimo cadastrado em cada produto')}</div>${input('quiet_start','Silêncio das','','type="time"')}${input('quiet_end','Silêncio até','Nesse horário os avisos chegam sem som.','type="time"')}</div><p class="sales-error" role="alert" hidden></p><div class="formactions"><button class="btn primary">Salvar avisos</button></div></form>`;
}

function mount(root,toast,{path,view,tabs,onTab,wire}){
 const content=root.querySelector('.ops-content'),line=root.querySelector('.ops-status');let data=null,timer=null,sequence=0;
 const paint=()=>{if(data)content.innerHTML=view(data)};
 const load=async(quiet=false)=>{
  const current=++sequence;
  try{const result=await request(path);if(current!==sequence||!root.isConnected)return;data=result;paint();const state=checked(data.status);line.textContent=state.text+mercadoText(data.mercado);line.classList.toggle('is-bad',state.bad);if(wire)wire(data);refreshBadges()}
  catch(error){if(current!==sequence||!root.isConnected)return;line.textContent='Não foi possível atualizar.';line.classList.add('is-bad');if(!quiet||!data)content.innerHTML=`<div class="errorbox sales-retry" role="alert"><p>${e(error.message)}</p><button type="button" class="btn small" data-ops-retry>Tentar de novo</button></div>`}
 };
 root.addEventListener('click',event=>{
  const tab=event.target.closest('[data-ops-tab]');
  if(tab){onTab(tab.dataset.opsTab);for(const b of root.querySelectorAll('[data-ops-tab]')){const on=b===tab;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on))}paint()}
  else if(event.target.closest('[data-ops-retry]'))load();
 });
 load();
 // Confere sozinho enquanto a tela está aberta, sem atrapalhar quem está digitando.
 if(tabs)timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);return}if(document.visibilityState==='visible'&&navigator.onLine&&!root.contains(document.activeElement?.matches('input')?document.activeElement:null))load(true)},30000);
 return {load,paint,get data(){return data}};
}
export function mountOrders(root,toast){
 let asking=false,asked=0;
 // Com a tela aberta, confere a situação no Mercado Livre a cada 5 minutos.
 const wire=async({mercado})=>{
  if(asking||mercado?.status!=='connected'||Date.now()-Math.max(asked,Date.parse(mercado.last_sync_at)||0)<5*60000)return;
  asking=true;asked=Date.now();try{await request('sales/situacoes',{});if(root.isConnected)await page.load(true)}catch{/* fica a última situação conhecida */}finally{asking=false}
 };
 const page=mount(root,toast,{path:'ops/orders',view:ordersView,tabs:true,onTab:id=>{orderTab=id},wire});
 root.addEventListener('click',event=>{const b=event.target.closest('[data-ops-channel]');if(b){channelFilter=b.dataset.opsChannel;page.paint();[...root.querySelectorAll('[data-ops-channel]')].find(x=>x.dataset.opsChannel===channelFilter)?.focus()}});
}
export function mountStock(root,toast){
 const page=mount(root,toast,{path:'ops/stock',view:stockView,tabs:true,onTab:id=>{stockTab=id}});
 root.addEventListener('input',event=>{if(event.target.id==='ops-search'){stockSearch=event.target.value;root.querySelector('#ops-stock').innerHTML=stockRows(page.data)}});
}

const bytes=text=>Uint8Array.from(atob((text+'='.repeat((4-text.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const canPush=()=>'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window&&window.isSecureContext;
const register=subscription=>request('ops/push',{action:'subscribe',subscription:subscription.toJSON(),ua:navigator.userAgent});
async function showDevice(root){
 const text=root.querySelector('#ops-device-text'),show=(...names)=>{for(const b of root.querySelectorAll('[data-ops-push]'))b.hidden=!names.includes(b.dataset.opsPush)};
 if(!canPush()){show();text.textContent=/iPhone|iPad/.test(navigator.userAgent)?'No iPhone, adicione o LT Gestão à Tela de Início e abra por lá para receber avisos.':'Este navegador não recebe avisos. Use o Chrome ou o Edge.';return}
 const subscription=await (await navigator.serviceWorker.ready).pushManager.getSubscription();
 if(Notification.permission==='denied'){show();text.textContent='Os avisos estão bloqueados. Libere as notificações deste site nas configurações do navegador.'}
 else if(subscription){show('test-push','unsubscribe');text.textContent='Os avisos chegam neste aparelho, mesmo com o app fechado.'}
 else{show('subscribe');text.textContent='Vendas, prazos e estoque ainda não chegam neste aparelho.'}
}
export function mountAlerts(root,toast){
 const page=mount(root,toast,{path:'ops/alerts',view:alertsView,wire:()=>showDevice(root).catch(()=>{})});
 root.addEventListener('click',async event=>{
  const button=event.target.closest('[data-ops-push]');if(!button)return;button.disabled=true;
  try{
   const action=button.dataset.opsPush,manager=(await navigator.serviceWorker.ready).pushManager;
   if(action==='subscribe'){
    if(await Notification.requestPermission()!=='granted')throw new Error('Para receber avisos, permita as notificações quando o navegador perguntar.');
    const {publicKey}=await request('ops/push');await register(await manager.getSubscription()||await manager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(publicKey)}));toast('Pronto. Os avisos vão chegar neste aparelho.');
   }else if(action==='unsubscribe'){const s=await manager.getSubscription();if(s){await request('ops/push',{action,endpoint:s.endpoint});await s.unsubscribe()}toast('Este aparelho não recebe mais avisos.')}
   else{await request('ops/push',{action});toast('Teste enviado. Ele chega em alguns segundos.')}
   await showDevice(root);
  }catch(error){toast(error.message,true)}finally{button.disabled=false}
 });
 root.addEventListener('input',event=>{const f=event.target.closest('#ops-alerts');if(f)f.querySelector('.sales-error').hidden=true});
 root.addEventListener('submit',async event=>{
  event.preventDefault();event.stopPropagation();const f=event.target,button=f.querySelector('button'),box=f.querySelector('.sales-error'),body={};if(button.disabled)return;
  for(const x of f.elements)if(x.name)body[x.name]=x.type==='checkbox'?x.checked:x.type==='time'?x.value:numeric(x.value.trim());
  button.disabled=true;button.textContent='Salvando…';
  try{await request('ops/alerts',body);delete f.dataset.dirty;toast('Avisos salvos.')}catch(error){box.textContent=error.message;box.hidden=false}finally{button.disabled=false;button.textContent='Salvar avisos'}
 });
}

// Contadores do menu e o bloco "Hoje" da tela inicial.
let counters=null;
export function paintBadges(){
 for(const [route,n,bad] of [['orders',counters?.pending||0,counters?.late],['stock',counters?.empty||0,counters?.empty]])for(const link of document.querySelectorAll(`[data-badge="${route}"]`)){
  link.textContent=n>99?'99+':n;link.hidden=!n;link.classList.toggle('is-bad',Boolean(bad));link.setAttribute('aria-label',route==='orders'?plural(n,'pedido pendente','pedidos pendentes'):plural(n,'produto zerado','produtos zerados'))}
}
let asked=0;
export async function loadToday(){const data=await request('ops/today'),s=split(data.orders);counters={pending:s.pending.length,late:s.late.length,empty:data.out};asked=Date.now();paintBadges();return {...data,...s}}
export function refreshBadges(){if(Date.now()-asked<25000)return;asked=Date.now();loadToday().catch(()=>{})}
export function clearBadges(){counters=null;asked=0;paintBadges()}
export function todayBlock(d){
 const state=checked(d.status),next=[...d.late,...d.today,...d.rest][0];
 const cell=(route,n,label,bad)=>`<a href="#${route}" class="${bad?'is-bad':''}"><b>${whole(n)}</b><span>${label}</span></a>`;
 return `<section class="today" aria-label="Para hoje"><div class="today-cells">${cell('orders',d.late.length,d.late.length===1?'pedido atrasado':'pedidos atrasados',d.late.length)}${cell('orders',d.today.length,'para despachar hoje')}${cell('orders',d.pending.length,d.pending.length===1?'pedido pendente':'pedidos pendentes')}${cell('stock',d.out,d.out===1?'produto zerado':'produtos zerados',d.out)}${cell('stock',d.low,'com estoque baixo')}</div><p class="${state.bad?'sales-negative':''}">${next?`Próximo: pedido ${e(next.numero)}, ${channel(next.canal)}. ${dueText(next)}. `:''}${state.text}.</p></section>`;
}
