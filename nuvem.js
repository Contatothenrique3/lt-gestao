// Faz no próprio navegador o que o servidor fazia, falando direto com o Supabase.
// Usado quando o sistema fica hospedado só como página (GitHub Pages). A chave daqui é pública:
// quem decide o que cada pessoa vê e muda são as regras do banco, conferidas a cada pedido.
import {total,dealsOf} from './dinheiro.js';
import {receivedBy,extraRate,realOrders,realProducts,explainAudit,adSpend,creditLeft,idleSpend,isSale,sortOut,unitsOf} from './lucro.js';
import {readSheet} from './leitor.js';
import {feeParts,ownDiscount} from './conta.js';

const PAGE=1000,CHANNELS=['ML','SHOPEE','TIKTOK'],COMPLETE=['OK','Prejuízo','Abaixo do mínimo'],SETTLED=['Conferido','A receber','Cancelado','Sem extrato'];
const PENDING=[0,1,3,4,7,8],ORDER='id,numero,situacao,valor,canal,cliente,criado_em,data_limite',EVENT='id,kind,title,body,data,created_at';
const FLAGS=['notify_sales','notify_cancel','notify_low_stock','notify_out_of_stock','notify_pending','notify_ads_hour','notify_low_margin','notify_promo_end','use_product_minimum'];
const LIMITS={low_stock_threshold:['Estoque baixo',0,100000],min_sale_value:['Vendas a partir de',0,1000000],pending_remind_hours:['Resumo a cada',1,24]};
const DETAILS='product_id,parent_id,kind,brand,category,model,color,size,gtin,supplier,supplier_code,stock_quantity::text,status,family_code,appearance_code,dominant_color_code,olist_payload';
const PRODUCT=['sku','description','height','width','length','weight','source_row'],FIELDS={materials:['sku','category','description','cost'],expenses:['category','description','amount','source_cell'],financial_context:['revenue']};
const TEXT={materials:['cost'],expenses:['amount'],financial_context:['revenue']};
const SETTINGS_COLUMNS=[...FLAGS,...Object.keys(LIMITS),'quiet_start','quiet_end'].join(',');

export class Problem extends Error{constructor(message,status=400){super(message);this.status=status}}
const need=(ok,message,status)=>{if(!ok)throw new Problem(message,status)};

/** Último preço pago e unidades de cada SKU por canal. */
export function lastPrices(items){
 const seen=new Map();
 for(const i of items){if(!i.sku||!(Number(i.unit_price)>0))continue;const key=i.channel+'|'+i.sku.trim().toLowerCase(),at=i.icomm_orders.ordered_at,r=seen.get(key);if(!r)seen.set(key,{channel:i.channel,sku:i.sku,title:i.title,price:Number(i.unit_price),units:Number(i.quantity),at});else{r.units+=Number(i.quantity);if(Date.parse(at)>Date.parse(r.at))Object.assign(r,{price:Number(i.unit_price),title:i.title,at})}}
 return [...seen.values()].map(({at,...r})=>r);
}
export function createCloud({url,key,domain='notifica.local',fetch=globalThis.fetch.bind(globalThis),store=globalThis.localStorage,now=()=>new Date()}){
 // ---------------------------------------------------------------- sessão
 const memory={};
 const load=name=>{try{return JSON.parse(store.getItem(name)||'null')}catch{return memory[name]??null}};
 const save=(name,value)=>{memory[name]=value;try{value===null?store.removeItem(name):store.setItem(name,JSON.stringify(value))}catch{/* navegação privada: vale até fechar */}};
 let refreshing=null;
 const auth=async(path,body,token)=>{
  let res;try{res=await fetch(`${url}/auth/v1/${path}`,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})})}catch{throw new TypeError('rede')}
  return {ok:res.ok,status:res.status,data:await res.json().catch(()=>({}))};
 };
 const keep=data=>save('lt-sessao',{access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Math.floor(now()/1000)+(data.expires_in||3600),user_id:data.user.id,email:data.user.email});
 const expired=()=>{save('lt-sessao',null);throw new Problem('Entre na sua conta para acessar a operação.',401)};
 async function renew(old){
  const work=async()=>{
   const current=load('lt-sessao');if(!current)expired();
   if(current.access_token!==old)return; // outra aba já renovou
   const r=await auth('token?grant_type=refresh_token',{refresh_token:current.refresh_token});
   if(r.ok)keep(r.data);else if(r.status>=500||r.status===429)throw new TypeError('rede');else expired();
  };
  refreshing??=(globalThis.navigator?.locks?navigator.locks.request('lt-sessao',work):work()).finally(()=>{refreshing=null});
  return refreshing;
 }
 async function token(){const s=load('lt-sessao');if(!s)expired();if(s.expires_at<now()/1000+60)await renew(s.access_token);return load('lt-sessao').access_token}
 const workspace=()=>{const w=load('lt-loja');need(w,'Escolha a operação para continuar.',401);return w};

 // ---------------------------------------------------------------- banco
 async function send(method,path,{body,prefer}={}){
  for(let again=false;;again=true){
   const t=await token(),res=await fetch(`${url}/rest/v1/${path}`,{method,headers:{apikey:key,Authorization:'Bearer '+t,...(body===undefined?{}:{'Content-Type':'application/json'}),...(prefer?{Prefer:prefer}:{})},body:body===undefined?undefined:JSON.stringify(body)});
   if(res.status===401&&!again){await renew(t);continue}
   const text=await res.text();let data=null;try{data=text?JSON.parse(text):null}catch{/* resposta sem JSON */}
   if(res.ok)return {data,total:Number((res.headers.get('content-range')||'').split('/')[1])||0};
   if(res.status===401)expired();if(res.status>=500&&!data?.code)throw new TypeError('rede');
   throw Object.assign(new Error(data?.message||'Erro'),{code:data?.code||''});
  }
 }
 const missing={'42P01':1,'42883':1,PGRST202:1,PGRST205:1};
 function translate(error,denied='Seu acesso permite apenas consultar.'){
  if(error instanceof Problem||error instanceof TypeError||!('code' in error))return error;
  const c=error.code;
  if(missing[c])return new Problem('Esta área ainda não foi ativada no banco desta operação.');
  if(c==='42501')return new Problem(denied,403);
  if(c==='40001'||c==='PT409')return new Problem('Os dados foram alterados por outra operação. Atualize e revise antes de salvar.',409);
  if(c==='23505')return new Problem('Já existe um registro com este SKU ou identificador. Nenhum dado foi substituído.',409);
  if(c==='23503')return new Problem('Registro vinculado a outro cadastro, ou vínculo fora desta operação.',409);
  if(c==='P0001')return new Problem(error.message.slice(0,300));
  return new Problem('Os dados não atendem às restrições do cadastro, ou o registro não existe mais.');
 }
 const q=(table,filters)=>{const p=new URLSearchParams();for(const [k,v] of Object.entries(filters))for(const x of [].concat(v))if(x!==undefined&&x!==null)p.append(k,x);return `${table}?${p}`};
 const run=async(method,path,options)=>{shared.clear();try{return (await send(method,path,options)).data}catch(error){throw translate(error)}finally{shared.clear()}};
 // A mesma leitura pedida por várias partes da tela vai ao banco uma vez só. Vale por instantes, e qualquer gravação descarta tudo.
 const shared=new Map(),READS=new Set(['icomm_summary','icomm_ads_report','icomm_channel_hours','icomm_stock_pace','icomm_product_profit','icomm_promotions_report']);
 async function read(id,ask){
  const old=shared.get(id);let work=old&&now()-old.at<4000?old.work:null;
  if(!work){work=ask().then(r=>r.data,error=>{throw translate(error)});const entry={at:now().getTime(),work};shared.set(id,entry);work.catch(()=>{if(shared.get(id)===entry)shared.delete(id)})}
  return structuredClone(await work);
 }
 const who=()=>load('lt-sessao')?.user_id||'';
 const get=(table,filters)=>{const path=q(table,filters);return read(who()+path,()=>send('GET',path))};
 const rpc=(name,args)=>READS.has(name)?read(who()+name+JSON.stringify(args),()=>send('POST','rpc/'+name,{body:args})):run('POST','rpc/'+name,{body:args});
 const mine=filters=>({workspace_id:'eq.'+workspace(),...filters});
 async function all(table,filters,top=50000){
  const rows=[];for(;;){const page=await get(table,{...filters,limit:PAGE,offset:rows.length});rows.push(...page);if(page.length<PAGE)return rows;need(rows.length<top,'Período com pedidos demais. Escolha menos dias.')}
 }
 const upsert=(table,row,conflict)=>run('POST',`${table}?on_conflict=${conflict}`,{body:{workspace_id:workspace(),...row},prefer:'resolution=merge-duplicates,return=minimal'});

 // ---------------------------------------------------------------- validações
 const today=()=>new Date(now()-3*3600e3).toISOString().slice(0,10),shift=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);
 const day=(v,label)=>{const t=String(v??'');need(/^\d{4}-\d{2}-\d{2}$/.test(t)&&!Number.isNaN(Date.parse(t))&&new Date(t).toISOString().startsWith(t),`${label}: informe uma data válida.`);return t};
 const number=(v,label,low,high,optional)=>{const t=String(v??'').trim();if(!t){need(optional,`${label}: preenchimento obrigatório.`);return null}const n=Number(t);need(Number.isFinite(n),`${label}: informe um número válido.`);need(n>=low&&n<=high,`${label}: valor fora do permitido.`);return n};
 const uuid=v=>{need(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(v)),'Registro inválido.');return String(v)};
 const decimal=(v,label,low=0)=>{let t=String(v??'').trim().replace('R$','').trim();need(t,`${label}: preencha o valor`);if(t.includes(','))t=t.replaceAll('.','').replace(',','.');need(/^-?\d+(\.\d+)?$/.test(t),`${label}: valor não numérico`);need(Number(t)>=low,`${label}: valor fora do intervalo permitido`);return t};
 const period=p=>{const a=day(p.get('from'),'Data inicial'),b=day(p.get('to'),'Data final');need(b>=a,'A data final deve ser igual ou posterior à inicial.');need((Date.parse(b)-Date.parse(a))/864e5<=366,'Consulte no máximo 366 dias por vez.');return [a,b]};
 const from=d=>`gte.${d}T00:00:00-03:00`,until=d=>`lt.${shift(d,1)}T00:00:00-03:00`;
 const sum=(rows,k)=>total(rows,r=>r[k]);

 // ---------------------------------------------------------------- vendas e lucro
 function summarize(orders,idle={}){
  const block=(rows,lost)=>{
   const valid=rows.filter(isSale),samples=rows.filter(r=>r.situation==='Amostra'),done=valid.filter(r=>COMPLETE.includes(r.situation)),base=sum(done,'revenue'),all=[...done,...samples],cost=sum(all,'cost'),profit=sum(all,'profit')-lost;
   return {orders:valid.length,cancelled:rows.filter(r=>r.situation==='Cancelado').length,samples:samples.length,samples_cost:-sum(samples,'profit'),complete:done.length,revenue:sum(valid,'revenue'),complete_revenue:base,fees:sum(done,'fees'),shipping:sum(all,'shipping'),cost,tax:sum(done,'tax_amount'),ads:sum(done,'ads_amount')+lost,profit:all.length||lost?profit:null,margin:base?profit/base:null,markup:cost?profit/cost:null};
  };
  const situations={};for(const r of orders)situations[r.situation]=(situations[r.situation]||0)+1;
  return {...block(orders,Object.values(idle).reduce((s,v)=>s+v,0)),channels:CHANNELS.map(c=>[c,orders.filter(r=>r.channel===c)]).filter(([c,r])=>r.length||idle[c]).map(([channel,r])=>({channel,...block(r,idle[channel]||0)})),situations};
 }
 const orderProfit=(a,b,extra={})=>all('icomm_order_profit',mine({select:'*',ordered_at:[from(a),until(b)],order:'ordered_at.desc,external_id',...extra}));
 const itemsOf=(a,b)=>all('icomm_order_items',mine({select:'channel,external_id,position,listing_id,sku,title,quantity,unit_price,icomm_orders!inner(ordered_at)','icomm_orders.ordered_at':[from(a),until(b)],order:'external_id,position'}));
 /** O que falta para o lucro real: repasses, média do TikTok e gasto com anúncios das outras plataformas. */
 const realBase=async(a,b)=>{
  const since=shift(today(),-90),credits=await all('icomm_ad_credits',mine({select:'channel,amount,starts_on',order:'starts_on,channel'})).catch(()=>[]),first=credits.reduce((d,c)=>c.starts_on<d?c.starts_on:d,a);
  const [guesses,lines,recent,ads]=await Promise.all([all('icomm_orders',mine({select:'channel,external_id,payout_expected',payout_expected:'not.is.null',ordered_at:from(a<since?a:since),order:'channel,external_id'})).catch(()=>[]),all('icomm_payout_lines',mine({select:'channel,external_order_id,kind,amount',channel:'neq.ML',external_order_id:'not.is.null',released_at:from(a<since?a:since),order:'line_id'})),orderProfit(since,today(),{select:'channel,external_id,ordered_at,status,revenue,fees,fees_estimated,shipping',channel:'eq.TIKTOK'}),all('icomm_ad_daily',mine({select:'channel,day,spend',channel:'neq.TIKTOK',day:['gte.'+first,'lte.'+b],order:'channel,campaign_id,day'}))]);
  const received=receivedBy(lines),spending=adSpend(ads,credits,a,b),spend=Object.fromEntries(Object.entries(spending).map(([c,s])=>[c,s.own]));
  const expected=new Map(guesses.map(g=>[g.channel+'|'+g.external_id,Number(g.payout_expected)]));
  return {received,expected,extra:extraRate(recent,received,expected,Date.parse(today()+'T23:59:59-03:00')),spend,spending,left:creditLeft(ads,credits)};
 };
 const setup=async()=>{const [costs,fees,params]=await Promise.all([all('icomm_product_costs',mine({select:'*',order:'sku'})),all('icomm_channel_fees',mine({select:'*',order:'channel,valid_from.desc,min_price'})),get('icomm_sales_params',mine({select:'*',order:'valid_from.desc',limit:12}))]);return {costs,fees,params}};
 /** Preço de hoje, preço sem desconto e máximo de cada campanha do TikTok Shop, lidos na Central do Vendedor. */
