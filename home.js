import {request,esc as e,money as brl,numeric} from './api.js';
import {icon} from './icons.js';
import {isSale} from './lucro.js';
import {outlook,compareSeries,hourSeries,mountEvolution,mountDonut} from './graficos.js';
import {openSales} from './sales.js';
import {loadToday,inviteDevice,alertStrip,recentTable,stockAlerts,markNews} from './operacao.js';
import {fold} from './recolher.js';
import {countUp,stagger,animate} from './motion.js';

const channelNames={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'};
const dayOf=value=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date(value));
const daysAgo=n=>dayOf(Date.now()-n*86400000);
const whole=v=>new Intl.NumberFormat('pt-BR').format(v);
const plural=(n,one,many)=>`${whole(n)} ${n===1?one:many}`;
// Cada fatia é um pedaço de tecido; a ordem é a mesma da conta do pedido.
const slices=[['cost','Produto'],['fees','Taxas'],['shipping','Envio'],['tax','Imposto'],['ads','Anúncios'],['profit','Sobra']];

const ranges=[['hoje','Hoje'],['ontem','Ontem'],['2','Últimos 3 dias'],['6','Últimos 7 dias'],['29','Últimos 30 dias'],['89','Últimos 90 dias']];
// Ao abrir o sistema, começa sempre em hoje; a escolha vale até fechar.
let range='hoje';
/** Datas do período escolhido e do anterior, de mesmo tamanho. */
export function spanOf(id,ago=daysAgo){const single=id==='hoje'||id==='ontem',size=single?1:Number(id)+1,end=id==='ontem'?1:0;return {size,from:ago(end+size-1),to:ago(end),oldFrom:ago(end+2*size-1),oldTo:ago(end+size)}}
/** O dia de hoje ainda não acabou: em períodos curtos, o anterior conta só até a mesma hora. */
export function untilSameHour(orders,size,now=Date.now()){const kept=orders.filter(o=>Date.parse(o.ordered_at)<=now-size*86400000),valid=kept.filter(isSale);return {orders:kept,summary:{orders:valid.length,revenue:valid.reduce((s,o)=>s+Number(o.revenue||0),0)}}}
export const renderHome=header=>header('Visão geral','Acompanhe as vendas, os canais e o estoque da sua loja.',`<label class="picker">${icon('Calendar')}<span class="sales-hidden">Período</span><select id="home-range">${ranges.map(([id,label])=>`<option value="${id}" ${id===range?'selected':''}>${label}</option>`).join('')}</select></label>`,'Painel da loja')+`<div id="home-view"><div id="home-push"></div><div id="home-today"></div><div id="home-body">${skeleton}</div></div>`;
const skeleton=`<div class="metrics" aria-hidden="true">${'<div class="metric skeleton"><i></i><i></i><i></i></div>'.repeat(4)}</div><p class="sales-hidden" role="status">Buscando suas vendas…</p><div class="home-grid" aria-hidden="true"><div class="card skeleton is-tall"><i></i><i></i></div><div class="card skeleton is-tall"><i></i><i></i></div></div>`;
// Com quase nada no período anterior, a porcentagem engana (7.200%): mostra o valor que era.
const against={hoje:['ontem até esta hora','vs. ontem até agora'],ontem:['anteontem','vs. anteontem']};
const trend=(now,before,show)=>{const [when,versus]=against[range]||['no período anterior','vs. anterior'];if(!(before>0))return `<span class="trend-text">sem vendas ${when}</span>`;const change=now/before-1,up=change>=0;if(change>5)return `<span class="trend is-up">${icon('TrendingUp')}Subiu</span><span class="trend-text">eram ${show(before)}</span>`;return `<span class="trend ${up?'is-up':'is-down'}">${icon(up?'TrendingUp':'TrendingDown')}${up?'+':'−'}${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(Math.abs(change)*100)}%</span><span class="trend-text">${versus}</span>`};
const profitFoot=s=>`<span class="trend-text">${s.orders?s.complete<s.orders?`Calculado em ${whole(s.complete)} de ${plural(s.orders,'pedido','pedidos')}`:`${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(Number(s.margin||0)*100)}% da venda`:Number(s.profit)<0?'Gasto do período, sem vendas':'Sem vendas no período'}</span>`;
const tile=(route,label,glyph,key,foot,tone='')=>`<a class="metric tile ${tone}" href="#${route}" data-go="${route}"><span class="metric-top">${label}</span><span class="tile-icon">${icon(glyph)}</span><strong data-count-up="${key}"></strong><span class="tile-foot">${foot}</span></a>`;

