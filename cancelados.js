// Cancelamentos do período: quem cancelou, quando e o que fazer. Não usa nenhum dado do comprador.
import {esc as e,money as brl,pct} from './api.js';
import {fold,item,list,facts} from './recolher.js';
import {mark} from './marcas.js';

const names={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'},whole=v=>new Intl.NumberFormat('pt-BR').format(v),QUICK=60,AGAIN=30;
const minutes=(a,b)=>{const t=(Date.parse(b)-Date.parse(a))/6e4;return Number.isFinite(t)&&t>=0?t:null};
export const groups={
 naoPagou:['Não pagou','A plataforma cancelou sozinha porque o pagamento não foi feito no prazo.','Não há o que corrigir no anúncio. Se aumentar muito, um cupom com prazo curto ajuda a pessoa a pagar logo.'],
 rapido:['Desistiu logo depois de comprar','O comprador cancelou em até 1 hora.','Costuma ser compra por engano ou escolha errada de cor ou tamanho. Deixe o tamanho e a cor claros na primeira foto e no título.'],
 comprador:['O comprador desistiu depois','Passou mais de 1 hora entre a compra e o cancelamento.','Veja o motivo de cada pedido. Se falar em prazo ou preço, despache mais rápido ou compare com os concorrentes.'],
 loja:['Cancelado pela loja','O cancelamento partiu da sua conta.','Este é o que mais prejudica a reputação. Confira se faltou estoque ou se houve erro no pedido.'],
 plataforma:['Cancelado pela plataforma','A plataforma cancelou por outro motivo.','Abra o pedido na plataforma para ver o detalhe.'],
 semMotivo:['Motivo não informado','A plataforma não disse o motivo ao sistema.','Abra o pedido na plataforma para ver o detalhe.'],
};
const unpaid=/pag(amento|ar|o)\b|payment|unpaid/i;
/** Em qual grupo o cancelamento entra. */
export function kindOf(o){
 const c=o.cancel||{},gap=minutes(o.ordered_at,c.cancelled_at);
 if(!c.cancel_by&&!c.cancel_reason)return 'semMotivo';
 if(!c.paid_at&&(unpaid.test(c.cancel_reason||'')||(c.cancel_by==='platform'&&c.cancelled_at)))return 'naoPagou';
 if(c.cancel_by==='seller')return 'loja';
 if(c.cancel_by==='buyer')return gap!==null&&gap<=QUICK?'rapido':'comprador';
 return c.cancel_by==='platform'?'plataforma':'semMotivo';
}
const goods=o=>o.items.reduce((t,i)=>t+Math.round(Number(i.unit_price)*100)*Number(i.quantity),0);
/** Amostra não é venda perdida, e pedido sem produto é cópia que veio da Olist. Os dois ficam fora da conta. */
export function analyze(orders){
 return Object.keys(names).map(channel=>{
  const mine=orders.filter(o=>o.channel===channel),all=mine.filter(o=>o.status==='cancelled'),lost=all.filter(o=>goods(o)>0).map(o=>({...o,kind:kindOf(o),value:goods(o)/100})).sort((a,b)=>Date.parse(b.ordered_at)-Date.parse(a.ordered_at));
  // Mesmo produto, cancelado e pedido de novo em poucos minutos: quase sempre é a mesma pessoa tentando.
  const sku=o=>o.items.map(i=>String(i.sku||i.title).toLowerCase()).sort().join('+'),runs=[];
  for(const o of [...lost].reverse().filter(o=>o.kind==='rapido')){const run=runs.find(r=>sku(r[0])===sku(o)&&Date.parse(o.ordered_at)-Date.parse(r.at(-1).ordered_at)<=AGAIN*6e4);if(run)run.push(o);else runs.push([o])}
  const sold=mine.filter(o=>o.status!=='cancelled'&&goods(o)>0).length,products=new Map();
  for(const o of lost)for(const i of o.items){const k=String(i.sku||i.title||'Sem identificação'),p=products.get(k)||{sku:k,title:i.title||k,orders:0,units:0};p.orders++;p.units+=Number(i.quantity);products.set(k,p)}
  return {channel,lost,ignored:all.length-lost.length,total:sold+lost.length,rate:sold+lost.length?lost.length/(sold+lost.length):null,value:lost.reduce((t,o)=>t+Math.round(o.value*100),0)/100,
   groups:Object.keys(groups).map(id=>({id,orders:lost.filter(o=>o.kind===id)})).filter(g=>g.orders.length).sort((a,b)=>b.orders.length-a.orders.length),again:runs.filter(r=>r.length>1),products:[...products.values()].sort((a,b)=>b.orders-a.orders||b.units-a.units)};
 }).filter(c=>c.lost.length).sort((a,b)=>b.lost.length-a.lost.length);
}
export function spell(t){if(t===null)return 'Não informado';if(t<1)return 'menos de 1 minuto';if(t<90)return `${Math.round(t)} ${Math.round(t)===1?'minuto':'minutos'}`;const h=Math.round(t/60);return h<48?`${h} horas`:`${Math.round(h/24)} dias`}
const by={buyer:'O comprador',seller:'A sua loja',platform:'A plataforma'},plural=(n,a,b)=>`${whole(n)} ${n===1?a:b}`;
function block(c,open,{title,date}){
 const mild=c.lost.filter(o=>['naoPagou','rapido'].includes(o.kind)).length,own=c.lost.filter(o=>o.kind==='loja').length,blind=c.lost.filter(o=>o.kind==='semMotivo').length;
 const verdict=own?`${plural(own,'cancelamento partiu','cancelamentos partiram')} da sua loja. Comece por ${own===1?'ele':'eles'}.`:blind===c.lost.length?'A plataforma não informou os motivos.':mild===c.lost.length-blind?'Nenhum motivo aponta problema de atraso, estoque ou qualidade.':'';
 return fold('cancelados-'+c.channel,`<span class="fold-main"><b class="cancel-name">${mark(c.channel,'is-small')}${names[c.channel]}</b></span><span class="fold-nums"><span><small>Cancelados</small><b>${whole(c.lost.length)} de ${whole(c.total)}</b></span><span><small>Taxa</small><b>${c.total<10?'Poucos pedidos':pct(c.rate)}</b></span><span><small>Valor</small><b>${brl(c.value)}</b></span></span>`,
 `${verdict?`<p class="fold-text">${verdict}</p>`:''}${c.groups.map(g=>{const [name,what,todo]=groups[g.id];return `<h3>${name}: ${whole(g.orders.length)}</h3><p class="fold-text">${what} ${g.id==='semMotivo'&&c.channel==='TIKTOK'?'Envie a planilha de pedidos do TikTok Shop em Custos e taxas. Ela traz o motivo.':todo}</p>${list(g.orders.map(o=>{const first=o.items[0],k=o.cancel||{},gap=minutes(o.ordered_at,k.cancelled_at);return item({title:e(title(first.title)||first.sku||'Sem identificação'),sub:date(o.ordered_at).slice(0,17),value:`<b>${brl(o.value)}</b>`,note:gap===null?'':`em ${spell(gap)}`,
  sheet:`${facts([['Pedido',e(o.external_id)],['Motivo informado',e(k.cancel_reason||'Não informado')],['Quem cancelou',by[k.cancel_by]||'Não informado'],['Tempo até cancelar',spell(gap)],['Pagamento',k.paid_at?'Foi pago':k.cancel_by||k.cancel_reason?'Não chegou a ser pago':'Não informado']])}<h3>Produtos</h3><ul class="sheet-list">${o.items.map(x=>`<li><span>${whole(x.quantity)}× ${e(x.title||x.sku)}</span><small>${brl(x.unit_price)}</small></li>`).join('')}</ul>`})}),5,'pedidos')}`}).join('')}
 ${c.again.length?`<p class="fold-text"><b>Provável mesma pessoa:</b> ${c.again.map(r=>`${plural(r.length,'pedido','pedidos')} do mesmo produto em poucos minutos, em ${date(r[0].ordered_at).slice(0,5)}`).join('; ')}. Na prática, conta como uma desistência só.</p>`:''}
 ${c.products[0]?.orders>1?`<h3>Produtos mais cancelados</h3>${facts(c.products.filter(p=>p.orders>1).slice(0,3).map(p=>[e(title(p.title)||p.sku),plural(p.orders,'pedido','pedidos')]))}`:''}
 ${c.ignored?`<p class="data-note">${plural(c.ignored,'amostra ou registro sem produto ficou','amostras ou registros sem produto ficaram')} fora desta conta.</p>`:''}`,open);
}
export function cancelView(orders,tools){
 const found=analyze(orders);if(!found.length)return '';
 return `<section class="card" id="sales-cancelled"><div class="cardhead"><div><h2>Cancelamentos</h2><p>Toque para ver os motivos e o que fazer.</p></div></div>${found.map(c=>block(c,false,tools)).join('')}</section>`;
}