const tiktokPrices=async()=>{const rows=await all('icomm_promotions',mine({select:'promotion_id,listing_id,kind,title,original_price,price,entry_price,stock_min,ends_at,synced_at',channel:'eq.TIKTOK',order:'promotion_id,listing_id'})).catch(()=>[]),own=r=>String(r.kind).startsWith('OWN_');return {offers:rows.filter(r=>!own(r)),deals:dealsOf(rows.filter(own))}};
/** Número da Olist em cada venda e a hora em que ela chegou: no pedido que veio só da Olist, a data vem sem hora. */
const numbered=async(rows,a,b)=>{
 if(!rows.length)return rows;
 const [list,news]=await Promise.all([all('orders',{select:'numero,marketplace_order_id',criado_em:[from(shift(a,-2)),until(shift(b,2))],order:'id'}),all('events',{select:'numero:data->>numero,created_at',kind:'eq.sale',created_at:[from(a),until(b)],order:'created_at,id'})]).catch(()=>[[],[]]);
 const byMarket=new Map(list.filter(o=>o.marketplace_order_id).map(o=>[String(o.marketplace_order_id),String(o.numero)])),market=new Map(list.map(o=>[String(o.numero),o.marketplace_order_id])),came=new Map(news.map(x=>[String(x.numero),x.created_at])),local=v=>new Date(Date.parse(v)-3*3600e3).toISOString();
 return rows.map(o=>{const only=/^\d{1,7}$/.test(o.external_id),number=only?o.external_id:byMarket.get(o.external_id)||byMarket.get(String(o.marketplace_order_id||''))||'',at=only&&came.get(number);
  return {...o,number,market_id:only?market.get(number)||'':o.external_id,...(at&&local(o.ordered_at).slice(11,19)==='12:00:00'&&local(o.ordered_at).slice(0,10)===local(at).slice(0,10)?{ordered_at:new Date(at).toISOString()}:{})}});
};
const sales={
  async report(p){
   const [a,b]=period(p),[rows,items,real,gone,fees,{offers}]=await Promise.all([orderProfit(a,b),itemsOf(a,b),realBase(a,b),all('icomm_orders',mine({select:'*',ordered_at:[from(a),until(b)],order:'channel,external_id'})).catch(()=>[]),all('icomm_channel_fees',mine({select:'*',order:'channel,valid_from.desc,min_price'})).catch(()=>[]),tiktokPrices()]),why=new Map(gone.map(({channel,external_id,marketplace_order_id='',cancel_by,cancel_reason,cancelled_at,paid_at,platform_discount=null,seller_discount=null})=>[channel+'|'+external_id,{marketplace_order_id,cancel:{cancel_by,cancel_reason,cancelled_at,paid_at},platform_discount,seller_discount}])),orders=realOrders(rows,real),groups=new Map();
   for(const {channel,external_id,listing_id,sku,title,quantity,unit_price} of items){const k=channel+'|'+external_id;if(!groups.has(k))groups.set(k,[]);groups.get(k).push({listing_id,sku,title,quantity,unit_price})}
   const full=orders.map(o=>{const w=why.get(o.channel+'|'+o.external_id),x={...o,marketplace_order_id:w?.marketplace_order_id||'',items:groups.get(o.channel+'|'+o.external_id)||[],platform_discount:w?.platform_discount??null,seller_discount:w?.seller_discount??null,...(o.status==='cancelled'?{cancel:w?.cancel||null}:{})};return {...x,own_discount:ownDiscount(x,offers),fee_parts:feeParts(x,fees)}}),summary=summarize(orders,idleSpend(orders,real.spend));
   summary.units=unitsOf(full);for(const c of summary.channels)c.units=unitsOf(full.filter(o=>o.channel===c.channel));
   return {basis:{extra:real.extra,spending:real.spending,idle:idleSpend(orders,real.spend),credit:real.left,paid:orders.filter(o=>o.fees_origin==='extrato').length,expected:orders.filter(o=>o.fees_origin==='prevista').length},summary,orders:await numbered(full,a,b)};
  },
  /** Todas as vendas do último ano com os repasses de cada uma: do depósito ao lucro. */
  async cash(){
   const b=today(),a=shift(b,-365),[report,lines]=await Promise.all([sales.report(new URLSearchParams({from:a,to:b})),all('icomm_payout_lines',mine({select:'channel,external_order_id,kind,amount,released_at',external_order_id:'not.is.null',released_at:from(a),order:'line_id'}))]);
   return {orders:report.orders,lines,idle:report.basis.idle};
  },
  /** Nomes, códigos alternativos e composição dos kits, para contar produtos por tamanho. */
  async catalog(p){const [a,b]=period(p),[costs,aliases,kits,carts]=await Promise.all([all('icomm_product_costs',mine({select:'product_id,sku,description',order:'sku'})),all('icomm_sku_aliases',mine({select:'channel,external_sku,product_id',order:'channel,external_sku'})),all('icomm_kit_items',mine({select:'kit_id,component_id,quantity',order:'kit_id,component_id'})),all('icomm_orders',mine({select:'external_id,marketplace_order_id',channel:'eq.ML',marketplace_order_id:'not.is.null',ordered_at:[from(a),until(b)],order:'external_id'}))]);return {costs,aliases,kits,carts}},
  /** Junta lucro real, custos, concorrentes e campanhas; a tela calcula onde o dinheiro vaza. */
  async leaks(p){
   const [a,b]=period(p),[report,pricing,rivals,campaigns,aliases]=await Promise.all([sales.report(p),sales.pricing(),sales.competitors().catch(()=>({rows:[]})),rpc('icomm_ads_report',{w:workspace(),date_from:a,date_to:b}).catch(()=>[]),all('icomm_sku_aliases',mine({select:'channel,external_sku,product_id',order:'channel,external_sku'})).catch(()=>[])]);
   const skus=new Map(pricing.costs.map(c=>[c.product_id,c.sku])),alias=new Map(aliases.map(x=>[x.channel+'|'+x.external_sku,skus.get(x.product_id)])),bonus={};
   const orders=report.orders.map(o=>({...o,items:o.items.map(i=>{const s=String(i.sku||'').trim().toLowerCase();return {...i,code:alias.get(o.channel+'|'+s)||alias.get('|'+s)||i.sku}})}));
   if(b===today())for(const [c,left] of Object.entries(report.basis.credit||{})){const sold=report.summary.channels.find(x=>x.channel===c)?.complete_revenue,total=report.basis.spending[c]?.total;if(sold>0&&total>0)bonus[c]={left,rate:total/sold}}
   return {orders,idle:report.basis.idle,pricing,rivals:rivals.rows,campaigns,bonus,today:today()};
  },
  /** Quem mudou custo, taxa, imposto, bônus ou estoque, e quando. */
  async changes(){
   const [rows,people,costs]=await Promise.all([get('icomm_audit_log',mine({select:'id,action,entity,entity_id,before_json,after_json,actor_id,created_at',entity:'in.(custo,taxa,parametros,bonus_anuncio,estoque)',order:'created_at.desc',limit:30})),rpc('icomm_team',{w:workspace()}).catch(()=>[]),all('icomm_product_costs',mine({select:'product_id,description',order:'sku'})).catch(()=>[])]),names=new Map(people.map(p=>[p.user_id,String(p.email).split('@')[0]])),products=new Map(costs.map(c=>[c.product_id,c.description]));
   return {rows:rows.map(r=>({...r,who:r.actor_id?names.get(r.actor_id)||(r.actor_id===load('lt-sessao')?.user_id?'você':'outra pessoa'):'sistema',product:products.get((r.after_json||r.before_json||{}).product_id)||''}))};
  },
  async previous(p){const [a,b]=period(p),size=Math.round((Date.parse(b)-Date.parse(a))/864e5)+1;return summarize(sortOut(await orderProfit(shift(a,-size),shift(a,-1))))},
  async products(p){const [a,b]=period(p),[rows,before,items,real,aliases,known]=await Promise.all([rpc('icomm_product_profit',{w:workspace(),date_from:a,date_to:b}),orderProfit(a,b),itemsOf(a,b),realBase(a,b),all('icomm_sku_aliases',mine({select:'channel,external_sku,product_id',order:'channel,external_sku'})),all('icomm_product_costs',mine({select:'product_id,sku',order:'sku'}))]);
   const skus=new Map(known.map(x=>[x.product_id,String(x.sku).trim().toUpperCase()])),alias=new Map(aliases.map(x=>[x.channel+'|'+x.external_sku,skus.get(x.product_id)]));
   const codeOf=i=>{const s=String(i.sku||'').trim();return alias.get(i.channel+'|'+s.toLowerCase())||alias.get('|'+s.toLowerCase())||s.toUpperCase()||'Sem SKU'};
   return {rows:realProducts(rows,before,realOrders(before,real),items,codeOf)}},
  async audit(p){
   const [a,b]=period(p),order={order:'ordered_at.desc,external_id'},[found,loose]=await Promise.all([all('icomm_financial_audit',mine({select:'*',ordered_at:[from(a),until(b)],...order})),all('icomm_financial_audit',mine({select:'*',has_order:'eq.false',last_release:[from(a),until(b)],order:'last_release.desc,external_id'}))]),raw=[...found,...loose];
   const arrived=new Set(raw.filter(r=>r.received!==null).map(r=>r.channel)),unsure=[...new Set(raw.map(r=>r.channel))].filter(c=>!arrived.has(c));
   for(const c of unsure)if((await get('icomm_payout_lines',mine({select:'line_id',channel:'eq.'+c,limit:1}))).length)arrived.add(c);
   const rows=explainAudit(raw,arrived);
   const compared=rows.filter(r=>r.difference!==null&&r.finding!=='Cancelado'),issues=rows.filter(r=>!SETTLED.includes(r.finding));
   return {summary:{expected:sum(compared,'expected'),received:sum(compared,'received'),difference:sum(compared,'difference'),compared:compared.length,waiting:rows.filter(r=>r.finding==='A receber').length,unseen:rows.filter(r=>r.finding==='Sem extrato').length,issues:issues.length,open:issues.filter(r=>['open','claimed'].includes(r.review_status)).length},rows};
  },
  async ads(p){
   const [a,b]=period(p),w=workspace(),[rows,...byChannel]=await Promise.all([rpc('icomm_ads_report',{w,date_from:a,date_to:b}),...(p.get('horas')==='0'?[]:CHANNELS.map(c=>rpc('icomm_channel_hours',{w,channel_code:c})))]),hours=Object.fromEntries(CHANNELS.map((c,i)=>[c,byChannel[i]])),spend=sum(rows,'spend'),revenue=sum(rows,'revenue');
   return {summary:{spend,revenue,acos:revenue?spend/revenue:null,roas:spend?revenue/spend:null,losing:rows.filter(r=>['Dá prejuízo','Gastou sem vender'].includes(r.situation)).length,includes_organic:rows.some(r=>r.includes_organic)},rows,hours};
  },
  async 'ad-days'(p){const [a,b]=period(p);need(CHANNELS.includes(p.get('channel')),'Canal inválido.');return {days:await get('icomm_ad_daily',mine({select:'day,period_start,spend,clicks,orders,revenue',channel:'eq.'+p.get('channel'),campaign_id:'eq.'+String(p.get('campaign')||'').slice(0,200),day:['gte.'+a,'lte.'+b],order:'day.desc'}))}},
  /** Ofertas do Mercado Livre e o que é preciso para dizer que preço colocar em cada uma. */
  async promotions(){const {campaigns,...d}=await sales.center();return d},
  async center(){const [s,{offers,deals},real,listings,rows,campaigns,entries]=await Promise.all([setup(),tiktokPrices(),realBase(today(),today()).catch(()=>({extra:null})),all('icomm_listings',mine({select:'channel,listing_id,product_id,kind,fee,freight,freight_until',order:'channel,listing_id'})).catch(()=>null),rpc('icomm_promotions_report',{w:workspace()}),all('icomm_campaigns',mine({select:'*',order:'register_until.asc.nullslast'})).catch(()=>[]),all('icomm_promotions',mine({select:'promotion_id,listing_id,entry_price,synced_at',channel:'eq.ML',order:'promotion_id,listing_id'})).catch(()=>[])]),read=entries.map(x=>x.synced_at).filter(Boolean).sort().at(-1)||null,entry=new Map(entries.filter(x=>x.entry_price!==null).map(x=>[x.promotion_id+'|'+x.listing_id,Number(x.entry_price)]));return {read,offers,rows:rows.map(r=>({...r,entry_price:entry.get(r.promotion_id+'|'+r.listing_id)??null})),campaigns,base:{listings,costs:s.costs,fees:s.fees,tiktok:real.extra,deals,...(({tax=null,ads=null,min_margin=null}={})=>({tax,ads,min_margin}))(s.params.find(x=>x.valid_from<=today()))}}},
  setup,
  async pricing(){
   const since=shift(today(),-60),[s,aliases,rows,sold]=await Promise.all([setup(),all('icomm_sku_aliases',mine({select:'channel,external_sku,product_id',order:'channel,external_sku'})).catch(()=>[]),orderProfit(since,today(),{select:'status,goods,fees_confirmed,shipping,ordered_at,external_id',channel:'eq.ML'}),all('icomm_order_items',mine({select:'channel,external_id,position,sku,title,quantity,unit_price,icomm_orders!inner(ordered_at,status)',channel:'in.(ML,SHOPEE,TIKTOK)','icomm_orders.status':'eq.paid','icomm_orders.ordered_at':from(since),order:'external_id,position'}))]),current=s.params.find(x=>x.valid_from<=today())||{};
   const [{extra},{offers,deals}]=await Promise.all([realBase(today(),today()).catch(()=>({extra:null})),tiktokPrices()]);
   const paid=rows.filter(r=>r.status==='paid'&&Number(r.goods)>0),fees=paid.filter(r=>r.fees_confirmed!==null),ships=paid.filter(r=>r.shipping!==null);
   return {offers,deals,costs:s.costs,fees:s.fees,recent:lastPrices(sold.map(i=>{const k=String(i.sku||'').trim().toLowerCase(),id=(aliases.find(x=>x.external_sku===k&&x.channel===i.channel)||aliases.find(x=>x.external_sku===k&&!x.channel))?.product_id;return id?{...i,sku:s.costs.find(c=>c.product_id===id)?.sku||i.sku}:i})),campaigns:await all('icomm_campaigns',mine({select:'*',or:`(register_until.is.null,register_until.gt.${new Date().toISOString()})`,order:'register_until.asc.nullslast'})).catch(()=>[]),ml:{fee:fees.length?sum(fees,'fees_confirmed')/sum(fees,'goods'):null,shipping:ships.length?sum(ships,'shipping')/ships.length:null},tax:current.tax??null,ads:current.ads??null,tiktok:extra,min_margin:current.min_margin??null};
  },
  connections:async()=>({connections:await get('icomm_channel_connections',mine({select:'*',order:'channel'}))}),
  async goal(){
   const t=today(),first=t.slice(0,8)+'01',[orders,rows]=await Promise.all([orderProfit(first,t,{select:'status,revenue,ordered_at,external_id'}),get('icomm_goals',mine({select:'revenue',month:'eq.'+first}))]),valid=orders.filter(o=>o.status==='paid'&&Number(o.revenue)>0);
   return {month:first,today:t,goal:rows[0]?.revenue??null,sold:sum(valid,'revenue'),orders:valid.length};
  },
  /** A conta da loja e o último retrato das maiores concorrentes. */
  async rivals(){
   const [rows,d,orders]=await Promise.all([all('icomm_rivals',mine({select:'channel,seller,seen_on,is_me,position,url,data',channel:'eq.ML',order:'seen_on.desc,position',seen_on:'gte.'+shift(today(),-120)})),sales.promotions(),all('icomm_orders',mine({select:'external_id',channel:'eq.ML',source:'eq.api',status:'eq.paid',order:'external_id'}))]);
   const {base}=d,product=new Map((base.listings||[]).map(l=>[l.listing_id,base.costs.find(c=>c.product_id===l.product_id)])),kind={LC:'casal',LQ:'queen',LS:'solteiro'},prices={};
   for(const r of d.rows){const p=product.get(r.listing_id),t=p&&!/^kit/i.test(p.description)&&kind[p.sku.slice(0,2)];if(t&&r.status==='started')prices[t]=Math.min(prices[t]??Infinity,Number(r.price))}
   return {rows,mine:{sales:orders.length,prices},base};
  },
  async competitors(){
   const [rows,refs,sold]=await Promise.all([all('icomm_competitors',mine({select:'id,product_id,channel,competitor,price,url,note,seen_on,created_at',order:'seen_on.desc,created_at.desc'})),all('icomm_price_references',mine({select:'*',channel:'eq.ML',order:'listing_id'})).catch(()=>[]),all('icomm_order_items',mine({select:'external_id,position,listing_id,sku,title',channel:'eq.ML',order:'external_id.desc,position'})).catch(()=>[])]),last=new Map();
   for(const i of sold)if(i.listing_id&&!last.has(i.listing_id))last.set(i.listing_id,i);
   return {rows,references:refs.map(r=>({...r,sku:last.get(r.listing_id)?.sku||'',title:last.get(r.listing_id)?.title||''}))};
  },
  /** Tudo que a tela precisa para dizer como recuperar cada campanha do Mercado Livre. */
  async recovery(){
   const t=today(),since=shift(t,-60),ml={channel:'eq.ML'},two={channel:'in.(TIKTOK,SHOPEE)'},[campaigns,health,actions,daily,center,rivals,stock,items,others]=await Promise.all([all('icomm_ad_campaigns',mine({...ml,select:'campaign_id,name,status,daily_budget',status:'neq.ended',order:'campaign_id'})),all('icomm_ad_health',mine({...ml,select:'campaign_id,day,won,lost_budget,lost_rank,impressions,roas_target,budget,changed_at,listings',day:'gte.'+since,order:'campaign_id,day'})),all('icomm_ad_actions',mine({...ml,select:'id,campaign_id,step,note,done_on',order:'done_on.desc,id'})),all('icomm_ad_daily',mine({...ml,select:'campaign_id,day,spend,clicks,impressions,orders,revenue',day:'gte.'+since,order:'campaign_id,day'})),sales.promotions(),sales.rivals().catch(()=>null),all('stock',{select:'sku,nome,disponivel',order:'sku'}).catch(()=>[]),all('icomm_order_items',mine({...ml,select:'external_id,position,listing_id,quantity,icomm_orders!inner(ordered_at,status)','icomm_orders.status':'eq.paid','icomm_orders.ordered_at':from(since),order:'external_id,position'})).catch(()=>[]),Promise.all([all('icomm_ad_campaigns',mine({...two,select:'channel,campaign_id,name,status',order:'channel,campaign_id'})),all('icomm_ad_health',mine({...two,select:'channel,campaign_id,day,roas_target,listings',day:'gte.'+since,order:'channel,campaign_id,day'})),all('icomm_ad_daily',mine({...two,select:'channel,campaign_id,day,period_start,spend,orders,revenue',day:'gte.'+since,order:'channel,campaign_id,day'})),all('icomm_ad_actions',mine({...two,select:'id,channel,campaign_id,step,note,done_on',order:'done_on.desc,id'}))]).then(([campaigns,health,daily,actions])=>({campaigns,health,daily,actions})).catch(error=>{if(error.status===401)throw error;return {campaigns:[]}})]);
   return {today:t,others,offers:center.offers,campaigns,health,actions,daily,promos:center.rows,base:center.base,rivals,stock,sold:items.map(i=>({listing_id:i.listing_id,quantity:i.quantity,day:new Date(Date.parse(i.icomm_orders.ordered_at)-3*3600e3).toISOString().slice(0,10)}))};
  },
  sheets:async()=>({sheets:await get('icomm_sheets',mine({select:'id,channel,kind,filename,rows,created_at',order:'created_at.desc',limit:20}))}),
 };
 const saveCost=async b=>{
  const product_id=uuid(b.product_id),cost=number(b.cost,'Custo',.01,1e6),valid_from=day(b.valid_from,'Vale desde');
  const before=await get('icomm_product_unit_costs',mine({select:'cost',product_id:'eq.'+product_id,valid_from:'eq.'+valid_from}));
  await upsert('icomm_product_unit_costs',{product_id,valid_from,cost},'workspace_id,product_id,valid_from');return {saved:true,previous:before[0]?String(before[0].cost):null};
 };
 const competitorRow=b=>{
  const competitor=String(b.competitor??'').trim(),url=String(b.url??'').trim(),note=String(b.note??'').trim();
  need(CHANNELS.includes(b.channel),'Escolha a plataforma.');need(competitor&&competitor.length<=120,'Informe a loja concorrente (até 120 letras).');
  need(!url||(url.length<=500&&/^https:\/\/\S+$/.test(url)),'O link precisa começar com https://.');need(note.length<=300,'Anotação: até 300 letras.');
  return {product_id:uuid(b.product_id),channel:b.channel,competitor,price:number(b.price,'Preço do concorrente',.01,999999.99),url,note,seen_on:day(b.seen_on||today(),'Visto em')};
 };
 const salesWrite={
  async 'ad-action'(b){
   const note=String(b.note??'').trim(),done_on=day(b.done_on,'Quando');need(['estoque','promocao','preco','roas','orcamento','voltar','pausar','outro'].includes(b.step),'Escolha o que você mudou.');need(done_on<=today(),'A data da mudança não pode ser depois de hoje.');need(note.length<=300,'Anotação: até 300 letras.');const channel=b.channel||'ML';need(CHANNELS.includes(channel),'Escolha a plataforma.');need(channel==='ML'?/^[\w-]{1,100}$/.test(String(b.campaign_id||'')):/^[^\n\r]{1,100}$/.test(String(b.campaign_id||'')),'Campanha inválida.');
   await run('POST','icomm_ad_actions',{body:{workspace_id:workspace(),channel,campaign_id:String(b.campaign_id),step:b.step,note,done_on},prefer:'return=minimal'});return {saved:true};
  },
  async 'ad-action-delete'(b){need((await run('DELETE',q('icomm_ad_actions',mine({id:'eq.'+uuid(b.id)})),{prefer:'return=representation'})).length,'Seu acesso permite apenas consultar.',403);return {removed:true}},
  async competitor(b){const row=competitorRow(b);await run('POST','icomm_competitors',{body:{workspace_id:workspace(),...row},prefer:'return=minimal'});return {saved:true}},
  async 'competitor-delete'(b){need((await run('DELETE',q('icomm_competitors',mine({id:'eq.'+uuid(b.id)})),{prefer:'return=representation'})).length,'Seu acesso permite apenas consultar.',403);return {removed:true}},
  cost:saveCost,
  async 'cost-undo'(b){if(b.previous!==null&&b.previous!==undefined)return saveCost({...b,cost:b.previous});await run('DELETE',q('icomm_product_unit_costs',mine({product_id:'eq.'+uuid(b.product_id),valid_from:'eq.'+day(b.valid_from,'Vale desde')})));return {saved:true}},
  async params(b){await upsert('icomm_sales_params',{valid_from:day(b.valid_from,'Vale desde'),tax:number(b.tax,'Imposto',0,1,true),ads:number(b.ads,'Anúncios',0,1,true)??0,min_margin:number(b.min_margin,'Margem mínima',-1,1,true),payout_days:Math.trunc(number(b.payout_days,'Prazo do repasse',1,120)),audit_tolerance:number(b.audit_tolerance,'Tolerância',0,1e6)},'workspace_id,valid_from');return {saved:true}},
  async defaults(b){need(typeof b.tiktok_shipping_program==='boolean','Informe se a loja participa do programa de envio do TikTok Shop.');return {created:await rpc('icomm_sales_defaults',{w:workspace(),tiktok_shipping_program:b.tiktok_shipping_program})}},
  async review(b){
   need(CHANNELS.includes(b.channel)&&['open','claimed','resolved','accepted'].includes(b.status),'Conferência inválida.');const external_id=String(b.external_id||'').trim(),note=String(b.note||'').trim();need(external_id&&external_id.length<=150&&note.length<=2000,'Confira o pedido e a anotação (até 2.000 caracteres).');
   await upsert('icomm_audit_reviews',{channel:b.channel,external_id,status:b.status,note,updated_at:now().toISOString()},'workspace_id,channel,external_id');return {saved:true};
  },
  async goal(b){await upsert('icomm_goals',{month:day(b.month,'Mês').slice(0,8)+'01',revenue:number(b.revenue,'Meta',.01,1e9)},'workspace_id,month');return {saved:true}},
  async sheet(b){
   let bytes;try{bytes=Uint8Array.from(atob(String(b.content||'')),c=>c.charCodeAt(0))}catch{throw new Problem('O arquivo não chegou inteiro. Envie de novo.')}
   const {info,rows}=await readSheet(b.kind,b.channel,bytes,b.mapping,{filename:String(b.filename||''),period:b.period||null});if(b.save!==true)return info;
   need(rows.length,'Nenhuma linha pôde ser lida. Confira as colunas escolhidas.');
   const [name,key]={orders:['icomm_sheet_orders','orders'],payouts:['icomm_sheet_payouts','lines'],ads:['icomm_sheet_ads','rows']}[b.kind];
   return rpc(name,{w:workspace(),channel_code:b.channel,file:String(b.filename||'').slice(0,200),[key]:rows});
  },
  'sheet-undo':async b=>({removed:await rpc('icomm_sheet_undo',{w:workspace(),sheet:uuid(b.id)})}),
 };
 async function service(path,{method='POST',body,busy='O serviço não respondeu. Tente de novo em instantes.'}={}){
  shared.clear();const t=await token();let res;try{res=await fetch(`${url}/functions/v1/${path}`,{method,headers:{apikey:key,Authorization:'Bearer '+t,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)})}catch{throw new Problem(busy)}
  const data=await res.json().catch(()=>({}));shared.clear();need(res.ok,String(data.error||busy).slice(0,300));return data;
 }
 const opens=(target,start,name)=>{need(String(target||'').startsWith(start),`O endereço de conexão não é ${name}.`);return {url:target}};
 const mercado=async action=>{const r=await service('mercadolivre/'+action,{body:{workspace_id:workspace()},busy:'A conexão com o Mercado Livre ainda não foi publicada.'});return action==='connect'?opens(r.url,'https://auth.mercadolivre.com.br/','do Mercado Livre'):r};

 // ---------------------------------------------------------------- pedidos, estoque e avisos da Olist
 const noOlist='Seu usuário não tem acesso aos pedidos da Olist.';
 const olistStatus=async()=>{const rows=await get('status',{select:'olist_connected,last_poll_at,last_error,stock_tracked',id:'eq.1'});need(rows.length,noOlist);return rows[0]};
 const settings=async()=>(await get('settings',{select:SETTINGS_COLUMNS,id:'eq.1'}))[0]||{};
 const TODAY='id,numero,situacao,canal,criado_em,data_limite,marketplace_order_id',ORDER_ML=ORDER+',marketplace_order_id',HANDED=['picked_up','dropped_off','in_hub'];
 /** Situação de um pedido do Mercado Livre pelo que a API dele informa; null quando ainda não há resposta. */
 function mercadoSituation(rows){
  const live=rows.filter(r=>r.status!=='cancelled');if(!live.length)return [2,'Cancelado'];const r=live.find(x=>x.ship_status&&x.ship_status!=='none');
  if(live.every(x=>x.status==='pending'))return [8,'Aguardando pagamento'];if(!r)return null;const sub=r.ship_substatus||'';
  if(r.ship_status==='delivered')return [6,'Entregue'];if(r.ship_status==='not_delivered')return [9,'Não entregue'];if(r.ship_status==='cancelled')return [2,'Envio cancelado'];
  if(r.ship_status==='shipped')return [5,sub==='out_for_delivery'?'Saiu para entrega':sub.startsWith('waiting_for_withdrawal')||sub==='ready_to_pickup'?'Esperando o cliente retirar':'A caminho'];
  if(r.ship_status==='ready_to_ship')return HANDED.includes(sub)?[5,'Entregue ao Mercado Livre']:[7,sub==='ready_to_print'?'Etiqueta para imprimir':sub==='printed'?'Etiqueta impressa':'Pronto para envio'];
  if(['pending','handling'].includes(r.ship_status))return [4,sub==='buffered'?'Etiqueta ainda não liberada':'Preparando envio'];return null;
 }
 /** Troca a situação da Olist pela do Mercado Livre nos pedidos dele. Sem resposta da API, fica a da Olist. */
 async function withMercado(orders,columns){
  const since=new Date(now()-60*864e5).toISOString();
  try{
   const [rows,linked,conn]=await Promise.all([all('icomm_orders',mine({select:'external_id,marketplace_order_id,status,ship_status,ship_substatus',channel:'eq.ML',source:'eq.api',ordered_at:'gte.'+since,order:'external_id'})),all('orders',{select:columns,canal:'ilike.*mercado*livre*',criado_em:'gte.'+since,order:'id'}),get('icomm_channel_connections',mine({select:'status,last_sync_at',channel:'eq.ML'}))]),groups=new Map(),byId=new Map(orders.map(o=>[o.id,o]));
   for(const r of rows)for(const key of new Set([r.marketplace_order_id,r.external_id].filter(Boolean))){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r)}
   for(const o of linked)byId.set(o.id,o);
   const listed=new Set(orders.map(o=>o.id)),result=[];
   for(const o of byId.values()){const found=groups.get(o.marketplace_order_id),s=found&&mercadoSituation(found),next=s?{...o,situacao:s[0],label:s[1],from_ml:true}:o;if(listed.has(o.id)||PENDING.includes(Number(next.situacao)))result.push(next)}
   return {orders:result,mercado:conn[0]||null};
  }catch(error){if(error instanceof TypeError||error.status===401)throw error;return {orders,mercado:null}}
 }
 /** A Olist mostra o que o cliente pagou. No TikTok, a venda da loja inclui o desconto que o TikTok paga. */
 async function withTiktok(orders){
  const mineToo=orders.filter(o=>/tik\s*tok/i.test(o.canal||''));if(!mineToo.length)return orders;
  const since=new Date(Math.min(...mineToo.map(o=>Date.parse(o.criado_em)||now()))-2*864e5).toISOString();
  try{
   const f={channel:'eq.TIKTOK',ordered_at:'gte.'+since,order:'external_id'},[links,sums]=await Promise.all([all('icomm_orders',mine({select:'external_id,marketplace_order_id',...f})),all('icomm_order_profit',mine({select:'external_id,goods',...f}))]),goods=new Map(sums.map(r=>[r.external_id,Number(r.goods)])),byKey=new Map();
   for(const r of links)for(const k of [r.external_id,r.marketplace_order_id])if(k&&goods.get(r.external_id)>0)byKey.set(String(k),goods.get(r.external_id));
   return orders.map(o=>{const v=mineToo.includes(o)?byKey.get(String(o.marketplace_order_id||''))??byKey.get(String(o.numero)):undefined;return v?{...o,valor:v}:o});
  }catch(error){if(error instanceof TypeError||error.status===401)throw error;return orders}
 }
 const ops={
  async orders(){
   const since=new Date(now()-7*864e5).toISOString(),[status,recent,open,events]=await Promise.all([olistStatus(),all('orders',{select:ORDER_ML,criado_em:'gte.'+since,order:'criado_em.desc,id'}),all('orders',{select:ORDER_ML,situacao:`in.(${PENDING})`,order:'id'}),get('events',{select:EVENT,kind:'in.(sale,cancel,system)',order:'created_at.desc',limit:80})]),known=new Set(recent.map(r=>r.id));
   const merged=await withMercado([...recent,...open.filter(r=>!known.has(r.id))],ORDER_ML);return {...merged,orders:await withTiktok(merged.orders),events,status};
  },
  async stock(){
   const [status,rows,events,pace,set,named,ads]=await Promise.all([olistStatus(),all('stock',{select:'product_id,sku,nome,disponivel,minimo,level',order:'disponivel,product_id'}),get('events',{select:EVENT,kind:'in.(low,out,restock)',order:'created_at.desc',limit:40}),rpc('icomm_stock_pace',{w:workspace()}),settings(),all('icomm_products',mine({select:'sku,description',deleted_at:'is.null',order:'id'})).catch(()=>[]),all('icomm_listing_stock',mine({select:'listing_id,title,status,reason,available,since,sku,name,stock,live',channel:'eq.ML',status:'eq.paused',order:'listing_id'})).catch(()=>[])]),known=new Map(named.map(r=>[r.sku.toLowerCase(),r.description])),sold=new Map(pace.map(r=>[r.sku,r.sold]));
   return {stock:rows.map(r=>({...r,name:known.get(String(r.sku||'').trim().toLowerCase())||'',sold:sold.get(String(r.sku||'').trim().toLowerCase())??null})),paused:ads,events,settings:set,status};
  },
  async today(){
   const [status,orders,stock]=await Promise.all([olistStatus(),all('orders',{select:TODAY,situacao:`in.(${PENDING})`,order:'id'}),all('stock',{select:'product_id,level',level:'in.(low,out)',order:'product_id'})]);
   const merged=await withMercado(orders,TODAY);return {orders:merged.orders.filter(o=>PENDING.includes(Number(o.situacao))),low:stock.filter(r=>r.level==='low').length,out:stock.filter(r=>r.level==='out').length,status};
  },
  async alerts(){const [set,status]=await Promise.all([settings(),olistStatus()]);return {settings:set,status}},
 };
 // O ajuste vai para a Olist, que repassa a quantidade aos anúncios. O servidor confere se o saldo ainda é o que a pessoa viu.
 async function adjustStock(b){
  const quantity=Number(b.quantity),expected=Number(b.expected);
  need(Number.isInteger(quantity)&&quantity>=0&&quantity<=99999,'Use um número inteiro entre 0 e 99.999.');need(Number.isFinite(expected),'Atualize a tela antes de ajustar.');
  return service('estoque/ajustar',{body:{workspace_id:workspace(),product_id:Number(b.product_id),quantity,expected},busy:'O ajuste de estoque pela Olist ainda não foi ativado.'});
 }
 async function saveAlerts(b){
  const row={};for(const f of FLAGS){need(typeof b[f]==='boolean','Preferência de aviso inválida.');row[f]=b[f]}
  for(const [name,[label,low,high]] of Object.entries(LIMITS)){const t=String(b[name]??'').trim(),n=Number(t);need(t&&Number.isFinite(n),`${label}: informe um número.`);need(n>=low&&n<=high,`${label}: use um valor entre ${low} e ${high}.`);row[name]=n}
  for(const name of ['quiet_start','quiet_end']){row[name]=String(b[name]||'').trim();need(!row[name]||/^([01]\d|2[0-3]):[0-5]\d$/.test(row[name]),'Silêncio: informe os horários como 22:00.')}
  need(!row.quiet_start===!row.quiet_end,'Silêncio: preencha os dois horários ou deixe os dois vazios.');
  need((await run('PATCH','settings?id=eq.1',{body:row,prefer:'return=representation'})).length,'Seu acesso permite apenas consultar.',403);return {saved:true};
 }
 async function push(method,b){
  if(method==='GET')return {publicKey:(await service('notifica/api/public-config',{method:'GET'})).vapidPublicKey};
  let data={};
  if(b.action==='subscribe'){need(String(b.subscription?.endpoint||'').startsWith('https://'),'Este aparelho não pôde ser registrado.');data={subscription:b.subscription,ua:String(b.ua||'').slice(0,200)}}
  else if(b.action==='unsubscribe')data={endpoint:String(b.endpoint||'').slice(0,1000)};
  else need(['test-push','check-now'].includes(b.action),'Ação de aviso inválida.');
  const r=await service('notifica/api/'+b.action,{body:data});return {sent:r.sent,devices:r.devices,ok:!r.error};
 }
 const suffix='@'+domain,teamRpc=async(name,args)=>{try{return (await send('POST','rpc/'+name,{body:{w:workspace(),...args}})).data}catch(error){if(/pelo menos um dono/.test(error.message))throw new Problem('A loja precisa de pelo menos um dono. Escolha outro antes.');throw translate(error,'Só o dono da loja pode mudar a equipe.')}};
 const team=async()=>{const rows=await teamRpc('icomm_team',{});return {people:rows.map(r=>({user:r.email.endsWith(suffix)?r.email.slice(0,-suffix.length):r.email,role:r.role,me:r.me})),owner:rows.some(r=>r.me&&r.role==='owner')}};
 async function saveTeam(b){
  const user=String(b.user||'').trim().toLowerCase();need(user&&user.length<=200,'Informe o usuário.');need(['add','role','remove'].includes(b.action),'Ação inválida.');need(b.action==='remove'||['owner','editor','viewer'].includes(b.role),'Escolha o que a pessoa pode fazer.');
  if(b.action==='add'){
   need((await team()).owner,'Só o dono da loja pode mudar a equipe.');need(/^[a-z0-9._-]{3,30}$/.test(user),'Usuário: use de 3 a 30 letras minúsculas, números, ponto, hífen ou _.');need(String(b.password||'').length>=8,'A senha precisa ter pelo menos 8 caracteres.');
   await service('notifica/api/users',{body:{username:user,password:String(b.password)}});
  }
  await teamRpc('icomm_team_set',{member_email:user.includes('@')?user:user+suffix,new_role:b.action==='remove'?null:b.role});return {saved:true};
 }

 // ---------------------------------------------------------------- cadastros
 const hex=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('');
 // Mesmo pedido repetido gera os mesmos códigos: o banco reconhece e não grava duas vezes.
 const derived=async(id,name)=>{const h=await hex(id+'|'+name);return `${h.slice(0,8)}-${h.slice(8,12)}-5${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`};
 const revision=async()=>(await get('icomm_workspaces',{select:'revision',id:'eq.'+workspace()}))[0].revision;
 const columns=(entity)=>['id',...FIELDS[entity].map(f=>TEXT[entity].includes(f)?f+'::text':f),'version','created_at'].join(',');
 const list=entity=>all('icomm_'+entity,mine({select:columns(entity),deleted_at:'is.null',order:'created_at,id'}));
 async function mutate(key,operations){return rpc('icomm_mutate',{w:workspace(),request_id:key,request_hash:await hex(JSON.stringify(operations)),expected_revision:await revision(),operations})}
 const some=(table,column,ids,filters)=>{const groups=[];for(let i=0;i<ids.length;i+=100)groups.push(all(table,mine({...filters,[column]:`in.(${ids.slice(i,i+100)})`})));return Promise.all(groups).then(x=>x.flat())};
 const productColumns='id,sku,description,height::text,width::text,length::text,weight::text,source_row,version,created_at';
 async function enrich(records){
  const ids=records.map(r=>r.id);if(!ids.length)return [];
  const kits=await some('icomm_kit_items','kit_id',ids,{select:'kit_id,component_id,quantity::text',order:'kit_id,component_id'}),childIds=[...new Set(kits.map(k=>k.component_id).filter(id=>!ids.includes(id)))];
  const children=childIds.length?await some('icomm_products','id',childIds,{select:productColumns,deleted_at:'is.null',order:'id'}):[],allIds=[...ids,...children.map(c=>c.id)];
  const [details,components,links]=await Promise.all([some('icomm_product_details','product_id',allIds,{select:DETAILS,order:'product_id'}),some('icomm_components','product_id',allIds,{select:'id,product_id,material_id,quantity::text,position',order:'product_id,position'}),some('icomm_marketplace_links','product_id',ids,{select:'*',order:'id'})]);
  // Custo informado em Vendas e lucro (o mais recente até hoje) e estoque real da Olist pelo SKU.
  const skus=[...new Set([...records,...children].map(p=>p.sku).filter(Boolean))];
  const [unitRows,olistRows]=await Promise.all([some('icomm_product_unit_costs','product_id',allIds,{select:'product_id,valid_from,cost::text',valid_from:'lte.'+new Date().toISOString().slice(0,10),order:'product_id,valid_from.desc'}).catch(()=>[]),skus.length?all('stock',{select:'sku,disponivel::text',sku:`in.(${skus.map(x=>'"'+String(x).replace(/"/g,'')+'"').join(',')})`}).catch(()=>[]):[]]);
  const unitCost=new Map();for(const r of unitRows)if(!unitCost.has(r.product_id))unitCost.set(r.product_id,Number(r.cost));
  const olistStock=new Map();for(const r of olistRows)olistStock.set(r.sku,Math.max(olistStock.get(r.sku)??-Infinity,Number(r.disponivel)||0));
  const materialIds=[...new Set(components.map(c=>c.material_id))],materials=new Map((materialIds.length?await some('icomm_materials','id',materialIds,{select:'id,sku,description,cost::text',order:'id'}):[]).map(m=>[m.id,m]));
  const by=new Map([...records,...children].map(p=>{const d=details.find(x=>x.product_id===p.id);const {olist_payload,...rest}=d||{};return [p.id,{...p,details:d?{...rest,olist:olist_payload||{}}:{},components:components.filter(c=>c.product_id===p.id),kit_items:kits.filter(k=>k.kit_id===p.id).map(k=>({product_id:k.component_id,quantity:k.quantity})),marketplace_links:links.filter(l=>l.product_id===p.id)}]}));
  const priced=lines=>lines.map(l=>{const m=materials.get(l.material_id)||{};return {...l,sku:m.sku,description:m.description,unit_cost:m.cost,total:String(Number(m.cost||0)*Number(l.quantity))}});
  return ids.map(id=>{
   const p=by.get(id),kit=p.details.kind==='kit',parts=kit?p.kit_items.flatMap(k=>(by.get(k.product_id)?.components||[]).map(c=>({...c,quantity:String(Number(c.quantity)*Number(k.quantity))}))):p.components,lines=priced(parts);
   const cube=Number(p.height||0)*Number(p.width||0)*Number(p.length||0)/6000,stock=x=>{const q=by.get(x);return olistStock.has(q?.sku)?olistStock.get(q.sku):Number(q?.details?.stock_quantity||0)};
   const composed=Number(sum(lines,'total').toFixed(6)),informed=kit?(p.kit_items.every(k=>unitCost.has(k.product_id))?p.kit_items.reduce((t,k)=>t+unitCost.get(k.product_id)*Number(k.quantity),0):null):unitCost.get(id)??null,cost=unitCost.has(id)?unitCost.get(id):composed||informed||0;
   return {...p,components:kit?p.components:lines,cost:String(Number(Number(cost).toFixed(6))),cost_source:unitCost.has(id)?'informed':composed?'materials':informed?'informed':'none',cubic_weight:String(cube),shipping_weight:String(Math.max(Number(p.weight||0)/1000,cube)),available_stock:String(kit?Math.min(...p.kit_items.map(k=>Math.floor(stock(k.product_id)/Number(k.quantity)))):stock(id))};
  });
 }
 const products=async()=>enrich(await all('icomm_products',mine({select:productColumns,deleted_at:'is.null',order:'created_at,id'})));
 async function catalogPage(p){
  const entity=p.get('entity');need(['materials','products'].includes(entity),'Cadastro indisponível');const offset=Math.max(0,Number(p.get('offset'))||0),term=String(p.get('search')||'').trim().slice(0,100),safe=term.replaceAll('\\','\\\\').replaceAll('"','\\"').replaceAll('%','\\%').replaceAll('_','\\_');
  const fields=entity==='materials'?['sku','description','category']:['sku','description'];let page;
  try{page=await send('GET',q('icomm_'+entity,mine({select:entity==='materials'?columns(entity):productColumns,deleted_at:'is.null',...(term?{or:`(${fields.map(f=>`${f}.ilike."%${safe}%"`)})`}:{}),order:'created_at,id',limit:50,offset})),{prefer:'count=exact'})}catch(error){throw translate(error)}
  return {records:entity==='materials'?page.data:await enrich(page.data),total:page.total,offset,limit:50};
 }
 async function state(){
  const w=workspace(),[set,expenses,money,summary]=await Promise.all([all('icomm_settings',mine({select:'id,channel,payload,version',order:'channel'})),list('expenses'),list('financial_context'),rpc('icomm_summary',{w})]),context=money[0]||{revenue:'0'},categories={};
  for(const x of expenses)categories[x.category]=(categories[x.category]||0)+Number(x.amount);
  const total=sum(expenses,'amount'),revenue=Number(context.revenue);
  return {materials:[],products:[],settings:set,choices:{},expenses,finance:{...context,total,required_margin:revenue?total/revenue:null,message:revenue?null:'Preencha o faturamento',categories},scenarios:[],imports:[],summary,storage:{provider:'supabase',workspace_id:w,user_id:load('lt-sessao')?.user_id}};
 }
 const clean=(v,label,limit=500)=>{const t=String(v||'').trim();need(t,label+': campo obrigatório');need(t.length<=limit,`${label}: limite de ${limit} caracteres`);return t};
 async function saveSimple(entity,b,key){
  const data=entity==='materials'?{sku:String(b.sku||'').trim(),category:String(b.category||'').trim(),description:clean(b.description,'Descrição'),cost:decimal(b.cost,'Custo unitário')}:{category:clean(b.category,'Categoria'),description:clean(b.description,'Descrição'),amount:decimal(b.amount,'Valor da despesa'),source_cell:b.source_cell??null};
  if(entity==='materials'&&!b.id&&!data.sku){
   const used=new Set((await list('materials')).map(m=>m.sku.toUpperCase())),token=v=>(String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase().match(/[A-Z0-9]+/g)||[]).slice(0,3).map(x=>x.slice(0,3)).join('').slice(0,9),base=[token(data.category),token(data.description)||'MAT'].filter(Boolean).join('-');
   for(let n=1;;n++){data.sku=n===1?base:`${base}-${String(n).padStart(2,'0')}`;if(!used.has(data.sku))break}
  }
  const id=b.id?uuid(b.id):await derived(key,entity);await mutate(key,[{entity,action:b.id?'update':'create',id,version:b.id?b.version:null,data}]);return {...data,id};
 }
 async function remove(entity,id,version,key){
  need(entity!=='products','Produto com SKU emitido não pode ser excluído. Inative o SKU para preservar o histórico.',409);need(['materials','expenses'].includes(entity),'Exclusão não permitida');
  const before=(await get('icomm_'+entity,mine({select:columns(entity),id:'eq.'+uuid(id),deleted_at:'is.null'})))[0];need(before,'Registro não encontrado');
  await mutate(key,[{entity,action:'delete',id,version,data:Object.fromEntries(FIELDS[entity].map(f=>[f,before[f]]))}]);return {deleted:true};
 }
 const code=(v,label)=>{const t=String(v||'').trim().toUpperCase();need(/^[A-Z]{2}$/.test(t),`${label}: informe exatamente duas letras de A a Z.`);return t};
 function normalProduct(b){
  const d={...b,description:clean(b.description,'Descrição'),sku:String(b.sku||'').trim()};
  for(const [k,label] of [['height','Altura'],['width','Largura'],['length','Comprimento'],['weight','Peso']])d[k]=decimal(b[k]??'0',label);
  const details={...(b.details||{})};for(const k of ['brand','category','model','color','size','gtin','supplier','supplier_code']){details[k]=String(details[k]||'').trim();need(details[k].length<=(k==='gtin'?30:150),k+': limite excedido')}
  for(const k of ['family_code','appearance_code','dominant_color_code'])details[k]=String(details[k]||'').trim().toUpperCase();
  details.reserve_ean=Boolean(details.reserve_ean)&&!b.id;details.kind||='item';need(['item','kit'].includes(details.kind),'Tipo de produto inválido');
  details.olist=Object.fromEntries(Object.entries(details.olist||{}).map(([k,v])=>[k,String(v||'').trim()]));need(JSON.stringify(details.olist).length<=50000,'Dados do Olist excedem o limite do cadastro');
  details.stock_quantity=decimal(details.stock_quantity??'0','Estoque');need(details.kind!=='kit'||Number(details.stock_quantity)===0,'Kit não possui estoque próprio');need(!details.gtin||/^(\d{8}|\d{12,14})$/.test(details.gtin),'GTIN/EAN deve ter 8, 12, 13 ou 14 dígitos');
  if(!b.id){code(details.family_code,'Família');code(details.appearance_code,'Cor/estampa')}
  d.details=details;d.components=(b.components||[]).map(c=>{need(c.material_id,'Selecione um material existente');return {...(c.id?{id:c.id}:{}),material_id:c.material_id,quantity:decimal(c.quantity,'Quantidade')}});
  d.kit_items=(b.kit_items||[]).map(k=>({product_id:uuid(k.product_id),quantity:decimal(k.quantity,'Quantidade do kit',.000001)}));need((details.kind==='kit')===Boolean(d.kit_items.length),'Selecione componentes para o kit');need(new Set(d.kit_items.map(k=>k.product_id)).size===d.kit_items.length,'Componente repetido no kit');
  d.links=(b.marketplace_links||[]).map(l=>{const x={...l};for(const k of ['channel','listing_id','variation_id'])x[k]=String(l[k]||'').trim();need(x.channel&&x.listing_id,'Canal e anúncio são obrigatórios');return x});return d;
 }
 const shape=async(d,key,name,id,version)=>({product:{...Object.fromEntries(PRODUCT.map(f=>[f,d[f]??null])),id,version},details:d.details,materials:await Promise.all(d.components.map(async(c,i)=>({...c,id:c.id||await derived(key,`${name}-material-${i}`),position:i}))),kit_items:d.kit_items,links:d.links});
 async function saveProduct(b,key){
  const d=normalProduct(b),id=b.id?uuid(b.id):await derived(key,'product');need(b.id||!d.sku,'Novos produtos recebem SKU automático.');
  const p=await shape(d,key,'product',id,b.id?b.version:null);if(!b.id)p.product.sku=null;
  const r=await rpc('icomm_sku_save_product_v2',{w:workspace(),request_id:key,request_hash:await hex(JSON.stringify(p)),expected_revision:await revision(),...p});
  return (await enrich(await get('icomm_products',mine({select:productColumns,id:'eq.'+r.id}))))[0];
 }
 async function bulk(b,key){
  need(Array.isArray(b.items)&&b.items.length>=1&&b.items.length<=100,'Informe de 1 a 100 produtos por lote');need(!b.items.some(i=>i.id||i.sku),'O lote aceita apenas novos produtos sem SKU.');const items=b.items.map(normalProduct);
  if(b.preview===true)return {count:items.length,items:items.map(x=>({description:x.description,details:x.details})),message:'A numeração definitiva será atribuída somente ao confirmar.'};
  const payload=await Promise.all(items.map(async(d,i)=>{const p=await shape(d,key,'bulk-'+i,await derived(key,'bulk-'+i),null);p.product.sku=null;return p}));
  return rpc('icomm_sku_bulk_v2',{w:workspace(),request_id:key,request_hash:await hex(JSON.stringify(payload)),expected_revision:await revision(),items:payload});
 }
 const skuPage=(p,offset=Number(p.get('offset'))||0)=>rpc('icomm_sku_page_v2',{w:workspace(),search_text:String(p.get('search')||'').slice(0,100),state:p.get('status')||'all',page_offset:offset,family:p.get('family')||'',appearance:p.get('appearance')||'',date_from:p.get('date_from')||null,date_to:p.get('date_to')||null,direction:p.get('direction')||'desc',page_limit:Number(p.get('limit'))||50});
 const history=id=>all('icomm_audit_log',mine({select:'id,action,entity,entity_id,before_json::text,after_json::text,actor_id,created_at,origin',entity_id:'eq.'+uuid(id),order:'created_at.desc'}));
 async function dictionary(kind,b){const item_code=code(b.code,'Código');need(b.active===undefined||typeof b.active==='boolean','Status inválido.');return rpc('icomm_sku_dictionary_save',{w:workspace(),kind,item_code,item_name:String(b.name||'').trim(),item_type:b.type||'color',item_active:b.active??true,expected_version:b.version??null})}
 const skuRows=async p=>{const rows=[];for(;;){const page=await skuPage(p,rows.length);need(page.matches<=50000,'A exportação possui mais de 50.000 SKUs. Aplique filtros e exporte em partes.');rows.push(...page.rows);if(rows.length>=page.matches||!page.rows.length)return rows}};
 // EAN
 const prefix=v=>{need(/^\d{8}$/.test(String(v||'')),'Informe um prefixo GS1 de 8 dígitos.');return String(v)},ean=base=>base+((10-[...base].reduce((s,d,i)=>s+Number(d)*(i%2?3:1),0)%10)%10);
 const eanList=p=>{const term=String(p.get('search')||'').trim(),st=p.get('status')||'all',start_at=Number(p.get('offset')||0);need(['all','free','used'].includes(st)&&term.length<=100,'Filtro de EAN inválido.');need(Number.isInteger(start_at)&&start_at>=0&&start_at<=1e6,'Página inválida.');return {term,state:st,start_at}};
 async function eanWrite(path,b){
  const w=workspace();need(['owner','editor'].includes(await rpc('icomm_role',{w})),'Seu acesso permite apenas consultar os códigos EAN.',403);
  if(path==='ean'){const pre=prefix(b.prefix),{start,quantity}=b;need(Number.isInteger(start)&&start>=1&&start<=9999,'Informe um item inicial entre 1 e 9.999.');need(Number.isInteger(quantity)&&quantity>=1&&quantity<=200&&start+quantity<=10000,'Informe uma quantidade entre 1 e 200, sem passar do item 9.999.');return run('POST','icomm_ean_codes',{body:Array.from({length:quantity},(_,i)=>({workspace_id:w,code:ean(pre+String(start+i).padStart(4,'0'))})),prefer:'return=representation'})}
  if(path==='ean/edit'){
   const c=String(b.code||''),sku=String(b.sku??'').trim();need(/^\d{13}$/.test(c)&&ean(c.slice(0,12))===c,'EAN-13 inválido.');need(Number.isInteger(b.version)&&typeof b.used==='boolean'&&sku.length<=100,'Confira o SKU e a situação do código.');
   const rows=await run('PATCH',q('icomm_ean_codes',mine({code:'eq.'+c,version:'eq.'+b.version,...(b.used?{}:{used:'eq.false'})})),{body:{sku,used:b.used},prefer:'return=representation'});need(rows.length,'O código mudou desde a consulta. Atualize a lista e tente novamente.',409);return rows[0];
  }
  if(path==='ean/series'){await rpc('icomm_prepare_ean_series',{w,prefix:prefix(b.prefix)});return {ready:true}}
  const rows=await rpc('icomm_claim_ean',{w,prefix:prefix(b.prefix)});need(rows.length,'Nenhum código livre para este prefixo.',409);return rows[0];
 }

 // ---------------------------------------------------------------- arquivos para baixar
 const csv=(heads,rows)=>{const cell=v=>{let t=String(v??'');if(/^[=+\-@\t\r]/.test(t)&&!/^-?\d+([.,]\d+)?$/.test(t))t="'"+t;return /[;"\n\r]/.test(t)?`"${t.replaceAll('"','""')}"`:t};return '\ufeff'+[heads,...rows].map(r=>r.map(cell).join(';')).join('\r\n')};
 const skuColumns=['sku','number','description','family_code','family_name','appearance_code','appearance_name','appearance_type','brand','category','model','color','size','gtin','kind','status','issued_at','issued_by'];
 const backupTables=['workspaces','memberships','materials','products','components','product_details','kit_items','marketplace_links','expenses','settings','financial_context','sku_registry','sku_families','sku_appearances','sku_aliases','ean_codes','product_unit_costs','channel_fees','sales_params','orders','order_items','payout_lines','audit_reviews','ad_campaigns','ad_daily','promotions','listings','rivals','ad_health','ad_actions','goals','sheets','competitors','campaigns','audit_log'];
 async function file(path,p){
  if(path==='skus/export')return {name:'lt-gestao-skus.csv',text:csv(skuColumns,(await skuRows(p)).map(r=>skuColumns.map(c=>r[c]))),type:'text/csv'};
  const entity=p.get('entity');
  if(p.get('kind')==='csv'&&['materials','expenses'].includes(entity)){const heads=FIELDS[entity].filter(f=>f!=='source_cell');return {name:`lt-gestao-${entity==='materials'?'materiais':'despesas'}.csv`,text:csv(heads,(await list(entity)).map(r=>heads.map(h=>r[h]))),type:'text/csv'}}
  const tables={};for(const t of backupTables){const w=workspace();tables[t]=await all('icomm_'+t,{select:'*',[t==='workspaces'?'id':'workspace_id']:'eq.'+w},500000).catch(error=>{if(error instanceof TypeError)throw error;return {erro:error.message}})}
  const broken=Object.entries(tables).filter(([,v])=>!Array.isArray(v)).map(([k])=>k);need(!broken.length,'A cópia não ficou completa. Tente de novo em instantes.');
  return {name:`lt-gestao-copia-${today()}.json`,text:JSON.stringify({formato:'lt-gestao-v1',criado_em:now().toISOString(),tabelas:tables}),type:'application/json'};
 }

 // ---------------------------------------------------------------- rotas
 async function handle(path,method,body,key){
  const [route,text]=path.split('?'),p=new URLSearchParams(text||''),write=method==='POST',b=body||{};
  if(route==='config')return {background_jobs:false,storage_origin:''};
  if(route==='auth/login'){
   const user=String(b.email||'').trim().toLowerCase();need(user&&b.password,'Informe usuário e senha.');const r=await auth('token?grant_type=password',{email:user.includes('@')?user:user+suffix,password:String(b.password)});
   need(r.status!==429,'Muitas tentativas. Aguarde alguns minutos.');if(r.status>=500)throw new TypeError('rede');need(r.ok,'Usuário ou senha incorretos.');keep(r.data);return {authenticated:true};
  }
  if(route==='auth/logout'){const s=load('lt-sessao');if(s)await auth('logout?scope=local',{},s.access_token).catch(()=>{});save('lt-sessao',null);save('lt-loja',null);return {signed_out:true}}
  if(route==='auth/session'||route==='auth/workspace'){
   await token();if(write&&b.create===true){const id=await rpc('icomm_bootstrap',{workspace_name:clean(b.name,'Nome',150)});save('lt-loja',id);return {workspace_id:id}}
   const workspaces=await get('icomm_workspaces',{select:'id,name,revision',order:'created_at'});
   if(write){need(workspaces.some(w=>w.id===b.id),'Operação não autorizada.',403);save('lt-loja',b.id);return {workspace_id:b.id}}
   let chosen=load('lt-loja');if(!workspaces.some(w=>w.id===chosen)){chosen=workspaces.length===1?workspaces[0].id:null;save('lt-loja',chosen)}
   const s=load('lt-sessao');return {mode:'supabase',authenticated:true,email:s.email.endsWith(suffix)?s.email.slice(0,-suffix.length):s.email,user_id:s.user_id,workspace_id:chosen,workspaces};
  }
  const [area,name,...rest]=route.split('/');
  if(area==='sales'&&!rest.length){if(write&&['connect','sync','situacoes'].includes(name))return mercado(name);const f=(write?salesWrite:sales)[name];if(f)return f(write?b:p)}
  if(area==='ops'){
   if(name==='push')return push(method,b);if(name==='team')return write?saveTeam(b):team();
   if(name==='olist'&&write)return opens((await service('notifica/api/olist/connect',{body:{}})).url,'https://accounts.tiny.com.br/','da Olist');
   if(write&&name==='stock-adjust')return adjustStock(b);
   if(write&&name==='alerts')return saveAlerts(b);if(!write&&ops[name])return ops[name]();
  }
  if(route==='state')return state();if(route==='catalog/page')return catalogPage(p);
  if(route==='catalog/context'){const [m,pr]=await Promise.all([list('materials'),products()]);return {materials:m,products:pr}}
  if(method==='DELETE')return remove(area,name,b.version,key);
  if(write&&route==='products')return saveProduct(b,key);if(write&&['materials','expenses'].includes(route))return saveSimple(route,b,key);
  if(write&&route==='finance'){const c=(await list('financial_context'))[0];need(c,'Contexto financeiro não encontrado');await mutate(key,[{entity:'financial_context',action:'update',id:c.id,version:b.version,data:{revenue:decimal(b.revenue,'Faturamento')}}]);return (await state()).finance}
  if(area==='skus'){
   if(name==='dictionaries')return rpc('icomm_sku_dictionaries',{w:workspace()});if(name==='page')return skuPage(p);if(name==='history')return history(p.get('product_id'));
   if(name==='detail'){const id=uuid(p.get('product_id')),[row,log]=await Promise.all([get('icomm_products',mine({select:productColumns,id:'eq.'+id})),history(id)]);need(row.length,'Produto não encontrado nesta operação.');return {product:(await enrich(row))[0],history:log}}
   if(name==='diagnosis'){const [pr,rows]=await Promise.all([all('icomm_products',mine({select:'id,sku,description',deleted_at:'is.null',order:'id'})),skuRows(new URLSearchParams())]),linked=new Set(rows.map(r=>r.product_id));return {products:pr.length,without_sku:pr.filter(x=>!linked.has(x.id)).map(({id,description})=>({id,description})),legacy:pr.filter(x=>/^P\d{7}$/.test(x.sku)).map(x=>({sku:x.sku,product_id:x.id})),duplicate_skus:[],message:'Diagnóstico somente leitura. Nenhum código existente foi alterado.'}}
   if(write&&name==='status'){const args={product_id:uuid(b.product_id),status:b.status};return rpc('icomm_sku_status',{w:workspace(),request_id:key,request_hash:await hex(JSON.stringify(args)),...args})}
   if(write&&name==='bulk')return bulk(b,key);if(write&&(name==='families'||name==='appearances'))return dictionary(name==='families'?'family':'appearance',b);
  }
  if(area==='ean'){
   if(write)return eanWrite(route,b);const f=eanList(p);
   if(name==='series')return rpc('icomm_read_ean_series',{w:workspace(),prefix:prefix(p.get('prefix')),...f});
   if(!name){const rows=await rpc('icomm_list_ean?order=code',{w:workspace(),...f});return {rows:rows.slice(0,50),more:rows.length>50}}
  }
  throw new Problem('Esta função não está disponível nesta versão.',404);
 }
 // Mesmo formato de resposta do servidor, para o resto do aplicativo não notar a diferença.
 async function respond(path,method='GET',body,key=crypto.randomUUID()){
  try{const data=await handle(path,method,body,key);return {ok:true,status:200,json:async()=>data}}
  catch(error){if(error instanceof TypeError)throw error;const known=translate(error);if(!(known instanceof Problem))throw error;return {ok:false,status:known.status,json:async()=>({error:known.message})}}
 }
 return {respond,file};
}

const config=globalThis.window?.LT_NUVEM;
export const cloud=config?.url?createCloud(config):null;