// Divide R$ 100 entre as fatias. No prejuízo não há sobra: a faixa mostra só os custos.
export function divide(summary){
 const base=Number(summary.complete_revenue);if(!(base>0))return null;
 const parts=slices.map(([key,label])=>({key,label,value:Number(summary[key]||0)/base*100})).filter(p=>p.value>0.005),left=Number(summary.profit)/base*100;
 return {left,parts,total:parts.reduce((sum,p)=>sum+p.value,0)};
}
function hero(summary){
 const cut=divide(summary);if(!cut)return '';
 return fold('home-cem',`<span class="fold-main"><b>De cada R$\u00a0100 vendidos, ${cut.left<0?'faltam':'sobram'} <span class="${cut.left<0?'sales-negative':''}">${brl(Math.abs(cut.left))}</span></b><small>Toque para ver para onde vai o resto</small></span>`,`<p class="subtitle">No período, com ${whole(summary.complete)} de ${plural(summary.orders,'pedido','pedidos')} com a conta completa.</p>
 <div class="cloth" aria-hidden="true">${cut.parts.map(p=>`<i class="cut cut-${p.key}" data-grow="${(p.value/cut.total).toFixed(5)}"></i>`).join('')}</div>
 <dl class="cloth-key">${cut.parts.map(p=>`<div><dt><i class="cut-${p.key}"></i>${p.label}</dt><dd>${brl(p.value)}</dd></div>`).join('')}</dl>`,false,'card');
}
function begin(summary){
 const waiting=summary?.orders>0;
 return `<section class="card cardpad home-hero"><h2>${waiting?'Falta pouco para ver quanto sobra de cada venda':'Veja aqui quanto sobra de cada venda'}</h2><p class="subtitle">${waiting?`${plural(summary.orders,'pedido chegou','pedidos chegaram')}, mas nenhum tem a conta completa.`:'Quando as plataformas estiverem conectadas, seus pedidos aparecem nesta página.'} Estes são os passos:</p>
 <ol class="home-steps"><li><button type="button" data-home="connections"><b>Conectar as plataformas</b><span>Mercado Livre, Shopee e TikTok Shop</span></button></li><li><button type="button" data-home="setup"><b>Informar imposto e taxas</b><span>O imposto vem do seu contador</span></button></li><li><button type="button" data-home="setup"><b>Informar o custo dos produtos</b><span>Quanto cada peça custa, com a embalagem</span></button></li></ol></section>`;
}
function attention(report,audit,ads,note=''){
 const count=name=>report.summary.situations[name]||0,rows=[];
 const add=(n,title,text,tab,filter='',bad=true,part='')=>{if(n)rows.push({title,text,tab,filter,bad,part})};
 const losses=report.orders.filter(o=>o.situation==='Prejuízo'),late=audit.rows.filter(r=>['Recebido a menos','Repasse atrasado','Cancelado com custo'].includes(r.finding)&&['open','claimed'].includes(r.review_status)),short=late.reduce((sum,r)=>sum+Math.min(0,Number(r.difference||0)),0);
 const red=ads.rows.filter(r=>['Dá prejuízo','Gastou sem vender'].includes(r.situation));
 add(losses.length,`${plural(losses.length,'pedido deu prejuízo','pedidos deram prejuízo')}`,`Perda de ${brl(Math.abs(losses.reduce((s,o)=>s+Number(o.profit),0)))}`,'report','Prejuízo',true,'vendas:pedidos');
 add(late.length,`${plural(late.length,'repasse para cobrar','repasses para cobrar')}`,short<0?`Faltam ${brl(Math.abs(short))}`:'Passou do prazo ou veio errado','audit','',true,'auditoria:repasses');
 add(red.length,`${plural(red.length,'campanha gasta mais do que rende','campanhas gastam mais do que rendem')}`,`${brl(red.reduce((s,r)=>s+Number(r.spend),0))} investidos`,'ads');
 const low=report.orders.filter(o=>o.situation==='Abaixo do mínimo'),often=new Map();for(const o of low)for(const i of o.items){const k=i.title||i.sku;if(k)often.set(k,(often.get(k)||0)+1)}const top=[...often].sort((a,b)=>b[1]-a[1])[0];
 add(low.length,`${plural(low.length,'pedido ficou','pedidos ficaram')} abaixo da margem mínima`,top?`Mais em ${e(top[0].slice(0,60))}. Reveja o preço ou o custo`:'Reveja o preço ou o custo','report','Abaixo do mínimo',false,'vendas:pedidos');
 add(count('Sem custo'),`${plural(count('Sem custo'),'pedido','pedidos')} sem custo do produto`,'Informe o custo para entrar no lucro','setup','',false,'custos:produtos');
 add(count('Sem imposto'),`${plural(count('Sem imposto'),'pedido','pedidos')} sem imposto`,'Informe o percentual do contador','setup','',false,'custos:taxas');
 return `<section class="card"><div class="cardhead"><div><h2>Para resolver</h2>${note?`<p>${note}</p>`:''}</div></div>${rows.length?`<ul class="home-todo">${rows.map(r=>`<li><button type="button" data-home="${r.tab}" data-part-of="${r.part}" data-filter="${e(r.filter)}" class="${r.bad?'is-bad':''}"><b>${r.title}</b><span>${r.text}</span></button></li>`).join('')}</ul>`:`<div class="empty"><h3>Nada pendente</h3><p>Nenhum prejuízo, repasse errado ou campanha no vermelho ${note?'nos últimos 30 dias':'neste período'}.</p></div>`}</section>`;
}
const monthName=d=>new Intl.DateTimeFormat('pt-BR',{month:'long',timeZone:'UTC'}).format(new Date(d));
function goalCard(g,editing=false){
 const o=outlook(g),name=monthName(g.month);
 if(editing||!g.goal)return `<section class="card cardpad goal"><h2>${g.goal?`Mudar a meta de ${name}`:`Quanto você quer vender em ${name}?`}</h2><form id="goal-form" novalidate><label class="sales-hidden" for="goal-value">Meta de vendas em reais</label><input id="goal-value" name="revenue" inputmode="decimal" placeholder="R$ 10.000,00" value="${g.goal?e(String(Number(g.goal)).replace('.',',')):''}"><button class="btn primary">Salvar meta</button>${g.goal?'<button type="button" class="btn" data-goal="cancel">Cancelar</button>':''}<p class="sales-error" role="alert" hidden></p></form></section>`;
 const done=o.share>=1,text=done?`Meta batida, com ${plural(o.left,'dia','dias')} pela frente.`:`${o.left?`Para chegar lá, venda ${brl(o.daily)} por dia até o fim do mês.`:`Faltam ${brl(Number(g.goal)-Number(g.sold))} hoje, o último dia.`} ${Number(g.sold)?`No ritmo atual, o mês fecha em ${brl(o.forecast)}.`:''}`;
 return `<section class="card cardpad goal"><div class="goal-head"><h2>Meta de ${name}</h2><button type="button" class="btn small" data-goal="edit">Mudar</button></div><p class="goal-line"><b>${brl(g.sold)}</b> de ${brl(g.goal)}</p><i class="bar goal-bar" role="progressbar" aria-label="Meta do mês" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,Math.round(o.share*100))}"><i data-width="${Math.min(100,o.share*100)}"></i></i><p class="subtitle">${Math.floor(o.share*100)}% da meta. ${text}</p></section>`;
}
export function mountGoal(box){
 let g=null;const paint=editing=>{box.innerHTML=goalCard(g,editing);for(const b of box.querySelectorAll('[data-width]'))b.style.width=b.dataset.width+'%';if(editing)box.querySelector('input')?.focus()};
 const load=()=>request('sales/goal').then(r=>{g=r;if(box.isConnected)paint(false)}).catch(()=>{});
 box.addEventListener('click',event=>{const b=event.target.closest('[data-goal]');if(b)paint(b.dataset.goal==='edit')});
 box.addEventListener('submit',async event=>{
  event.preventDefault();event.stopPropagation();const f=event.target,fail=text=>{const p=f.querySelector('.sales-error');p.textContent=text;p.hidden=false;f.elements.revenue.focus()},value=numeric(f.elements.revenue.value.replace(/[R$\s]/g,''));
  if(!(Number(value)>0)){fail('Informe um valor, como 10.000,00.');return}
  f.querySelector('button').disabled=true;try{await request('sales/goal',{month:g.month,revenue:value});delete f.dataset.dirty;await load()}catch(error){fail(error.message);f.querySelector('button').disabled=false}
 });
 load();
}
export const renderGoals=header=>header('Metas','Quanto você quer vender no mês e o que falta para chegar lá.')+'<div id="goals-view"><section class="card cardpad" role="status">Buscando a meta…</section></div>';
export function mountHome(root,state){
 const today=root.querySelector('#home-today'),body=root.querySelector('#home-body'),picker=document.querySelector('#home-range');let turn=0;
 inviteDevice(root.querySelector('#home-push'));
 loadToday().then(data=>{if(today.isConnected)today.innerHTML=alertStrip(data)}).catch(()=>{});
 root.addEventListener('click',event=>{
  const link=event.target.closest('[data-home]');if(link){openSales(link.dataset.home,link.dataset.filter||'',link.dataset.partOf||'');return}
  const go=event.target.closest('[data-go]');if(go&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey){event.preventDefault();window.dispatchEvent(new CustomEvent('icomm:navigate',{detail:{route:go.dataset.go}}))}
 });
 picker.addEventListener('change',()=>{range=picker.value;animate(body,[{opacity:1},{opacity:.45}],{duration:150,fill:'forwards'});load(false)});
 const company=state.finance.total>0?`<p class="home-company">As despesas da empresa somam <b>${brl(state.finance.total)}</b>. <a href="#finance">Ver despesas</a></p>`:'';
 // Larguras definidas por script: a política de segurança não aceita estilo no HTML.
 const size=()=>{for(const part of body.querySelectorAll('[data-grow]'))part.style.flexGrow=part.dataset.grow;for(const bar of body.querySelectorAll('[data-width]'))bar.style.width=bar.dataset.width+'%'};
 async function load(first){
  const current=++turn,{size:length,from,to,oldFrom,oldTo}=spanOf(range),brief=length<=3,single=length===1,period='?'+new URLSearchParams({from,to}),old='?'+new URLSearchParams({from:oldFrom,to:oldTo}),month='?'+new URLSearchParams({from:daysAgo(29),to:daysAgo(0)});
  // Pendências não somem em períodos curtos: olham sempre pelo menos 30 dias.
  const pending=brief?Promise.all([request('sales/report'+month),request('sales/audit'+month),request('sales/ads'+month+'&horas=0')]).catch(()=>null):null;
  const alive=()=>current===turn&&body.isConnected;
  try{
   const [report,past,audit,ads,stock,orders]=await Promise.all([request('sales/report'+period),request('sales/report'+old),brief?null:request('sales/audit'+period),brief?null:request('sales/ads'+period+'&horas=0'),request('ops/stock').catch(()=>null),request('ops/orders').catch(()=>null)]);if(!alive())return;if(orders)markNews(orders.events);
   const before=brief&&range!=='ontem'?untilSameHour(past.orders,length):past,quiet=!report.orders.length&&!past.orders.length;
   // Dia sem venda não é loja nova: só mostra os primeiros passos se também não houve nada em 30 dias.
   const recent=quiet&&brief?await pending:null;if(!alive())return;
   animate(body,[{opacity:first?0:.45},{opacity:1}],{duration:260});
   if(quiet&&(!brief||recent&&!recent[0].orders.length)){body.innerHTML=begin()+company;return}
   const s=report.summary,b=before.summary,revenue=Number(s.revenue),average=s.orders?revenue/s.orders:0,oldAverage=b.orders?Number(b.revenue)/b.orders:0,low=stock?stock.stock.filter(i=>['low','out'].includes(i.level)).length:null;
   const values={revenue:[revenue,brl],orders:[Number(s.orders),v=>whole(Math.round(v))],average:[average,brl],profit:[Number(s.profit||0),brl],low:[low||0,v=>{const n=Math.round(v);return `${whole(n)} ${n===1?'produto':'produtos'}`}]};
   body.innerHTML=`<div class="metrics ${low===null?'':'home-five'}">${tile('sales','Receita bruta','DollarSign','revenue',trend(revenue,Number(b.revenue),brl))}${tile('sales','Lucro','Profit','profit',profitFoot(s),Number(s.profit)<0?'is-loss':'')}${tile('orders','Pedidos','ShoppingCart','orders',trend(Number(s.orders),Number(b.orders),v=>plural(v,'pedido','pedidos')))}${tile('sales','Ticket médio','Ticket','average',trend(average,oldAverage,brl))}${low===null?'':tile('stock','Estoque baixo','LowStock','low',`<span class="tile-link">Ver alertas de estoque ${icon('ArrowRight')}</span>`,'is-warn')}</div>
    <div class="home-grid"><section class="card cardpad"><div class="card-title"><div><h2>Evolução das vendas</h2><p>${single?'Receita bruta a cada 2 horas':'Receita bruta ao longo do período'}</p></div><div class="evo-key" aria-hidden="true"><span class="is-now">Atual</span><span>Anterior</span></div></div><div class="evo-box" id="evolution"></div></section>
    <section class="card cardpad"><div class="card-title"><div><h2>Vendas por canal</h2><p>Participação na receita bruta</p></div></div><div id="channels">${revenue?'':'<p class="data-note">Nenhuma venda neste período.</p>'}</div></section></div>
    <div class="home-grid is-even">${brief?'<div id="home-pending"></div>':attention(report,audit,ads)}<div id="home-goal"></div></div>
    <div class="home-grid">${orders?recentTable(orders.orders):''}${stock?stockAlerts(stock):''}</div>${hero(s)||(s.orders||!brief?begin(s):'')}${company}`;
   size();stagger(body.querySelectorAll('.tile'));
   for(const box of body.querySelectorAll('[data-count-up]')){const [value,format]=values[box.dataset.countUp];countUp(box,value,format)}
   mountEvolution(body.querySelector('#evolution'),single?hourSeries(report.orders,before.orders,range==='hoje'?new Date():null):compareSeries(report.orders,before.orders,from,to));
   pending?.then(found=>{const box=body.querySelector('#home-pending');if(box&&alive()&&found)box.outerHTML=attention(...found,'Últimos 30 dias')});
   if(revenue)mountDonut(body.querySelector('#channels'),s.channels.map(c=>({label:channelNames[c.channel],code:c.channel,value:Number(c.revenue)})).filter(c=>c.value>0).sort((x,y)=>y.value-x.value),'Receita total');
   mountGoal(body.querySelector('#home-goal'));
  }catch(error){if(alive()){animate(body,[{opacity:0},{opacity:1}],{duration:200});body.innerHTML=`<div class="errorbox sales-retry" role="alert"><p>As vendas não puderam ser carregadas. ${e(error.message)}</p><button type="button" class="btn small" id="home-retry">Tentar de novo</button></div>`;body.querySelector('#home-retry').addEventListener('click',()=>load(true))}}
 }
 load(true);
}
