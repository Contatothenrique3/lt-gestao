import {request,esc as e,money as brl,pct,numeric} from './api.js';
import {icon} from './icons.js';
import {outlook} from './graficos.js';
import {openSales} from './sales.js';
import {loadToday,todayBlock} from './operacao.js';

const channelNames={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'};
const dayOf=value=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date(value));
const daysAgo=n=>dayOf(Date.now()-n*86400000);
const whole=v=>new Intl.NumberFormat('pt-BR').format(v);
const plural=(n,one,many)=>`${whole(n)} ${n===1?one:many}`;
// Cada fatia é um pedaço de tecido; a ordem é a mesma da conta do pedido.
const slices=[['cost','Produto'],['fees','Taxas'],['shipping','Envio'],['tax','Imposto'],['ads','Anúncios'],['profit','Sobra']];

export const renderHome=()=>`<div id="home-today"></div><div id="home-view"><section class="home-hero"><h1>Buscando suas vendas…</h1></section></div>`;

// Divide R$ 100 entre as fatias. No prejuízo não há sobra: a faixa mostra só os custos.
export function divide(summary){
 const base=Number(summary.complete_revenue);if(!(base>0))return null;
 const parts=slices.map(([key,label])=>({key,label,value:Number(summary[key]||0)/base*100})).filter(p=>p.value>0.005),left=Number(summary.profit)/base*100;
 return {left,parts,total:parts.reduce((sum,p)=>sum+p.value,0)};
}
function hero(summary){
 const cut=divide(summary);if(!cut)return '';
 return `<section class="home-hero"><h1>De cada R$\u00a0100 vendidos, ${cut.left<0?'faltam':'sobram'} <span class="${cut.left<0?'sales-negative':''}">${brl(Math.abs(cut.left))}</span></h1><p class="subtitle">Últimos 30 dias, com ${whole(summary.complete)} de ${plural(summary.orders,'pedido','pedidos')} com a conta completa.</p>
 <div class="cloth" aria-hidden="true">${cut.parts.map(p=>`<i class="cut cut-${p.key}" data-grow="${(p.value/cut.total).toFixed(5)}"></i>`).join('')}</div>
 <dl class="cloth-key">${cut.parts.map(p=>`<div><dt><i class="cut-${p.key}"></i>${p.label}</dt><dd>${brl(p.value)}</dd></div>`).join('')}</dl></section>`;
}
function begin(summary){
 const waiting=summary?.orders>0;
 return `<section class="home-hero"><h1>${waiting?'Falta pouco para ver quanto sobra de cada venda':'Veja aqui quanto sobra de cada venda'}</h1><p class="subtitle">${waiting?`${plural(summary.orders,'pedido chegou','pedidos chegaram')}, mas nenhum tem a conta completa.`:'Quando as plataformas estiverem conectadas, seus pedidos aparecem nesta página.'} Estes são os passos:</p>
 <ol class="home-steps"><li><button type="button" data-home="connections"><b>Conectar as plataformas</b><span>Mercado Livre, Shopee e TikTok Shop</span></button></li><li><button type="button" data-home="setup"><b>Informar imposto e taxas</b><span>O imposto vem do seu contador</span></button></li><li><button type="button" data-home="setup"><b>Informar o custo dos produtos</b><span>Quanto cada peça custa, com a embalagem</span></button></li></ol></section>`;
}
function attention(report,audit,ads){
 const count=name=>report.summary.situations[name]||0,rows=[];
 const add=(n,title,text,tab,filter='',bad=true)=>{if(n)rows.push({title,text,tab,filter,bad})};
 const losses=report.orders.filter(o=>o.situation==='Prejuízo'),late=audit.rows.filter(r=>['Recebido a menos','Repasse atrasado','Cancelado com custo'].includes(r.finding)&&['open','claimed'].includes(r.review_status)),short=late.reduce((sum,r)=>sum+Math.min(0,Number(r.difference||0)),0);
 const red=ads.rows.filter(r=>['Dá prejuízo','Gastou sem vender'].includes(r.situation));
 add(losses.length,`${plural(losses.length,'pedido deu prejuízo','pedidos deram prejuízo')}`,`Perda de ${brl(Math.abs(losses.reduce((s,o)=>s+Number(o.profit),0)))}`,'report','Prejuízo');
 add(late.length,`${plural(late.length,'repasse para cobrar','repasses para cobrar')}`,short<0?`Faltam ${brl(Math.abs(short))}`:'Passou do prazo ou veio errado','audit');
 add(red.length,`${plural(red.length,'campanha gasta mais do que rende','campanhas gastam mais do que rendem')}`,`${brl(red.reduce((s,r)=>s+Number(r.spend),0))} investidos`,'ads');
 const low=report.orders.filter(o=>o.situation==='Abaixo do mínimo'),often=new Map();for(const o of low)for(const i of o.items){const k=i.title||i.sku;if(k)often.set(k,(often.get(k)||0)+1)}const top=[...often].sort((a,b)=>b[1]-a[1])[0];
 add(low.length,`${plural(low.length,'pedido ficou','pedidos ficaram')} abaixo da margem mínima`,top?`Mais em ${e(top[0].slice(0,60))}. Reveja o preço ou o custo`:'Reveja o preço ou o custo','report','Abaixo do mínimo',false);
 add(count('Sem custo'),`${plural(count('Sem custo'),'pedido','pedidos')} sem custo do produto`,'Informe o custo para entrar no lucro','setup','',false);
 add(count('Sem imposto'),`${plural(count('Sem imposto'),'pedido','pedidos')} sem imposto`,'Informe o percentual do contador','setup','',false);
 return `<section class="card"><div class="cardhead"><h2>Para resolver</h2></div>${rows.length?`<ul class="home-todo">${rows.map(r=>`<li><button type="button" data-home="${r.tab}" data-filter="${e(r.filter)}" class="${r.bad?'is-bad':''}"><b>${r.title}</b><span>${r.text}</span></button></li>`).join('')}</ul>`:'<div class="empty"><h3>Nada pendente</h3><p>Nenhum prejuízo, repasse errado ou campanha no vermelho nos últimos 30 dias.</p></div>'}</section>`;
}
function pace(report){
 const valid=report.orders.filter(o=>o.situation!=='Cancelado');
 const line=(label,days)=>{const rows=valid.filter(o=>dayOf(o.ordered_at)>=daysAgo(days)),done=rows.filter(o=>['OK','Prejuízo','Abaixo do mínimo'].includes(o.situation));
  return `<tr><td><b>${label}</b></td><td class="right">${whole(rows.length)}</td><td class="right">${brl(rows.reduce((s,o)=>s+Number(o.revenue||0),0))}</td><td class="right">${done.length?brl(done.reduce((s,o)=>s+Number(o.profit),0)):'—'}</td></tr>`};
 const total=Number(report.summary.revenue);
 return `<section class="card"><div class="cardhead"><h2>Ritmo das vendas</h2></div><div class="tablewrap"><table><thead><tr><th>Período</th><th class="right">Pedidos</th><th class="right">Vendas</th><th class="right">Lucro</th></tr></thead><tbody>${line('Hoje',0)}${line('7 dias',6)}${line('30 dias',29)}</tbody></table></div>
 <div class="home-channels"><h3>Onde vendeu</h3>${report.summary.channels.map(c=>`<div><span>${channelNames[c.channel]}</span><i class="bar"><i data-width="${total?Number(c.revenue)/total*100:0}"></i></i><b>${brl(c.revenue)}</b><small>${c.margin===null?'sem margem ainda':`margem ${pct(c.margin)}`}</small></div>`).join('')}</div></section>`;
}

