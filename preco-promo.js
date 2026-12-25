// Que preço colocar em cada promoção: o que mais sobra dentro do que ela aceita, sem passar da margem mínima.
import {account,priceFor,tiers} from './preco.js';

const n=v=>Number(v??0),known=v=>v!==null&&v!==undefined,low=s=>String(s||'').trim().toLowerCase();
/** Tarifa e envio do anúncio no formato das faixas de Calcular preço: o envio entra como taxa fixa da faixa. */
export const steps=l=>(l?.freight||[]).map(f=>({min:n(f.min),commission:n(l.fee),fixed:n(f.cost),share:1,program:0,cap:Infinity})).sort((a,b)=>a.min-b.min);

/** Produto, tarifa e envio do anúncio. Sem os dados dele, vale o irmão mais caro com o mesmo custo. */
export function facts(row,base){
 const own=base.listings.find(l=>l.channel==='ML'&&l.listing_id===row.listing_id),product=own?base.costs.find(c=>c.product_id===own.product_id):row.sku?base.costs.find(c=>low(c.sku)===low(row.sku)):null;
 if(!product)return {state:'Sem produto'};
 const name=product.description,sku=product.sku;if(!known(product.cost))return {state:'Sem custo',name,sku};if(!known(base.tax))return {state:'Sem imposto',name,sku};
 const full=l=>known(l.fee)&&l.freight?.length,cost=id=>base.costs.find(c=>c.product_id===id)?.cost,like=own&&full(own)?own:base.listings.filter(l=>l.channel==='ML'&&full(l)&&(l.product_id===product.product_id||n(cost(l.product_id))===n(product.cost))).sort((a,b)=>b.fee-a.fee)[0];
 if(!like)return {state:'Sem taxa',name,sku};
 return {state:'',name,sku,kind:own?.kind||'',list:steps(like),until:like.freight_until?n(like.freight_until):Infinity,costs:{cost:n(product.cost),tax:n(base.tax),ads:n(base.ads)}};
}
/** O melhor preço até o limite. Logo acima de uma faixa o envio sobe, então um centavo antes dela pode render mais. */
export function best(limit,target,list,costs){
 return [limit,...list.map(t=>Math.round(t.min*100-1)/100).filter(p=>p>0&&p<limit)].map(p=>account(p,list,costs)).filter(a=>a&&a.margin>=target-1e-9).sort((a,b)=>b.profit-a.profit||a.price-b.price)[0]||null;
}
/** active: preço que o comprador já encontra hoje. */
export function advise(row,base,active){
 const f=facts(row,base);if(f.state)return f;
 const target=n(base.min_margin),costs={...f.costs,cost:f.costs.cost-n(row.platform_amount)},floor=priceFor(target,f.list,costs),asked=account(n(row.price),f.list,costs),out={...f,target,floor,asked,today:account(active,f.list,f.costs)};
 if(row.status!=='candidate')return {...out,state:asked&&asked.margin>=target-1e-9?'Mantenha':'Suba',pick:asked,estimated:n(row.price)>=f.until};
 const max=n(row.entry_price)||n(row.price),limit=Math.min(max,active||max),pick=n(row.entry_price)?best(limit,target,f.list,costs):asked&&asked.margin>=target-1e-9?asked:null;
 return {...out,max,limit,state:pick?'Coloque':'Não entre',pick,estimated:(pick?.price??0)>=f.until};
}
/** Relâmpago e oferta do dia: a conexão informa um teto que o painel recusa. Vale o preço que o Mercado Livre mostra na oferta. */
export const isFlash=r=>['LIGHTNING','SMART_LIGHTNING','DOD'].includes(r.kind);
/** Junta a recomendação a cada oferta e refaz a nota de lucro com a tarifa e o envio do próprio anúncio. */
export function enrich(all,base){
 const rows=all.map(r=>isFlash(r)&&r.entry_price?{...r,entry_price:null}:r);if(!base?.listings)return rows;
 const now=new Map();for(const r of rows)if(r.status==='started'&&n(r.price)>0)now.set(r.listing_id,Math.min(now.get(r.listing_id)??Infinity,n(r.price)));
 return rows.map(r=>{
  const active=now.get(r.listing_id)??n(r.original_price),a=advise(r,base,active);if(!a.list)return {...r,title:r.title||a.name||'',sku:r.sku||a.sku||'',advice:a};
  const today=a.today?.profit??0,promo=a.asked?.profit??0,growth=promo>0&&today>0?today/promo:null,discount=n(r.discount);
  return {...r,title:a.name||r.title,sku:a.sku,current_price:active,profit_now:today,profit_promo:promo,growth,level:promo<=0?'Dá prejuízo':(growth??0)<=1.25&&discount>=.1-1e-9?'Alto':(growth??0)<=1.6&&discount>=.05-1e-9?'Médio':'Baixo',advice:a};
 });
}
/** Menor preço com a margem mínima, na Shopee e no TikTok. Se a taxa muda até o fim da campanha, vale o mais alto. */
export function floorFor(data,channel,cost,until){
 if(!known(data.min_margin)||!known(data.tax)||!known(cost))return null;
 const costs={cost:n(cost),tax:n(data.tax),ads:n((channel==='TIKTOK'?data.tiktok??data.ads:data.ads)||0),deals:channel==='TIKTOK'?data.deals:null},days=[tiers(data.fees,channel),...(until?[tiers(data.fees,channel,until)]:[])].filter(l=>l.length),found=days.map(l=>priceFor(n(data.min_margin),l,costs));
 return found.length&&found.every(known)?Math.max(...found):null;
}
