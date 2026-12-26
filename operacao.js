// Pedidos, estoque e avisos: as mesmas regras do Olist Notifica, sobre as mesmas tabelas.
import {request,esc as e,money as brl,numeric} from './api.js';
import {icon,badge} from './icons.js';
import {mark,brandTag,codeOf} from './marcas.js';
import {fold,item,list as items,facts} from './recolher.js';
import {pausedCard} from './pausados.js';
import {soundOn,setSound,playSale,soundFile} from './som.js';
import {splitName} from './promo-grupos.js';
import {count,clear,search as searchBox,toggle,setToggle,sync} from './filtros.js';
import {openDialog,closeDialog,enter,stagger,animate} from './motion.js';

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
/** Do pedido mais novo para o mais antigo. A Olist só informa o dia, então o número do pedido desempata. */
export const newest=(a,b)=>String(b.criado_em||'').localeCompare(String(a.criado_em||''))||Number(b.id||0)-Number(a.id||0);
export function split(orders,now=Date.now()){
 const pending=orders.filter(isPending).sort(newest),pick=u=>pending.filter(o=>urgency(o,now)===u);
 return {pending,late:pick('late'),today:pick('today'),rest:pick('normal')};
}
function checked(status){
 if(!status.olist_connected)return {text:'Olist desconectada. Os pedidos novos não estão chegando',bad:true};
 if(!status.last_poll_at)return {text:'A primeira conferência da Olist ainda não terminou.',bad:false};
 const minutes=Math.round((Date.now()-new Date(status.last_poll_at))/60000);
 // A conferência roda a cada 2 minutos; passou de 10, algo parou.
 return {text:`Olist conferida ${minutes<1?'agora':minutes<60?`há ${minutes} min`:`às ${hour(status.last_poll_at)} de ${shortDay(status.last_poll_at)}`}`,bad:minutes>10};
}
const mercadoText=m=>{if(!m?.last_sync_at)return '';const minutes=Math.round((Date.now()-new Date(m.last_sync_at))/60000);return m.status==='connected'?`. Mercado Livre conferido ${minutes<1?'agora':minutes<60?`há ${minutes} min`:`às ${hour(m.last_sync_at)} de ${shortDay(m.last_sync_at)}`}`:'. Mercado Livre desconectado: confira em Integrações'};
const blank=(title,text)=>`<div class="empty"><div class="emptyicon">${icon('Inbox')}</div><h3>${title}</h3><p>${text}</p></div>`;
const metric=(label,number,hint,tone='')=>`<div class="metric ${tone}">${badge(label)}<div class="metric-top">${label}</div><strong>${number}</strong><p>${hint}</p></div>`;
const shell=(id,tabs,current)=>`<div id="${id}">${tabs?`<div class="tabs" role="group" aria-label="O que mostrar">${tabs.map(([key,label])=>`<button type="button" data-ops-tab="${key}" aria-pressed="${key===current}" class="${key===current?'selected':''}">${label}</button>`).join('')}</div>`:''}<p class="ops-status" role="status">Buscando dados…</p><div class="ops-content"></div></div>`;

let orderTab='send',stockTab='all',channelFilter='',stockSearch='',orderSearch='',lateOnly=false,lowOnly=false;
export const renderOrders=header=>header('Pedidos','O que precisa sair, em que prazo, e o que vendeu hoje.')+shell('orders-view',[['send','Para enviar'],['week','Últimos 7 dias'],['news','Novidades']],orderTab);
export const renderStock=header=>header('Estoque','Saldo da Olist e o que está acabando.')+shell('stock-view',[['all','Todos os produtos'],['refill','Para repor'],['moves','Movimentos']],stockTab);
export const renderAlerts=header=>header('Avisos','Escolha o que chega no celular e quando.')+shell('alerts-view');

const toneOf=o=>({2:'bad',5:'info',6:'good',9:'bad'})[Number(o.situacao)]??(/imprimir|aprovado|aberto|aguardando|pronto/i.test(o.label||situations[o.situacao]||'')?'neutral':'warn');
const statusTag=o=>`<span class="sales-tag ${toneOf(o)}">${o.label?e(o.label):situations[o.situacao]||`Situação ${e(o.situacao)}`}</span>`;
const channelTag=v=>{const name=channel(v);return brandTag(codeOf(name),e(name))};
/** Uma linha por pedido. Tocar mostra o resto. */
const orderRow=o=>{const code=codeOf(channel(o.canal)),due=isPending(o)?`<span class="ops-due ${urgency(o)}">${dueText(o)}</span>`:'';return item({icon:mark(code,'is-mid'),title:[`#${e(o.numero)}`,e(pretty(o.cliente))].filter(Boolean).join(' · '),sub:due||shortDay(o.criado_em),value:`<b>${value(o)}</b>`,note:statusTag(o),
 sheet:facts([['Pedido','#'+e(o.numero)],['Canal',channelTag(o.canal)],['Cliente',e(pretty(o.cliente))||'—'],['Data',shortDay(o.criado_em)],due&&['Prazo',due],['Situação',`${statusTag(o)}${code==='ML'?` <small>${o.from_ml?'pelo Mercado Livre':'pela Olist'}</small>`:''}`],['Valor',value(o)],o.marketplace_order_id&&['Número na plataforma',e(o.marketplace_order_id)]])})};
