// Lucro real: troca a estimativa pelo que a plataforma descontou e tira o gasto com anúncios.
import {add,total as sum} from './dinheiro.js';
const n=v=>Number(v??0),DONE=['OK','Prejuízo','Abaixo do mínimo'];
const key=o=>o.channel+'|'+o.external_id;
/** Quanto cada pedido já recebeu, sem as linhas de anúncio avulsas. */
export function receivedBy(lines){const m=new Map();for(const l of lines)if(l.external_order_id&&l.kind!=='ads'){const k=l.channel+'|'+l.external_order_id;m.set(k,add(m.get(k),l.amount))}return m}
/** Pedidos que não são venda: não entram no faturamento, na quantidade nem na meta. */
export const NOT_SALE=['Cancelado','Aguardando pagamento','Repetido','Amostra'];
export const isSale=o=>!NOT_SALE.includes(o.situation);
/** Itens cobrados do pedido; brinde não conta como produto vendido. */
export const soldItems=o=>(o.items||[]).filter(i=>Number(i.quantity)*Number(i.unit_price)>0);
export const unitsOf=orders=>orders.filter(isSale).reduce((s,o)=>s+soldItems(o).reduce((t,i)=>t+Number(i.quantity),0),0);
const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}),dayOf=o=>local.format(new Date(o.ordered_at));
/** Separa o que chegou como pedido, mas não é venda paga. */
export function sortOut(orders){
 // A Olist manda a amostra do TikTok sem produto, sem valor e com número curto; o pedido verdadeiro vem da plataforma.
 const free=o=>o.channel==='TIKTOK'&&o.status==='paid'&&/^\d{15,}$/.test(o.external_id)&&o.goods!==null&&Number(o.goods)===0,days=new Set(orders.filter(free).map(dayOf));
 const none={profit:null,margin:null,markup:null};
 return orders.map(o=>{
  if(o.status==='pending')return {...o,...none,situation:'Aguardando pagamento'};
  if(o.status==='cancelled')return o;
  if(o.channel==='TIKTOK'&&o.goods===null&&!/^\d{15,}$/.test(o.external_id)&&days.has(dayOf(o)))return {...o,...none,situation:'Repetido'};
  if(free(o)&&o.cost!==null)return {...o,situation:'Amostra'};
  return o;
 });
}
/** Desconto a mais que o TikTok cobra além da tabela de taxas (anúncio e afiliado), sobre a venda.
 *  Vale a média mais recente com 5 pedidos ou mais: a verba dos anúncios muda, e a média antiga engana. */
