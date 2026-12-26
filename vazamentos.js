// Onde o dinheiro vaza: o que faltou para cada peça vendida deixar a margem mínima, mais amostras e anúncio sem venda.
import {esc as e,money as brl,pct} from './api.js';
import {icon} from './icons.js';
import {fold,item,list,facts} from './recolher.js';
import {brand,mark} from './marcas.js';
import {isSale} from './lucro.js';
import {exact,total as sum} from './dinheiro.js';
import {account,priceFor,friendly,tiers} from './preco.js';
import {feesFor,costsFor} from './concorrentes.js';

const names={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'};
const n=v=>Number(v??0),low=s=>String(s||'').trim().toLowerCase();
/** Mesmo tamanho e mesmo custo: as cores contam como um anúncio só. */
const family=(sku,cost)=>String(sku).split('-')[0].toUpperCase()+'|'+n(cost).toFixed(2);
const label=(p,one)=>one?p.description:p.description.split(' - ')[0].replace(/^(solteiro \S+) .*$/i,'$1');
const short=t=>String(t||'').replace(/(, | - )[^,]*$/,'');

/** orders: pedidos com lucro real e itens; idle: anúncio em plataforma que não vendeu; pricing: custos, taxas e médias de hoje. */
export function findLeaks({orders,idle={},pricing,rivals=[],campaigns=[],bonus={},today}){
 const target=n(pricing.min_margin),costs=new Map(pricing.costs.map(c=>[low(c.sku),c])),byId=new Map(pricing.costs.map(c=>[c.product_id,c])),channels={},groups=new Map();
 const channel=c=>channels[c]||(channels[c]={channel:c,revenue:0,fees:0,shipping:0,cost:0,tax:0,ads:0,profit:0,orders:0,price:0,ad_leak:0,samples:0,sample_count:0});
 for(const o of orders){
  if(o.situation==='Amostra'){const c=channel(o.channel);c.samples-=n(o.profit);c.sample_count++;continue}
  if(!isSale(o)||o.profit===null||o.profit===undefined||!(n(o.revenue)>0))continue;
  const c=channel(o.channel),revenue=n(o.revenue),min=n(o.min_margin??target);
  c.orders++;c.revenue+=revenue;c.fees+=n(o.fees);c.shipping+=n(o.shipping);c.cost+=n(o.cost);c.tax+=n(o.tax_amount);c.ads+=n(o.ads_amount);c.profit+=n(o.profit);
  const items=(o.items||[]).filter(i=>n(i.quantity)*n(i.unit_price)>0),goods=sum(items,i=>n(i.quantity)*n(i.unit_price)),known=items.map(i=>costs.get(low(i.code||i.sku))),base=sum(items,(i)=>n(i.quantity)*n(costs.get(low(i.code||i.sku))?.cost));
  const lines=items.length?items:[{quantity:1,unit_price:revenue,sku:'',title:'Pedido sem produto'}];
  lines.forEach((i,at)=>{
   const share=items.length?n(i.quantity)*n(i.unit_price)/goods:1,product=known[at],full=known.length>0&&known.every(k=>k&&n(k.cost)>0);
   // O custo do pedido vai para cada peça pelo custo dela; o resto, pelo valor.
   const cost=n(o.cost)*(full?n(i.quantity)*n(product.cost)/base:share),sold=revenue*share,profit=(revenue-n(o.fees)-n(o.shipping)-n(o.tax_amount)-n(o.ads_amount))*share-cost;
   const leak=Math.max(0,sold*min-profit),ads=o.ads_origin==='gasto'?Math.min(leak,n(o.ads_amount)*share):0;c.price+=leak-ads;c.ad_leak+=ads;
   const type=product?family(product.sku,product.cost):low(i.sku)||'?',id=o.channel+'|'+(o.channel==='ML'&&i.listing_id||type);
   const g=groups.get(id)||{id,channel:o.channel,title:'',type,listing:o.channel==='ML'&&i.listing_id||'',sku:'',cost:null,units:0,revenue:0,profit:0,leak:0,ad_leak:0,low:Infinity,high:0,last:0,at:''};
   g.units+=n(i.quantity);g.revenue+=sold;g.profit+=profit;g.leak+=leak;g.ad_leak+=ads;g.low=Math.min(g.low,n(i.unit_price));g.high=Math.max(g.high,n(i.unit_price));
   if(product&&n(product.cost)>n(g.cost))g.cost=n(product.cost);
   if(o.ordered_at>g.at){g.at=o.ordered_at;g.last=n(i.unit_price);g.title=product?.description?label(product,o.channel==='ML'):short(i.title);g.sku=product?.sku||i.sku}
   groups.set(id,g);
  });
 }
 for(const [c,v] of Object.entries(idle)){const x=channel(c);x.ad_leak+=n(v);x.ads+=n(v);x.profit-=n(v)}
 const tidy=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='number'?exact(v):v])),list=Object.values(channels).map(tidy).map(c=>({...c,profit:c.profit-c.samples,leak:c.price+c.ad_leak+c.samples})).map(c=>({...c,per100:c.revenue?c.leak/c.revenue*100:null})).sort((a,b)=>b.leak-a.leak);
 const later=c=>pricing.fees.filter(f=>f.channel===c&&f.valid_from>today).map(f=>f.valid_from).sort()[0]||'';
 const listings=[...groups.values()].map(g=>{
  const fees=feesFor(pricing,g.channel),r={...g,margin:g.revenue?g.profit/g.revenue:null,suggested:null,least:null,today:g.last,now:null,later:null,rival:null};
  const near=rivals.filter(x=>x.channel===g.channel&&byId.get(x.product_id)&&family(byId.get(x.product_id).sku,byId.get(x.product_id).cost)===g.type).sort((a,b)=>n(a.price)-n(b.price))[0];
  if(near)r.rival={name:near.competitor,price:n(near.price)};
  if(!(g.cost>0)||!fees.length||pricing.tax===null||pricing.tax===undefined)return r;
  const c=costsFor(pricing,g.channel,g.cost),best=f=>friendly(priceFor(target,f,c),target,f,c),day=later(g.channel);
  // Na venda, o preço já vem sem o cupom da loja. O de hoje, lido no TikTok Shop, ainda não.
  const plain={...c,deals:null},shown=g.channel==='TIKTOK'?pricing.offers?.find(o=>{const p=costs.get(low(o.listing_id));return p&&family(p.sku,p.cost)===g.type}):null;
  r.today=shown?n(shown.price):g.last;r.now=account(r.today,fees,shown?c:plain);r.suggested=best(fees);r.least=friendly(priceFor(target,fees,plain),target,fees,plain);
  if(day)r.later={day,price:best(tiers(pricing.fees,g.channel,day))};
  return r;
 }).sort((a,b)=>b.leak-a.leak||a.margin-b.margin);
 const idleAds=campaigns.filter(c=>n(c.spend)>0&&!(n(c.revenue)>0)).map(c=>({channel:c.channel,name:c.name,status:c.status,spend:n(c.spend)})).sort((a,b)=>b.spend-a.spend);
 return {total:sum(list,c=>c.leak),target,channels:list,listings,idleAds,bonus};
}

