// Testa uma promoção antes de entrar. Serve para as plataformas que não enviam convites pela conexão.
import {request,esc as e,money as brl,pct,numeric} from './api.js';
import {tiers,account} from './preco.js';
import {floorFor} from './preco-promo.js';
import {fold,item,list as rowsOf,facts} from './recolher.js';
import {join,colorsOf,colorList} from './promo-grupos.js';
import {offersOf,tiktokList,tiktokTags} from './central-tiktok.js';

const plain=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const typed=text=>{const t=String(text??'').trim().replace(/^R\$\s*/,'');if(!t)return null;const v=Number(numeric(t));return Number.isFinite(v)?v:NaN};
const field=v=>v===null||v===undefined?'':Number(v).toFixed(2).replace('.',',');
const cents=v=>Math.round(v*100)/100;

/** Mesma régua usada nos convites do Mercado Livre (função icomm_promotions_report do banco). */
export function level(today,promo,original){
 const times=promo.profit>0&&today.profit>0?today.profit/promo.profit:null,discount=1-promo.price/(original||today.price);
 return {times,discount,level:promo.profit<=0?'Dá prejuízo':(times??0)<=1.25&&discount>=.1-1e-9?'Alto':(times??0)<=1.6&&discount>=.05-1e-9?'Médio':'Baixo'};
}
/** Maior desconto inteiro, até 70%, que ainda fica em cada nível. A taxa muda de faixa com o preço, então cada um é conferido. */
export function deepest(price,list,costs){
 const today=account(price,list,costs),found={Alto:null,Médio:null};if(!today||today.profit<=0)return found;
 for(let off=5;off<=70;off++){const promo=account(cents(price*(1-off/100)),list,costs);if(!promo)continue;const r=level(today,promo,price);if(r.level in found)found[r.level]={off,price:promo.price,profit:promo.profit,times:r.times}}
 return found;
}

/** Campanha da plataforma: você baixa o mínimo pedido e a plataforma paga o cupom. O impacto olha o desconto que o cliente vê. */
export function campaignLevel(today,list,costs,c){
 const now=account(today,list,costs),seller=Number(c.seller_discount||0),promo=account(cents(today*(1-seller)),list,costs);if(!now||!promo)return null;
 const shown=1-(1-seller)*(1-Number(c.platform_min||0)),times=promo.profit>0&&now.profit>0?now.profit/promo.profit:null;
 const level=promo.profit<=0?'Dá prejuízo':(times??0)<=1.25&&shown>=.1-1e-9?'Alto':(times??0)<=1.6&&shown>=.05-1e-9?'Médio':'Baixo';
 return {price:promo.price,now:now.profit,profit:promo.profit,shown,times,level};
}
/** Preço de hoje lido no TikTok Shop. O da última venda pode vir com cupom, que não é o preço do produto. */
export function realPrices({recent,offers=[]}){
 const others=recent.filter(r=>r.channel!=='TIKTOK'),sold=new Map(recent.filter(r=>r.channel==='TIKTOK').map(r=>[plain(r.sku),r])),now=new Map(offers.map(o=>[plain(o.listing_id),o]));
 return now.size?[...others,...[...now].map(([k,o])=>({units:0,title:o.title||o.listing_id,...sold.get(k),channel:'TIKTOK',sku:o.listing_id,price:Number(o.price)}))]:recent;
}
const state={channel:'SHOPEE',product:'',cost:'',today:'',promo:''};
export const promoTester=channel=>{state.channel=channel;return '<div id="promo-test"><section class="card cardpad" role="status">Buscando custos e taxas…</section></div>'};

