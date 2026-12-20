import {request,esc as e,money as brl,date} from './api.js';

const names={SHOPEE:'Shopee',TIKTOK:'TikTok Shop',ML:'Mercado Livre'},kinds={orders:'Pedidos',payouts:'Repasses'};
const whole=v=>new Intl.NumberFormat('pt-BR').format(Number(v||0)),count=(n,one,many)=>`${whole(n)} ${Number(n)===1?one:many}`;
const day=v=>v?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo'}).format(new Date(v)):'';
const where={orders:'No painel do vendedor, abra a lista de pedidos e use Exportar.',payouts:'No painel do vendedor, abra a área financeira e exporte o relatório de repasses ou de renda.'};
const states={paid:'Pago',pending:'Aguardando',cancelled:'Cancelado'};

const toBase64=file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.slice(reader.result.indexOf(',')+1));reader.onerror=()=>reject(new Error('Não foi possível ler o arquivo neste aparelho.'));reader.readAsDataURL(file)});

export function mountSheets(root,toast){
 let file=null,info=null,kind='orders',channel='TIKTOK',history=[],busy=false;
 root.innerHTML=`<section class="card cardpad"><h2>Enviar planilha</h2><p class="subtitle">Para a Shopee e o TikTok Shop enquanto a conexão direta não sai. Nome, endereço e telefone dos clientes não são guardados.</p>
 <form id="sheet-form" novalidate><div class="formgrid"><div><label for="sheet-channel">Plataforma</label><select id="sheet-channel" name="channel">${Object.entries(names).map(([k,v])=>`<option value="${k}" ${k===channel?'selected':''}>${v}</option>`).join('')}</select></div><div><label for="sheet-kind">O que tem na planilha</label><select id="sheet-kind" name="kind">${Object.entries(kinds).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></div>
 <label class="sheet-drop full" for="sheet-file"><b id="sheet-name">Escolher arquivo .xlsx ou .csv</b><span id="sheet-where">${where.orders}</span></label><input class="sales-hidden" id="sheet-file" name="file" type="file" accept=".xlsx,.csv"></div><p class="sales-error" id="sheet-error" role="alert" hidden></p></form><div id="sheet-check" aria-live="polite"></div></section><div id="sheet-history"></div>`;
 const $=q=>root.querySelector(q),form=$('#sheet-form'),check=$('#sheet-check'),fail=text=>{$('#sheet-error').textContent=text;$('#sheet-error').hidden=!text};
 const reset=()=>{file=null;info=null;check.innerHTML='';form.elements.file.value='';$('#sheet-name').textContent='Escolher arquivo .xlsx ou .csv';fail('')};
 const body=extra=>({kind,channel,filename:file.name,content:file.content,...extra});

 function view(){
  const s=info.summary,orders=kind==='orders',lines=orders?s?.orders:s?.lines;
  const period=s?.from?` de ${day(s.from)} a ${day(s.to)}`:'';
  const total=!s?'':orders?`${count(s.orders,'pedido','pedidos')}${period}, com ${brl(s.amount)} em vendas${s.cancelled?` e ${count(s.cancelled,'cancelado','cancelados')}`:''}.`:`${count(s.lines,'lançamento','lançamentos')}${period}, somando ${brl(s.amount)}.`;
  const pick=f=>`<div><label for="map-${f.id}">${f.label}${f.required?' (obrigatório)':''}</label><select id="map-${f.id}" data-map="${f.id}"><option value="">Não tem</option>${info.columns.map(c=>`<option value="${c.index}" ${info.mapping[f.id]===c.index?'selected':''}>${e(c.name)}${c.example?` (${e(c.example)})`:''}</option>`).join('')}</select></div>`;
  return `<hr class="divider"><h3>${info.missing.length?'Mostre onde está cada informação':'Confira antes de salvar'}</h3>${info.missing.length?`<p class="sheet-total">Não encontrei: ${info.missing.map(e).join(', ')}. Escolha a coluna certa abaixo.</p>`:`<p class="sheet-total">${total}</p>`}
  ${s?.without_sku?`<p class="data-note">${count(s.without_sku,'item está','itens estão')} sem SKU e ${s.without_sku===1?'ficará':'ficarão'} sem custo.</p>`:''}${info.ignored?`<p class="data-note">${count(info.ignored,'linha não será salva','linhas não serão salvas')}: ${info.problems.map(p=>`${whole(p.count)} ${e(p.reason)} (linha ${p.lines.join(', ')}${p.count>p.lines.length?' e outras':''})`).join('; ')}.</p>`:''}
  ${info.sample?.length?`<div class="tablewrap"><table><thead><tr><th>Pedido</th><th>${orders?'Produtos':'Lançamento'}</th><th>Data</th>${orders?'<th>Situação</th>':''}<th class="right">Valor</th></tr></thead><tbody>${info.sample.map(x=>`<tr><td><b>${e(x.external_id||'Sem pedido')}</b></td><td>${e(x.text||'—')}</td><td>${day(x.day)}</td>${orders?`<td>${states[x.status]}</td>`:''}<td class="right">${brl(x.amount)}</td></tr>`).join('')}</tbody></table></div><p class="data-note">Estas são as primeiras linhas.</p>`:''}
  <details ${info.missing.length?'open':''}><summary>Colunas usadas</summary><div class="formgrid sheet-map">${info.fields.map(pick).join('')}</div></details>
  <div class="formactions"><button type="button" class="btn" data-sheet="cancel">Cancelar</button>${lines?`<button type="button" class="btn primary" data-sheet="save">Salvar ${orders?count(lines,'pedido','pedidos'):count(lines,'lançamento','lançamentos')}</button>`:''}</div>`;
 }
 async function preview(mapping){
  if(busy)return;busy=true;fail('');const focus=document.activeElement?.id;
  if(!info)check.innerHTML='<p class="data-note" role="status">Lendo a planilha…</p>';
  try{info=await request('sales/sheet',body(mapping?{mapping}:{}));const open=check.querySelector('details')?.open;check.innerHTML=view();if(open)check.querySelector('details').open=true;if(focus?.startsWith('map-'))$('#'+focus)?.focus()}
  catch(error){if(!info)check.innerHTML='';fail(error.message)}finally{busy=false}
 }
 async function showHistory(){
  try{history=(await request('sales/sheets')).sheets}catch{return}
  if(!root.isConnected)return;
  $('#sheet-history').innerHTML=history.length?`<section class="card"><div class="cardhead"><h2>Planilhas enviadas</h2></div><div class="tablewrap"><table><thead><tr><th>Arquivo</th><th>Conteúdo</th><th>Enviada em</th><th><span class="sales-hidden">Ação</span></th></tr></thead><tbody>${history.map(h=>`<tr><td><b>${e(h.filename||'Sem nome')}</b></td><td>${names[h.channel]}, ${h.kind==='orders'?count(h.rows,'pedido','pedidos'):count(h.rows,'lançamento','lançamentos')}</td><td>${date(h.created_at)}</td><td class="right"><button type="button" class="btn small" data-sheet-undo="${h.id}">Desfazer</button></td></tr>`).join('')}</tbody></table></div></section>`:'';
 }
 root.addEventListener('submit',event=>{event.preventDefault();event.stopPropagation()});
 root.addEventListener('change',async event=>{
  event.stopPropagation();const x=event.target;
  if(x.dataset.map!==undefined){const mapping={...info.mapping};if(x.value==='')delete mapping[x.dataset.map];else mapping[x.dataset.map]=Number(x.value);await preview(mapping);return}
  if(x.name==='channel'||x.name==='kind'){channel=form.elements.channel.value;kind=form.elements.kind.value;$('#sheet-where').textContent=where[kind];if(file){info=null;await preview()}return}
  if(x.name==='file'&&x.files[0]){
   const chosen=x.files[0];info=null;fail('');
   if(!/\.(xlsx|csv)$/i.test(chosen.name)){reset();fail('Escolha um arquivo .xlsx ou .csv.');return}
   if(chosen.size>6*1024*1024){reset();fail('A planilha passa de 6 MB. Baixe um período menor e envie em partes.');return}
   $('#sheet-name').textContent=chosen.name;
   try{file={name:chosen.name,content:await toBase64(chosen)};await preview()}catch(error){fail(error.message)}
  }
 });
 root.addEventListener('click',async event=>{
  const action=event.target.closest('[data-sheet]'),undo=event.target.closest('[data-sheet-undo]');
  if(action?.dataset.sheet==='cancel'){reset();$('#sheet-file').focus();return}
  if(action){
   const text=action.textContent;action.disabled=true;action.textContent='Salvando…';
   try{const r=await request('sales/sheet',body({mapping:info.mapping,save:true})),one=kind==='orders'?['pedido salvo','pedidos salvos']:['lançamento salvo','lançamentos salvos'];
    toast(`${count(r.saved,...one)}.${r.skipped?` ${whole(r.skipped)} já ${r.skipped===1?'estava':'estavam'} no sistema.`:''}`);reset();showHistory()}
   catch(error){fail(error.message);action.disabled=false;action.textContent=text}
  }else if(undo){
   const h=history.find(x=>x.id===undo.dataset.sheetUndo);
   if(!undo.dataset.sure){undo.dataset.sure='1';undo.classList.add('danger');undo.textContent=`Remover ${h.kind==='orders'?count(h.rows,'pedido','pedidos'):count(h.rows,'lançamento','lançamentos')}`;return}
   undo.disabled=true;
   try{await request('sales/sheet-undo',{id:h.id});toast('Planilha removida.');showHistory()}catch(error){toast(error.message,true);undo.disabled=false}
  }
 });
 showHistory();
}
