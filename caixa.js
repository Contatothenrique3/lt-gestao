// Do depósito ao lucro: o que já caiu na conta, o que ainda vai cair e quanto disso sobra.
import {esc as e,money as brl} from './api.js';
import {mark,brand} from './marcas.js';
import {isSale} from './lucro.js';
import {total as sum} from './dinheiro.js';
import {fold,parts} from './recolher.js';

const names={ML:'Mercado Livre',TIKTOK:'TikTok Shop',SHOPEE:'Shopee'},n=v=>Number(v??0),DAY=864e5;
const local=v=>new Date(Date.parse(v)-3*3600e3).toISOString().slice(0,10),short=d=>`${d.slice(8)}/${d.slice(5,7)}`,many=(v,one,more)=>`${v} ${v===1?one:more}`;
/** O TikTok paga toda segunda o que liberou até aquele dia. As outras liberam direto na conta. */
export function paidOn(channel,released){const day=local(released);if(channel!=='TIKTOK')return day;const t=Date.parse(day),wait=(8-new Date(t).getUTCDay())%7;return new Date(t+wait*DAY).toISOString().slice(0,10)}
const empty=()=>({orders:0,money:0,cost:0,samples:0,tax:0,ads:0,profit:0});
/** orders: os mesmos pedidos do lucro. lines: repasses de cada plataforma. idle: anúncio pago em plataforma sem venda. */
export function cashFlow(orders,lines,today,idle={}){
 const free=new Map(),deposits=new Map(),known=new Set();
 for(const l of lines){
  if(!l.external_order_id||l.kind==='ads')continue;const k=l.channel+'|'+l.external_order_id,day=paidOn(l.channel,l.released_at);known.add(l.channel);
  if(!free.has(k)||free.get(k)<day)free.set(k,day);
  const d=l.channel+'|'+day,x=deposits.get(d)||{channel:l.channel,day,cents:0};x.cents+=Math.round(n(l.amount)*100);deposits.set(d,x);
 }
 const found=new Map(),make=c=>{if(!found.has(c))found.set(c,{channel:c,landed:empty(),coming:empty(),waiting:empty(),out:0,next:''});return found.get(c)};
 for(const o of orders){
  const sample=o.situation==='Amostra';if(!sample&&!isSale(o))continue;
  const c=make(o.channel);if(o.profit===null||o.profit===undefined||!sample&&!(n(o.revenue)>0)){c.out++;continue}
  const day=free.get(o.channel+'|'+o.external_id),done=day&&(o.channel==='TIKTOK'?day<today:day<=today),stage=done?'landed':day?'coming':'waiting',s=c[stage];
  if(stage==='coming'&&(!c.next||day<c.next))c.next=day;
  // No TikTok o anúncio já vem descontado do depósito; nas outras, é pago à parte.
  const ads=n(o.ads_amount),inside=o.channel==='TIKTOK';
  s.orders+=sample?0:1;s.money+=sample?-n(o.shipping):n(o.revenue)-n(o.fees)-n(o.shipping)-(inside?ads:0);
  if(sample)s.samples+=n(o.cost);else{s.cost+=n(o.cost);s.tax+=n(o.tax_amount)}
  if(!inside)s.ads+=ads;s.profit+=n(o.profit);
 }
 for(const [c,v] of Object.entries(idle))if(v>0){const s=make(c).landed;s.ads+=v;s.profit-=v}
 const add=list=>list.reduce((t,s)=>{for(const k of Object.keys(t))t[k]+=s[k];return t},empty()),close=c=>({...c,total:add([c.landed,c.coming,c.waiting])});
 const channels=Object.keys(names).filter(c=>found.has(c)).map(c=>close({...found.get(c),read:known.has(c)}));
 const all=close({channel:'',landed:add(channels.map(c=>c.landed)),coming:add(channels.map(c=>c.coming)),waiting:add(channels.map(c=>c.waiting)),out:sum(channels,c=>c.out),next:channels.map(c=>c.next).filter(Boolean).sort()[0]||''});
 return {channels,all,today,deposits:[...deposits.values()].filter(d=>d.cents).map(d=>({channel:d.channel,day:d.day,amount:d.cents/100})).sort((a,b)=>b.day.localeCompare(a.day))};
}
const tone=v=>`<span class="${v<-.004?'sales-negative':''}">${brl(v)}</span>`;
function account(s,first){
 const row=(label,v,strong='')=>`<div class="${strong}"><dt>${label}</dt><dd>${tone(v)}</dd></div>`;
 return `<dl class="sales-account">${row(first,s.money)}${row('Custo dos produtos vendidos',-s.cost)}${s.samples?row('Custo das amostras',-s.samples):''}${row('Imposto',-s.tax)}${s.ads>.004?row('Anúncios pagos à parte',-s.ads):''}${row(s.profit<0?'Prejuízo':'Lucro',s.profit,'is-strong')}</dl>`;
}
function panel(c,d,{metric}){
 const id=c.channel||'todas',coming=c.coming.money+c.waiting.money,block=(key,title,s,text,first,open=false)=>s.orders||Math.abs(s.money)>.004||s.ads>.004?fold(`caixa-${id}-${key}`,`<span class="fold-main"><b>${title}</b><small>${text}</small></span><span class="fold-nums"><span><small>Dinheiro</small><b>${tone(s.money)}</b></span><span><small>Lucro</small><b>${tone(s.profit)}</b></span></span>`,account(s,first),open):'',sales=s=>many(s.orders,'venda','vendas');
 const mine=d.deposits.filter(x=>x.day<d.today||x.channel!=='TIKTOK').filter(x=>!c.channel||x.channel===c.channel);
 return `<div class="metrics cash-three">${metric('Já caiu na conta',brl(c.landed.money),`Lucro dentro disso: ${brl(c.landed.profit)}`)}${metric('Ainda vai cair',brl(coming),c.next?`${brl(c.coming.money)} previsto para ${short(c.next)}`:'Sem data informada')}${metric(c.total.profit<0?'Prejuízo no total':'Lucro no total',tone(c.total.profit),'Já conta o que ainda vai cair')}</div>
 <section class="card"><div class="cardhead"><div><h2>Do depósito ao lucro</h2><p>O dinheiro já vem sem as taxas da plataforma. Toque para ver o que ele ainda paga.</p></div></div>${block('caiu','Já caiu na conta',c.landed,sales(c.landed),'Caiu na conta',true)}${block('vem','Próximo depósito',c.coming,`${sales(c.coming)}, previsto para ${c.next?short(c.next):''}`,'Vai cair')}${block('espera','Em espera',c.waiting,`${sales(c.waiting)} que a plataforma ainda não liberou`,'Vai cair')}${block('total','Tudo somado',c.total,sales(c.total),'Dinheiro das vendas')}</section>
 ${c.channel?'':`<section class="card"><div class="cardhead"><h2>Por plataforma</h2></div><div class="tablewrap"><table><thead><tr><th scope="col">Plataforma</th><th scope="col" class="right">Já caiu</th><th scope="col" class="right">Ainda vai cair</th><th scope="col" class="right">Lucro no total</th></tr></thead><tbody>${d.channels.map(x=>`<tr><td><b>${brand(x.channel)}</b></td><td class="right">${brl(x.landed.money)}</td><td class="right">${brl(x.coming.money+x.waiting.money)}</td><td class="right"><b>${tone(x.total.profit)}</b></td></tr>`).join('')}</tbody></table></div></section>`}
 ${mine.length&&c.channel?`<section class="card">${fold(`caixa-${id}-lista`,`<span class="fold-main"><b>Dias em que caiu dinheiro</b><small>${many(mine.length,'dia','dias')}</small></span>`,`<dl class="sales-account">${mine.map(x=>`<div><dt>${short(x.day)}</dt><dd>${tone(x.amount)}</dd></div>`).join('')}</dl>`)}</section>`:''}
 <p class="data-note">${note(c,d)}</p>`;
}
function note(c,d){
 const has=x=>!c.channel||c.channel===x,text=[],tt=d.channels.find(x=>x.channel==='TIKTOK'),sh=d.channels.find(x=>x.channel==='SHOPEE');
 if(tt&&has('TIKTOK'))text.push('O TikTok deposita toda segunda; em feriado, pode atrasar até 3 dias úteis. Os valores liberados entram aqui quando a planilha de repasses é lida.');
 if(has('ML'))text.push('No Mercado Livre, o dinheiro cai no Mercado Pago.');
 if(sh&&!sh.read&&has('SHOPEE'))text.push('A Shopee ainda não mandou extrato, então as vendas dela ficam em espera.');
 if(c.out)text.push(`${many(c.out,'venda ficou','vendas ficaram')} de fora por falta de custo, taxa ou imposto.`);
 return text.map(e).join(' ');
}
export function cashView(d,tools){
 if(!d.channels.length)return `<section class="card">${tools.blank('Nenhuma venda ainda','Quando as vendas chegarem, o dinheiro delas aparece aqui.')}</section>`;
 return parts('caixa',[['todas','Todas',panel(d.all,d,tools)],...d.channels.map(c=>[c.channel,`${mark(c.channel,'is-small')}${names[c.channel]}`,panel(c,d,tools)])]);
}