const monthName=d=>new Intl.DateTimeFormat('pt-BR',{month:'long',timeZone:'UTC'}).format(new Date(d));
function goalCard(g,editing=false){
 const o=outlook(g),name=monthName(g.month);
 if(editing||!g.goal)return `<section class="card cardpad goal"><h2>${g.goal?`Mudar a meta de ${name}`:`Quanto você quer vender em ${name}?`}</h2><form id="goal-form" novalidate><label class="sales-hidden" for="goal-value">Meta de vendas em reais</label><input id="goal-value" name="revenue" inputmode="decimal" placeholder="R$ 10.000,00" value="${g.goal?e(String(Number(g.goal)).replace('.',',')):''}"><button class="btn primary">Salvar meta</button>${g.goal?'<button type="button" class="btn" data-goal="cancel">Cancelar</button>':''}<p class="sales-error" role="alert" hidden></p></form></section>`;
 const done=o.share>=1,text=done?`Meta batida, com ${plural(o.left,'dia','dias')} pela frente.`:`${o.left?`Para chegar lá, venda ${brl(o.daily)} por dia até o fim do mês.`:`Faltam ${brl(Number(g.goal)-Number(g.sold))} hoje, o último dia.`} ${Number(g.sold)?`No ritmo atual, o mês fecha em ${brl(o.forecast)}.`:''}`;
 return `<section class="card cardpad goal"><div class="goal-head"><h2>Meta de ${name}</h2><button type="button" class="btn small" data-goal="edit">Mudar</button></div><p class="goal-line"><b>${brl(g.sold)}</b> de ${brl(g.goal)}</p><i class="bar goal-bar" role="progressbar" aria-label="Meta do mês" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,Math.round(o.share*100))}"><i data-width="${Math.min(100,o.share*100)}"></i></i><p class="subtitle">${Math.floor(o.share*100)}% da meta. ${text}</p></section>`;
}
function mountGoal(box){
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
export function mountHome(root,state){
 const today=document.querySelector('#home-today');
 loadToday().then(data=>{if(today.isConnected)today.innerHTML=todayBlock(data)}).catch(()=>{});
 root.addEventListener('click',event=>{const link=event.target.closest('[data-home]');if(link)openSales(link.dataset.home,link.dataset.filter||'')});
 const company=state.finance.total>0?`<p class="home-company">As despesas da empresa somam <b>${brl(state.finance.total)}</b>. <a href="#finance">Ver despesas</a></p>`:'';
 const show=html=>{if(!root.isConnected)return;root.innerHTML=html+company;
  // Larguras definidas por script: a política de segurança não aceita estilo no HTML.
  for(const part of root.querySelectorAll('[data-grow]'))part.style.flexGrow=part.dataset.grow;
  for(const bar of root.querySelectorAll('[data-width]'))bar.style.width=bar.dataset.width+'%'};
 const period='?'+new URLSearchParams({from:daysAgo(29),to:daysAgo(0)});
 Promise.all(['report','audit','ads'].map(name=>request(`sales/${name}${period}`))).then(([report,audit,ads])=>{
  if(!report.orders.length){show(begin());return}
  show((hero(report.summary)||begin(report.summary))+`<div id="home-goal"></div><div class="home-columns">${attention(report,audit,ads)}${pace(report)}</div>`);
  const goal=root.querySelector('#home-goal');if(goal)mountGoal(goal);
 }).catch(error=>show(`${begin()}<div class="notice"><span>${icon('Info')}</span><div><strong>As vendas não puderam ser carregadas</strong><p>${e(error.message)}</p></div></div>`));
}
