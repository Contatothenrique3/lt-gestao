// Lê as planilhas de pedidos e repasses no próprio aparelho. Mesmas regras de app/sheets.py:
// só as colunas escolhidas são usadas; nome, endereço e telefone do comprador são ignorados.
const MAX_FILE=6*1024*1024,MAX_EXPANDED=80*1024*1024,MAX_ROWS=20000;
class SheetError extends Error{constructor(message){super(message);this.code='P0001'}}
const fail=message=>{throw new SheetError(message)};
export const FIELDS={
 orders:{
  external_id:['Número do pedido',true,['order id','id do pedido','nº do pedido','numero do pedido','n do pedido','order sn','n de venda','numero da venda','pedido']],
  ordered_at:['Data do pedido',true,['created time','data de criacao do pedido','hora de criacao do pedido','order creation date','data da venda','data do pedido','criado em','paid time','data']],
  quantity:['Quantidade',true,['quantity','quantidade','unidades','qtd']],
  unit_price:['Preço de cada peça',false,['preco acordado','deal price','preco unitario de venda do anuncio (brl)','preco unitario','valor unitario']],
  total:['Valor total do item',false,['sku subtotal before discount','subtotal do sku antes do desconto','subtotal do produto','product subtotal','receita por produtos (brl)','valor total']],
  discount:['Desconto dado por você',false,['sku seller discount','desconto do vendedor do sku','desconto do vendedor no sku']],
  platform_discount:['Desconto pago pela plataforma',false,['sku platform discount','desconto da plataforma do sku','desconto da plataforma no sku']],
  sku:['SKU',false,['seller sku','sku do vendedor','numero de referencia sku','sku reference no.','nº de referencia do sku principal','sku']],
  title:['Nome do produto',false,['product name','nome do produto','titulo do anuncio','produto','descricao']],
  variation:['Variação',false,['variation','nome da variacao','variation name','variacao']],
  status:['Situação',false,['order status','status do pedido','estado','situacao','status']],
  refunded:['Valor devolvido no pedido',false,['order refund amount','valor do reembolso do pedido','valor reembolsado']],
  cancel_by:['Quem cancelou',false,['cancel by','cancelado por']],
  cancel_reason:['Motivo do cancelamento',false,['cancel reason','motivo do cancelamento','cancelar motivo','razao do cancelamento']],
  cancelled_at:['Data do cancelamento',false,['cancelled time','canceled time','data do cancelamento','hora do cancelamento']],
  paid_at:['Data do pagamento',false,['paid time','hora do pagamento do pedido','data do pagamento','horario de pagamento']],
 },
 payouts:{
  released_at:['Data do repasse',true,['order settled time(utc)','order settled time','data de conclusao do pagamento','payout completed date','data de liquidacao do pedido','data do repasse','data do demonstrativo','data de liberacao do dinheiro (date)','statement date','data']],
  amount:['Valor recebido',true,['total settlement amount','settlement amount','valor total a ser liquidado','quantia total lancada (r$)','quantia total lancada','total released amount (r$)','valor total do repasse','valor liquido','valor recebido','valor','amount']],
  external_id:['Número do pedido',false,['order/adjustment id','order id','id do pedido','id do pedido/ajuste','nº do pedido','numero do pedido','pedido']],
  kind:['Tipo de lançamento',false,['type','tipo','transaction type','tipo de transacao']],
  description:['Descrição',false,['description','descricao','motivo']],
 },
 ads:{
  campaign:['Campanha ou anúncio',true,['nome do anuncio','ad name','campaign name','nome da campanha','campanha','anuncio','nome']],
  campaign_id:['Código da campanha',false,['campaign id','id da campanha','id do anuncio','ad id','codigo da campanha','id do produto','product id','item id']],
  day:['Dia',false,['date','data','dia','day']],
  spend:['Valor gasto',true,['despesas','despesa','gasto','valor gasto','cost','spend','investimento','custo total','total cost','custo']],
  revenue:['Vendas pelo anúncio (R$)',false,['gmv','receita','gross revenue','receita bruta','vendas (r$)','valor das vendas','faturamento','revenue']],
  orders:['Pedidos pelo anúncio',false,['conversoes','pedidos','orders','sku orders','orders (sku)','vendas por publicidade','conversions','itens vendidos']],
  impressions:['Impressões',false,['impressoes','impressions','exibicoes']],
  clicks:['Cliques',false,['cliques','clicks']],
  status:['Situação',false,['status','estado','situacao']],
 }};
