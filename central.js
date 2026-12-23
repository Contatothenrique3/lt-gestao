// Central de promoções: o que cada plataforma está oferecendo para a conta. Funciona sem custo nem taxa cadastrados.
import {mark} from './marcas.js';
import {esc as e,money as brl,pct} from './api.js';

const names={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'},of={ML:'do Mercado Livre',SHOPEE:'da Shopee',TIKTOK:'do TikTok Shop'};
const kinds={DEAL:'Campanha do Mercado Livre',MARKETPLACE_CAMPAIGN:'O Mercado Livre paga parte',DOD:'Oferta do dia',LIGHTNING:'Oferta relâmpago',SMART_LIGHTNING:'Relâmpago, o Mercado Livre paga parte',PRE_NEGOTIATED:'Desconto combinado',SMART:'O Mercado Livre paga parte',PRICE_MATCHING:'Preço competitivo, o Mercado Livre paga parte',PRICE_MATCHING_MELI_ALL:'O Mercado Livre paga tudo',UNHEALTHY_STOCK:'Liquidação do Full'};
// Criadas pela própria loja: não são oferta da plataforma.
const own=new Set(['SELLER_CAMPAIGN','SELLER_COUPON_CAMPAIGN','PRICE_DISCOUNT','VOLUME']);
const flash=new Set(['LIGHTNING','SMART_LIGHTNING','DOD']);
const whole=v=>new Intl.NumberFormat('pt-BR').format(Number(v||0)),many=(n,one,more)=>`${whole(n)} ${Number(n)===1?one:more}`;
const day=v=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit'}).format(new Date(v));
const moment=v=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(v)).replace(',',' às');
const left=v=>{const d=Math.ceil((Date.parse(v)-Date.now())/864e5);return d<=1?'termina em menos de 1 dia':`faltam ${d} dias`};
const percent=v=>`${Math.round(Number(v)*100)}%`;

export const isOffer=r=>!own.has(r.kind);
/** Impacto para o comprador, sem usar custo: o desconto que ele vê e o destaque que a plataforma dá. */
export function appeal({discount,kind}){const d=Number(discount||0)+1e-9;return d>=.2||(flash.has(kind)&&d>=.1)?'Alto':d>=.1?'Médio':'Baixo'}
/** Preço que basta para entrar; sem ele, o sugerido pela plataforma. */
const entry=r=>{const v=Number(r.entry_price)>0&&Number(r.entry_price)<Number(r.original_price)?Number(r.entry_price):Number(r.price);return {price:v,discount:1-v/Number(r.original_price),kind:r.kind,suggested:v-Number(r.price)>.01?Number(r.price):null}};
const score=r=>appeal(entry(r));
const ranks=['Alto','Médio','Baixo'],tones={Alto:'good',Médio:'warn',Baixo:'neutral','Dá prejuízo':'bad'};
const tag=l=>`<span class="sales-tag ${tones[l]||'warn'}">Impacto ${l.toLowerCase()}</span>`;
const missing={'Sem custo':'Falta o custo','Sem imposto':'Falta o imposto','Sem histórico':'Ainda não vendeu'};
const profit=r=>missing[r.level]?`<span class="central-wait">${missing[r.level]}</span>`:`<span class="sales-tag ${tones[r.level]||'warn'}">${r.level==='Dá prejuízo'?r.level:`Impacto ${r.level.toLowerCase()}`}</span><small>sobram ${brl(r.profit_promo)} por peça${r.status==='candidate'&&entry(r).suggested?', no preço sugerido':''}</small>`;