const orderCard=(title,rows)=>rows.length?`<section class="card"><div class="cardhead"><h2>${title} <span class="ops-count">${rows.length}</span></h2></div>${items(rows.map(orderRow),10,'pedidos')}</section>`:'';
/** Um dia por bloco: o mais recente aberto, os outros recolhidos. */
const dayFold=(key,title,rows,open)=>{const sold=rows.filter(o=>Number(o.situacao)!==2);return fold('dia-'+key,`<span class="fold-main"><b>${title}</b><small>${plural(rows.length,'pedido','pedidos')}</small></span><span class="fold-nums"><span><small>Vendido</small><b>${brl(sold.reduce((t,o)=>t+Number(o.valor||0),0))}</b></span></span>`,items(rows.map(orderRow),10,'pedidos'),open,'card')};
const channelsIn=d=>[...new Set([...d.orders.map(o=>channel(o.canal)),...d.events.filter(x=>x.kind==='sale').map(x=>channel(x.data?.canal))])].sort();
const wanted=()=>plain(orderSearch).split(/\s+/).filter(Boolean);
const ordersOn=()=>Boolean(orderSearch.trim()||channelFilter||(lateOnly&&orderTab!=='news'));
/** Pedidos (ou novidades) que passam pela busca, pelo canal e por "Só atrasados". */
function selected({orders,events},now=Date.now()){
 const words=wanted(),has=text=>words.every(w=>plain(text).includes(w));
 if(orderTab==='news')return events.filter(x=>(!channelFilter||(x.data?.canal&&channel(x.data.canal)===channelFilter))&&has([x.title,x.body,x.data?.numero,x.data?.cliente].join(' ')));
 const since=dayOf(now-6*DAY);
 return orders.filter(o=>(orderTab==='send'?isPending(o):o.criado_em&&dayOf(o.criado_em)>=since)&&(!channelFilter||channel(o.canal)===channelFilter)&&(!lateOnly||urgency(o,now)==='late')&&has([o.numero,o.cliente,o.label,channel(o.canal)].join(' ')));
}
const orderWords=()=>orderTab==='news'?['novidade','novidades']:['pedido','pedidos'];
function ordersView({orders,events}){
 const now=Date.now(),s=split(orders,now),sold=orders.filter(o=>o.criado_em&&dayOf(o.criado_em)===dayOf(now)&&Number(o.situacao)!==2),total=sold.reduce((sum,o)=>sum+Number(o.valor||0),0),priced=sold.filter(o=>Number(o.valor)>0).length;
 const top=`<div class="metrics">${metric('Atrasados',s.late.length,s.late.length?'Enviar primeiro':'Nenhum',s.late.length?'is-bad':'')}${metric('Despachar hoje',s.today.length,s.today.length?`Até ${hour(s.today.map(o=>o.data_limite).sort().at(-1))}`:'Nenhum com prazo hoje')}${metric('Pendentes no total',s.pending.length,'Ainda não enviados')}${metric('Vendido hoje',brl(total),sold.length?`${plural(sold.length,'venda','vendas')}${priced?`, média de ${brl(total/priced)}`:''}${priced<sold.length?`. ${sold.length-priced} sem valor na Olist`:''}`:'Nenhuma venda ainda')}</div>`;
 const names=channelsIn({orders,events}),on=ordersOn();if(channelFilter&&!names.includes(channelFilter))channelFilter='';
 return (orderTab==='send'?top:'')+`<section class="card filterbar toolbar" id="ops-bar">${searchBox('ops-order-search','Buscar pedido ou cliente',e(orderSearch))}<select id="ops-channel" aria-label="Canal" class="${channelFilter?'is-on':''}"><option value="">Todos os canais</option>${names.map(n=>`<option ${n===channelFilter?'selected':''}>${e(n)}</option>`).join('')}</select>${orderTab==='news'?'':toggle('late','Só atrasados',lateOnly)}${count(selected({orders,events}).length,...orderWords(),on)}${clear(on)}</section><div id="ops-orders">${orderList({orders,events})}</div>`;
}
function orderList(data){
 const now=Date.now(),rows=selected(data,now),on=ordersOn(),none=`<section class="card">${blank('Nada com esses filtros','Mude a busca ou toque em Limpar filtros.')}</section>`;
 if(!rows.length&&on)return none;
 if(orderTab==='send'){const s=split(rows,now);return s.pending.length?orderCard('Atrasados',s.late)+orderCard('Despachar hoje',s.today)+orderCard('Próximos',s.rest):`<section class="card">${blank('Nenhum pedido esperando envio','Os pedidos novos aparecem aqui até serem despachados.')}</section>`}
 if(orderTab==='week'){
  const days=new Map();
  for(const o of rows.sort(newest)){const key=dayOf(o.criado_em);if(!days.has(key))days.set(key,[]);days.get(key).push(o)}
  return [...days].map(([key,list],i)=>dayFold(key,key===dayOf(now)?'Hoje':longDay(list[0].criado_em),list,i===0||on)).join('')||`<section class="card">${blank('Nenhum pedido nos últimos 7 dias','Confira se a Olist está conectada.')}</section>`;
 }
 return `<section class="card"><div class="cardhead"><h2>O que chegou</h2></div>${rows.length?feeds(rows,10,'novidades'):blank('Nada por aqui','As vendas e os cancelamentos aparecem assim que entram.')}</section>`;
}
const feeds=(rows,first,what)=>{const rest=rows.length-first;return `<ul class="ops-feed">${rows.map((x,i)=>i<first?feed(x):feed(x).replace('<li ','<li hidden ')).join('')}</ul>${rest>0?`<button type="button" class="btn small more" data-more="${first}">${rest>first?`Ver mais ${first} de ${rest} ${what}`:`Ver mais ${rest}`}</button>`:''}`};
function feed(x){
 const d=x.data||{},name=t=>d.cliente?String(t||'').replace(d.cliente,pretty(d.cliente)):t;
 const title=x.kind==='sale'?`Venda ${d.numero?`do pedido ${e(d.numero)}`:'nova'}`:x.kind==='cancel'?`Pedido ${e(d.numero||'')} cancelado`:e(x.title);
 const text=x.kind==='sale'?[channel(d.canal),name(x.body)].filter(Boolean).join(', '):x.kind==='cancel'?[d.canal&&channel(d.canal),pretty(d.cliente)].filter(Boolean).join(', '):x.body;
 const amount=['sale','cancel'].includes(x.kind)?`<b class="${x.kind==='cancel'?'sales-negative':''}">${Number(d.valor)?brl(Math.abs(d.valor)):'Sem valor'}</b>`:'';
 return `<li class="feed-${e(x.kind)}">${['sale','cancel'].includes(x.kind)?mark(codeOf(channel(d.canal)),'is-mid'):''}<div><strong>${title}</strong>${text?`<p>${e(text)}</p>`:''}</div><div class="ops-side">${amount}<time datetime="${e(x.created_at)}">${dayOf(x.created_at)===dayOf(Date.now())?hour(x.created_at):shortDay(x.created_at)}</time></div></li>`;
}
export const minimum=(item,settings)=>settings.use_product_minimum&&Number(item.minimo)>0?Number(item.minimo):Number(settings.low_stock_threshold||0);
function stockView({stock,events,settings,paused}){
 const out=stock.filter(i=>i.level==='out').length,low=stock.filter(i=>i.level==='low').length;
 const top=`<div class="metrics ops-three">${metric('Zerados',whole(out),out?'Sem nada para vender':'Nenhum',out?'is-bad':'')}${metric('Estoque baixo',whole(low),'No mínimo ou abaixo')}${metric('Produtos',whole(stock.length),`${whole(stock.reduce((s,i)=>s+Math.max(0,Number(i.disponivel)),0))} unidades disponíveis`)}</div>`;
 if(stockTab==='moves')return `<section class="card"><div class="cardhead"><h2>Movimentos recentes</h2></div>${events.length?feeds(events,8,'movimentos'):blank('Nenhum movimento recente','Quando um produto acabar, ficar baixo ou for reposto, aparece aqui.')}</section>`;
 const on=stockOn();return (stockTab==='all'?top+pausedCard(paused):'')+`<section class="card"><div class="toolbar in-card" id="ops-bar">${searchBox('ops-search','Buscar por nome ou SKU',e(stockSearch))}${stockTab==='all'?toggle('low','Só estoque baixo',lowOnly):''}${count(stockPick({stock}).length,'produto','produtos',on)}${clear(on)}</div><div id="ops-stock">${stockRows({stock,settings})}</div></section>`;
}
// Ritmo dos últimos 30 dias. Sem venda no período, não há como prever.
export const daysLeft=i=>Number(i.sold)>0?Math.floor(Math.max(0,Number(i.disponivel))/(Number(i.sold)/30)):null;
export const refill=i=>Math.max(0,Math.ceil(Number(i.sold||0)-Math.max(0,Number(i.disponivel))));
const lasts=i=>{const d=daysLeft(i);return d===null?'—':d===0?'<span class="sales-negative">Acabou</span>':d>90?'Mais de 90 dias':`<span class="${d<=7?'sales-negative':''}">${plural(d,'dia','dias')}</span>`};
const amountPill=i=>`<span class="sales-tag ${{out:'bad',low:'warn',ok:'good'}[i.level]||'neutral'}">${i.level==='out'?'Esgotado':`${whole(i.disponivel)} un.`}</span>`;
const stockOn=()=>Boolean(stockSearch.trim()||(lowOnly&&stockTab==='all'));
function stockPick({stock}){const words=plain(stockSearch).split(/\s+/).filter(Boolean);return stock.filter(i=>(stockTab==='all'?!lowOnly||['low','out'].includes(i.level):['low','out'].includes(i.level)||(daysLeft(i)??99)<=15)&&words.every(w=>plain(`${i.nome} ${i.name||''} ${i.sku}`).includes(w)))}
/** Nome curto: o do cadastro do LT Gestão; sem ele, o tamanho e a cor tirados do nome da Olist. */
export function stockName(i){
 if(i.name){const [name,color]=splitName(i.name),kind=name.match(/^solteiro (\S+)$/i)?.[1];return kind?['Lençol Solteiro',`${kind[0].toUpperCase()+kind.slice(1)} ${color.toLowerCase()}`]:[name,color]}
 const t=String(i.nome||i.sku||'Sem nome').trim(),kit=/^kit/i.test(t),size=t.match(/casal|queen|king|solteiro/i)?.[0],at=t.lastIndexOf(' - '),last=at<0?'':t.slice(at+3);
 return size&&/len[çc]ol/i.test(t)&&!kit?[`Lençol ${size[0].toUpperCase()+size.slice(1).toLowerCase()}`,/^cores lisas$/i.test(last)?'':last]:at<0?[t,'']:[t.slice(0,t.indexOf(' - ')),last];
}
/** Uma linha por produto. Tocar mostra os números; Ajustar continua a um toque. */
function stockItem(i,settings,full=false){
 const [name,color]=stockName(i),id=e(i.product_id),title=full?[name,color].filter(Boolean).join(' · '):color||i.sku||name,fixed=i.level==='ignored',sold=Number(i.sold)||0,days=daysLeft(i);
 const row=item({title:e(title),sub:[e(i.sku||'Sem SKU'),sold?`vendeu ${whole(sold)} em 30 dias`:''].filter(Boolean).join(' · '),value:amountPill(i),note:refill(i)?`repor ${whole(refill(i))}`:sold&&days!==null&&days<=90?`dura ${plural(days,'dia','dias')}`:'',
  sheet:`${facts([['Disponível',amountPill(i)],['Mínimo',whole(minimum(i,settings))],['Vendeu em 30 dias',sold?whole(sold):'Nada'],['Dura',lasts(i)],['Repor para 30 dias',refill(i)?`<b>${whole(refill(i))}</b>`:'Não precisa'],['Código',e(i.sku||'Sem SKU')]])}<p class="fold-text">${e(i.nome)}</p>${fixed?'<p class="data-note">Este produto está sem controle de estoque na Olist.</p>':`<button type="button" class="btn primary" data-press="ajustar-${id}">Ajustar quantidade</button>`}`,
  extra:fixed?'':`<button type="button" class="link item-act" id="ajustar-${id}" data-adjust="${id}" aria-label="Ajustar quantidade de ${e(title)}">Ajustar</button>`});
 return row.replace('<li class="item"',`<li class="item" data-stock-row="${id}"`);
}
function stockRows({stock,settings}){
 const rows=stockPick({stock});
 if(!rows.length)return stockOn()?blank('Nenhum produto com esses filtros','Mude a busca ou toque em Limpar filtros.'):blank('Nada para repor','Todos estão acima do mínimo e duram mais de 15 dias.');
 if(stockTab!=='all')rows.sort((a,b)=>(daysLeft(a)??(a.level==='out'?0:60))-(daysLeft(b)??(b.level==='out'?0:60))||Number(b.sold||0)-Number(a.sold||0));
 if(stockTab!=='all'||stockOn())return items(rows.map(i=>stockItem(i,settings,true)),12,'produtos');
 const groups=new Map();for(const i of rows){const [name]=stockName(i);if(!groups.has(name))groups.set(name,[]);groups.get(name).push(i)}
 return [...groups].sort((a,b)=>b[1].length-a[1].length).map(([name,list])=>{
  const out=list.filter(i=>i.level==='out').length,low=list.filter(i=>i.level==='low').length;
  return fold('estoque-'+plain(name),`<span class="fold-main"><b>${e(name)}</b><small>${plural(list.length,'produto','produtos')}, ${plural(list.reduce((s,i)=>s+Math.max(0,Number(i.disponivel)),0),'unidade','unidades')}</small></span><span class="fold-tags">${out?`<span class="sales-tag bad">${plural(out,'esgotado','esgotados')}</span>`:''}${low?`<span class="sales-tag warn">${whole(low)} no fim</span>`:''}${out||low?'':'<span class="sales-tag good">Em dia</span>'}</span>`,items(list.map(i=>stockItem(i,settings)),20,'produtos'),groups.size===1);
 }).join('');
}
function alertsView({settings:s}){
 const flag=(name,label)=>`<label class="ops-switch"><input type="checkbox" name="${name}" ${s[name]?'checked':''}><span>${label}</span></label>`;
 const input=(name,label,hint='',extra='inputmode="decimal"')=>`<div><label for="ops-${name}">${label}</label><input id="ops-${name}" name="${name}" value="${e(extra.includes('time')?s[name]||'':String(s[name]??'').replace('.',','))}" ${extra}>${hint?`<p class="hint">${hint}</p>`:''}</div>`;
 return `<section class="card cardpad" id="ops-device"><h2>Este aparelho</h2><p class="subtitle" id="ops-device-text">Conferindo…</p><div class="settings-tools"><button type="button" class="btn primary" data-ops-push="subscribe" hidden>${icon('Bell')}<span>Receber avisos aqui</span></button><button type="button" class="btn" data-ops-push="test-push" hidden>Enviar um teste</button><button type="button" class="btn" data-ops-push="unsubscribe" hidden>Parar de receber aqui</button></div></section>
 <section class="card cardpad" id="ops-sound"><h2>Som de venda</h2><label class="ops-switch"><input type="checkbox" id="sale-sound" ${soundOn()?'checked':''}><span>Tocar som de dinheiro quando entrar uma venda</span></label><p class="hint">Vale para este aparelho, com o LT Gestão aberto.</p><div class="settings-tools"><button type="button" class="btn" data-sale-sound>${icon('Bell')}<span>Ouvir o som</span></button></div>
 ${fold('som-fechado','<span class="fold-main"><b>Com o aplicativo fechado</b></span>',`<p>Fechado, quem escolhe o som é o aparelho.</p><p><b>Android:</b> baixe o som. Depois segure um aviso do LT Gestão, abra as configurações dele e troque o som por esse arquivo. Os nomes mudam conforme o celular. O som passa a valer para todos os avisos do LT Gestão.</p><p><b>iPhone:</b> não permite trocar. Toca o som normal de aviso.</p><a class="btn" href="${soundFile}" download="dinheiro.mp3">Baixar o som</a>`)}</section>
 <form id="ops-alerts" class="card cardpad" novalidate><h2>Avisar quando</h2>${flag('notify_sales','Entrar uma venda')}${flag('notify_cancel','Um pedido for cancelado')}${flag('notify_low_stock','O estoque ficar baixo')}${flag('notify_out_of_stock','O estoque zerar')}${flag('notify_pending','Houver pedidos esperando envio')}${flag('notify_ads_hour','Começar o melhor horário para aumentar a verba, uma campanha precisar de atenção ou um anúncio pausar com estoque')}${flag('notify_low_margin','Uma venda ficar abaixo da margem mínima ou der prejuízo')}${flag('notify_promo_end','Uma promoção ou inscrição estiver acabando (3 dias, 1 dia e 3 horas antes)')}<p class="hint">Faltando 3 horas para o prazo de despacho, o aviso chega separado.</p>
 <hr class="divider"><div class="formgrid">${input('pending_remind_hours','Resumo dos pendentes a cada (horas)')}${input('min_sale_value','Avisar vendas a partir de (R$)')}${input('low_stock_threshold','Estoque baixo com até (unidades)','Vale para produtos sem mínimo cadastrado na Olist.')}<div class="full">${flag('use_product_minimum','Usar o estoque mínimo cadastrado em cada produto')}</div>${input('quiet_start','Silêncio das','','type="time"')}${input('quiet_end','Silêncio até','Nesse horário os avisos chegam sem som.','type="time"')}</div><p class="sales-error" role="alert" hidden></p><div class="formactions"><button class="btn primary">Salvar avisos</button></div></form>`;
}