const plain=v=>String(v??'').normalize('NFD').replace(/[^\x00-\x7f]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
const blank=v=>v===null||v===undefined||v==='';

// ---------------------------------------------------------------- arquivo .xlsx
async function unzip(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let end=bytes.length-22;while(end>=0&&view.getUint32(end,true)!==0x06054b50)end--;
 if(end<0)throw new Error('zip');
 const files=new Map();let at=view.getUint32(end+16,true),count=view.getUint16(end+10,true),expanded=0;
 for(;count--;){
  if(view.getUint32(at,true)!==0x02014b50)throw new Error('zip');
  const method=view.getUint16(at+10,true),size=view.getUint32(at+20,true),full=view.getUint32(at+24,true),n=view.getUint16(at+28,true),extra=view.getUint16(at+30,true),note=view.getUint16(at+32,true),head=view.getUint32(at+42,true);
  if((expanded+=full)>MAX_EXPANDED)fail('A planilha é grande demais. Baixe um período menor.');
  files.set(new TextDecoder().decode(bytes.subarray(at+46,at+46+n)),async()=>{
   const start=head+30+view.getUint16(head+26,true)+view.getUint16(head+28,true),data=bytes.subarray(start,start+size);
   if(method===0)return new TextDecoder().decode(data);if(method!==8)throw new Error('zip');
   // O tamanho declarado pode mentir: o limite vale para o que sai de verdade.
   const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),decoder=new TextDecoder();let text='',total=0;
   for(;;){const {done,value}=await reader.read();if(done)return text+decoder.decode();if((total+=value.length)>MAX_EXPANDED){reader.cancel();fail('A planilha é grande demais. Baixe um período menor.')}text+=decoder.decode(value,{stream:true})}
  });
  at+=46+n+extra+note;
 }
 return name=>files.has(name)?files.get(name)():Promise.resolve('');
}
const names={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
const decode=t=>t.replace(/&(#x?[0-9a-f]+|\w+);/gi,(m,c)=>c[0]==='#'?String.fromCodePoint(c[1].toLowerCase()==='x'?parseInt(c.slice(2),16):Number(c.slice(1))):names[c]??m);
const attr=(tag,name)=>{const m=tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`));return m?decode(m[1]):''};
const strings=xml=>[...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g,'').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m=>decode(m[1])).join('');
async function workbook(bytes){
 const open=await unzip(bytes),[book,links,shared,styles]=await Promise.all(['xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/sharedStrings.xml','xl/styles.xml'].map(open));if(!book)throw new Error('xlsx');
 const texts=[...shared.matchAll(/<(?:\w+:)?si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)].map(m=>strings(m[1]||''));
 const custom=new Map([...styles.matchAll(/<(?:\w+:)?numFmt\s([^>]*)>/g)].map(m=>[attr(m[1],'numFmtId'),attr(m[1],'formatCode')]));
 const isDate=id=>{const n=Number(id);if((n>=14&&n<=22)||(n>=45&&n<=47))return true;const f=custom.get(id);return Boolean(f)&&/[dmyhs]/i.test(f.replace(/"[^"]*"|\[[^\]]*\]|\\./g,''))&&!/^general$/i.test(f)};
 const dates=[...(styles.match(/<(?:\w+:)?cellXfs[\s\S]*?<\/(?:\w+:)?cellXfs>/)?.[0]||'').matchAll(/<(?:\w+:)?xf\s([^>]*)>/g)].map(m=>isDate(attr(m[1],'numFmtId')));
 const targets=new Map([...links.matchAll(/<(?:\w+:)?Relationship\s([^>]*)>/g)].map(m=>[attr(m[1],'Id'),attr(m[1],'Target')])),result=[];
 for(const m of book.matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)){
  const target=targets.get(attr(m[1],'r:id'))||'';if(!target)continue;
  const xml=await open(target.startsWith('/')?target.slice(1):'xl/'+target),rows=[];
  for(const r of xml.matchAll(/<(?:\w+:)?row(?:\s([^>]*?))?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)){
   const index=Number(attr(r[1]||'','r'))||rows.length+1;if(index>MAX_ROWS*5)break;while(rows.length<index-1&&rows.length<=MAX_ROWS+20)rows.push([]);
   if(rows.length>MAX_ROWS+20)fail('A planilha passa de 20.000 linhas. Baixe um período menor e envie em partes.');
   const row=[];
   for(const c of (r[2]||'').matchAll(/<(?:\w+:)?c(?:\s([^>]*?))?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)){
    const tag=c[1]||'',ref=attr(tag,'r').match(/^[A-Z]+/),col=ref?[...ref[0]].reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1:row.length;if(col>2000)continue;
    const type=attr(tag,'t'),raw=(c[2]||'').match(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1];let value=null;
    if(type==='inlineStr')value=strings(c[2]||'');else if(raw===undefined)value=null;else if(type==='s')value=texts[Number(raw)]??'';else if(['str','d'].includes(type))value=decode(raw);else if(type==='e'||type==='b')value=type==='b'?raw==='1':'';
    else{const n=Number(raw);value=dates[Number(attr(tag,'s')||0)]&&n>1?new Date(Math.round((n-25569)*86400)*1000):n} // horário da planilha, guardado como UTC
    row[col]=value;
   }
   rows.push(Array.from(row,x=>x??null));
  }
  result.push(rows);
 }
 return result;
}
// ---------------------------------------------------------------- arquivo .csv
function csv(text){
 const head=text.split(/\r\n|\r|\n/).slice(0,15).join('\n'),mark=[';',',','\t'].reduce((a,b)=>head.split(b).length>head.split(a).length?b:a),rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c}
  else if(c==='"'&&cell==='')quoted=true;else if(c===mark){row.push(cell);cell=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';if(rows.length>MAX_ROWS+20)fail('A planilha passa de 20.000 linhas. Baixe um período menor e envie em partes.')}
  else cell+=c;
 }
 if(cell!==''||row.length){row.push(cell);rows.push(row)}return rows;
}
async function tables(bytes){
 if(bytes.length>MAX_FILE)fail('A planilha passa de 6 MB. Baixe um período menor e envie em partes.');
 if(bytes[0]===0x50&&bytes[1]===0x4b){try{return await workbook(bytes)}catch(error){if(error instanceof SheetError)throw error;fail('Não foi possível abrir a planilha. Baixe de novo na plataforma e envie sem alterar.')}}
 if(bytes[0]===0xd0&&bytes[1]===0xcf)fail('Este arquivo é do Excel antigo (.xls) ou tem senha. Salve como .xlsx e envie de novo.');
 let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{text=new TextDecoder('windows-1252').decode(bytes)}
 if(text.includes('\0'))fail('Envie um arquivo .xlsx ou .csv.');return [csv(text)];
}
// ---------------------------------------------------------------- colunas
function guess(kind,header){
 const labels=Array.from(header,plain),found={},used=new Set();
 for(const exact of [true,false])for(const [field,spec] of Object.entries(FIELDS[kind])){
  if(field in found)continue;
  for(const name of spec[2].map(plain)){const hit=labels.findIndex((l,i)=>!used.has(i)&&l&&(exact?l===name:name.length>8&&l.startsWith(name)));if(hit>=0){found[field]=hit;used.add(hit);break}}
 }
 return found;
}
function locate(kind,books){
 let best=[0,null,0];for(const rows of books)rows.slice(0,20).forEach((row,i)=>{const score=Object.keys(guess(kind,row)).length;if(score>best[0])best=[score,rows,i]});
 if(best[0]>=2)return [best[1],best[2]];
 const rows=books.reduce((a,b)=>b.length>a.length?b:a,[]),i=rows.slice(0,20).findIndex(r=>r.filter(x=>!blank(x)).length>=3);if(i<0)fail('A planilha está vazia.');return [rows,i];
}
function numbers(values){
 const comma=values.some(v=>typeof v==='string'&&/,\d{1,2}\D*$/.test(v));
 return v=>{
  if(blank(v)||typeof v==='boolean')return null;if(typeof v==='number')return v;if(v instanceof Date)return null;
  let t=String(v).replace(/[^\d,.\-()]/g,'');const negative=t.startsWith('-')||(t.startsWith('(')&&t.endsWith(')'));t=t.replace(/[()\-]/g,'');t=comma?t.replaceAll('.','').replace(',','.'):t.replaceAll(',','');
  if(!/^(\d+\.?\d*|\.\d+)$/.test(t))return null;return negative?-Number(t):Number(t);
 };
}
// Contagem (impressões, cliques, pedidos): "12.300" é doze mil e trezentos, nunca 12,3.
function counts(values){const base=numbers(values);return v=>typeof v==='string'&&/^\s*\d{1,3}(?:[.,]\d{3})+\s*$/.test(v)?Number(v.replace(/\D/g,'')):base(v)}
const two=n=>String(n).padStart(2,'0');
function dates(values){
 const parts=values.filter(v=>!(v instanceof Date)).map(v=>String(v??'').match(/^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/)).filter(Boolean),big=i=>parts.filter(m=>Number(m[i])>12).length,monthFirst=big(2)>big(1);
 const stamp=(y,m,d,h,i,s)=>{const t=new Date(Date.UTC(y,m-1,d,h,i,s));return t.getUTCMonth()===m-1&&t.getUTCDate()===d&&h<24&&i<60&&s<60?`${y}-${two(m)}-${two(d)}T${two(h)}:${two(i)}:${two(s)}-03:00`:null};
 return v=>{
  if(v instanceof Date)return Number.isNaN(+v)?null:stamp(v.getUTCFullYear(),v.getUTCMonth()+1,v.getUTCDate(),v.getUTCHours(),v.getUTCMinutes(),v.getUTCSeconds());
  const m=String(v??'').trim().match(/^(?:(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})|(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}))(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?/i);if(!m)return null;
  const [y,mo,d]=m[1]?[m[1],m[2],m[3]]:monthFirst?[m[6],m[4],m[5]]:[m[6],m[5],m[4]];let hour=m[7]===undefined?12:Number(m[7]);if(m[10])hour=hour%12+(m[10].toLowerCase()==='pm'?12:0);
  return stamp(Number(y),Number(mo),Number(d),hour,Number(m[8]||0),Number(m[9]||0));
 };
}
const lost='Os números dos pedidos perderam dígitos no Excel. Baixe a planilha de novo na plataforma e envie sem abrir.';
function identity(v){
 if(typeof v==='number'){if(Math.abs(v)>2**53)fail(lost);return String(Math.trunc(v))}
 const t=String(v??'').trim().replace(/^'+|'+$/g,'');if(/^\d[.,]\d+E\+\d+$/i.test(t))fail(lost);return t.replace(/^#+/,'').slice(0,100);
}
const orderStatus=v=>{const t=plain(v);return t.includes('cancel')?'cancelled':['unpaid','nao pago','a pagar','aguardando pagamento','pagamento pendente'].some(x=>t.includes(x))?'pending':'paid'};
const cancelBy=v=>{const t=plain(v);return !t?null:/user|buyer|comprador|cliente/.test(t)?'buyer':/seller|vendedor|loja/.test(t)?'seller':'platform'};
const payoutKind=(v,order)=>{const t=plain(v);for(const [kind,words] of [['refund',['refund','reembolso','devolu','estorno']],['ads',['ads','anuncio','gmv','publicidade']],['adjustment',['adjust','ajuste','compensa']],['sale',['order','pedido','venda','pagamento']]])if(words.some(w=>t.includes(w)))return kind;return order?'sale':'other'};
const adStatus=v=>{const t=plain(v);return t.includes('paus')?'paused':['encerr','finaliz','conclu','ended','expir','stopp','inativ','closed'].some(x=>t.includes(x))?'ended':'active'};
const isoDay=(y,m,d)=>{const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?`${y}-${two(m)}-${two(d)}`:null};
/** Período escrito acima do cabeçalho ou no nome do arquivo, quando a planilha não separa por dia. */
function statedPeriod(rows,filename){
 const found=[];
 for(const v of [...rows.flat(),filename]){
  if(v instanceof Date){if(!Number.isNaN(+v))found.push(isoDay(v.getUTCFullYear(),v.getUTCMonth()+1,v.getUTCDate()));continue}
  for(const m of String(v??'').matchAll(/(?<!\d)(?:(\d{4})[/._-](\d{1,2})[/._-](\d{1,2})|(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}))(?!\d)/g)){
   const [y,mo,d]=m[1]?[m[1],m[2],m[3]]:Number(m[5])>12?[m[6],m[4],m[5]]:[m[6],m[5],m[4]],day=isoDay(Number(y),Number(mo),Number(d));if(day)found.push(day);
  }
 }
 found.sort();return found.length>=2?[found[0],found.at(-1)]:null;
}
function typedPeriod(p){
 const ok=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v??''))&&isoDay(...String(v).split('-').map(Number));if(!ok(p?.from)||!ok(p?.to))fail('Escolha as datas de início e fim da planilha.');
 if(p.from>p.to)fail('A data final da planilha não pode ser antes da inicial.');if((Date.parse(p.to)-Date.parse(p.from))/864e5>400)fail('Escolha um período de até um ano.');
 const tomorrow=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date(Date.now()+864e5));if(p.to>tomorrow)fail('A data final da planilha não pode ser no futuro.');
 return [p.from,p.to];
}
const text=(v,limit=500)=>String(v??'').trim().slice(0,limit),round=(n,d)=>Number(n.toFixed(d)),hash=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,40);

export async function readSheet(kind,channel,bytes,mapping,{filename='',period=null}={}){
 if(!Object.hasOwn(FIELDS,kind))fail('Tipo de planilha inválido.');if(!['ML','SHOPEE','TIKTOK'].includes(channel))fail('Plataforma inválida.');
 const spec=FIELDS[kind],[rows,start]=locate(kind,await tables(bytes)),header=rows[start];
 if(!mapping)mapping=guess(kind,header);else if(Object.entries(mapping).some(([k,v])=>!Object.hasOwn(spec,k)||!Number.isInteger(v)||v<0||v>=header.length))fail('Coluna inválida.');
 const body=rows.slice(start+1).filter(r=>r.some(x=>!blank(x))),cell=(row,f)=>f in mapping?row[mapping[f]]??null:null,show=v=>v instanceof Date?v.toISOString().slice(0,16).replace('T',' '):text(v,40);
 const columns=header.map((h,i)=>({index:i,name:text(h,80)||`Coluna ${i+1}`,example:show(body.slice(1,6).map(r=>r[i]).find(x=>!blank(x)))})).filter((c,i)=>!blank(header[i]));
 const missing=Object.entries(spec).filter(([f,s])=>s[1]&&!(f in mapping)).map(([,s])=>s[0]);if(kind==='orders'&&!('unit_price' in mapping)&&!('total' in mapping))missing.push('Preço de cada peça ou valor total');
 const info={columns,fields:Object.entries(spec).map(([id,s])=>({id,label:s[0],required:s[1]})),mapping,missing,problems:[],ignored:0};
 if(kind==='ads'&&!('day' in mapping)){const span=period?typedPeriod(period):statedPeriod(rows.slice(0,start),filename);info.period=span?{from:span[0],to:span[1],typed:Boolean(period)}:null;if(!span)missing.push('Período da planilha')}
 if(missing.length)return {info,rows:[]};
 const column=f=>body.map(r=>cell(r,f)),when=dates(column({orders:'ordered_at',payouts:'released_at',ads:'day'}[kind])),problems=new Map(),problem=(line,why)=>{if(!problems.has(why))problems.set(why,[]);problems.get(why).push(line)};
 let ready=[];
 if(kind==='orders'){
  const read=Object.fromEntries(['quantity','unit_price','total','discount','platform_discount','refunded'].map(f=>[f,numbers(column(f))])),orders=new Map();
  body.forEach((row,i)=>{
   const line=start+2+i,moment=when(cell(row,'ordered_at')),units=read.quantity(cell(row,'quantity')),id=identity(cell(row,'external_id'));
   if(i===0&&!moment&&units===null)return; // linha de explicação do TikTok
   if(!id)return problem(line,'sem número do pedido');if(!moment)return problem(line,'sem data válida');if(units===null||units<=0)return problem(line,'sem quantidade');
   let value=read.unit_price(cell(row,'unit_price'));if(value===null){value=read.total(cell(row,'total'));if(value!==null)value=(value-Math.abs(read.discount(cell(row,'discount'))||0))/units}
   if(value===null||value<0)return problem(line,'sem preço');
   if(!orders.has(id))orders.set(id,{external_id:id,status:'paid',ordered_at:moment,refunded:0,items:[]});const o=orders.get(id);
   o.status='status' in mapping?orderStatus(cell(row,'status')):'paid';o.refunded=Math.max(o.refunded,Math.abs(read.refunded(cell(row,'refunded'))||0));
   if(o.status==='cancelled'){o.cancel_by??=cancelBy(cell(row,'cancel_by'));o.cancel_reason||=text(cell(row,'cancel_reason'),200);o.cancelled_at??=when(cell(row,'cancelled_at'))}
   const paid=when(cell(row,'paid_at'));if(paid)o.paid_at??=paid;
   for(const [to,from] of [['seller_discount','discount'],['platform_discount','platform_discount']]){const v=from in mapping?read[from](cell(row,from)):null;if(v!==null)o[to]=round((o[to]||0)+Math.abs(v),2)}
   const title=[text(cell(row,'title')),text(cell(row,'variation'),100)].filter(x=>x&&!['default','padrao'].includes(plain(x))).join(', ').slice(0,500);
   o.items.push({sku:text(cell(row,'sku')),title,quantity:units,unit_price:round(value,6)});
  });
  ready=[...orders.values()];const goods=o=>round(o.items.reduce((s,i)=>s+i.quantity*i.unit_price,0),2);for(const o of ready)o.refunded=Math.min(round(o.refunded,2),goods(o));
  info.summary={orders:ready.length,cancelled:ready.filter(o=>o.status==='cancelled').length,units:ready.reduce((s,o)=>s+o.items.reduce((a,i)=>a+i.quantity,0),0),amount:round(ready.filter(o=>o.status!=='cancelled').reduce((s,o)=>s+goods(o),0),2),without_sku:ready.reduce((s,o)=>s+o.items.filter(i=>!i.sku).length,0)};
  info.sample=ready.slice(0,5).map(o=>({external_id:o.external_id,day:o.ordered_at,status:o.status,text:o.items.map(i=>i.title||i.sku||'Sem nome').join(', ').slice(0,160),amount:goods(o)}));
 }else if(kind==='ads'){
  const read={spend:numbers(column('spend')),revenue:numbers(column('revenue')),orders:counts(column('orders')),impressions:counts(column('impressions')),clicks:counts(column('clicks'))},ads=new Map();
  const organic=channel==='TIKTOK'&&Array.from(header,plain).some(h=>h.includes('gmv max')),totals=['total','totais','total geral','grand total','soma'],metrics=['spend','impressions','clicks','orders','revenue'];
  body.forEach((row,i)=>{
   const line=start+2+i,name=text(cell(row,'campaign')),value=read.spend(cell(row,'spend'));
   if(i===0&&!name&&value===null)return;if(totals.includes(plain(name)))return;
   if(!name)return problem(line,'sem nome do anúncio');if(value===null)return problem(line,'sem valor gasto');if(value<0)return problem(line,'valor gasto negativo');
   let day,first=null;if('day' in mapping){const moment=when(cell(row,'day'));if(!moment)return problem(line,'sem data válida');day=moment.slice(0,10)}else{day=info.period.to;first=info.period.from}
   const id=identity(cell(row,'campaign_id'))||'nome:'+plain(name).slice(0,95),key=id+'|'+day;
   if(!ads.has(key))ads.set(key,{campaign_id:id,name,status:'active',includes_organic:false,day,period_start:first,spend:0,impressions:0,clicks:0,orders:0,revenue:0});const ad=ads.get(key);
   if('status' in mapping)ad.status=adStatus(cell(row,'status'));ad.includes_organic=ad.includes_organic||organic||(channel==='TIKTOK'&&plain(name).includes('gmv'));
   ad.spend+=value;for(const f of ['revenue','orders','impressions','clicks'])if(f in mapping)ad[f]+=Math.max(read[f](cell(row,f))||0,0);
  });
  ready=[...ads.values()];for(const ad of ready)for(const f of metrics)ad[f]=round(ad[f],6);
  const total=f=>round(ready.reduce((s,x)=>s+x[f],0),6);info.summary={campaigns:new Set(ready.map(x=>x.campaign_id)).size,lines:ready.length,spend:total('spend'),revenue:total('revenue'),orders:total('orders')};
  info.sample=[...ready].sort((a,b)=>b.spend-a.spend).slice(0,5).map(x=>({external_id:x.name,day:x.day,text:x.period_start||'',amount:x.spend,revenue:x.revenue}));
 }else{
  const amount=numbers(column('amount')),seen=new Map();
  for(const [i,row] of body.entries()){
   const line=start+2+i,moment=when(cell(row,'released_at')),value=amount(cell(row,'amount')),id=identity(cell(row,'external_id'));
   if(i===0&&!moment&&value===null)continue;if(!moment){problem(line,'sem data válida');continue}if(value===null){problem(line,'sem valor');continue}
   const note=text(cell(row,'kind'),100),base=[channel,id,moment,String(value),plain(note)].join('|');seen.set(base,(seen.get(base)||0)+1);
   ready.push({line_id:await hash(`${base}|${seen.get(base)}`),external_id:id,kind:payoutKind(note,Boolean(id)),amount:value,released_at:moment,description:text(cell(row,'description'))||note});
  }
  info.summary={lines:ready.length,orders:new Set(ready.map(x=>x.external_id).filter(Boolean)).size,amount:round(ready.reduce((s,x)=>s+x.amount,0),2)};
  info.sample=ready.slice(0,5).map(x=>({external_id:x.external_id,day:x.released_at,text:x.description,amount:x.amount}));
 }
 const days=kind==='ads'?ready.flatMap(x=>[x.period_start||x.day,x.day]).sort():ready.map(x=>x.ordered_at||x.released_at).sort();Object.assign(info.summary,{from:days[0]||null,to:days.at(-1)||null});
 info.problems=[...problems].map(([reason,lines])=>({reason,count:lines.length,lines:lines.slice(0,5)}));info.ignored=[...problems.values()].reduce((s,l)=>s+l.length,0);
 return {info,rows:ready};
}
