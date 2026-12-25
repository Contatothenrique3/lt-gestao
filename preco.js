import {request,esc as e,money as brl,pct,numeric} from './api.js';

const names={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'},order=['ML','SHOPEE','TIKTOK'];
const plain=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());

/** Faixas que valem hoje no canal, da menor para a maior. Mesma escolha que o banco faz para cada pedido. */
export function tiers(fees,channel,day=today()){
 const valid=fees.filter(f=>f.channel===channel&&f.valid_from<=day),last=valid.reduce((m,f)=>f.valid_from>m?f.valid_from:m,'');
 return valid.filter(f=>f.valid_from===last).map(f=>({min:Number(f.min_price),commission:Number(f.commission),fixed:Number(f.fixed_fee),share:Number(f.fixed_fee_max_share),program:Number(f.program_rate),cap:f.program_cap===null||f.program_cap===undefined?Infinity:Number(f.program_cap)})).sort((a,b)=>a.min-b.min);
}
/** Quanto entra por peça depois dos descontos que saem do bolso da loja. */
export function paidFor(price,deals,quantity=1){
 if(!deals)return price;
 const each=deals.more&&quantity>=deals.more.from?Math.round(price*(1-deals.more.share)*100)/100:price,off=deals.coupon&&each*quantity>=deals.coupon.from-1e-9?deals.coupon.off:0;
 return each-off/quantity;
}
/** A conta de uma peça vendida por este preço. deals e quantity: descontos da própria loja, que diminuem o que entra. */
export function account(price,list,{cost,shipping=0,tax=0,ads=0,deals=null,quantity=1}){
 const paid=paidFor(price,deals,quantity),tier=list.filter(t=>t.min<=paid).at(-1);if(!tier||!(paid>0))return null;
 const fees=paid*tier.commission+Math.min(tier.fixed,paid*tier.share)+Math.min(paid*tier.program,tier.cap),profit=paid-fees-shipping-cost-paid*(tax+ads);
 return {price,off:price-paid,fees,shipping,cost,tax:paid*tax,ads:paid*ads,profit,margin:profit/paid};
}
/** Menor preço que deixa a margem pedida. Dentro de cada faixa a margem só cresce com o preço. */
export function priceFor(target,list,costs,limit=10000){
 const ok=cents=>{const a=account(cents/100,list,costs);return a&&a.margin>=target-1e-9};
 // Onde o cupom começa a valer a sobra cai, então ali também começa uma faixa.
 const steps=[...new Set([...list.map(t=>Math.round(t.min*100)),...(costs.deals?.coupon?[Math.round(costs.deals.coupon.from*100)]:[])])].sort((a,b)=>a-b);
 for(let i=0;i<steps.length;i++){
  let low=Math.max(1,steps[i]),high=(steps[i+1]??limit*100)-1;
  if(high<low||!ok(high))continue;
  while(low<high){const middle=Math.floor((low+high)/2);if(ok(middle))high=middle;else low=middle+1}
  return low/100;
 }
 return null;
}
/** Sobe para o próximo final ,90, desde que a margem continue boa. */
export function friendly(price,target,list,costs){
 if(price===null)return null;
 for(let p=Math.floor(price)+.9,n=0;n<30;p++,n++){if(p+1e-9<price)continue;const a=account(Math.round(p*100)/100,list,costs);if(a&&a.margin>=target-1e-9)return a.price}
 return price;
}

const state={product:'',cost:'',margin:'',ads:'',tiktok:'',mlFee:'',mlShipping:'',prices:{}};
export function choosePrice(sku){Object.assign(state,{product:sku,cost:'',prices:{}})}
export const renderPrice=header=>header('Calcular preço','Escolha o produto e quanto quer que sobre. O sistema mostra por quanto vender em cada plataforma.')+'<div id="price-view"><section class="card cardpad" role="status">Buscando custos e taxas…</section></div>';