const day=v=>v.split('-').reverse().slice(0,2).join('/');
const cents=v=>v>=.005;
const extra=g=>g.channel==='TIKTOK'?'Em algumas vendas, o anúncio e o afiliado levaram mais.':'Em alguma venda, o envio ou a taxa saiu mais caro.';
function advice(g,target){
 if(!g.suggested)return 'Falta o custo ou a taxa para sugerir.';
 if(g.now&&g.now.margin>=target-1e-9)return cents(g.leak)?`O preço atual já deixa ${pct(g.now.margin)}. ${g.ad_leak>g.leak/2?'O problema foi o anúncio pago.':g.low<g.today-.005?'A perda veio de vendas com desconto maior.':extra(g)}`:`Mantenha. Deixa ${pct(g.now.margin)}.`;
 const left=g.now?`Hoje deixa ${pct(g.now.margin)}. `:'';
 return left+(g.rival&&g.rival.price<g.suggested?`Há concorrente a ${brl(g.rival.price)}: suba aos poucos ou gaste menos com anúncio.`:'Suba o preço ou dê menos desconto.');
}
/** O que fazer, do que mais pesa para o que menos pesa. */
export function actions(d){
 const out=[],tt=d.channels.find(c=>c.channel==='TIKTOK');
 for(const c of d.channels)if(cents(c.samples))out.push([c.samples,`${c.sample_count===1?'Uma amostra custou':`${c.sample_count} amostras custaram`} ${brl(c.samples)} no ${names[c.channel]}`,'Combine a publicação do vídeo antes de enviar, e mande a peça mais barata.']);
 for(const a of d.idleAds)if(cents(a.spend)&&d.channels.some(c=>c.channel===a.channel&&cents(c.ad_leak)))out.push([a.spend,`"${e(a.name)}" gastou ${brl(a.spend)} sem vender (${names[a.channel]})`,`${a.status==='active'?'Ela consta como ligada. Pause':'Ela já está parada. Deixe assim'} e só volte com foto, título e preço ajustados.`]);
 for(const g of d.listings.filter(g=>g.leak-g.ad_leak>=1&&g.suggested).slice(0,4)){
  const ok=g.now&&g.now.margin>=d.target-1e-9;
  out.push([g.leak-g.ad_leak,`${e(g.title)}: faltaram ${brl(g.leak-g.ad_leak)} (${names[g.channel]})`,g.low<g.least-.005?`Você vendeu ${g.low<g.high?`de ${brl(g.low)} a ${brl(g.high)}`:`por ${brl(g.low)}`}. ${ok?'Mantenha o preço atual e não aceite':'Evite'} desconto ou cupom que deixe a peça abaixo de ${brl(g.least)}.`:`O preço cobre a conta na média. ${extra(g)}`]);
 }
 return out.sort((a,b)=>b[0]-a[0]).slice(0,6);
}
/** Custos que ainda vão subir. */
export function ahead(d){
 const out=[],up=d.listings.filter(g=>g.later&&g.later.price&&g.suggested&&g.later.price>g.suggested);
 if(up.length)out.push(`A partir de ${day(up[0].later.day)}, as taxas ${up[0].channel==='SHOPEE'?'da':'do'} ${names[up[0].channel]} sobem. Para continuar com ${pct(d.target)}: ${up.map(g=>`${e(g.title)}, ${brl(g.later.price)}`).join('; ')}.`);
 for(const [c,b] of Object.entries(d.bonus||{}))if(b.left>0&&b.rate>0)out.push(`Restam ${brl(b.left)} do bônus de anúncios do ${names[c]}. Quando acabar, os anúncios passam a custar cerca de ${brl(b.rate*100)} a cada R$ 100 vendidos.`);
 return out;
}
const parts=[['cost','Produto'],['fees','Taxas'],['shipping','Envio'],['tax','Imposto'],['ads','Anúncios'],['samples','Amostras'],['profit','Sobra']];
function platform(c,first){
 const why=[['samples','amostras'],['ad_leak','anúncio'],['price','venda com margem baixa']].filter(([k])=>cents(c[k])).sort((a,b)=>c[b[0]]-c[a[0]]),shown=parts.filter(([k])=>c[k]>.004);
 return fold('vaza-'+c.channel,`<span class="fold-main"><b>${brand(c.channel)}</b></span><span class="fold-tags">${first?'<span class="sales-tag bad">Vaza mais</span>':''}<b class="${cents(c.leak)?'sales-negative':''}">${brl(c.leak)}</b></span>`,`<p>${why.length?why.map(([k,label])=>`${brl(c[k])} em ${label}`).join(' · '):'Nenhum vazamento no período.'}</p>
 ${c.revenue?`<div class="cloth leak-cloth" aria-hidden="true">${shown.map(([k])=>`<i class="cut cut-${k}" data-grow="${(c[k]/c.revenue).toFixed(5)}"></i>`).join('')}</div><p class="leak-key">De cada R$ 100 vendidos: ${shown.map(([k,label])=>`<span><i class="cut-${k}"></i>${k==='fees'&&c.channel==='TIKTOK'?'Taxas, anúncio e afiliado':label} ${brl(c[k]/c.revenue*100)}</span>`).join('')}${c.profit<0?`<span class="sales-negative">Falta ${brl(-c.profit/c.revenue*100)}</span>`:''}</p>`:''}`);
}
function listing(g,target){
 const good=g.now&&g.now.margin>=target-1e-9,name=e((g.title||g.sku||'Sem identificação').replace(/ com 2 fronhas/i,''));
 return item({title:name,sub:`${mark(g.channel,'is-small')}${names[g.channel]} · ${g.units} ${g.units===1?'peça':'peças'}`,value:!g.suggested?'<span class="sales-tag warn">Falta dado</span>':good?`<b class="promo-price">${brl(g.today)}</b>`:`<b class="promo-price">${brl(g.suggested)}</b>`,note:cents(g.leak)?`<span class="sales-negative">vazou ${brl(g.leak)}</span>`:good?'pode manter':'preço sugerido',
  sheet:`<p class="sheet-pick">${advice(g,target)}</p>${facts([['Plataforma',names[g.channel]],['Peças vendidas',String(g.units)],['Margem no período',pct(g.margin)],['Vazou',brl(g.leak)],[g.today===g.last?'Último preço':'Preço hoje',brl(g.today)],g.now?.off>.005&&['Seu cupom',`tira ${brl(g.now.off)}`],g.suggested&&['Preço sugerido',`<b>${brl(g.suggested)}</b>`],g.listing&&['Anúncio',e(g.listing)]])}`});
}
export function leaksView(d){
 if(!d.channels.length)return '';
 const top=d.channels[0],ad=d.listings.find(g=>cents(g.leak)),todo=actions(d),soon=ahead(d),rate=[...d.channels].filter(c=>c.per100!==null).sort((a,b)=>b.per100-a.per100)[0];
 const well=g=>!cents(g.leak)&&g.now&&g.now.margin>=d.target-1e-9,bad=d.listings.filter(g=>!well(g)),fine=d.listings.filter(well),rows=found=>list(found.map(g=>listing(g,d.target)),5,'anúncios'),step=([,title,text])=>`<li><b>${title}</b><p>${text}</p></li>`;
 return `<section class="card cardpad leaks"><h2 class="leak-title">${icon('Leak')}Onde o dinheiro vaza</h2><p class="subtitle">Soma o que faltou para cada venda deixar ${pct(d.target)}, as amostras e os anúncios que você pagou sem retorno.</p>
 <div class="leak-top"><div><span>Vazou no período</span><strong>${brl(d.total)}</strong></div><div><span>Plataforma que mais vaza</span><strong>${cents(top.leak)?`${mark(top.channel,'is-small')}${names[top.channel]}`:'Nenhuma'}</strong><p>${cents(top.leak)?brl(top.leak):''}${rate&&cents(top.leak)&&rate!==top?`. Por venda, a pior é ${names[rate.channel]}: ${brl(rate.per100)} a cada R$ 100.`:''}</p></div><div><span>Anúncio que mais vaza</span><strong class="leak-name">${ad?e(ad.title):'Nenhum'}</strong><p>${ad?`${names[ad.channel]}, ${brl(ad.leak)}${ad.ad_leak>ad.leak/2?`, sendo ${brl(ad.ad_leak)} de anúncio pago`:''}`:''}</p></div></div>
 ${todo.length?`<h3>O que fazer primeiro</h3><ol class="leak-todo">${todo.slice(0,2).map(step).join('')}</ol>${todo.length>2?`<details class="fold fold-more"><summary>Ver mais ${todo.length-2}</summary><ol class="leak-todo" start="3">${todo.slice(2).map(step).join('')}</ol></details>`:''}`:''}
 ${soon.length?`<div class="notice amber leak-soon"><div><strong>Vai ficar mais caro</strong>${soon.map(t=>`<p>${t}</p>`).join('')}</div></div>`:''}
 <h3>Por plataforma</h3>${d.channels.map((c,i)=>platform(c,i===0&&cents(c.leak))).join('')}</section><!--precos--><section class="card"><div class="cardhead"><div><h2>Anúncios e preço sugerido</h2><p>Toque para ver o que fazer. O preço deixa ${pct(d.target)}${d.listings.some(g=>g.channel==='TIKTOK')?', já com anúncio e afiliado no TikTok':''}${d.listings.some(g=>g.channel==='SHOPEE')?' e sem o anúncio da Shopee':''}.</p></div></div>
 ${bad.length?rows(bad):'<p class="data-note sales-foot">Todos os anúncios vendidos estão deixando a margem mínima.</p>'}${fine.length?`<details class="leak-fine"><summary>Ver ${fine.length} ${fine.length===1?'anúncio que está':'anúncios que estão'} bem</summary>${rows(fine)}</details>`:''}</section>`;
}
export function sizeLeaks(box){for(const p of box.querySelectorAll('[data-grow]'))p.style.flexGrow=p.dataset.grow}
