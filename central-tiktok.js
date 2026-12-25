// Que preço colocar em cada produto nas campanhas do TikTok Shop. O limite vem dos preços reais lidos na Central do Vendedor.
import {esc as e,money as brl,pct} from './api.js';
import {account,tiers} from './preco.js';
import {best,floorFor} from './preco-promo.js';
import {item,list,facts} from './recolher.js';
import {join,colorsOf,colorList} from './promo-grupos.js';

const low=v=>String(v??'').trim().toLowerCase(),known=v=>v!==null&&v!==undefined;
const lastDay=c=>c.sale_end?new Date(Date.parse(c.sale_end)-108e5).toISOString().slice(0,10):undefined;
/** "R$ 10 em R$ 100" vira {off:10,from:100}: o cupom só vale a partir de um gasto. */
export const coupons=text=>[...String(text||'').matchAll(/R\$ ?(\d+) em R\$ ?(\d+)/g)].map(m=>({off:Number(m[1]),from:Number(m[2])})).sort((a,b)=>a.from-b.from);
/** offers: preço de hoje (price), preço sem desconto e o máximo que a campanha aceita (entry_price), por SKU. */
export function tiktokOffers(offers,c,base){
 return offers.filter(o=>o.promotion_id===c.campaign_id).map(o=>{
  const p=base.costs.find(x=>low(x.sku)===low(o.listing_id)),row={sku:o.listing_id,title:p?.description||o.title||o.listing_id,today:Number(o.price),original:Number(o.original_price),max:Number(o.entry_price)||null,seen:o.synced_at};
  if(!p||!known(p.cost))return {...row,state:'Sem custo'};
  const day=lastDay(c),fees=tiers(base.fees||[],'TIKTOK',day),floor=floorFor({...base,fees:base.fees||[]},'TIKTOK',p.cost,day);
  if(!known(base.tax)||!fees.length)return {...row,state:'Falta dado'};
  const costs={cost:Number(p.cost),tax:Number(base.tax),ads:Number(base.tiktok??base.ads??0),deals:base.deals},pair=price=>base.deals?.more?account(price,fees,{...costs,quantity:base.deals.more.from}):null,now=account(row.today,fees,costs);
  if(!row.max)return {...row,state:'Sem limite',floor,now,target:Number(base.min_margin),pair:pair(row.today)};
  const pick=floor===null?null:best(row.max,Number(base.min_margin),fees,costs);
  return {...row,state:pick?'Coloque':'Não entre',pick,floor,now,target:Number(base.min_margin),pair:pair(pick?.price??row.today),asked:account(row.max,fees,costs)};
 });
}
const money=v=>`<span class="${v<0?'sales-negative':''}">${brl(v)}</span>`;
function row(g,tiers){
 const r=g.rows[0],p=r.pick,coupon=tiers.filter(t=>t.from<=(p?.price??r.max)).at(-1);
 const value=r.state==='Coloque'?`<b class="promo-price">${brl(p.price)}</b>`:r.state==='Não entre'?'<span class="sales-tag bad">Não entre</span>':r.state==='Sem limite'?(r.floor?`<b class="promo-price">${brl(r.floor)}</b>`:'—'):`<span class="sales-tag warn">${r.state}</span>`;
 const text=r.state==='Coloque'?`Coloque <b class="promo-price">${brl(p.price)}</b>${p.price>=r.max-.005?'<small class="promo-why">É o maior preço que a campanha deve aceitar.</small>':''}`:r.state==='Não entre'?`<span class="sales-tag bad">Não entre</span><small class="promo-why">A campanha deve aceitar no máximo ${brl(r.max)}${r.floor?` e o seu mínimo é ${brl(r.floor)}`:''}.</small>`:r.state==='Sem limite'?`Nunca abaixo de <b class="promo-price">${brl(r.floor)}</b><small class="promo-why">O TikTok mostra o preço máximo só na hora de cadastrar.</small>`:'Informe o custo em Custos e taxas.';
 return item({title:e(g.name),sub:[colorsOf(g),`hoje ${brl(r.today)}`].filter(Boolean).join(' · '),value,note:r.state==='Sem limite'?'mínimo':r.floor?`mínimo ${brl(r.floor)}`:'',
  sheet:`<div class="sheet-pick">${text}</div>${facts([r.max&&['Máximo da campanha',`<b>${brl(r.max)}</b>`],r.floor&&['Nunca abaixo de',`<b>${brl(r.floor)}</b>`],p?['Sobra por peça',`${brl(p.profit)} (${pct(p.margin)})`]:r.asked&&['Sobraria por peça',`${money(r.asked.profit)} (${pct(r.asked.margin)})`],['Preço hoje',brl(r.today)],r.now&&['Sobra hoje',money(r.now.profit)],['Preço sem desconto',brl(r.original)],(p||r.now)?.off>.005&&['Seu cupom',`tira ${brl((p||r.now).off)}`],r.pair&&['Se levar 2',`<span class="${r.pair.margin<r.target-1e-9?'sales-negative':''}">${r.pair.profit<0?'faltam':'sobram'} ${brl(Math.abs(r.pair.profit))} por peça (${pct(r.pair.margin)})</span>`],tiers.length&&r.max&&['Cupom do TikTok',coupon?`${brl(coupon.off)}, pago por ele`:`Só em compras a partir de ${brl(tiers[0].from)}`]])}${colorList(g)}`});
}
const until=v=>v?` até ${new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit'}).format(new Date(v))}`:'';
/** O que a própria loja está descontando, e onde levar mais de uma peça passa da conta. */
export function dealsNote(deals,rows){
 if(!deals)return '';
 const {coupon:c,more:m}=deals,seen=new Map();for(const g of join(rows.filter(r=>r.pair&&r.pair.margin<r.target-1e-9),r=>r.pair.profit.toFixed(2)))if(!seen.has(g.name))seen.set(g.name,`${e(g.name)}, ${pct(g.rows[0].pair.margin)}`);
 return `<div class="notice amber"><div><strong>Seus descontos já entram na conta</strong><p>${[c&&`Cupom de ${brl(c.off)} em compras a partir de ${brl(c.from)}${until(c.until)}.`,m&&`Desconto de ${pct(m.share)} para quem leva ${m.from} ou mais${until(m.until)}.`].filter(Boolean).join(' ')}</p>${seen.size?`<p>Levando ${m.from} iguais, sobra menos que os seus ${pct(rows[0].target)}: ${[...seen.values()].join('; ')}.</p>`:''}</div></div>`;
}
const rank={Coloque:0,'Não entre':1,'Sem limite':2};
export function tiktokList(rows,c){
 if(!rows.length)return '';
 const groups=join(rows,r=>[r.state,r.today,r.max,r.pick?.price,r.floor].join('|')).sort((a,b)=>(rank[a.rows[0].state]??3)-(rank[b.rows[0].state]??3)),seen=rows.map(r=>r.seen).sort()[0];
 return `<h3>${rows.some(r=>r.max)?'Preço para colocar':'Mínimo por produto'}</h3>${list(groups.map(g=>row(g,coupons(c.gives))),8,'produtos')}<p class="data-note">Preços lidos no TikTok Shop em ${new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit'}).format(new Date(seen))}. ${rows.some(r=>r.max)?'Se a tela de cadastro mostrar outro máximo, use o dela, mas nunca abaixo do seu mínimo.':'O máximo aparece na tela de cadastro. Nunca coloque menos que o mínimo.'}</p>`;
}
export function tiktokTags(rows){
 const n=s=>new Set(rows.filter(r=>r.state===s).map(r=>r.sku)).size,a=n('Coloque'),b=n('Não entre');
 return `${a?`<span class="sales-tag good">${a} ${a===1?'vale a pena':'valem a pena'}</span> `:''}${b?`<span class="sales-tag bad">${b} não entre</span> `:''}`;
}
/** Na campanha contínua o TikTok não informa o máximo: mostra só o mínimo de cada produto. */
export function offersOf(offers,c,base){
 if(c.kind==='price'&&c.eligible!==false)return tiktokOffers(offers,c,base);
 if(c.kind!=='continuous')return [];
 const once=new Map(offers.map(o=>[o.listing_id,{...o,promotion_id:c.campaign_id,entry_price:null}]));return tiktokOffers([...once.values()],c,base);
}