export function mountPrice(root,openSetup){
 let data=null;
 const n=text=>{const t=String(text??'').trim().replace(/^R\$\s*/,'');if(!t)return null;const v=Number(numeric(t));return Number.isFinite(v)?v:NaN};
 const show=v=>v===null||v===undefined?'':String(Number(Number(v).toFixed(4))).replace('.',',');
 const input=(name,label,hint,prefix='')=>`<div><label for="price-${name}">${label}</label><input id="price-${name}" name="${name}" inputmode="decimal" value="${e(state[name])}" ${prefix}>${hint?`<p class="hint">${hint}</p>`:''}</div>`;
 const lists=()=>{const fee=n(state.mlFee);return {ML:fee!==null&&fee>=0&&fee<100?[{min:0,commission:fee/100,fixed:0,share:1,program:0,cap:Infinity}]:[],SHOPEE:tiers(data.fees,'SHOPEE'),TIKTOK:tiers(data.fees,'TIKTOK')}};
 const costs=channel=>({cost:n(state.cost),shipping:channel==='ML'?n(state.mlShipping)||0:0,tax:Number(data.tax??0),ads:(n(channel==='TIKTOK'?state.tiktok:state.ads)||0)/100,deals:channel==='TIKTOK'?data.deals:null});
 const strip=(a,channel)=>{const base=Math.max(a.price,a.price-a.profit),parts=[['cost','Produto',a.cost],['fees','Taxas',a.fees],['shipping',channel==='TIKTOK'?'Seu cupom':'Envio',a.shipping+a.off],['tax','Imposto',a.tax],['ads',channel==='TIKTOK'?'Anúncio e afiliado':'Anúncios',a.ads],['profit','Sobra',a.profit]].filter(p=>p[2]>0.004);
  return `<div class="cloth price-cloth" aria-hidden="true">${parts.map(([k,,v])=>`<i class="cut cut-${k}" data-grow="${(v/base).toFixed(5)}"></i>`).join('')}</div><dl class="price-parts">${parts.map(([k,label,v])=>`<div><dt><i class="cut-${k}"></i>${label}</dt><dd>${brl(v)}</dd></div>`).join('')}${a.profit<0?`<div><dt>Falta</dt><dd class="sales-negative">${brl(-a.profit)}</dd></div>`:''}</dl>`};
 function card(channel,list){
  const c=costs(channel),target=(n(state.margin)||0)/100,head=`<h2>${names[channel]}</h2>`;
  if(!list.length)return `<section class="card cardpad price-card">${head}<p class="subtitle">${channel==='ML'?'Informe a tarifa do seu anúncio para calcular.':'Faltam as taxas desta plataforma.'}</p>${channel==='ML'?'':'<button type="button" class="btn small" data-price-setup>Preencher taxas</button>'}</section>`;
  const exact=priceFor(target,list,c),suggested=friendly(exact,target,list,c),typed=n(state.prices[channel]),price=typed>0?typed:suggested,a=price?account(price,list,c):null;
  if(!a)return `<section class="card cardpad price-card">${head}<p class="subtitle">Com estes custos, nenhum preço deixa ${pct(target)} de margem. Diminua a margem ou o custo.</p></section>`;
  const tone=a.profit<0?'bad':a.margin<target-1e-9?'':'good',word=a.profit<0?'Dá prejuízo':a.margin<target-1e-9?'Abaixo do que você quer':'Dentro do que você quer';
  return `<section class="card cardpad price-card" data-channel="${channel}">${head}<label for="price-of-${channel}">${typed>0?'Seu preço':'Venda por'}</label><input id="price-of-${channel}" class="price-big" data-price-channel="${channel}" inputmode="decimal" value="${e(typed>0?state.prices[channel]:a.price.toFixed(2).replace('.',','))}">
  <p class="price-result"><span class="sales-tag ${tone}">${word}</span> ${a.profit<0?'Faltam':'Sobram'} <b>${brl(Math.abs(a.profit))}</b> por peça, ${pct(a.margin)} da venda.</p>${strip(a,channel)}${typed>0?`<button type="button" class="btn small" data-price-back="${channel}">Voltar para ${suggested?brl(suggested):'a sugestão'}</button>`:exact&&exact<a.price?`<p class="data-note">O mínimo para essa margem é ${brl(exact)}.</p>`:''}</section>`;
 }
 const problem=()=>{for(const [k,label,min,max] of [['cost','Custo',0.01,1e6],['margin','Quanto quer que sobre',-100,90],['ads','Anúncios',0,90],['tiktok','Anúncio e afiliado do TikTok',0,90],['mlFee','Tarifa do Mercado Livre',0,90],['mlShipping','Envio do Mercado Livre',0,1e5]]){const v=n(state[k]);if(v===null)continue;if(Number.isNaN(v)||v<min||v>max)return `${label}: confira o valor digitado.`}return ''};
 function results(focus=''){
  const box=root.querySelector('#price-results'),bad=problem(),cost=n(state.cost),at=focus&&document.activeElement?.selectionStart;
  box.innerHTML=bad?`<p class="sales-error" role="alert">${bad}</p>`:!cost?'<section class="card"><div class="empty"><h2>Informe o custo da peça</h2><p>Escolha um produto com custo cadastrado ou digite o valor.</p></div></section>':`<div class="price-grid">${order.map(c=>card(c,lists()[c])).join('')}</div>`;
  for(const part of box.querySelectorAll('[data-grow]'))part.style.flexGrow=part.dataset.grow;
  if(focus){const field=box.querySelector('#'+focus);if(field){field.focus();field.setSelectionRange(at,at)}}
 }
 function paint(){
  const noTax=data.tax===null||data.tax===undefined;
  root.innerHTML=`${noTax?'<div class="notice amber"><div><strong>O imposto ainda não foi informado</strong><p>A conta abaixo não desconta imposto, então a sobra real será menor.</p></div><button type="button" class="btn" data-price-setup>Informar imposto</button></div>':''}
  <form id="price-form" class="card cardpad" novalidate><div class="formgrid price-fields"><div class="full"><label for="price-product">Produto</label><input id="price-product" name="product" list="price-products" autocomplete="off" placeholder="Digite o nome ou o SKU" value="${e(state.product)}"><datalist id="price-products">${data.costs.map(c=>`<option value="${e(c.sku)}">${e(c.description)}</option>`).join('')}</datalist><p class="hint" id="price-found">Opcional. Sem produto, digite o custo no próximo campo.</p></div>
  ${input('cost','Custo da peça (R$)','Com a embalagem.')}${input('margin','Quanto quer que sobre (%)','Da venda, já com tudo pago.')}${input('ads','Anúncios (%)','Da venda, no Mercado Livre e na Shopee. Deixe 0 se não anuncia.')}${input('tiktok','Anúncio e afiliado do TikTok (%)',data.tiktok===null||data.tiktok===undefined?'Da venda. Deixe 0 se não anuncia.':`Média dos pedidos recentes: ${pct(Math.round(data.tiktok*1000)/1000)}, além da tabela de taxas.`)}${input('mlFee','Tarifa do Mercado Livre (%)',data.ml?.fee?`Média dos seus pedidos: ${pct(data.ml.fee)}.`:'Aparece no seu anúncio. Muda por categoria.')}${input('mlShipping','Envio do Mercado Livre (R$)',data.ml?.shipping?`Média dos seus pedidos: ${brl(data.ml.shipping)}.`:'A parte que você paga por pedido.')}</div>${noTax?'':`<p class="data-note">Imposto de ${pct(data.tax)} já incluído.</p>`}</form><div id="price-results" aria-live="polite"></div>`;
  results();
 }
 const choose=text=>{
  const t=plain(text).trim(),item=t&&(data.costs.find(c=>plain(c.sku)===t)||(list=>list.length===1?list[0]:null)(data.costs.filter(c=>plain(c.sku+' '+c.description).includes(t)))),found=root.querySelector('#price-found');
  found.textContent=!t?'Opcional. Sem produto, digite o custo no próximo campo.':!item?'Continue digitando ou escolha na lista.':item.cost===null?`${item.description}: sem custo cadastrado.`:`${item.description}`;
  if(item&&item.cost!==null){state.cost=show(item.cost);root.querySelector('#price-cost').value=state.cost;state.prices={}}
 };
 root.addEventListener('submit',event=>{event.preventDefault();event.stopPropagation()});
 root.addEventListener('input',event=>{
  event.stopPropagation(); // rascunho de conta não é formulário por salvar
  const x=event.target;if(x.dataset.priceChannel){state.prices[x.dataset.priceChannel]=x.value;results(x.id);return}
  state[x.name]=x.value;if(x.name==='product')choose(x.value);else state.prices={};results();
 });
 root.addEventListener('click',event=>{const back=event.target.closest('[data-price-back]');if(back){delete state.prices[back.dataset.priceBack];results()}else if(event.target.closest('[data-price-setup]'))openSetup()});
 request('sales/pricing').then(result=>{
  if(!root.isConnected)return;data=result;
  if(state.margin==='')state.margin=show(data.min_margin===null||data.min_margin===undefined?20:data.min_margin*100);
  if(state.ads==='')state.ads=show((data.ads||0)*100);
  if(state.tiktok==='')state.tiktok=show(((data.tiktok??data.ads??0)*100).toFixed(1));
  if(state.mlFee===''&&data.ml?.fee)state.mlFee=show((data.ml.fee*100).toFixed(1));
  if(state.mlShipping===''&&data.ml?.shipping)state.mlShipping=show(Number(data.ml.shipping).toFixed(2));
  paint();if(state.product&&state.cost===''){choose(state.product);results()}
 }).catch(error=>{if(root.isConnected)root.innerHTML=`<div class="errorbox sales-retry" role="alert"><p>${e(error.message)}</p></div>`});
}
