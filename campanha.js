// Recuperar campanha do Mercado Livre: lê os 3 parâmetros, aponta a causa e monta o plano. Só contas, sem tela.
import {account} from './preco.js';
import {facts} from './preco-promo.js';

const n=v=>Number(v??0),known=v=>v!==null&&v!==undefined,sum=(rows,k)=>rows.reduce((s,r)=>s+n(r[k]),0);
export const shift=(d,k)=>new Date(Date.parse(d)+k*864e5).toISOString().slice(0,10);
const between=(rows,a,b)=>rows.filter(r=>r.day>=a&&r.day<=b);
// Limites de bom, atenção e ruim. O Mercado Livre não publica um número oficial: são referências para comparar as campanhas entre si.
export const LIMITS={won:[.4,.2],lost_budget:[.1,.2],lost_rank:[.4,.7]};
export const LEARNING=7,STEP=.8,LEAST=.02,SPARE=1.1,USUAL=.7;

/** Os 3 parâmetros de vários dias juntos: cada dia pesa pelo total de vezes em que o anúncio podia aparecer. */
export function shares(rows){
 const found=rows.filter(r=>known(r.won)&&known(r.lost_rank)&&known(r.lost_budget));if(!found.length)return null;
 const chances=r=>n(r.won)>0&&n(r.impressions)>0?n(r.impressions)/n(r.won):0,all=found.reduce((s,r)=>s+chances(r),0),weight=r=>all?chances(r)/all:1/found.length,mean=k=>found.reduce((s,r)=>s+n(r[k])*weight(r),0);
 return {won:mean('won'),lost_budget:mean('lost_budget'),lost_rank:mean('lost_rank'),days:found.length};
}
export function tone(key,v){const [good,bad]=LIMITS[key];return key==='won'?v>=good?'good':v>=bad?'warn':'bad':v<=good?'good':v<=bad?'warn':'bad'}