export function mountTester(root){
 let data=null;const $=q=>root.querySelector(q),channel=state.channel,of=channel==='TIKTOK'?'do TikTok Shop':'da Shopee',at=channel==='TIKTOK'?'no TikTok Shop':'na Shopee',the=channel==='TIKTOK'?'O TikTok Shop':'A Shopee';
 const costs=cost=>({cost,tax:Number(data.tax),ads:Number((channel==='TIKTOK'?data.tiktok??data.ads:data.ads)||0),deals:channel==='TIKTOK'?data.deals:null}),list=()=>tiers(data.fees,channel);
 const nextFees=()=>data.fees.filter(f=>f.channel===channel&&f.valid_from>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())).map(f=>f.valid_from).sort()[0]||'';
 const signed=v=>`<span class="${v<0?'sales-negative':''}">${brl(v)}</span>`;
 const tag=l=>`<span class="sales-tag ${{Alto:'good','Dá prejuízo':'bad',Baixo:'neutral'}[l]||'warn'}">${{Alto:'Impacto alto',Médio:'Impacto médio',Baixo:'Impacto baixo'}[l]||l}</span>`;
 const more=r=>r.level==='Dá prejuízo'?'Não entre com este preço.':(r.times??0)<=1?'Você ganha por peça o mesmo que hoje, ou mais.':`Para ganhar o mesmo que hoje, venda ${Math.ceil((r.times-1)*100-1e-6)}% a mais.`;
 const advice=best=>best.Alto?`Dá para baixar até <b>${brl(best.Alto.price)}</b> (${best.Alto.off}% de desconto) e continuar com impacto alto.`:best.Médio?`Nenhum desconto chega a impacto alto neste produto. O melhor é até <b>${brl(best.Médio.price)}</b> (${best.Médio.off}%), com impacto médio.`:'Neste preço de hoje, nenhum desconto compensa. Reveja o custo ou o preço antes de entrar em promoção.';
 function result(){
  const box=$('#promo-result'),cost=typed(state.cost),today=typed(state.today),promo=typed(state.promo);
  for(const [v,label] of [[cost,'Custo da peça'],[today,'Preço hoje'],[promo,'Preço na promoção']])if(v!==null&&!(v>0&&v<=1e6)){box.innerHTML=`<p class="sales-error" role="alert">${label}: use só números, como 89,90.</p>`;return}
  if(!cost||!today){box.innerHTML='<p class="subtitle">Escolha o produto, ou digite o custo e o preço de hoje.</p>';return}
  const floor=floorFor(data,channel,cost),least=floor?` Para manter ${pct(data.min_margin)} de margem, nunca coloque menos de <b>${brl(floor)}</b>.`:'',now=account(today,list(),costs(cost)),best=deepest(today,list(),costs(cost));
  if(!now){box.innerHTML='<p class="sales-error" role="alert">As taxas cadastradas não cobrem este preço. Confira em Custos e taxas.</p>';return}
  if(!promo){box.innerHTML=`<p>Hoje sobram <b>${signed(now.profit)}</b> por peça.${least} ${advice(best)}</p>`;return}
  if(promo>=today){box.innerHTML='<p class="sales-error" role="alert">O preço na promoção precisa ser menor que o de hoje.</p>';return}
  const then=account(promo,list(),costs(cost));
  if(!then){box.innerHTML='<p class="sales-error" role="alert">As taxas cadastradas não cobrem este preço. Confira em Custos e taxas.</p>';return}
  const r=level(now,then,today);
  box.innerHTML=`<p class="promo-verdict">${tag(r.level)} ${more(r)}</p><dl class="promo-compare"><div><dt>Desconto</dt><dd>${pct(r.discount)}</dd></div><div><dt>Sobra hoje</dt><dd>${signed(now.profit)}</dd></div><div><dt>Sobra na promoção</dt><dd>${signed(then.profit)}</dd></div><div><dt>Taxas na promoção</dt><dd>${brl(then.fees)}</dd></div></dl><p>${floor&&promo<floor-.005?`<b class="sales-negative">Este preço deixa menos que a sua margem mínima.</b>`:''}${least} ${advice(best)}</p>`;
 }
 function overview(){
  const later=nextFees(),bySku=new Map(data.costs.map(c=>[plain(c.sku),c])),rows=data.recent.filter(r=>r.channel===channel).map(r=>{const c=bySku.get(plain(r.sku)),cost=c&&c.cost!==null?Number(c.cost):null;return {...r,title:c?.description||r.title,cost,best:cost===null?null:deepest(Number(r.price),list(),costs(cost)),floor:floorFor(data,channel,cost),later:later?floorFor(data,channel,cost,later):null}});
  const rank=r=>!r.best?3:r.best.Alto?0:r.best.Médio?1:2;rows.sort((a,b)=>rank(a)-rank(b)||b.units-a.units);
  if(!rows.length)return `<div class="empty"><h3>Seus produtos ${of} ainda não aparecem</h3><p>Envie a planilha de pedidos ${of} em Conexões. O sistema passa a mostrar até quanto dá para baixar em cada produto.</p><button type="button" class="btn small" data-sales-tab="connections">Enviar planilha</button></div>`;
  const cell=x=>x?`${brl(x.price)}, ${x.off}% de desconto (sobram ${brl(x.profit)})`:'Não chega',day=later.split('-').reverse().slice(0,2).join('/');
  return rowsOf(join(rows,r=>[r.price,r.floor,r.later].join('|')).map((g,i)=>{const r=g.rows[0],id='pick-'+i,low=r.floor&&r.price<r.floor-.005;
   return item({title:e(g.name),sub:[colorsOf(g),`hoje ${brl(r.price)}`].filter(Boolean).join(' · '),value:!r.best?'<span class="sales-tag warn">Sem custo</span>':r.floor?`<b class="promo-price">${brl(r.floor)}</b>`:'—',note:low?'<span class="sales-tag bad">Preço de hoje abaixo</span>':'mínimo',
    sheet:`${facts([r.floor&&['Nunca abaixo de',`<b>${brl(r.floor)}</b>`],r.later&&r.later>r.floor&&[`A partir de ${day}`,`<b>${brl(r.later)}</b>`],['Preço hoje',brl(r.price)],r.best&&['Impacto alto até',cell(r.best.Alto)],r.best&&['Impacto médio até',cell(r.best.Médio)]])}<p><button type="button" class="btn" data-press="${id}">Testar um preço</button></p>${colorList(g)}`,
    extra:`<button type="button" hidden id="${id}" data-promo-pick="${e(r.sku)}" data-price="${e(r.price)}"></button>`})}),8,'produtos');
 }
 const choose=(sku,price=null)=>{
  const t=plain(sku),item=t&&data.costs.find(c=>plain(c.sku)===t||plain(c.description)===t),sold=t&&data.recent.find(r=>r.channel===channel&&plain(r.sku)===plain(item?.sku??t));
  if(item&&item.cost!==null)state.cost=field(item.cost);if(price!==null||sold)state.today=field(price??sold.price);
  $('#promo-found').textContent=!t?'Opcional.':item?item.cost===null?`${item.description}: sem custo cadastrado.`:item.description:'Escolha na lista ou digite os valores ao lado.';
  for(const k of ['cost','today'])$('#promo-'+k).value=state[k];
 };
 const when=v=>v?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(v)).replace(',',' às'):'';
 const left=v=>{const d=Math.ceil((Date.parse(v)-Date.now())/864e5);return d<=0?'termina hoje':d===1?'falta 1 dia':`faltam ${d} dias`};
 const percent=v=>`${Math.round(Number(v)*100)}%`;
 function campaigns(){
  const mine=(data.campaigns||[]).filter(c=>c.channel===channel);if(!mine.length)return '';
  const rank=c=>c.kind==='price'&&c.eligible?0:c.kind==='content'&&c.eligible!==false?1:c.kind==='continuous'?2:3;
  const can=c=>c.eligible===false?['bad','Sua loja não pode']:c.kind==='content'?['neutral','Convite: conteúdo']:c.eligible?['good','Sua loja pode participar']:['warn','Não conferido'];
  const ready=data.tax!==null&&data.tax!==undefined&&list().length;
  const offered=c=>channel==='TIKTOK'?offersOf(data.offers||[],c,data):[];
  const products=c=>{
   const own=offered(c);if(own.length)return tiktokList(own,c);
   if(c.kind!=='price'||c.eligible===false)return '';
   if(!ready)return `<p class="data-note">Para ver o nível de impacto de cada produto, informe o imposto e as taxas ${of} em Custos e taxas.</p>`;
   const bySku=new Map(data.costs.map(x=>[plain(x.sku),x])),rows=data.recent.filter(r=>r.channel===channel).map(r=>{const k=bySku.get(plain(r.sku));return {...r,title:k?.description||r.title,result:k&&k.cost!==null?campaignLevel(Number(r.price),list(),costs(Number(k.cost)),c):null,floor:k&&k.cost!==null?floorFor(data,channel,Number(k.cost),c.sale_end?new Date(Date.parse(c.sale_end)-108e5).toISOString().slice(0,10):''):null}}).sort((a,b)=>b.units-a.units);
   if(!rows.length)return `<p class="data-note">Envie a planilha de pedidos ${of} em Conexões para ver o nível de impacto de cada produto.</p>`;
   return rowsOf(join(rows,r=>[r.price,r.result?.price,r.floor].join('|')).map(g=>{const r=g.rows[0],x=r.result,no=x&&r.floor&&x.price<r.floor-.005;
    return item({title:e(g.name),sub:[colorsOf(g),`hoje ${brl(r.price)}`].filter(Boolean).join(' · '),value:!x?'<span class="sales-tag warn">Sem custo</span>':no?'<span class="sales-tag bad">Não entre</span>':`<b class="promo-price">${brl(x.price)}</b>`,note:r.floor?`mínimo ${brl(r.floor)}`:'',
     sheet:`${x?`<p class="sheet-pick">${no?`<span class="sales-tag bad">Não entre</span> A campanha pede ${brl(x.price)}, abaixo do seu mínimo.`:`Coloque <b class="promo-price">${brl(x.price)}</b>`}</p>${facts([r.floor&&['Nunca abaixo de',`<b>${brl(r.floor)}</b>`],['Sobra por peça',signed(x.profit)],['Sobra hoje',brl(x.now)],['Preço hoje',brl(r.price)],['Cliente vê',`${percent(x.shown)} de desconto ou mais`],['Impacto',tag(x.level)]])}`:'<p>Informe o custo em Custos e taxas.</p>'}${colorList(g)}`})}),6,'produtos');
  };
  return `<div class="central-bar"><h2>Campanhas abertas</h2></div>${mine.sort((a,b)=>rank(a)-rank(b)).map((c,i)=>{const [tone,label]=can(c);return fold('campanha-'+c.campaign_id,`<span class="fold-main"><b>${e(c.name)}</b><small>${c.sale_start?`Vale de ${when(c.sale_start).slice(0,5)} a ${when(c.sale_end).slice(0,5)}`:e(c.event||'')}${c.register_until?` · <b>${left(c.register_until)} para entrar</b>`:''}</small></span><span class="fold-tags">${tiktokTags(offered(c))}<span class="sales-tag ${tone}">${label}</span></span>`,`${products(c)}
   <details class="fold fold-more"${c.kind==='price'&&c.eligible!==false?'':' open'}><summary>Regras da campanha</summary><dl class="promo-compare">${c.register_until?`<div><dt>Inscrição até</dt><dd>${when(c.register_until)}</dd><dd class="campaign-small">${left(c.register_until)}</dd></div>`:''}${c.seller_discount!==null&&c.seller_discount!==undefined?`<div><dt>Você baixa</dt><dd>${c.seller_discount>0?`${percent(c.seller_discount)} ou mais`:'Nada'}</dd></div>`:''}${c.platform_min!==null&&c.platform_min!==undefined?`<div><dt>${channel==='TIKTOK'?'O TikTok':'A plataforma'} paga</dt><dd>cupom de ${percent(c.platform_min)}${c.platform_max>c.platform_min?` a ${percent(c.platform_max)}`:''}</dd></div>`:''}</dl>
   ${c.eligibility?`<p><b>${c.eligible===false?'Por que não':'Condição'}:</b> ${e(c.eligibility)}</p>`:''}${c.asks?`<p><b>O que pede:</b> ${e(c.asks)}</p>`:''}${c.gives?`<p><b>O que você ganha:</b> ${e(c.gives)}</p>`:''}${c.url?`<p><a href="${e(c.url)}" target="_blank" rel="noopener noreferrer">Abrir na Central ${of}</a></p>`:''}</details>`,i===0&&c.kind==='price','card')}).join('')}`;
 }
 function paint(){
  const missing=data.tax===null||data.tax===undefined?'o imposto sobre a venda':!list().length?`as taxas ${of}`:'';
  if(missing){root.innerHTML=`${campaigns()}<section class="card"><div class="empty"><h3>Falta informar ${missing}</h3><p>Sem isso, o nível da promoção sairia errado.</p><button type="button" class="btn primary" data-sales-tab="setup">Informar agora</button></div></section>`;return}
  const input=(key,label,hint)=>`<div><label for="promo-${key}">${label}</label><input id="promo-${key}" name="${key}" inputmode="decimal" autocomplete="off" value="${e(state[key])}"><p class="hint">${hint}</p></div>`;
  root.innerHTML=`${campaigns()}${fold('testar-preco','<span class="fold-main"><b>Testar um preço</b><small>Vale a pena entrar nesta promoção?</small></span>',`<p class="fold-text">${the} mostra os convites na Central do Vendedor. Copie o preço pedido para cá antes de aceitar.</p>
  <form id="promo-form" novalidate><div class="formgrid promo-fields"><div><label for="promo-product">Produto</label><input id="promo-product" name="product" list="promo-products" autocomplete="off" placeholder="Nome ou SKU" value="${e(state.product)}"><datalist id="promo-products">${data.costs.map(c=>`<option value="${e(c.sku)}">${e(c.description)}</option>`).join('')}</datalist><p class="hint" id="promo-found">Opcional.</p></div>${input('cost','Custo da peça (R$)','Com a embalagem.')}${input('today','Preço hoje (R$)','O que o cliente paga agora.')}${input('promo','Preço na promoção (R$)','Não desconte cupom pago pela plataforma.')}</div></form><div id="promo-result" aria-live="polite"></div>`,false,'card')}
  <section class="card"><div class="cardhead"><div><h2>Até quanto dá para baixar</h2><p>Toque para ver os descontos possíveis e testar.</p></div></div>${overview()}</section>`;result();
 }
 root.addEventListener('submit',event=>{event.preventDefault();event.stopPropagation()});
 root.addEventListener('input',event=>{event.stopPropagation();const x=event.target;state[x.name]=x.value;if(x.name==='product')choose(x.value);result()});
 root.addEventListener('click',event=>{const pick=event.target.closest('[data-promo-pick]');if(!pick)return;$('#promo-form').closest('details').open=true;state.product=pick.dataset.promoPick;state.promo='';state.cost='';$('#promo-product').value=state.product;$('#promo-promo').value='';choose(state.product,Number(pick.dataset.price));result();const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;$('#promo-form').scrollIntoView({behavior:reduced?'auto':'smooth',block:'center'});$('#promo-promo').focus({preventScroll:true})});
 request('sales/pricing').then(r=>{if(!root.isConnected)return;data={recent:[],campaigns:[],...r};if(channel==='TIKTOK')data.recent=realPrices(data);paint()}).catch(error=>{if(root.isConnected)root.innerHTML=`<div class="errorbox sales-retry" role="alert"><p>${e(error.message)}</p><button type="button" class="btn small" data-sales-retry>Tentar de novo</button></div>`});
}