function groups(rows){
 const found=new Map();
 for(const r of rows){if(!found.has(r.promotion_id))found.set(r.promotion_id,{id:r.promotion_id,kind:r.kind,name:r.name||kinds[r.kind]||'Promoção',open:[],joined:[]});found.get(r.promotion_id)[r.status==='candidate'?'open':'joined'].push(r)}
 const until=g=>Math.min(...[...g.open,...g.joined].map(r=>Date.parse(r.deadline_at||r.ends_at)||Infinity));
 return [...found.values()].sort((a,b)=>!a.open.length-!b.open.length||until(a)-until(b));
}
const earliest=(rows,key)=>rows.map(r=>r[key]).filter(Boolean).sort()[0],latest=(rows,key)=>rows.map(r=>r[key]).filter(Boolean).sort().at(-1);
function offer(g,high){
 const all=[...g.open,...g.joined],start=earliest(all,'starts_at'),end=latest(all,'ends_at'),deadline=earliest(g.open,'deadline_at'),helps=all.some(r=>Number(r.platform_amount)>0);
 const rows=g.open.filter(r=>!high||score(r)==='Alto').sort((a,b)=>ranks.indexOf(score(a))-ranks.indexOf(score(b))||entry(b).discount-entry(a).discount);
 if(high&&!rows.length)return '';
 const when=start&&end?`Vale de ${day(start)} a ${day(end)}.`:end?`Vale até ${day(end)}.`:'';
 return `<section class="card" data-offer="${e(g.id)}"><div class="cardhead"><div><h2>${e(g.name)}</h2><p>${e(kinds[g.kind]||'Promoção')}. ${when}</p></div>${g.open.length?`<span class="sales-tag good">${many(g.open.length,'produto convidado','produtos convidados')}</span>`:'<span class="sales-tag neutral">Você já participa</span>'}</div>
 <dl class="promo-compare central-facts">${deadline?`<div><dt>Entrar até</dt><dd>${moment(deadline)}</dd><dd class="campaign-small">${left(deadline)}</dd></div>`:''}<div><dt>O Mercado Livre paga parte?</dt><dd>${helps?'Sim':'Não'}</dd></div>${g.joined.length?`<div><dt>Já participando</dt><dd>${many(g.joined.length,'produto','produtos')}</dd></div>`:''}</dl>
 ${rows.length?`<div class="tablewrap"><table><thead><tr><th scope="col">Produto</th><th scope="col">Impacto para o comprador</th><th scope="col" class="right">Hoje</th><th scope="col" class="right">Na promoção</th>${helps?'<th scope="col" class="right">Mercado Livre paga</th>':''}<th scope="col">Impacto no seu lucro</th></tr></thead><tbody>${rows.slice(0,200).map(r=>`<tr><td><b>${e(r.title||r.listing_id)}</b><small>${e(r.sku||r.listing_id)}${Number(r.units)?`, ${many(r.units,'vendida','vendidas')} em 30 dias`:''}</small></td><td>${tag(score(r))}<small>o comprador vê ${pct(entry(r).discount)} de desconto</small></td><td class="right">${brl(r.current_price)}</td><td class="right"><b>${brl(entry(r).price)}</b>${entry(r).suggested?`<small>sugerido: ${brl(entry(r).suggested)}</small>`:''}${r.stock_min?`<small>mínimo de ${many(r.stock_min,'peça','peças')}</small>`:''}</td>${helps?`<td class="right">${brl(r.platform_amount)}</td>`:''}<td>${profit(r)}</td></tr>`).join('')}</tbody></table></div>${rows.length>200?`<p class="data-note sales-foot">Mostrando 200 de ${whole(rows.length)}.</p>`:''}`:''}</section>`;
}
function campaign(c){
 const shown=c.platform_min===null||c.platform_min===undefined?null:1-(1-Number(c.seller_discount||0))*(1-Number(c.platform_min)),level=c.kind==='price'&&c.eligible!==false&&shown!==null?appeal({discount:shown,kind:''}):null;
 const [tone,label]=c.eligible===false?['bad','Sua loja não pode']:c.kind==='content'?['neutral','Convite de conteúdo']:c.eligible?['good','Sua loja pode participar']:['warn','Não conferido'];
 return {level,html:`<section class="card cardpad"><div class="campaign-head"><div><h2>${e(c.name)}</h2><p class="subtitle">${c.event?`${e(c.event)}. `:''}${c.sale_start?`Vale de ${day(c.sale_start)} a ${day(c.sale_end)}.`:''}</p></div><span>${level?tag(level)+' ':''}<span class="sales-tag ${tone}">${label}</span></span></div>
 ${c.register_until||shown!==null||(c.seller_discount!==null&&c.seller_discount!==undefined)?`<dl class="promo-compare">${c.register_until?`<div><dt>Entrar até</dt><dd>${moment(c.register_until)}</dd><dd class="campaign-small">${left(c.register_until)}</dd></div>`:''}${c.seller_discount!==null&&c.seller_discount!==undefined?`<div><dt>Você baixa</dt><dd>${Number(c.seller_discount)>0?`${percent(c.seller_discount)} ou mais`:'Nada'}</dd></div>`:''}${shown===null?'':`<div><dt>A plataforma paga</dt><dd>cupom de ${percent(c.platform_min)}${Number(c.platform_max)>Number(c.platform_min)?` a ${percent(c.platform_max)}`:''}</dd></div><div><dt>O comprador vê</dt><dd>${percent(shown)} ou mais</dd></div>`}</dl>`:''}
 ${c.eligibility?`<p><b>${c.eligible===false?'Por que não':'Condição'}:</b> ${e(c.eligibility)}</p>`:''}${c.asks?`<p><b>O que pede:</b> ${e(c.asks)}</p>`:''}${c.gives?`<p><b>O que você ganha:</b> ${e(c.gives)}</p>`:''}${c.url?`<p><a href="${e(c.url)}" target="_blank" rel="noopener noreferrer">Abrir na Central ${of[c.channel]}</a></p>`:''}</section>`};
}

