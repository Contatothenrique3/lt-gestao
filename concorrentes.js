// Preço dos concorrentes: quanto sobraria se você cobrisse o preço deles, com as mesmas contas de Calcular preço.
import {request,esc as e,money as brl,pct,numeric} from './api.js';
import {tiers,account,priceFor} from './preco.js';

const names={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'};
const plain=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const typed=t=>{const v=String(t??'').trim().replace(/^R\$\s*/,'');if(!v)return null;const n=Number(numeric(v));return Number.isFinite(n)?n:NaN};

/** Faixas de taxa do canal. No Mercado Livre a tarifa muda por anúncio: usa a média cobrada nos seus pedidos. */
export const feesFor=(data,channel)=>channel==='ML'?(Number(data.ml?.fee)>0?[{min:0,commission:Number(data.ml.fee),fixed:0,share:1,program:0,cap:Infinity}]:[]):tiers(data.fees,channel);
export const costsFor=(data,channel,cost)=>({cost,shipping:channel==='ML'?Number(data.ml?.shipping||0):0,tax:Number(data.tax??0),ads:Number(data.ads||0)});
/** O que acontece se você vender pelo mesmo preço do concorrente. */
export function cover(data,channel,cost,price){
 const list=feesFor(data,channel);if(cost===null||cost===undefined)return {state:'Sem custo'};if(!list.length)return {state:'Sem taxa'};
 const target=Number(data.min_margin??0),costs=costsFor(data,channel,Number(cost)),a=account(Number(price),list,costs),floor=priceFor(target,list,costs);
 if(!a)return {state:'Sem taxa'};
 return {state:a.profit<=0?'Não cobre':a.margin<target-1e-9?'Margem baixa':'Dá para cobrir',profit:a.profit,margin:a.margin,floor,target};
}
const tones={'Dá para cobrir':'good','Margem baixa':'warn','Não cobre':'bad','Sem custo':'warn','Sem taxa':'warn'};
const words={'Dá para cobrir':'Dá para cobrir','Margem baixa':'Cobre com margem baixa','Não cobre':'Não cobre','Sem custo':'Falta o custo','Sem taxa':'Faltam as taxas'};
const order=['Não cobre','Margem baixa','Dá para cobrir','Sem custo','Sem taxa'];

export const renderCompetitors=header=>header('Concorrentes','Anote o preço dos concorrentes e veja se dá para cobrir sem perder dinheiro.')+'<div id="competitors-view"><section class="card cardpad" role="status">Buscando custos e taxas…</section></div>';

export function mountCompetitors(root,toast,openSetup){
 let data=null,rows=[],draft={product:'',channel:'SHOPEE',competitor:'',price:'',url:'',seen_on:today()};
 const $=q=>root.querySelector(q),product=id=>data.costs.find(c=>c.product_id===id);
 const find=text=>{const t=plain(text);return t?data.costs.find(c=>plain(c.sku)===t)||(list=>list.length===1?list[0]:null)(data.costs.filter(c=>plain(c.sku+' '+c.description).includes(t))):null};
 const mine=(channel,sku)=>data.recent.find(r=>r.channel===channel&&plain(r.sku)===plain(sku));
 const input=(name,label,hint,extra='')=>`<div><label for="rival-${name}">${label}</label><input id="rival-${name}" name="${name}" value="${e(draft[name])}" ${extra}>${hint?`<p class="hint">${hint}</p>`:''}</div>`;
 function list(){
  if(!rows.length)return `<section class="card"><div class="empty"><h3>Nenhum concorrente anotado</h3><p>Pesquise o produto na plataforma, ou na Shopdora, e anote o menor preço que encontrar.</p></div></section>`;
  const shown=rows.map(r=>{const p=product(r.product_id);return {...r,p,result:cover(data,r.channel,p?.cost??null,r.price),me:p&&mine(r.channel,p.sku)}}).sort((a,b)=>order.indexOf(a.result.state)-order.indexOf(b.result.state)||(a.p?.description||'').localeCompare(b.p?.description||'')||a.price-b.price);
  const left=r=>r.result.profit===undefined?(r.result.state==='Sem custo'?'Informe o custo em Vendas, Custos e taxas.':r.channel==='ML'?'A tarifa do Mercado Livre vem das suas vendas lá. Ainda não há vendas para calcular.':'Preencha as taxas da plataforma em Custos e taxas.'):`${r.result.profit<0?'Faltam':'Sobram'} <b>${brl(Math.abs(r.result.profit))}</b> por peça (${pct(r.result.margin)})`;
  const floor=r=>r.result.floor?`Seu mínimo para ${pct(r.result.target)} de margem: ${brl(r.result.floor)}`:r.result.profit===undefined?'':'Nenhum preço chega à sua margem mínima';
  return `<section class="card"><div class="cardhead"><div><h2>Preços anotados</h2><p>Os que você não consegue cobrir aparecem primeiro.</p></div></div><div class="tablewrap"><table><thead><tr><th scope="col">Produto</th><th scope="col">Concorrente</th><th scope="col" class="right">Preço dele</th><th scope="col" class="right">Seu preço</th><th scope="col">Se você cobrir</th><th scope="col"><span class="sales-hidden">Ação</span></th></tr></thead><tbody>${shown.map(r=>`<tr><td><b>${e(r.p?.description||'Produto removido')}</b><small>${e(r.p?.sku||'')}</small></td><td>${r.url?`<a href="${e(r.url)}" target="_blank" rel="noopener noreferrer">${e(r.competitor)}</a>`:`<b>${e(r.competitor)}</b>`}<small>${names[r.channel]}, visto em ${r.seen_on.split('-').reverse().join('/')}</small></td><td class="right"><b>${brl(r.price)}</b></td><td class="right">${r.me?`${brl(r.me.price)}<small>${r.me.price>r.price?`${brl(r.me.price-r.price)} mais caro`:r.me.price<r.price?`${brl(r.price-r.me.price)} mais barato`:'igual'}</small>`:'—'}</td><td><span class="sales-tag ${tones[r.result.state]}">${words[r.result.state]}</span><small class="promo-why">${left(r)}</small><small>${floor(r)}</small></td><td class="right"><button type="button" class="btn small" data-rival-remove="${e(r.id)}">Remover<span class="sales-hidden"> ${e(r.competitor)}</span></button></td></tr>`).join('')}</tbody></table></div></section>`;
 }
 function paint(){
  const missing=data.tax===null||data.tax===undefined?'o imposto sobre a venda':data.min_margin===null||data.min_margin===undefined?'a margem mínima':'';
  root.innerHTML=`${missing?`<div class="notice amber"><div><strong>Falta informar ${missing}</strong><p>Sem isso, a conta de quanto sobra fica incompleta.</p></div><button type="button" class="btn" data-rival-setup>Informar agora</button></div>`:''}
  <form id="rival-form" class="card cardpad" novalidate><h2>Anotar preço</h2><div class="formgrid rival-fields"><div class="full"><label for="rival-product">Produto</label><input id="rival-product" name="product" list="rival-products" autocomplete="off" placeholder="Digite o nome ou o SKU" value="${e(draft.product)}" required><datalist id="rival-products">${data.costs.map(c=>`<option value="${e(c.sku)}">${e(c.description)}</option>`).join('')}</datalist><p class="hint" id="rival-found">Escolha um produto da lista.</p></div>
  <div><label for="rival-channel">Plataforma</label><select id="rival-channel" name="channel">${Object.entries(names).map(([k,v])=>`<option value="${k}" ${draft.channel===k?'selected':''}>${v}</option>`).join('')}</select></div>${input('competitor','Loja concorrente','Como ela aparece na plataforma.','maxlength="120" autocomplete="off" required')}${input('price','Preço dele (R$)','O que o cliente paga, sem cupom da plataforma.','inputmode="decimal" required')}${input('url','Link do anúncio','Opcional. Começa com https://','inputmode="url" maxlength="500" autocomplete="off"')}${input('seen_on','Visto em','',`type="date" max="${today()}"`)}</div>
  <p class="sales-error" role="alert" hidden></p><div class="formactions"><button class="btn primary">Salvar preço</button></div></form><div id="rival-list">${list()}</div>`;
  found();
 }
 const found=()=>{const item=find(draft.product),box=$('#rival-found');box.textContent=!draft.product.trim()?'Escolha um produto da lista.':item?`${item.description}${item.cost===null?' (sem custo cadastrado)':''}`:'Continue digitando ou escolha na lista.'};
 const fail=(text,field)=>{const box=$('#rival-form .sales-error');box.textContent=text;box.hidden=!text;if(field){field.setAttribute('aria-invalid','true');field.focus()}};
 async function load(){
  const [pricing,list]=await Promise.all([request('sales/pricing'),request('sales/competitors')]);
  data={recent:[],...pricing};rows=list.rows;
 }
 root.addEventListener('input',event=>{event.stopPropagation();const x=event.target;if(x.name in draft){draft[x.name]=x.value;x.removeAttribute('aria-invalid');if(x.name==='product')found()}});
 root.addEventListener('change',event=>{event.stopPropagation();const x=event.target;if(x.name in draft)draft[x.name]=x.value});
 root.addEventListener('submit',async event=>{
  event.preventDefault();event.stopPropagation();const f=event.target,button=f.querySelector('.primary');if(button.disabled)return;fail('');
  const item=find(draft.product),price=typed(draft.price),url=draft.url.trim();
  if(!item)return fail('Escolha o produto na lista.',f.elements.product);
  if(!draft.competitor.trim())return fail('Informe a loja concorrente.',f.elements.competitor);
  if(price===null||Number.isNaN(price)||price<=0||price>=1e6)return fail('Preço dele: use só números, como 89,90.',f.elements.price);
  if(url&&!/^https:\/\/\S+$/.test(url))return fail('O link precisa começar com https://.',f.elements.url);
  button.disabled=true;button.textContent='Salvando…';
  try{
   await request('sales/competitor',{product_id:item.product_id,channel:draft.channel,competitor:draft.competitor.trim(),price:String(price),url,seen_on:draft.seen_on||today()});
   const result=cover(data,draft.channel,item.cost,price);toast(`Preço salvo. ${words[result.state]}.`);
   draft={...draft,competitor:'',price:'',url:''};rows=(await request('sales/competitors')).rows;paint();$('#rival-competitor').focus();
  }catch(error){fail(error.message);button.disabled=false;button.textContent='Salvar preço'}
 });
 root.addEventListener('click',async event=>{
  if(event.target.closest('[data-rival-setup]')){openSetup();return}
  const remove=event.target.closest('[data-rival-remove]');if(!remove)return;
  if(!remove.dataset.sure){remove.dataset.sure='1';remove.classList.add('danger');remove.firstChild.textContent='Confirmar remoção';return}
  remove.disabled=true;
  try{await request('sales/competitor-delete',{id:remove.dataset.rivalRemove});rows=rows.filter(r=>r.id!==remove.dataset.rivalRemove);$('#rival-list').innerHTML=list();toast('Preço removido.')}
  catch(error){toast(error.message,true);remove.disabled=false}
 });
 load().then(()=>{if(root.isConnected)paint()}).catch(error=>{if(root.isConnected)root.innerHTML=`<div class="errorbox" role="alert"><p>${e(error.message)}</p></div>`});
}
