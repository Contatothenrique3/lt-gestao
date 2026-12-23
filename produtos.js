import {mark} from './marcas.js';
import {esc as e,money as brl,pct} from './api.js';

const names={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'},whole=v=>new Intl.NumberFormat('pt-BR').format(Number(v||0));
const plain=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const known=r=>r.profit!==null&&r.profit!==undefined,blankLast=(a,b)=>known(b)-known(a);
const sorts={revenue:['Maior venda primeiro',(a,b)=>b.revenue-a.revenue],profit:['Maior lucro primeiro',(a,b)=>blankLast(a,b)||b.profit-a.profit],margin:['Menor margem primeiro',(a,b)=>blankLast(a,b)||a.margin-b.margin],units:['Mais peças primeiro',(a,b)=>b.units-a.units]};
let search='',sort='revenue';

// Quantos produtos somam 80% das vendas: são os que não podem faltar.
export function core(rows){
 const total=rows.reduce((s,r)=>s+Number(r.revenue),0);let sum=0,count=0;if(!(total>0))return new Set();
 const list=[...rows].sort((a,b)=>b.revenue-a.revenue);
 while(count<list.length&&sum<total*.8-.005)sum+=Number(list[count++].revenue);
 return new Set(list.slice(0,count).map(r=>r.sku+r.title));
}
export function productsView({rows},{metric,blank,goTo}){
 if(!rows.length)return `<section class="card">${blank('Nenhum produto vendido neste período','Escolha um período maior ou confira se as plataformas estão conectadas.',goTo('connections','Ver conexões'))}</section>`;
 const main=core(rows),loss=rows.filter(r=>known(r)&&Number(r.profit)<0),best=rows.filter(known).sort((a,b)=>b.profit-a.profit)[0],missing=rows.filter(r=>!known(r)).length;
 return `<div class="metrics">${metric('Produtos vendidos',whole(rows.length),`${whole(rows.reduce((s,r)=>s+Number(r.units),0))} peças`)}${metric('Carro-chefe',whole(main.size),main.size===1?'produto traz 80% das vendas':'produtos trazem 80% das vendas')}${metric('Maior lucro',best?brl(best.profit):'—',best?e(best.title||best.sku):'Faltam custos para calcular')}${metric('No prejuízo',whole(loss.length),loss.length?`Perda de ${brl(Math.abs(loss.reduce((s,r)=>s+Number(r.profit),0)))}`:'Nenhum produto')}</div>
 ${missing?`<div class="notice sales-notice"><div><strong>${whole(missing)} ${missing===1?'produto ainda está':'produtos ainda estão'} sem lucro calculado</strong><p>Falta custo, taxa, envio ou imposto em todos os pedidos deles.</p>${goTo('setup','Abrir Custos e taxas')}</div></div>`:''}
 <section class="card"><div class="cardhead"><div><h2>Lucro por produto</h2><p>Taxa, envio e devolução de cada pedido são divididos pelo valor dos itens.</p></div></div>
 <div class="sales-tools"><input type="search" id="products-search" placeholder="Buscar produto ou SKU" aria-label="Buscar produto ou SKU" value="${e(search)}"><select id="products-sort" aria-label="Ordenar produtos">${Object.entries(sorts).map(([k,[label]])=>`<option value="${k}" ${sort===k?'selected':''}>${label}</option>`).join('')}</select></div><div id="products-rows">${productRows(rows)}</div></section>`;
}
export function productRows(rows){
 const words=plain(search).split(/\s+/).filter(Boolean),main=core(rows),shown=rows.filter(r=>words.every(w=>plain(r.sku+' '+r.title).includes(w))).sort(sorts[sort][1]);
 if(!shown.length)return '<div class="empty"><h3>Nenhum produto encontrado</h3><p>Confira o nome ou o SKU.</p></div>';
 // "Por peça" usa só a parte com conta completa, na proporção da venda.
 const each=r=>known(r)&&Number(r.complete_revenue)>0?Number(r.profit)/(Number(r.units)*Number(r.complete_revenue)/Number(r.revenue)):null;
 const signed=v=>v===null?'—':`<span class="${Number(v)<0?'sales-negative':''}">${brl(v)}</span>`;
 return `<div class="tablewrap"><table><thead><tr><th scope="col">Produto</th><th scope="col" class="right">Peças</th><th scope="col" class="right">Vendas</th><th scope="col" class="right">Lucro</th><th scope="col" class="right">Lucro por peça</th><th scope="col" class="right">Margem</th></tr></thead><tbody>${shown.slice(0,200).map(r=>`<tr><td><b>${e(r.title||r.sku)}</b>${main.has(r.sku+r.title)?' <span class="sales-tag good">Carro-chefe</span>':''}<small>${e(r.sku)}, ${r.channels.map(c=>mark(c,'is-small')+names[c]).join(' ')}</small></td><td class="right">${whole(r.units)}</td><td class="right">${brl(r.revenue)}</td><td class="right"><b>${known(r)?signed(r.profit):'—'}</b></td><td class="right">${signed(each(r))}</td><td class="right">${known(r)?pct(r.margin):'—'}</td></tr>`).join('')}</tbody></table></div>${shown.length>200?`<p class="data-note sales-foot">Mostrando 200 de ${whole(shown.length)}.</p>`:''}`;
}
export function listenProducts(root,rows){
 const repaint=()=>{const box=root.querySelector('#products-rows');if(box)box.innerHTML=productRows(rows())};
 root.addEventListener('input',event=>{if(event.target.id==='products-search'){search=event.target.value;repaint()}});
 root.addEventListener('change',event=>{if(event.target.id==='products-sort'){sort=event.target.value;repaint()}});
}