export function centralView({rows,campaigns},state,{metric,blank,goTo}){
 const offers=rows.filter(isOffer),channel=state.channel||='ML',mine=campaigns.filter(c=>c.channel===channel&&!(c.register_until&&Date.parse(c.register_until)<Date.now()));
 const total={ML:new Set(offers.filter(r=>r.status==='candidate').map(r=>r.promotion_id)).size,SHOPEE:campaigns.filter(c=>c.channel==='SHOPEE'&&c.eligible!==false).length,TIKTOK:campaigns.filter(c=>c.channel==='TIKTOK'&&c.eligible!==false).length};
 const tabs=`<div class="tabs promo-channels" role="group" aria-label="Plataforma">${Object.keys(names).map(id=>`<button type="button" data-central-channel="${id}" aria-pressed="${id===channel}" class="${id===channel?'selected':''} tab-${id}">${mark(id)}${names[id]} <small>(${total[id]})</small></button>`).join('')}</div>`;
 const filter=n=>`<div class="central-bar"><p class="data-note">Quem entra na promoção é você, na Central ${of[channel]}.${channel==='ML'?' <a href="https://www.mercadolivre.com.br/anuncios/lista/promos" target="_blank" rel="noopener noreferrer">Abrir a Central</a>':''}</p>${n?`<button type="button" class="btn small" data-central-high aria-pressed="${Boolean(state.high)}">${state.high?'Ver todas':`Só impacto alto (${whole(n)})`}</button>`:''}</div>`;
 if(channel==='ML'){
  const open=offers.filter(r=>r.status==='candidate'),high=open.filter(r=>score(r)==='Alto'),list=groups(offers),next=earliest(open,'deadline_at');
  if(!offers.length)return `${tabs}<section class="card">${blank('Nenhuma oferta do Mercado Livre agora','Quando a plataforma convidar seus produtos, as promoções aparecem aqui.',goTo('connections','Ver conexões'))}</section>`;
  return `${tabs}<div class="metrics">${metric('Promoções oferecidas',whole(total.ML),'Criadas pelo Mercado Livre')}${metric('Convites',whole(open.length),'Um por anúncio em cada promoção')}${metric('Impacto alto',whole(high.length),'Para o comprador, sem contar custo')}${metric('Próximo prazo',next?day(next):'—',next?left(next):'Nenhum prazo informado')}</div>${filter(high.length)}${list.map(g=>offer(g,state.high)).join('')}`;
 }
 if(!mine.length)return `${tabs}<section class="card">${blank(`Nenhuma promoção ${of[channel]} por aqui`,`A conexão com ${channel==='SHOPEE'?'a Shopee':'o TikTok Shop'} ainda não está pronta. Por enquanto, veja os convites na Central ${of[channel]}.`,goTo('promotions','Testar uma promoção'))}</section>`;
 const cards=mine.map(c=>({c,...campaign(c)})).sort((a,b)=>(a.c.eligible===false)-(b.c.eligible===false)||(a.level?ranks.indexOf(a.level):9)-(b.level?ranks.indexOf(b.level):9)),high=cards.filter(x=>x.level==='Alto').length,seen=latest(mine,'seen_at');
 return `${tabs}${seen?`<p class="data-note">Lidas na sua Central do Vendedor em ${moment(seen)}.</p>`:''}${filter(high)}${cards.filter(x=>!state.high||x.level==='Alto').map(x=>x.html).join('')}`;
}
