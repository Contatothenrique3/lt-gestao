// Produtos vendidos e ticket médio por plataforma: por pedido, por produto e por tamanho.
import {esc as e,money as brl} from './api.js';
import {brand} from './marcas.js';
import {isSale,soldItems} from './lucro.js';
import {exact,total as sum} from './dinheiro.js';
import {fold} from './recolher.js';

const names={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'},n=v=>Number(v??0),low=s=>String(s||'').trim().toLowerCase();
const whole=v=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(v),many=(v,one,more)=>`${whole(v)} ${v===1?one:more}`;
const sizes=['Solteiro','Casal','Queen','King','Berço'];
/** Kit fica separado: ele custa mais e puxaria a média do tamanho para cima. */
const typeOf=text=>/^kit/i.test(text)?text.split(' - ')[0].replace(/ de lençol/i,'').trim():sizes.find(s=>new RegExp(s,'i').test(text.replace(/casal queen/i,'queen')))||'Outros';

/** orders: pedidos com itens. catalog: custos, códigos alternativos e o que vem em cada kit. */
export function mix(orders,{costs=[],aliases=[],kits=[],carts=[]}={}){
 const byId=new Map(costs.map(c=>[c.product_id,c])),bySku=new Map(costs.map(c=>[low(c.sku),c])),alias=new Map(aliases.map(a=>[a.channel+'|'+a.external_sku,a.product_id])),inside=new Map();
 for(const k of kits)inside.set(k.kit_id,n(inside.get(k.kit_id))+n(k.quantity));
 // No Mercado Livre cada produto do carrinho vira um pedido: a compra é o carrinho.
 const cart=new Map(carts.map(c=>[String(c.external_id),c.marketplace_order_id])),buyOf=o=>o.channel==='ML'&&cart.get(String(o.external_id))||o.external_id||o;
 const found=new Map();
 for(const o of orders){
  if(!isSale(o))continue;
  const c=found.get(o.channel)||{channel:o.channel,records:0,buys:new Set(),unknown:0,units:0,done:0,pieces:0,kits:0,revenue:0,known:0,profit:0,types:new Map()};found.set(o.channel,c);
  const items=soldItems(o),goods=sum(items,i=>n(i.quantity)*n(i.unit_price)),revenue=n(o.revenue),units=sum(items,i=>n(i.quantity)),profit=o.profit!==null&&o.profit!==undefined;
  c.records++;c.revenue+=revenue;if(!items.length){c.unknown++;continue}c.buys.add(buyOf(o));
  c.known+=revenue;c.units+=units;if(profit){c.done+=units;c.profit+=n(o.profit)}
  for(const i of items){
   const sku=low(i.sku),p=bySku.get(sku)||byId.get(alias.get(o.channel+'|'+sku)||alias.get('|'+sku)),type=typeOf(p?.description||String(i.title||'')),each=p&&inside.get(p.product_id)||1,q=n(i.quantity),t=c.types.get(type)||{units:0,revenue:0};
   c.pieces+=q*each;if(each>1)c.kits+=q;t.units+=q;t.revenue+=revenue*q*n(i.unit_price)/goods;c.types.set(type,t);
  }
 }
 const channels=[...found.values()].map(({buys,...c})=>({...c,orders:buys.size+c.unknown,known_orders:buys.size})).map(c=>({...c,revenue:exact(c.revenue),perOrder:c.orders?c.revenue/c.orders:null,perProduct:c.units?c.known/c.units:null,perPiece:c.pieces?c.known/c.pieces:null,average:c.known_orders?c.units/c.known_orders:null,left:c.done?c.profit/c.done:null})).sort((a,b)=>b.revenue-a.revenue);
 const rank=t=>{const i=sizes.indexOf(t);return i<0?(t==='Outros'?99:50):i},types=[...new Set(channels.flatMap(c=>[...c.types.keys()]))].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b));
 return {channels,types};
}
/** Uma frase que explica por que uma plataforma faturou mais que a outra. */
export function why({channels}){
 const [a,b]=channels.filter(c=>c.units);if(!a||!b)return '';
 const more=a.units-b.units,price=a.perProduct-b.perProduct;
 return `${names[a.channel]} vendeu ${many(a.units,'produto','produtos')} em ${many(a.orders,'compra','compras')}, e ${names[b.channel]}, ${whole(b.units)} em ${whole(b.orders)}. ${more>0?`São ${many(more,'produto','produtos')} a mais`:more<0?`São ${many(-more,'produto','produtos')} a menos`:'A quantidade é igual'}, ${price>=0?'e cada um saiu, em média,':'mas cada um saiu, em média,'} ${Math.abs(price)<.005?'pelo mesmo valor':`${brl(Math.abs(price))} mais ${price>0?'caro':'barato'}`}${a.kits?`, contando ${many(a.kits,'kit','kits')}`:''}.`;
}
export function ticketView(d){
 if(!d.channels.some(c=>c.units))return '';
 const cs=d.channels,kits=cs.some(c=>c.kits),miss=sum(cs,c=>c.unknown),cell=v=>v===null?'—':brl(v);
 return `<div id="sales-ticket">${fold('ticket',`<span class="fold-main"><b>Produtos vendidos e ticket médio</b><small>${many(sum(cs,c=>c.units),'produto','produtos')} em ${many(sum(cs,c=>c.orders),'compra','compras')}</small></span><span class="fold-nums">${cs.filter(c=>c.units).slice(0,2).map(c=>`<span><small>${names[c.channel]}</small><b>${brl(c.perProduct)}</b></span>`).join('')}</span>`,`<p class="fold-text">${why(d)}</p>
 <div class="tablewrap"><table><thead><tr><th scope="col">Canal</th><th scope="col" class="right">Compras</th><th scope="col" class="right">Produtos</th><th scope="col" class="right">Produtos por compra</th><th scope="col" class="right">Ticket por compra</th><th scope="col" class="right">Ticket por produto</th><th scope="col" class="right">Lucro por produto</th></tr></thead><tbody>${cs.map(c=>`<tr><td><b>${brand(c.channel)}</b></td><td class="right">${whole(c.orders)}${c.records>c.orders?`<small>${whole(c.records)} no Mercado Livre</small>`:''}</td><td class="right"><b>${whole(c.units)}</b>${c.kits?`<small>${many(c.kits,'é kit','são kits')}</small>`:''}</td><td class="right">${c.average===null?'—':c.average.toFixed(2).replace('.',',')}</td><td class="right">${cell(c.perOrder)}</td><td class="right"><b>${cell(c.perProduct)}</b>${c.kits?`<small>${brl(c.perPiece)} por jogo, abrindo os kits</small>`:''}</td><td class="right">${c.left===null?'—':`<span class="${c.left<0?'sales-negative':''}">${brl(c.left)}</span>`}</td></tr>`).join('')}</tbody></table></div>
 <div class="cardhead"><div><h2>Preço médio por tamanho</h2><p>Compara o mesmo produto entre as plataformas.</p></div></div>
 <div class="tablewrap"><table><thead><tr><th scope="col">Tamanho</th>${cs.map(c=>`<th scope="col" class="right">${names[c.channel]}</th>`).join('')}</tr></thead><tbody>${d.types.map(t=>`<tr><td><b>${e(t)}</b></td>${cs.map(c=>{const x=c.types.get(t);return `<td class="right">${x?`<b>${brl(x.revenue/x.units)}</b><small>${many(x.units,'vendido','vendidos')}</small>`:'—'}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>
 <p class="data-note sales-foot">O lucro por produto não divide as amostras nem o anúncio pago sem venda.${cs.some(c=>c.records>c.orders)?' O Mercado Livre registra cada produto do carrinho como um pedido; aqui o carrinho conta como uma compra só.':''}${kits?' No total de produtos, cada kit conta como 1.':''}${miss?` ${many(miss,'pedido chegou','pedidos chegaram')} sem os produtos e ficou fora da média por produto.`:''}</p>`,false,'card')}</div>`;
}