function mount(root,toast,{path,view,tabs,onTab,wire}){
 const content=root.querySelector('.ops-content'),line=root.querySelector('.ops-status');let data=null,timer=null,sequence=0,typed=0,shown='';
 const paint=()=>{if(!data)return;const was=document.activeElement,id=content.contains(was)&&was.matches('input')?was.id:'';const next=view(data);if(next===shown&&content.firstElementChild)return;shown=next;content.innerHTML=next;const field=id&&document.getElementById(id);if(field){field.focus();field.setSelectionRange?.(field.value.length,field.value.length)}};
 const load=async(quiet=false)=>{
  const current=++sequence;
  try{const result=await request(path);if(current!==sequence||!root.isConnected)return;const first=!data;data=result;paint();if(first){enter(content);stagger(content.querySelectorAll('.metric'))}const state=checked(data.status);line.textContent=state.text+mercadoText(data.mercado);line.classList.toggle('is-bad',state.bad);if(wire)wire(data);if(path==='ops/orders')markNews(data.events);refreshBadges()}
  catch(error){if(current!==sequence||!root.isConnected)return;shown='';line.textContent='Não foi possível atualizar.';line.classList.add('is-bad');if(!quiet||!data)content.innerHTML=`<div class="errorbox sales-retry" role="alert"><p>${e(error.message)}</p><button type="button" class="btn small" data-ops-retry>Tentar de novo</button></div>`}
 };
 root.addEventListener('click',event=>{
  const tab=event.target.closest('[data-ops-tab]');
  if(tab){onTab(tab.dataset.opsTab);for(const b of root.querySelectorAll('[data-ops-tab]')){const on=b===tab;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on))}paint();enter(content)}
  else if(event.target.closest('[data-ops-retry]'))load();
 });
 load();
 // Confere sozinho enquanto a tela está aberta e assim que o aplicativo volta para a frente, sem atrapalhar quem está digitando.
 const auto=()=>{if(document.visibilityState==='visible'&&navigator.onLine&&Date.now()-typed>20000)load(true)},back=()=>{if(root.isConnected)auto();else for(const [t,n] of wakes)t.removeEventListener(n,back)},wakes=[[document,'visibilitychange'],[window,'focus'],[window,'pageshow']];
 if(tabs){root.addEventListener('input',()=>{typed=Date.now()});for(const [t,n] of wakes)t.addEventListener(n,back)}
 if(tabs)timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);return}auto()},30000);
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
 const list=()=>{const data=page.data;root.querySelector('#ops-orders').innerHTML=orderList(data);const [one,many]=orderWords();sync(root.querySelector('#ops-bar'),{n:selected(data).length,one,many,on:ordersOn()})};
 root.addEventListener('input',event=>{if(event.target.id==='ops-order-search'){orderSearch=event.target.value;list()}});
 root.addEventListener('change',event=>{if(event.target.id==='ops-channel'){channelFilter=event.target.value;list()}});
 root.addEventListener('click',event=>{
  const late=event.target.closest('[data-toggle=late]');if(late){lateOnly=!lateOnly;setToggle(late,lateOnly);list();return}
  if(event.target.closest('[data-clear]')){orderSearch='';channelFilter='';lateOnly=false;page.paint();root.querySelector('#ops-order-search').focus()}
 });
}
export function mountStock(root,toast){
 const page=mount(root,toast,{path:'ops/stock',view:stockView,tabs:true,onTab:id=>{stockTab=id}});
 const list=()=>{root.querySelector('#ops-stock').innerHTML=stockRows(page.data);sync(root.querySelector('#ops-bar'),{n:stockPick(page.data).length,one:'produto',many:'produtos',on:stockOn()})};
 root.addEventListener('input',event=>{if(event.target.id==='ops-search'){stockSearch=event.target.value;list()}});
 root.addEventListener('click',event=>{
  const low=event.target.closest('[data-toggle=low]'),adjust=event.target.closest('[data-adjust]');
  if(low){lowOnly=!lowOnly;setToggle(low,lowOnly);list()}
  else if(event.target.closest('[data-clear]')){stockSearch='';lowOnly=false;page.paint();root.querySelector('#ops-search').focus()}
  else if(adjust){const item=page.data.stock.find(i=>String(i.product_id)===adjust.dataset.adjust);if(item)openAdjust(item,page,toast)}
 });
}
/** O que muda com a quantidade digitada: erro, aviso de estoque baixo ou tudo certo. */
export function readAmount(text,item,settings){
 const t=String(text??'').trim(),now=Number(item.disponivel),min=minimum(item,settings);
 if(!t)return {state:'error',text:'Digite a quantidade.'};
 if(/^-/.test(t))return {state:'error',text:'A quantidade não pode ser negativa.'};
 if(!/^\d+$/.test(t))return {state:'error',text:'Use só números inteiros, sem vírgula ou letras.'};
 const n=Number(t);if(n>99999)return {state:'error',text:'O máximo é 99.999 unidades.'};
 if(n===now)return {state:'same',value:n,text:'Altere a quantidade para habilitar o salvamento.'};
 if(n===0)return {state:'warn',value:n,text:'O produto fica esgotado e pode sair de venda nas plataformas.'};
 if(n<=min)return {state:'warn',value:n,text:`${now>min?'Entra na':'Continua na'} faixa de estoque baixo, que vai até ${plural(min,'unidade','unidades')}.`};
 return {state:'ok',value:n,text:now<=min?`Sai da faixa de estoque baixo. O mínimo é ${whole(min)}.`:`Fica acima do mínimo de ${whole(min)}.`};
}
function openAdjust(item,page,toast){
 const dialog=document.querySelector('#modal'),settings=page.data.settings;
 dialog.querySelector('#modal-body').innerHTML=`<form id="stock-form" novalidate><div class="drawer-heading"><h2>Ajustar estoque</h2><button type="button" class="iconbtn" data-stock-close aria-label="Fechar">${icon('X')}</button></div><p class="subtitle">${e(item.nome)} · <b>${e(item.sku||'Sem SKU')}</b></p><label for="stock-amount">Quantidade disponível</label><div class="stepper"><button type="button" class="btn" data-step="-1" aria-label="Diminuir 1">−</button><input id="stock-amount" inputmode="numeric" autocomplete="off" maxlength="6" value="${e(Number(item.disponivel))}" aria-describedby="stock-hint"><button type="button" class="btn" data-step="1" aria-label="Aumentar 1">+</button></div><p class="stock-hint" id="stock-hint" role="status"></p><p class="data-note">A mudança vai para a Olist, que atualiza os anúncios ligados a ela.</p><div class="formactions"><button type="button" class="btn" data-stock-close>Cancelar</button><button class="btn primary">Salvar quantidade</button></div></form>`;
 const form=dialog.querySelector('#stock-form'),input=form.querySelector('input'),hint=form.querySelector('#stock-hint'),save=form.querySelector('.primary');
 const check=()=>{const r=readAmount(input.value,item,settings),was=hint.dataset.state;hint.textContent=r.text;hint.dataset.state=r.state;input.setAttribute('aria-invalid',String(r.state==='error'));save.disabled=!['ok','warn'].includes(r.state);if(was&&was!==r.state)animate(hint,[{opacity:0,transform:'translateY(-4px)'},{opacity:1,transform:'none'}],{duration:220});return r};
 input.addEventListener('input',check);
 form.addEventListener('click',event=>{
  if(event.target.closest('[data-stock-close]')){closeDialog(dialog);return}
  const step=event.target.closest('[data-step]');if(step){const n=/^\d+$/.test(input.value.trim())?Number(input.value):Number(item.disponivel);input.value=Math.max(0,Math.min(99999,n+Number(step.dataset.step)));check()}
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();event.stopPropagation();const r=check();
  if(save.disabled){if(r.state==='error')animate(input,[{transform:'none'},{transform:'translateX(-5px)'},{transform:'translateX(5px)'},{transform:'none'}],{duration:240});input.focus();return}
  save.disabled=true;save.textContent='Salvando…';
  try{await adjust(item,r.value,page,toast);closeDialog(dialog)}
  catch(error){hint.textContent=error.message;hint.dataset.state='error';save.textContent='Salvar quantidade';save.disabled=false;if(/Agora são/.test(error.message))page.load(true).then(()=>{const fresh=page.data.stock.find(i=>i.product_id===item.product_id);if(fresh)item=fresh})}
 });
 check();openDialog(dialog);input.focus();input.select();
}
async function adjust(item,quantity,page,toast,undoing=false){
 const before=Number(item.disponivel),result=await request('ops/stock-adjust',{product_id:item.product_id,quantity,expected:before});
 // Se a tela foi atualizada enquanto salvava, o produto mudou de objeto: procura o atual.
 const current=page.data.stock.find(i=>i.product_id===item.product_id)||item;current.disponivel=result.available;current.level=result.level;page.paint();refreshBadges();
 const row=document.querySelector(`[data-stock-row="${CSS.escape(String(item.product_id))}"]`);if(row){const box=row.closest('details');if(box)box.open=true;row.hidden=false;row.classList.add('is-saved');setTimeout(()=>row.classList.remove('is-saved'),1800)}
 const name=item.sku||item.nome;
 if(undoing){toast(`Desfeito. ${name} voltou para ${plural(result.available,'unidade','unidades')}.`);return}
 toast(`${name}: ${plural(result.available,'unidade','unidades')}${result.level==='low'?', na faixa de estoque baixo':result.level==='out'?', esgotado':''}.`,false,{label:'Desfazer',run:()=>adjust(current,before,page,toast,true).catch(error=>toast(error.message,true))});
}