const ads=rows=>{const spend=sum(rows,'spend'),revenue=sum(rows,'revenue');return {spend,revenue,orders:sum(rows,'orders'),clicks:sum(rows,'clicks'),impressions:sum(rows,'impressions'),roas:spend>0?revenue/spend:null}};
/** O anúncio que menos sobra define o limite: assim ele vale para todos os da campanha. */
export function unit(listings,{base,promos=[]}){
 const out=[];let missing=0;
 for(const l of listings||[]){
  const f=facts({listing_id:l.id},base),live=promos.filter(p=>p.listing_id===l.id&&p.status==='started').map(p=>n(p.price)).filter(v=>v>0),price=Math.min(...live,n(l.price)||n(l.full)||Infinity);
  const a=f.list&&Number.isFinite(price)?account(price,f.list,{...f.costs,ads:0}):null;if(!a){missing++;continue}
  out.push({id:l.id,name:f.name,sku:f.sku,...a});
 }
 out.sort((a,b)=>a.margin-b.margin);const worst=out[0];if(!worst)return {missing,all:[]};
 const target=n(base?.min_margin);
 return {missing,all:out,price:worst.price,profit:worst.profit,margin:worst.margin,name:worst.name,target,zero:worst.margin>0?1/worst.margin:null,keep:worst.margin>target?1/(worst.margin-target):null};
}
/** O que sobra de uma venda que veio do anúncio: o lucro da peça menos o que o anúncio custou. */
export const afterAd=(a,roas)=>a&&known(a.profit)&&roas?n(a.profit)-n(a.price)/roas:null;
/** Até onde o ROAS objetivo pode descer. A campanha entrega menos do que se pede, então o limite conta com essa diferença. */
export function roasAdvice(target,real,u){
 if(!u.zero)return {state:u.all.length?'Sem lucro':'Sem custo'};
 const ratio=real&&target?Math.min(1,real/target):USUAL,floor=Math.ceil(u.zero*SPARE/ratio*10)/10;
 if(!target)return {state:'Sem ROAS',floor,ratio};
 if(real&&real<u.zero)return {state:'Prejuízo',floor,ratio};
 const next=Math.max(floor,Math.round(target*STEP*10)/10);
 return next<=target*.97?{state:'Baixe',next,floor,ratio,left:u.profit-u.price/(next*ratio)}:{state:'No limite',floor,ratio};
}
/** Desde quando a campanha está se ajustando a uma mudança. */
export function learning(health,daily,actions,today){
 const dates=[],sorted=[...health].sort((a,b)=>a.day.localeCompare(b.day)),set=sorted.filter(r=>known(r.roas_target)||known(r.budget));
 for(let i=1;i<set.length;i++)if(n(set[i].roas_target)!==n(set[i-1].roas_target)||n(set[i].budget)!==n(set[i-1].budget))dates.push(set[i].day);
 dates.push(...actions.filter(a=>['roas','orcamento','voltar'].includes(a.step)).map(a=>a.done_on));
 // Última alteração segundo o próprio Mercado Livre.
 const edited=sorted.filter(r=>r.changed_at).at(-1);if(edited)dates.push(new Date(Date.parse(edited.changed_at)-3*36e5).toISOString().slice(0,10));
 const first=daily.filter(r=>n(r.impressions)>0).map(r=>r.day).sort()[0];if(first&&first>shift(today,-LEARNING))dates.push(first);
 const since=dates.sort().at(-1);return since&&shift(since,LEARNING)>today?{since,until:shift(since,LEARNING)}:null;
}
/** Antes e depois de algo que a pessoa marcou como feito. */
export function followUp(action,{health,daily,today,margin=null}){
 const day=action.done_on,last=shift(today,-1),ready=shift(day,LEARNING)<=last,a=[shift(day,-LEARNING),shift(day,-1)],b=ready?[shift(last,-6)>day?shift(last,-6):shift(day,1),last]:null;
 const read=([x,y])=>{const t=ads(between(daily,x,y));return {...t,shares:shares(between(health,x,y)),result:margin===null?null:t.revenue*margin-t.spend}};
 if(!ready)return {ready,until:shift(day,LEARNING+1),before:read(a)};
 const before=read(a),after=read(b),won=n(after.shares?.won)-n(before.shares?.won),money=margin===null?after.revenue-before.revenue:after.result-before.result;
 const shown=Boolean(after.shares&&before.shares),state=money>.5&&(!shown||won>=-.02)?'Funcionou':won>=.03&&money>=-5?'Funcionou':money<-5&&won<.03?'Volte atrás':'Sem diferença clara';
 return {ready,before,after,won:shown?won:null,money,state};
}

