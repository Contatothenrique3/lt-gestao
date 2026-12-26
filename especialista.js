// Especialista de anúncios do TikTok Shop e da Shopee: parte do lucro da peça e do que cada clique rende. Não usa a sugestão das plataformas.
import {account,priceFor,friendly,tiers} from './preco.js';

const n=v=>Number(v??0),known=v=>v!==null&&v!==undefined,low=v=>String(v??'').trim().toLowerCase(),up=(v,d=10)=>Math.ceil(v*d-1e-6)/d;
// Referências do LT Gestão. ROI acima de 12 quase nunca é entregue; a meta muda no máximo 20% por vez; menos de 20 vendas por semana é pouco para dividir campanhas.
export const REACH=12,MOVE=.2,ENOUGH=20,TRUST=3,WAIT=7,RAISE=1.15;
export const shift=(d,k)=>new Date(Date.parse(d)+k*864e5).toISOString().slice(0,10);

/** Quanto sobra de uma peça antes do anúncio, e a meta que protege o lucro. */
export function economics(product,channel,{base,offers=[]},today){
 const cost=(base?.costs||[]).find(c=>low(c.sku)===low(product.sku)),offer=channel==='TIKTOK'?offers.find(o=>low(o.listing_id)===low(product.sku)):null,price=n(offer?.price)||n(product.price)||null,fees=tiers(base?.fees||[],channel,today),floor=n(base?.min_margin);
 if(!cost||!known(cost.cost)||!price||!fees.length||!known(base?.tax))return {name:cost?.description||product.title,price,unit:null};
 const deals=channel==='TIKTOK'?base.deals||null:null,costs={cost:n(cost.cost),tax:n(base.tax),ads:0,deals},unit=account(price,fees,costs),pair=deals?.more?account(price,fees,{...costs,quantity:deals.more.from}):null;
 const goals=a=>({zero:a&&a.margin>0?1/a.margin:null,keep:a&&a.margin>floor+.001?1/(a.margin-floor):null});
 // Taxa que já tem data para mudar, como o fim da comissão zero do TikTok.
 const next=(base.fees||[]).filter(f=>f.channel===channel&&f.valid_from>today).map(f=>f.valid_from).sort()[0],later=next?account(price,tiers(base.fees,channel,next),costs):null;
 return {name:cost.description,price,unit,pair,floor,...goals(unit),later:later&&Math.abs(later.margin-unit.margin)>.002?{day:next,unit:later,...goals(later),need:(t=>friendly(priceFor(t,tiers(base.fees,channel,next),{...costs,deals:null}),t,tiers(base.fees,channel,next),{...costs,deals:null}))(floor+1/10)}:null,priceFor:goal=>{const t=floor+1/goal,exact=priceFor(t,fees,{...costs,deals:null});return friendly(exact,t,fees,{...costs,deals:null})}};
}
/** A conta do clique: de cada 100 pessoas que clicam, quantas compram e quantas precisam comprar para não perder dinheiro. */
export function clickMath({spend,clicks,orders},profit){
 if(!(clicks>0)||!(spend>0))return null;
 const cost=spend/clicks,rate=orders/clicks,need=profit>0?cost/profit:null;
 // Regra de três: sem nenhuma venda, a conversão real dificilmente passa de 3 dividido pelos cliques.
 const best=orders>0?rate:TRUST/clicks;
 return {clicks,cost,rate,need,best,stop:need?Math.ceil(TRUST/need):null,state:!need?'Sem lucro':orders===0?(best<need?'Não paga':'Cedo'):rate>=need*1.2?'Paga':rate>=need*.9?'No limite':'Não paga'};
}
/** Estoque de todas as cores do produto. O anúncio puxa o produto inteiro, então cor sem peça vira clique pago à toa. */
function shelf(p,stock){
 if(!p.skus?.length||!stock?.length)return null;
 const left=new Map();for(const x of stock)if(p.skus.some(k=>low(k)===low(x.sku)))left.set(low(x.sku),(left.get(low(x.sku))||0)+Math.max(0,n(x.disponivel)));
 if(!left.size)return null;
 const all=[...left.values()],empty=all.filter(v=>v===0).length,few=all.filter(v=>v>0&&v<=3).length;return {colors:all.length,empty,few,left:all.reduce((a,b)=>a+b,0),short:empty+few>=all.length/2};
}
const latest=rows=>[...rows].sort((a,b)=>b.day.localeCompare(a.day)).find(r=>Array.isArray(r.listings)&&r.listings.length)||null;
const add=(rows,k)=>rows.reduce((s,r)=>s+n(r[k]),0);

