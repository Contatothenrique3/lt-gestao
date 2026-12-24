// Contas com dinheiro sem ponto flutuante: soma em milionésimos inteiros de real.
// Frações de centavo (6% de R$ 57,32) continuam exatas até a hora de mostrar.
const UNIT=1e6,whole=v=>Math.round(Number(v??0)*UNIT);
export const exact=v=>whole(v)/UNIT;
export const add=(...values)=>values.reduce((s,v)=>s+whole(v),0)/UNIT;
export const total=(rows,read)=>rows.reduce((s,r)=>s+whole(read(r)),0)/UNIT;
