// A conta completa de um pedido: do preço cheio ao lucro, com o que cada um pagou.
import {exact,total as sum} from './dinheiro.js';
const n=v=>Number(v??0),known=v=>v!==null&&v!==undefined,low=v=>String(v||'').trim().toLowerCase();
const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
/** Abre a taxa da tabela em comissão, programa de envio e taxa por peça. null quando não fecha com o total do banco. */
export function feeParts(o,fees){
 const day=local.format(new Date(o.ordered_at)),valid=fees.filter(f=>f.channel===o.channel&&f.valid_from<=day),last=valid.reduce((m,f)=>f.valid_from>m?f.valid_from:m,''),tiers=valid.filter(f=>f.valid_from===last).sort((a,b)=>n(a.min_price)-n(b.min_price));
 const items=(o.items||[]).filter(i=>n(i.quantity)*n(i.unit_price)>0),out={commission:0,program:0,fixed:0,rates:new Set(),programs:new Set(),each:new Set(),units:0};
 if(!items.length||!known(o.fees_estimated))return null;
 for(const i of items){
  const price=n(i.unit_price),units=n(i.quantity),t=tiers.filter(t=>n(t.min_price)<=price).at(-1);if(!t)return null;
  const fixed=Math.min(n(t.fixed_fee),price*n(t.fixed_fee_max_share));
  out.commission+=price*units*n(t.commission);out.program+=Math.min(price*n(t.program_rate),known(t.program_cap)?n(t.program_cap):Infinity)*units;out.fixed+=fixed*units;
  out.rates.add(n(t.commission));out.programs.add(n(t.program_rate));out.each.add(exact(fixed));out.units+=units;
 }
 if(Math.abs(out.commission+out.program+out.fixed-n(o.fees_estimated))>.02)return null;
 const one=s=>s.size===1?[...s][0]:null;
 return {commission:exact(out.commission),program:exact(out.program),fixed:exact(out.fixed),rate:one(out.rates),programRate:one(out.programs),each:one(out.each),units:out.units};
}
/** Quanto a própria loja descontou. Sem o valor guardado, usa o preço cheio atual do TikTok Shop. */
export function ownDiscount(o,offers=[]){
 if(known(o.seller_discount))return n(o.seller_discount);
 if(o.channel!=='TIKTOK'||!(n(o.goods)>0)||!o.items?.length)return null;
 const full=o.items.map(i=>[n(i.quantity),offers.find(x=>low(x.listing_id)===low(i.sku)||low(x.listing_id).startsWith(low(i.sku)+'-'))?.original_price]);
 if(!full.every(([,p])=>known(p)))return null;
 const gap=exact(sum(full,([q,p])=>q*n(p))-n(o.goods));return gap>=0?gap:null;
}
/** Linhas na ordem em que o dinheiro anda. strong: subtotal; soft: só informa, não entra na soma. */
export function statement(o,store={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok'}){
 const out=[],row=(id,label,value,x={})=>out.push({id,label,value,...x}),minus=v=>known(v)?(n(v)?-n(v):0):null,p=o.fee_parts,name=store[o.channel],tiktok=o.channel==='TIKTOK',goods=known(o.goods)?n(o.goods):null;
 if(known(o.own_discount)&&goods>0){row('full','Preço cheio',exact(goods+n(o.own_discount)));row('own','Desconto pago por você',minus(o.own_discount))}
 row('sale','Sua venda',goods,{strong:true});
 if(tiktok&&goods>0)if(known(o.platform_discount)){row('buyer','O comprador pagou',exact(goods-n(o.platform_discount)),{soft:true,note:'pelos produtos'});row('platform','O TikTok pagou do desconto',n(o.platform_discount),{soft:true,note:n(o.platform_discount)?'já está na sua venda':''})}else row('platform','O TikTok pagou do desconto',null,{soft:true,missing:'Não informado'});
 if(n(o.refunded))row('refunded','Devolvido',minus(o.refunded));
 // No valor pago ou previsto pelo TikTok, o que passa da tabela é anúncio e afiliado.
 const whole=['extrato','prevista'].includes(o.fees_origin),table=known(o.fees_estimated)?n(o.fees_estimated):null,split=p&&(o.fees_origin==='estimada'||(tiktok&&whole&&n(o.fees)>=table-.02));
 if(split){
  if(p.commission||p.rate===0)row('commission','Comissão',minus(p.commission),{rate:p.rate});
  if(p.program)row('program','Programa de envio',minus(p.program),{rate:p.programRate});
  if(p.fixed)row('fixed','Taxa por peça',minus(p.fixed),{each:p.each,units:p.units});
 }else row('fees',o.channel==='ML'?'Tarifa do Mercado Livre':'Taxas da plataforma',minus(o.fees),{note:whole&&tiktok?'com anúncio e afiliado':o.fees_origin==='estimada'?'estimado pela tabela':o.fees_origin==='confirmada'?'valor cobrado':''});
 const extra=split&&whole?Math.max(0,exact(n(o.fees)-table)):0,ads=exact(n(o.ads_amount)+extra);
 if(!tiktok||n(o.shipping))row('shipping','Envio',minus(o.shipping));
 const origin=extra?(o.fees_origin==='extrato'?'do extrato':'previsão do TikTok'):{media:'média dos pedidos recentes',gasto:'gasto do período dividido pelas vendas'}[o.ads_origin]||'percentual médio';
 if(tiktok&&(ads||split))row('ads','Anúncio e afiliado',minus(ads),{note:ads?origin:''});
 if(known(o.fees)&&known(o.shipping)&&goods!==null)row('receive',`Você recebe ${o.channel==='SHOPEE'?'da':'do'} ${name}`,exact(goods-n(o.refunded)-n(o.fees)-n(o.shipping)-(tiktok?n(o.ads_amount):0)),{strong:true,note:o.fees_origin==='extrato'?'já pago':tiktok?'previsão':''});
 row('cost','Custo dos produtos',minus(o.cost));row('tax','Imposto',minus(o.tax_amount),{rate:known(o.tax)?n(o.tax):undefined});
 if(!tiktok&&ads)row('ads','Anúncios',minus(ads),{note:origin});
 row('profit','Lucro',o.profit,{strong:true});
 return out;
}