export function review(c,d){
 const mine=rows=>(rows||[]).filter(r=>r.channel===c.channel&&String(r.campaign_id)===String(c.campaign_id)),snap=latest(mine(d.health)),setup=snap?.listings.find(x=>x.kind==='total')||{},daily=mine(d.daily),today=d.today,active=c.status==='active';
 const total={spend:known(setup.spend)?n(setup.spend):add(daily,'spend'),orders:known(setup.orders)?n(setup.orders):add(daily,'orders'),revenue:known(setup.revenue)?n(setup.revenue):add(daily,'revenue')},from=setup.from||daily.map(r=>r.period_start||r.day).sort()[0]||null,to=setup.to||daily.map(r=>r.day).sort().at(-1)||null,days=from&&to?Math.max(1,Math.round((Date.parse(to)-Date.parse(from))/864e5)):null;
 const roi=total.spend>0?total.revenue/total.spend:null,target=known(snap?.roas_target)?n(snap.roas_target):null,traffic=setup.traffic||null;
 const products=(snap?.listings||[]).filter(x=>x.sku).map(p=>{
  const e=economics(p,c.channel,d,today),real=n(p.spend)>0&&n(p.orders)>0?n(p.revenue)/n(p.spend):null,use=real??roi??target,on=!p.status||p.status==='active',left=e.unit&&use?e.unit.profit-(e.unit.price-e.unit.off)/use:null;
  // Na venda de 2 peças entram o cupom e o "Compre mais": o anúncio pesa sobre uma sobra bem menor.
  const pairLeft=e.pair&&use?e.pair.profit-(e.pair.price-e.pair.off)/use:null;
  const role=!e.unit?'Sem custo':e.unit.profit<=0?'Tire do anúncio':!e.keep||e.keep>REACH?'Tire do anúncio':!on?'Fora do ar':'Anuncie';
  return {...p,...e,on,real,left,pairLeft,role,shelf:shelf(p,d.stock),goal:e.keep?up(e.keep):null};
 });
 const live=products.filter(p=>p.on),good=live.filter(p=>p.role==='Anuncie'),out=live.filter(p=>p.role==='Tire do anúncio'),stocked=l=>{const rich=l.filter(p=>!p.shelf||p.shelf.left>=10&&!p.shelf.short);return (rich.length?rich:l).sort((a,b)=>b.unit.margin-a.unit.margin)[0]||null},lead=stocked([...good]);
 const sold=products.filter(p=>p.unit&&n(p.orders)>0),profit=sold.length?sold.reduce((s,p)=>s+p.unit.profit*n(p.orders),0)/add(sold,'orders'):products.filter(p=>p.unit).reduce((s,p,i,l)=>s+p.unit.profit/l.length,0),click=traffic?clickMath(traffic,profit):null;
 // Uma meta só por campanha: a do produto que menos sobra entre os que ficam.
 const goal=good.length?Math.max(...good.map(p=>p.goal)):null,first=goal&&target?goal>target?Math.min(goal,up(target*(1+MOVE))):Math.max(goal,up(target*(1-MOVE))):goal,weekly=days?total.orders/days*7:null;
 const older=(d.campaigns||[]).filter(x=>x.channel===c.channel&&x.campaign_id!==c.campaign_id).map(x=>{const own=(d.daily||[]).filter(r=>r.channel===x.channel&&r.campaign_id===x.campaign_id),s=latest((d.health||[]).filter(r=>r.channel===x.channel&&r.campaign_id===x.campaign_id)),a=own.map(r=>r.period_start||r.day).sort()[0],b=own.map(r=>r.day).sort().at(-1),k=a?Math.max(1,Math.round((Date.parse(b)-Date.parse(a))/864e5)):0;return {name:x.name,target:known(s?.roas_target)?n(s.roas_target):null,orders:add(own,'orders'),perDay:k?add(own,'orders')/k:0,roi:add(own,'spend')?add(own,'revenue')/add(own,'spend'):null}}).find(x=>x.orders>=10&&x.target&&target&&x.target>target*1.1&&total.orders>=5&&x.perDay>=total.orders/days)||null;
 const actions=mine(d.actions).sort((a,b)=>b.done_on.localeCompare(a.done_on)),moved=actions.find(a=>['roas','orcamento','voltar','pausar'].includes(a.step)),recent=moved&&shift(moved.done_on,WAIT)>today?moved:null,wait=recent?shift(recent.done_on,WAIT):null;
 const plan=[],step=(id,state,info={})=>plan.push({id,state,...info}),fail=click&&['Não paga','Sem lucro'].includes(click.state)||total.spend>0&&total.orders===0&&profit>0&&total.spend>=profit*2,off=products.length>0&&!live.length,dry=products.filter(p=>!p.on);
 const short=live.filter(p=>p.shelf?.short&&p.role!=='Tire do anúncio');if(short.length)step('estoque','fazer',{short});
 if(c.channel==='SHOPEE'&&active&&setup.unlimited)step('limite','fazer',{});
 if(products.length)step('ar',off?'fazer':dry.length?'conferir':'ok',{off,dry,count:products.length});
 if(fail)step('clique',active?'fazer':'nao',{click,total,profit});
 if(!off&&out.length)step('tirar','fazer',{out});
 const weak=products.filter(p=>p.unit&&(!p.keep||p.keep>REACH));
 if(off&&weak.length)step('preco','fazer',{weak:weak.map(p=>({...p,need:p.priceFor(target&&target<=REACH?target:10),at:target&&target<=REACH?target:10}))});
 if(goal&&!off&&!fail)step('meta',!target?'conferir':Math.abs(goal-target)<=target*.04?'ok':goal<target&&older?'ok':wait?'depois':'fazer',{goal,first,target,good,older,weekly,wait});
 const thin=good.filter(p=>p.pairLeft!==null&&p.pairLeft<p.unit.price*.05);if(thin.length&&d.base?.deals)step('combo','fazer',{thin,deals:d.base.deals});
 if(c.channel==='TIKTOK'&&known(setup.videos))step('videos','fazer',{videos:n(setup.videos),card:traffic,clip:setup.clips||null,lead});
 if(setup.boost)step('impulso','fazer',{});
 step('dinheiro',fail||off?'nao':setup.budget&&days&&total.spend/days>=n(setup.budget)*.8?wait?'depois':'fazer':'nao',{fail:fail||off,perDay:days?total.spend/days:null,budget:setup.budget||null,wait});
 if(fail||off){
  // Para voltar, o produto que precisa do menor aumento de preço, com peça para vender.
  const all=products.filter(p=>p.unit?.profit>0).map(p=>({p,need:Math.max(p.price,p.priceFor(10)||Infinity)})).filter(x=>x.need<=x.p.price*RAISE),rich=all.filter(x=>!x.p.shelf||x.p.shelf.left>=5),best=(rich.length?rich:all).sort((a,b)=>a.need/a.p.price-b.need/b.p.price)[0];
  if(best){const earn=Math.max(best.p.unit.profit,best.need*(best.p.floor+.1));step('teste','depois',{pick:best.p,click,need:best.need,cap:Math.ceil(earn*2),clicks:clickMath({spend:click?click.cost*100:20,clicks:100,orders:0},earn)?.stop})}else step('teste','nao',{})}
 const later=live.filter(p=>p.later&&p.role==='Anuncie');if(later.length)step('data','depois',{day:later[0].later.day,rows:later.map(p=>({name:p.name,price:p.price,now:p.unit.margin,then:p.later.unit.margin,goal:p.later.keep?up(p.later.keep):null,need:p.later.need}))});
 const next=plan.find(p=>p.state==='fazer')||null,verdict=off||!active&&fail?['bad','Não ligue agora']:!active?['neutral','Pausada']:fail?['bad','Pare e corrija']:!products.length?['neutral','Sem leitura']:next?['warn','Dá para melhorar']:['good','Vai bem'];
 return {campaign:c,channel:c.channel,active,off,fail,total,from,to,days,roi,target,weekly,products,live,click,profit,goal,first,older,plan,next,verdict,actions,wait,seen:snap?.day||null,few:total.orders<ENOUGH};
}
const order=['bad','warn','neutral','good'];
export const reviewAll=(d,channel)=>(d.campaigns||[]).filter(c=>c.channel===channel).map(c=>review(c,d)).sort((a,b)=>Number(b.active)-Number(a.active)||order.indexOf(a.verdict[0])-order.indexOf(b.verdict[0])||b.total.spend-a.total.spend);
