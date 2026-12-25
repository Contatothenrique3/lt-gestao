// A sua conta ao lado das 3 maiores lojas do mesmo produto no Mercado Livre.
import {mark} from './marcas.js';
import {esc as e,money as brl,pct} from './api.js';
import {account,priceFor} from './preco.js';
import {facts} from './preco-promo.js';
import {fold,item,list,facts as pairs} from './recolher.js';

const types={casal:['Casal','LC'],queen:['Queen','LQ'],solteiro:['Solteiro','LS']},n=v=>Number(v??0),known=v=>v!==null&&v!==undefined;
const whole=v=>new Intl.NumberFormat('pt-BR').format(n(v)),big=v=>n(v)>=1000?`+${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(n(v)/1000)} mil`:whole(v);
const day=v=>v.split('-').reverse().slice(0,2).join('/');
const priceOf=(r,type)=>r?.data.items?.find(i=>i.type===type);

/** rows: retratos por loja e dia; mine: vendas e preços de hoje da própria loja. */
export function compare({rows,mine={},base}){
 const by=new Map();for(const r of [...rows].sort((a,b)=>b.seen_on.localeCompare(a.seen_on)))(by.get(r.seller)||by.set(r.seller,[]).get(r.seller)).push(r);
 const last=[...by.values()].map(([now,before])=>({...now,before})),me=last.find(r=>r.is_me),newest=last.filter(r=>!r.is_me).map(r=>r.seen_on).sort().at(-1);
 // Loja que saiu do top 3 fica no histórico, fora da comparação.
 const top=last.filter(r=>!r.is_me&&r.seen_on===newest).sort((a,b)=>a.position-b.position).slice(0,3);
 if(!top.length)return null;
 const own={...(me?.data||{}),sales:mine.sales??me?.data.sales??0};
 const prices=Object.entries(types).map(([type,[name,prefix]])=>{
  // O mais caro do tamanho: o limite precisa valer para todas as estampas.
  const cost=l=>base.costs.find(c=>c.product_id===l.product_id&&c.sku.startsWith(prefix)&&!/^kit/i.test(c.description))?.cost,listing=(base?.listings||[]).filter(l=>l.channel==='ML'&&l.kind!=='Premium'&&known(cost(l))).sort((a,b)=>n(cost(b))-n(cost(a)))[0],f=listing?facts({listing_id:listing.listing_id},base):{state:'Sem produto'};
  const price=mine.prices?.[type]??priceOf(me,type)?.price??null,first=priceOf(top[0],type)?.price??null,target=n(base?.min_margin),floor=f.list?priceFor(target,f.list,f.costs):null,match=f.list&&first?account(n(first),f.list,f.costs):null;
  const lowest=Math.min(...top.map(r=>priceOf(r,type)?.price??Infinity));
  // O menor preço dos 3 que você ainda consegue cobrir com a margem mínima.
  const reach=f.list&&price?top.map(r=>priceOf(r,type)?.price).filter(v=>v&&v<price-.005).map(v=>account(n(v),f.list,f.costs)).filter(a=>a&&a.margin>=target-1e-9).sort((a,b)=>a.price-b.price)[0]||null:null;
  return {type,name,price,floor,first,match,reach,lowest:Number.isFinite(lowest)?lowest:null,rivals:top.map(r=>({price:priceOf(r,type)?.price??null,before:r.before?priceOf(r.before,type)?.price??null:null,url:priceOf(r,type)?.url||'',sold:priceOf(r,type)?.sold??null})),
   state:!price||!first?'':price<=first+.005?'Mais barato':match&&match.margin>=target-1e-9?'Dá para igualar':match?'Não iguale':''};
 });
 return {top,me:own,prices,seen:newest,target:n(base?.min_margin)};
}
/** O que fazer para chegar mais perto do número 1, do mais simples ao mais trabalhoso. */
export function steps(d){
 const out=[],first=d.top[0],name=e(first.seller),r=d.top.map(t=>t.data);
 for(const p of d.prices){
  if(p.state==='Dá para igualar')out.push([`${p.name}: dá para igualar os ${brl(p.first)} do número 1`,`Você cobra ${brl(p.price)}. Nesse preço ainda sobram ${brl(p.match.profit)} por peça (${pct(p.match.margin)}).`]);
  if(p.state==='Não iguale')out.push([`${p.name}: não iguale os ${brl(p.first)} do número 1`,p.match.profit>0?`Sobrariam só ${brl(p.match.profit)} (${pct(p.match.margin)}). ${p.floor?`Seu limite é ${brl(p.floor)}.`:''}${p.reach?` Mas dá para cobrir ${brl(p.reach.price)}, de outro do top 3: você cobra ${brl(p.price)} e ainda sobrariam ${brl(p.reach.profit)}.`:''}`:`Você perderia ${brl(-p.match.profit)} por peça. ${p.floor?`Seu limite é ${brl(p.floor)}.`:''}`]);
 }
 const most=Math.max(...r.map(x=>n(x.opinions)));
 if(most>n(d.me.opinions)*2)out.push([`Consiga mais avaliações: você tem ${whole(d.me.opinions)}, e os 3 têm de ${whole(Math.min(...r.map(x=>n(x.opinions))))} a ${whole(most)}`,'Quem compara dois preços parecidos olha as opiniões. Coloque um cartão na embalagem pedindo a avaliação com foto.']);
 const full=r.filter(x=>x.full).length;
 if(full&&!d.me.full)out.push([`${full===3?'Os 3 usam':full===1?'Um dos 3 usa':`${full} dos 3 usam`} o Full e você não`,'Simule no Mercado Livre o envio de poucas peças do seu lençol mais vendido antes de decidir.']);
 const coupon=r.filter(x=>x.coupon).length;
 if(coupon&&!d.me.coupon)out.push([`${coupon===3?'Os 3 dão':coupon===1?'Um dos 3 dá':`${coupon} dos 3 dão`} cupom para quem segue a loja`,'Se criar um, tire o valor do cupom do seu preço e confira se continua acima do seu limite.']);
 return out;
}
const yes=v=>v===null||v===undefined?'Não conferido':v?'Sim':'Não';
const tones={'Mais barato':['good','Você está mais barato'],'Dá para igualar':['warn','Dá para igualar'],'Não iguale':['bad','Não iguale']};
/** Um tamanho por linha: o seu preço, o do número 1 e o que dá para fazer. */
function sizeItem(p,d,todo){
 const tone=tones[p.state],text=todo.find(([t])=>t.startsWith(p.name+':'))?.[1];
 return item({title:p.name,sub:p.first?`O número 1 cobra ${brl(p.first)}`:'O número 1 não vende este tamanho',value:p.price?`<b>${brl(p.price)}</b>`:'—',note:tone?`<span class="sales-tag ${tone[0]}">${tone[1]}</span>`:'',
  sheet:`${text?`<div class="sheet-pick"><p>${text}</p></div>`:''}${pairs([['Você cobra',p.price?brl(p.price):'—'],p.floor&&['Seu limite',brl(p.floor)]])}<h3>Preço de cada loja</h3><ul class="sheet-list">${p.rivals.map((r,i)=>`<li><span>${i+1}º ${e(d.top[i].seller)}</span><b>${r.price?r.url?`<a href="${e(r.url)}" target="_blank" rel="noopener noreferrer">${brl(r.price)}</a>`:brl(r.price):'—'}</b></li>`).join('')}</ul>`});
}
export function rivalsView(d){
 if(!d)return '';
 const all=[d.me,...d.top.map(r=>r.data)],row=(label,cell)=>`<tr><th scope="row">${label}</th>${all.map((x,i)=>`<td class="right ${i?'':'rival-me'}">${cell(x)}</td>`).join('')}</tr>`,rating=x=>{const v=(x.items||[]).map(i=>i.rating).filter(known).map(Number);return v.length?`${(v.reduce((a,b)=>a+b)/v.length).toFixed(1).replace('.',',')} de 5`:'—'},todo=steps(d);
 return `<section class="card" id="rival-top"><div class="cardhead"><div><h2>${mark('ML')} Sua conta e o top 3</h2><p>As maiores lojas que vendem jogo de lençol de malha 100% algodão como o seu. Visto em ${day(d.seen)}.</p></div></div>
 ${list(d.prices.map((p,k)=>sizeItem(p,d,todo)),3)}
 ${todo.length?fold('rivais-passos',`<span class="fold-main"><b>Para chegar mais perto do número 1</b><small>${todo.length===1?'1 passo':`${todo.length} passos`}, do mais simples ao mais trabalhoso</small></span>`,`<ol class="leak-todo">${todo.map(([title,text])=>`<li><b>${title}</b><p>${text}</p></li>`).join('')}</ol>`):''}
 ${fold('rivais-lojas','<span class="fold-main"><b>Loja por loja</b><small>Vendas, nota, opiniões, Full, cupom e preços</small></span>',`<div class="tablewrap"><table class="rival-table"><thead><tr><th scope="col"><span class="sales-hidden">O que comparar</span></th><th scope="col" class="right rival-me">Você</th>${d.top.map((r,i)=>`<th scope="col" class="right">${i+1}º ${r.url?`<a href="${e(r.url)}" target="_blank" rel="noopener noreferrer">${e(r.seller)}</a>`:e(r.seller)}</th>`).join('')}</tr></thead><tbody>
 ${row('Vendas',x=>`<b>${big(x.sales)}</b>`)}${row('Selo',x=>e(x.medal||'Ainda não'))}${row('Nota dos lençóis',rating)}${row('Opiniões no anúncio visto',x=>whole(x.opinions))}${row('Seguidores',x=>known(x.followers)?big(x.followers):'—')}${row('Usa o Full',x=>yes(x.full))}${row('Loja oficial',x=>yes(x.official))}${row('Cupom',x=>x.coupon?e(x.coupon):x.coupon===null?'Não conferido':'Não visto')}
 ${d.prices.map((p,k)=>`<tr class="${k?'':'rival-split'}"><th scope="row">Preço ${p.name}</th><td class="right rival-me"><b>${p.price?brl(p.price):'—'}</b>${p.floor?`<small>limite ${brl(p.floor)}</small>`:''}</td>${p.rivals.map((r,i)=>`<td class="right">${r.price?`${r.url?`<a href="${e(r.url)}" target="_blank" rel="noopener noreferrer">${brl(r.price)}</a>`:brl(r.price)}${r.before&&Math.abs(r.before-r.price)>.005?`<small>${r.before>r.price?'baixou, era':'subiu, era'} ${brl(r.before)}</small>`:''}`:'—'}${i===0&&tones[p.state]?`<small><span class="sales-tag ${tones[p.state][0]}">${tones[p.state][1]}</span></small>`:''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`)}
 <p class="data-note sales-foot">Preço cheio, sem o desconto de quem paga com Pix. O limite é o menor preço que deixa ${pct(d.target)} para você, sem contar anúncio pago.</p></section>`;
}