export function extraRate(orders,received,expected=new Map(),now=Date.now()){
 const table=o=>o.fees_estimated??o.fees,due=o=>received.get(key(o))??expected.get(key(o));
 const known=orders.filter(o=>o.channel==='TIKTOK'&&o.status==='paid'&&n(o.revenue)>0&&table(o)!==null&&due(o)>0);
 for(const days of [7,30,90]){
  const rows=known.filter(o=>Date.parse(o.ordered_at)>=now-days*864e5);if(rows.length<5)continue;
  return Math.max(0,sum(rows,o=>n(o.revenue)-n(table(o))-n(o.shipping)-due(o))/sum(rows,o=>n(o.revenue)));
 }
 return null;
}
/** Gasto com anúncios no período. O bônus da plataforma paga os primeiros gastos, em ordem de data; só o resto sai do bolso. */
export function adSpend(rows,credits,from,to){
 const out={},left=credits.map(c=>({...c,amount:n(c.amount)}));
 for(const r of [...rows].sort((a,b)=>a.day.localeCompare(b.day))){
  let own=n(r.spend);const total=own;
  for(const c of left)if(c.channel===r.channel&&c.starts_on<=r.day&&own>0){const used=Math.min(own,c.amount);c.amount-=used;own-=used}
  if(r.day<from||r.day>to)continue;
  const s=out[r.channel]||(out[r.channel]={total:0,own:0});s.total=add(s.total,total);s.own=add(s.own,own);
 }
 return out;
}
/** Quanto ainda resta do bônus de anúncios, por plataforma. */
export function creditLeft(rows,credits){
 const out={};for(const c of credits)out[c.channel]=(out[c.channel]||0)+n(c.amount);
 for(const [c,s] of Object.entries(adSpend(rows,credits,'0000','9999')))if(out[c]!==undefined)out[c]=Math.max(0,out[c]-(s.total-s.own));
 return out;
}
/** Gasto em plataforma que não vendeu nada no período: sai do lucro do mesmo jeito. */
export function idleSpend(orders,spend){const out={};for(const [c,v] of Object.entries(spend))if(v>0&&!orders.some(o=>o.channel===c&&isSale(o)&&n(o.revenue)>0))out[c]=v;return out}
/** spend: gasto do próprio bolso no período, por plataforma, só das que não descontam o anúncio no repasse. */
export function realOrders(raw,{received,extra,spend,expected=new Map()}){
 const orders=sortOut(raw),rate={};
 for(const c of Object.keys(spend)){const sold=sum(orders.filter(o=>o.channel===c&&isSale(o)),o=>n(o.revenue));rate[c]=sold>0?n(spend[c])/sold:0}
 return orders.map(o=>{
  const got=received.get(key(o));
  const forecast=got===undefined&&o.channel==='TIKTOK'?expected.get(key(o)):undefined;
  if(o.situation==='Amostra'){const due=got??forecast,shipping=due<0?-due:n(o.shipping);return {...o,fees:0,tax_amount:0,ads_amount:0,shipping,profit:-n(o.cost)-shipping,margin:null,markup:null}}
  if(!isSale(o)||!(n(o.revenue)>0))return o;
  const paid=o.channel!=='ML'&&got>0,shipping=n(o.shipping);let fees=o.fees,origin=o.fees_origin,ads=n(o.ads_amount),ads_origin=ads?'percentual':'';
  if(paid){fees=add(o.revenue,-shipping,-got);origin='extrato';if(o.channel==='TIKTOK'){ads=0;ads_origin=''}}
  else if(forecast>0){fees=add(o.revenue,-shipping,-forecast);origin='prevista';ads=0;ads_origin=''}
  else if(o.channel==='TIKTOK'&&extra!==null){ads=n(o.revenue)*extra;ads_origin='media'}
  if(rate[o.channel]){ads=n(o.revenue)*rate[o.channel];ads_origin='gasto'}
  const next={...o,fees,fees_origin:origin,ads_amount:ads,ads_origin};
  if([fees,o.shipping,o.cost,o.tax].some(v=>v===null||v===undefined))return next;
  const profit=add(o.revenue,-n(fees),-shipping,-n(o.cost),-n(o.tax_amount),-ads),margin=profit/n(o.revenue),min=o.min_margin;
  return {...next,profit,margin,markup:n(o.cost)?profit/n(o.cost):null,situation:profit<0?'Prejuízo':min!==null&&min!==undefined&&margin<n(min)?'Abaixo do mínimo':'OK'};
 });
}
/** Leva a diferença de cada pedido para os produtos dele, na proporção do valor dos itens. */
export function realProducts(rows,before,after,items,codeOf){
 const old=new Map(before.map(o=>[key(o),o])),lines=new Map(),delta=new Map();
 for(const i of items){const k=key(i);if(!lines.has(k))lines.set(k,[]);lines.get(k).push(i)}
 for(const o of after){
  const b=old.get(key(o)),gone=o.situation==='Aguardando pagamento';if(!b||!DONE.includes(b.situation)||!gone&&!DONE.includes(o.situation))continue;
  const list=lines.get(key(o))||[],goods=sum(list,i=>n(i.quantity)*n(i.unit_price));if(!(goods>0))continue;
  for(const i of list){const code=codeOf(i),share=n(i.quantity)*n(i.unit_price)/goods,d=delta.get(code)||{fees:0,ads:0,profit:0,sold:0,units:0,orders:0};if(gone){d.sold+=n(b.revenue)*share;d.units+=n(i.quantity);d.orders++;d.fees-=n(b.fees)*share;d.ads-=n(b.ads_amount)*share;d.profit-=n(b.profit)*share;delta.set(code,d);continue}d.fees+=(n(o.fees)-n(b.fees))*share;d.ads+=(n(o.ads_amount)-n(b.ads_amount))*share;d.profit+=(n(o.profit)-n(b.profit))*share;delta.set(code,d)}
 }
 return rows.map(r=>{const d=delta.get(r.sku);if(!d||r.profit===null)return r;const profit=n(r.profit)+d.profit,base=n(r.complete_revenue)-d.sold;return {...r,...(d.units?{units:n(r.units)-d.units,orders:n(r.orders)-d.orders,revenue:n(r.revenue)-d.sold,complete_revenue:base}:{}),fees:n(r.fees)+d.fees,ads:n(r.ads)+d.ads,profit,margin:base>0?profit/base:null}}).filter(r=>n(r.units)>0);
}
/** No TikTok, anúncio e afiliado saem do repasse. Até 21% da venda é esse desconto; acima disso, continua para conferir. */
export function explainAudit(rows,statements=null){
 const free=r=>r.channel==='TIKTOK'&&r.finding==='Sem valor';
 return rows.map(r=>{
  // Plataforma de que nunca chegou extrato: não há como dizer que o repasse atrasou.
  if(statements&&!statements.has(r.channel)&&['A receber','Repasse atrasado'].includes(r.finding))return {...r,finding:'Sem extrato'};
  // Amostra não gera repasse; quando o TikTok cobra o frete, o valor aparece negativo e já está no lucro.
  if(free(r)&&/^\d{15,}$/.test(r.external_id))return {...r,expected:r.received,difference:r.received===null?null:0,finding:'Conferido'};
  if(free(r)&&rows.some(x=>x!==r&&free(x)&&/^\d{15,}$/.test(x.external_id)&&dayOf(x)===dayOf(r)))return {...r,finding:'Cancelado'};
  const short=-n(r.difference);if(r.channel!=='TIKTOK'||r.finding!=='Recebido a menos'||!(short<=(n(r.goods)-n(r.refunded))*.21))return r;
  return {...r,expected:r.received,difference:0,deduction:short,finding:'Conferido'};
 });
}
