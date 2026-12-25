// Contas com dinheiro sem ponto flutuante: soma em milionésimos inteiros de real.
// Frações de centavo (6% de R$ 57,32) continuam exatas até a hora de mostrar.
const UNIT=1e6,whole=v=>Math.round(Number(v??0)*UNIT);
export const exact=v=>whole(v)/UNIT;
export const add=(...values)=>values.reduce((s,v)=>s+whole(v),0)/UNIT;
export const total=(rows,read)=>rows.reduce((s,r)=>s+whole(read(r)),0)/UNIT;

/** Descontos da própria loja no TikTok Shop, guardados junto dos preços lidos lá.
 *  Cupom: price é o valor em reais e original_price, a compra mínima. "Compre mais": price é a porcentagem e stock_min, a quantidade. */
export function dealsOf(rows,now=Date.now()){
 const live=rows.filter(r=>!r.ends_at||Date.parse(r.ends_at)>now),coupon=live.find(r=>r.kind==='OWN_COUPON'),more=live.find(r=>r.kind==='OWN_BUYMORE');
 return coupon||more?{coupon:coupon?{off:Number(coupon.price),from:Number(coupon.original_price),until:coupon.ends_at}:null,more:more?{share:Number(more.price)/100,from:Number(more.stock_min),until:more.ends_at}:null}:null;
}
