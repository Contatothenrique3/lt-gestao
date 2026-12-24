// Contas da tela de Anúncios: cada plataforma com os próprios números e "Todas" com a soma.
import {total} from './dinheiro.js';
const sum=(rows,key)=>total(rows,r=>r[key]);
export const ALL='ALL';
export const pick=(rows,channel)=>channel===ALL?rows:rows.filter(r=>r.channel===channel);
export function adSummary(rows){
 const spend=sum(rows,'spend'),revenue=sum(rows,'revenue');
 return {campaigns:rows.length,spend,revenue,orders:sum(rows,'orders'),acos:revenue?spend/revenue:null,roas:spend?revenue/spend:null,losing:rows.filter(r=>['Dá prejuízo','Gastou sem vender'].includes(r.situation)).length,includes_organic:rows.some(r=>r.includes_organic)};
}
/** Soma as horas de todas as plataformas e aponta as 3 horas seguidas com mais vendas, com a mesma regra do banco. */
export function joinHours(all){
 const parts=Object.values(all||{}).filter(Boolean);
 const hours=Array.from({length:24},(_,hour)=>{const same=parts.map(p=>p.hours.find(x=>x.hour===hour)).filter(Boolean);return {hour,sales:sum(same,'sales'),spend:sum(same,'spend'),revenue:sum(same,'revenue')}});
 const sales=sum(hours,'sales'),spend=sum(hours,'spend');let best=null;
 for(let start=0;start<=21;start++){const n=sum(hours.slice(start,start+3),'sales');if(sales>=30&&n>=sales*.18&&(!best||n>best.n))best={source:'sales',start,end:start+3,share:n/sales,n}}
 return {hours,sales,roas:spend?sum(hours,'revenue')/spend:null,best};
}