const typeOf=u=>u?.sku&&!/^kit/i.test(u.name||'')?{LC:'casal',LQ:'queen',LS:'solteiro'}[u.sku.slice(0,2)]:null;
/** d: health, daily, promos (com o preço recomendado), base, stock, rivals (comparação pronta), sold, actions e today. */
export function diagnose(c,d){
 const own=rows=>(rows||[]).filter(r=>String(r.campaign_id)===String(c.campaign_id)),health=own(d.health),daily=own(d.daily),actions=own(d.actions).sort((a,b)=>b.done_on.localeCompare(a.done_on)),today=d.today,y=shift(today,-1);
 const setup=[...health].filter(r=>known(r.roas_target)||known(r.budget)||r.listings).sort((a,b)=>b.day.localeCompare(a.day)),latest=setup[0]||{},whole=latest.listings||null,ids=new Set((whole||[]).map(l=>l.id)),running=l=>!l.status||l.status==='active';
 // Anúncio pausado no Mercado Livre não aparece nem vende: não entra em preço, promoção nem ROAS.
 const on=(whole||[]).filter(running),listings=whole&&(on.length?on:whole),shown=new Set((listings||[]).map(l=>l.id)),left=new Map();for(const x of d.stock||[])left.set(x.sku,(left.get(x.sku)||0)+Math.max(0,n(x.disponivel)));
 const off=(whole||[]).filter(l=>!shown.has(l.id)).map(l=>{const f=facts({listing_id:l.id},d.base);return {id:l.id,sku:f.sku||'',name:f.name||l.title,left:f.sku&&left.has(f.sku)?left.get(f.sku):null}}),wake=off.filter(x=>x.left>0),dry=off.filter(x=>x.left===0),unknown=off.filter(x=>x.left===null);
 const week=[shift(today,-7),y],prior=[shift(today,-14),shift(today,-8)],now={...ads(between(daily,...week)),shares:shares(between(health,...week))},before={...ads(between(daily,...prior)),shares:shares(between(health,...prior))},month=ads(between(daily,shift(today,-30),y));
 const u=unit(listings,d),real=month.orders>=5?month.roas:null,target=known(latest.roas_target)?n(latest.roas_target):null,expected=real??(target?target*USUAL:null),roas=roasAdvice(target,real,u),wait=learning(health,daily,actions,today),active=c.status==='active';
 const s=now.shares,t=s?{won:tone('won',s.won),lost_budget:tone('lost_budget',s.lost_budget),lost_rank:tone('lost_rank',s.lost_rank)}:null;
 const change=before.impressions>=100?now.impressions/before.impressions-1:null,stopped=active&&before.impressions+now.impressions>100&&ads(between(daily,shift(today,-2),y)).impressions===0;
 const out=new Set([...left].filter(([,q])=>q===0).map(([sku])=>sku)),empty=u.all.filter((x,i,l)=>out.has(x.sku)&&l.findIndex(y=>y.sku===x.sku)===i),gone=new Set(u.all.filter(x=>out.has(x.sku)).map(x=>x.id));
 const promos=(d.promos||[]).filter(p=>shown.has(p.listing_id)),live=promos.filter(p=>p.status==='started'),offers=[...promos.filter(p=>p.status==='candidate'&&p.advice?.state==='Coloque').map(p=>({...p,left:afterAd(p.advice.pick,expected)})).filter(p=>!gone.has(p.listing_id)&&(p.left===null||p.left>=p.advice.pick.price*LEAST)).reduce((m,p)=>{const old=m.get(p.listing_id);if(!old||p.advice.pick.price<old.advice.pick.price)m.set(p.listing_id,p);return m},new Map()).values()];
 // Preço que subiu em relação às duas últimas semanas quase sempre é promoção que acabou.
 const old=setup.filter(r=>r.listings&&r.day<today&&r.day>=shift(today,-14)),dearer=(listings||[]).filter(l=>n(l.price)>0).map(l=>({...l,was:Math.min(...old.map(r=>n(r.listings.find(x=>x.id===l.id)?.price)||Infinity))})).filter(l=>Number.isFinite(l.was)&&n(l.price)>l.was*1.03),bare=(listings||[]).filter(l=>!gone.has(l.id)&&!live.some(p=>p.listing_id===l.id)).map(l=>({...l,name:u.all.find(x=>x.id===l.id)?.name||l.title})),selling=(listings||[]).filter(l=>!gone.has(l.id));
 // Campanha com tamanhos diferentes: mostra primeiro o tamanho em que dá para agir.
 const sizes=new Set(u.all.filter(x=>!gone.has(x.id)).map(typeOf)),rival=['Dá para igualar','Não iguale','Mais barato',''].flatMap(s=>(d.rivals?.prices||[]).filter(p=>sizes.has(p.type)&&p.state===s))[0]||null;
 const lost=month.spend>0&&month.orders===0&&u.profit>0&&month.spend>=u.profit,red=real!==null&&u.zero&&real<u.zero;
 const causes=[],add=(id,text)=>causes.push({id,text});
 if(!active)add('pausada','A campanha está pausada, então não aparece para ninguém.');
 if(stopped)add('parou','A campanha está ligada, mas não apareceu nos últimos 2 dias.');
 if(off.length)add('pausados',{count:off.length,all:whole.length,wake});
 if(empty.length)add('estoque',{list:empty});
 if(dearer.length)add('subiu',{list:dearer});
 if(bare.length)add('sem-promocao',{count:bare.length,all:selling.length,list:bare});
 if(rival&&['Dá para igualar','Não iguale'].includes(rival.state))add('concorrente',{rival});
 if(s&&t.lost_rank!=='good'&&target&&(real?target>real*1.15:target>=8))add('roas',{target,real});
 if(s&&t.lost_budget!=='good')add('orcamento',{value:s.lost_budget});
 if(red)add('prejuizo',{real,zero:u.zero});else if(lost)add('sem-venda',{spend:month.spend});
 if(change!==null&&change<=-.3)add('queda',{change});
 // O plano segue a ordem do vídeo: primeiro o que derruba a posição, por último o dinheiro.
 const plan=[],step=(id,state,info={})=>plan.push({id,state,...info}),rank=!t||t.lost_rank!=='good',match=rival?.state==='Dá para igualar',matched=match?afterAd(rival.match,expected):null,cover=match&&(matched===null||matched>=rival.first*LEAST);
 // Preço menor deixa menos espaço para o anúncio: o limite do ROAS é refeito com o menor preço sugerido neste plano.
 const lower=[...offers.map(o=>o.advice.pick),...(cover&&rank?[rival.match]:[])].filter(a=>n(a.profit)>0&&n(a.profit)/a.price<u.margin-1e-9).map(a=>({...a,margin:n(a.profit)/a.price})).sort((a,b)=>a.margin-b.margin)[0],after=lower?{price:lower.price,advice:roasAdvice(target,real,{all:[lower],price:lower.price,profit:lower.profit,margin:lower.margin,zero:1/lower.margin})}:null;
 step('estoque',empty.length||wake.length?'fazer':'conferir',{empty,wake,dry,unknown});
 step('promocao',dearer.length||offers.length||(bare.length&&live.length)?'fazer':live.length?'ok':'conferir',{offers,live,dearer,bare});
 step('preco',cover&&rank?'fazer':match&&!cover?'nao':rival?.state==='Mais barato'?'ok':'conferir',{rival,unit:u,left:matched});
 step('roas',!rank?'ok':roas.state==='Baixe'?wait?'depois':'fazer':'nao',{advice:roas,target,real,unit:u,wait,after});
 const short=t&&t.lost_budget!=='good',pays=real!==null&&u.zero&&real>=u.zero;
 step('orcamento',!short?'ok':pays?wait?'depois':'fazer':'nao',{share:s?.lost_budget??null,pays,wait});
 const moved=actions.find(a=>['roas','preco'].includes(a.step)),sold=(a,b)=>(d.sold||[]).filter(x=>ids.has(x.listing_id)&&x.day>=a&&x.day<=b).reduce((q,x)=>q+n(x.quantity),0);
 const organic=([a,b])=>Math.max(0,sold(a,b)-ads(between(daily,a,b)).orders);
 if(moved){const was=organic([shift(moved.done_on,-7),shift(moved.done_on,-1)]),is=organic(week),ready=shift(moved.done_on,14)<=today;step('voltar',ready&&is>=3&&is>was?'fazer':'depois',{was,is,since:moved.done_on,until:shift(moved.done_on,14)})}else step('voltar','depois',{});
 const worst=t?Object.values(t):[],level=!active?'off':stopped||red||worst.includes('bad')?'bad':worst.includes('warn')||lost||empty.length||wake.length||dearer.length||(change??0)<=-.3?'warn':s?'good':'none';
 const next=!active?null:plan.find(p=>p.state==='fazer')||null;
 return {campaign:c,active,level,shares:s,tones:t,now,before,month,change,stopped,closed:health.filter(r=>known(r.won)).map(r=>r.day).sort().at(-1)||null,target,real,budget:known(latest.budget)?n(latest.budget):null,unit:u,roas,learning:wait,causes,plan,next,actions:actions.map(a=>({...a,follow:followUp(a,{health,daily,today,margin:u.margin??null})})),kind:!t?'':t.lost_rank!=='good'&&t.lost_budget!=='good'?'os dois':t.lost_rank!=='good'?'classificação':t.lost_budget!=='good'?'orçamento':''};
}
const order=['bad','warn','none','good','off'];
/** A pior primeiro; entre iguais, a que gasta mais. */
export const recover=d=>(d.campaigns||[]).map(c=>diagnose(c,d)).sort((a,b)=>order.indexOf(a.level)-order.indexOf(b.level)||b.month.spend-a.month.spend);