const bytes=text=>Uint8Array.from(atob((text+'='.repeat((4-text.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const canPush=()=>'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window&&window.isSecureContext;
// "LT Gestão" na frente separa este aplicativo do antigo Notifica na lista de aparelhos.
const register=subscription=>request('ops/push',{action:'subscribe',subscription:subscription.toJSON(),ua:'LT Gestão · '+navigator.userAgent});
const deviceKey='lt-aparelho',kept=v=>{try{if(v===undefined)return localStorage.getItem(deviceKey)||'';localStorage.setItem(deviceKey,v)}catch{return ''}};
/** Uma vez por dia, confirma este aparelho na lista: se o endereço do aviso mudar, a venda continua chegando. */
export async function keepDevice(){
 try{if(!canPush()||Notification.permission!=='granted')return;const subscription=await (await navigator.serviceWorker.ready).pushManager.getSubscription();if(!subscription)return;
  const mark=dayOf(Date.now())+subscription.endpoint.slice(-24);if(kept()===mark)return;await register(subscription);kept(mark)}catch{/* tenta de novo na próxima abertura */}
}
const askKey='lt-aviso-depois';
/** Convite na Visão geral, só no aplicativo instalado que ainda não recebe avisos. */
export async function inviteDevice(box){
 try{
  if(!canPush()||Notification.permission==='denied'||!(matchMedia('(display-mode: standalone)').matches||navigator.standalone)||localStorage.getItem(askKey))return;
  if(await (await navigator.serviceWorker.ready).pushManager.getSubscription()||!box.isConnected)return;
  box.innerHTML=`<div class="notice push-invite"><span>${icon('Bell')}</span><div><strong>Receba as vendas neste aparelho</strong><p>O aviso chega na hora, mesmo com o aplicativo fechado.</p><div class="push-acts"><a class="btn primary small" href="#alerts">Ativar avisos</a><button type="button" class="btn small" data-push-later>Agora não</button></div></div></div>`;
  box.querySelector('[data-push-later]').addEventListener('click',()=>{try{localStorage.setItem(askKey,'1')}catch{/* some só desta vez */}box.innerHTML=''});
 }catch{/* sem convite */}
}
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
 root.addEventListener('change',event=>{if(event.target.id==='sale-sound'){setSound(event.target.checked);toast(event.target.checked?'Som de venda ligado neste aparelho.':'Som de venda desligado neste aparelho.')}});
 root.addEventListener('click',async event=>{if(event.target.closest('[data-sale-sound]')&&!await playSale())toast('O som não tocou. Confira o volume e tente de novo.',true)});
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
 for(const [route,n,bad] of [['orders',counters?.pending||0,counters?.late],['stock',counters?.short||0,0]])for(const link of document.querySelectorAll(`[data-badge="${route}"]`)){
  link.textContent=n>99?'99+':n;link.hidden=!n;link.classList.toggle('is-bad',Boolean(bad));link.setAttribute('aria-label',route==='orders'?plural(n,'pedido pendente','pedidos pendentes'):plural(n,'produto com estoque baixo ou esgotado','produtos com estoque baixo ou esgotados'))}
}
let asked=0;
export async function loadToday(){const data=await request('ops/today'),s=split(data.orders);counters={pending:s.pending.length,late:s.late.length,empty:data.out,short:data.out+data.low};asked=Date.now();paintBadges();return {...data,...s}}
export function refreshBadges(){if(Date.now()-asked<25000)return;asked=Date.now();loadToday().catch(()=>{})}
export function clearBadges(){counters=null;asked=0;paintBadges()}
/** Faixa no alto do início: só aparece quando há algo para despachar ou a Olist parou. */
export function alertStrip(d){
 const state=checked(d.status),late=d.late.length,today=d.today.length;if(!late&&!today&&!state.bad)return '';
 const text=[late?`<b>${plural(late,'pedido atrasado','pedidos atrasados')}</b>`:'',today?`${plural(today,'pedido','pedidos')} para despachar hoje`:'',state.bad?`${state.text}.`:''].filter(Boolean).join(' · ');
 return `<a class="strip ${late||state.bad?'is-bad':''}" href="#orders" data-go="orders">${icon(late||state.bad?'CircleAlert':'Truck')}<span>${text}</span><em>Ver pedidos ${icon('ArrowRight')}</em></a>`;
}
export function recentTable(orders){
 const rows=[...orders].filter(o=>o.criado_em).sort(newest).slice(0,6);
 const row=o=>item({title:`Pedido ${e(o.numero)}`,sub:`${e(channel(o.canal))} · ${shortDay(o.criado_em)}`,icon:mark(codeOf(channel(o.canal)),'is-mid'),value:`<b>${value(o)}</b>`,note:statusTag(o),sheet:facts([['Situação',statusTag(o)],['Canal',channelTag(o.canal)],['Data',shortDay(o.criado_em)],['Valor',value(o)],o.cliente&&['Cliente',e(pretty(o.cliente))],isPending(o)&&['Prazo',`<span class="ops-due ${urgency(o)}">${dueText(o)}</span>`]])});
 return fold('inicio-pedidos',`<span class="fold-main"><b>Pedidos recentes</b><small>${rows.length?`O último: #${e(rows[0].numero)}, ${value(rows[0])}`:'Nenhum pedido ainda'}</small></span>`,`${rows.length?items(rows.map(row),6):blank('Nenhum pedido recente','Os pedidos novos aparecem aqui.')}<a class="more" href="#orders" data-go="orders">Ver pedidos ${icon('ArrowRight')}</a>`,false,'card');
}
export function stockAlerts({stock}){
 const all=stock.filter(i=>['low','out'].includes(i.level)).sort((a,b)=>Number(b.sold||0)-Number(a.sold||0)||Number(a.disponivel)-Number(b.disponivel)),rows=all.slice(0,5);
 return fold('inicio-estoque',`<span class="fold-main"><b>Alertas de estoque</b><small>${all.length?`${plural(all.length,'produto acabando ou esgotado','produtos acabando ou esgotados')}`:'Nenhum produto no fim'}</small></span>`,`${rows.length?`<ul class="stock-list">${rows.map(i=>`<li><div><b>${e(stockName(i).filter(Boolean).join(' · '))}</b><small>${e(i.sku||'Sem SKU')}</small></div>${amountPill(i)}</li>`).join('')}</ul>`:blank('Estoque em dia','Nenhum produto no mínimo ou abaixo.')}<a class="more card-foot" href="#stock" data-go="stock">Ver estoque ${icon('ArrowRight')}</a>`,false,'card stock-card');
}
// Sino do cabeçalho: as últimas novidades e um ponto quando há algo que ainda não foi visto.
const seenKey='lt-avisos-vistos',seen=v=>{try{if(v===undefined)return localStorage.getItem(seenKey)||'';localStorage.setItem(seenKey,v)}catch{return ''}};
export function markNews(events){const ping=document.querySelector('#notifications .ping');if(ping&&events.length)ping.hidden=events[0].created_at<=seen()}
export async function openNews(go){
 const dialog=document.querySelector('#modal'),body=dialog.querySelector('#modal-body');
 const head=`<div class="drawer-heading"><h2>Notificações</h2><button type="button" class="iconbtn" data-news-close aria-label="Fechar">${icon('X')}</button></div>`;
 body.innerHTML=`<div id="news">${head}<p class="subtitle" role="status">Buscando novidades…</p></div>`;openDialog(dialog);
 const box=body.querySelector('#news');
 box.addEventListener('click',event=>{const route=event.target.closest('[data-news]')?.dataset.news;if(route||event.target.closest('[data-news-close]'))closeDialog(dialog);if(route)go(route)});
 try{
  const [orders,stock]=await Promise.all([request('ops/orders'),request('ops/stock').catch(()=>({events:[]}))]);if(!box.isConnected)return;
  const list=[...orders.events,...stock.events].filter((x,i,l)=>l.findIndex(y=>y.created_at===x.created_at&&y.title===x.title)===i).sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,8);
  if(list.length){seen(list[0].created_at);markNews(list)}
  box.innerHTML=`${head}${list.length?`<div class="news-list">${list.map(x=>{const d=x.data||{},sale=['sale','cancel'].includes(x.kind);return `<button type="button" data-news="${sale?'orders':'stock'}">${sale?mark(codeOf(channel(d.canal)),'is-mid'):`<i class="mark mark-stock is-mid" aria-hidden="true">${icon('Archive')}</i>`}<span><b>${sale?`${x.kind==='sale'?'Nova venda':'Cancelamento'}${d.canal?` ${({'Mercado Livre':'no Mercado Livre',Shopee:'na Shopee','TikTok Shop':'no TikTok Shop'})[channel(d.canal)]||''}`:''}`:e(x.title)}</b><small>${sale?`${d.numero?`Pedido #${e(d.numero)}`:''}${Number(d.valor)?` · ${brl(Math.abs(d.valor))}`:''}`:e(x.body||'')} · ${dayOf(x.created_at)===dayOf(Date.now())?hour(x.created_at):shortDay(x.created_at)}</small></span>${icon('ArrowRight')}</button>`}).join('')}</div>`:'<p class="subtitle">Nada novo por enquanto.</p>'}<button type="button" class="btn news-setup" data-news="alerts">${icon('Settings')}<span>Escolher o que avisar no celular</span></button>`;stagger(box.querySelectorAll('.news-list>button'));
 }catch(error){if(box.isConnected)box.innerHTML=`${head}<p class="sales-error">${e(error.message)}</p>`}
}
