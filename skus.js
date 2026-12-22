import {request,esc as e,date,hosted} from './api.js';
import {icon} from './icons.js';
import {openDialog,closeDialog} from './motion.js';

const number=new Intl.NumberFormat('pt-BR');
const button=(action,label,glyph,extra='')=>`<button type="button" class="btn ${extra}" data-sku-action="${action}" aria-label="${label}" title="${label}">${icon(glyph)}<span>${label}</span></button>`;
export const skuCopyLine=row=>[row?.sku,row?.description,row?.gtin].map(value=>String(value??'').trim()||'—').join(' | ');
export function renderSKUs(header){return header('Central de SKUs','Códigos permanentes ligados ao cadastro mestre de produtos.')+`
  <div id="sku-view">
    <div class="metrics sku-metrics" id="sku-metrics"></div>
    <div class="actions sku-actions">
      ${button('new','Gerar novo SKU','Plus','primary')}
      ${button('bulk','Gerar SKUs em lote','Plus')}
      ${button('diagnose','Vincular produtos existentes','ArrowRight')}
      <a class="btn" id="sku-export" href="/api/skus/export?format=csv">${icon('Download')}<span>CSV</span></a>
      ${hosted?'':`<a class="btn" id="sku-export-xlsx" href="/api/skus/export?format=xlsx">${icon('Download')}<span>Excel</span></a>`}
    </div>
    <section class="card">
      <div class="toolbar filters sku-toolbar">
        <div class="search-control">${icon('Search')}<input class="search" id="sku-search" type="search" aria-label="Buscar SKUs" placeholder="Buscar SKU, produto, marca, categoria, modelo ou EAN"></div>
        <select id="sku-status" aria-label="Status do SKU"><option value="all">Todos</option><option value="active">Ativos</option><option value="inactive">Inativos</option></select>
        <select id="sku-family" aria-label="Família"><option value="">Todas as famílias</option></select>
        <select id="sku-appearance" aria-label="Cor ou estampa"><option value="">Todas as cores e estampas</option></select>
        <label>De <input id="sku-date-from" type="date" aria-label="Data inicial"></label>
        <label>Até <input id="sku-date-to" type="date" aria-label="Data final"></label>
        <select id="sku-direction" aria-label="Ordenação"><option value="desc">Mais recentes</option><option value="asc">Mais antigos</option></select>
        <select id="sku-limit" aria-label="Registros por página"><option value="20">20 por página</option><option value="50" selected>50 por página</option><option value="100">100 por página</option></select>
      </div>
      <div id="sku-results" aria-live="polite"><p class="hint">Carregando códigos…</p></div>
      <div class="sku-pager"><span id="sku-count"></span>${button('previous','Anterior','ArrowRight')}<span id="sku-page">1</span>${button('next','Próxima','ArrowRight')}</div>
    </section>
    <div class="sku-dictionaries">
      <section class="card cardpad"><div class="flexbetween"><h2>Famílias de Produtos</h2>${button('add-family','Nova família','Plus')}</div><input id="sku-family-search" class="search" type="search" placeholder="Buscar família" aria-label="Buscar famílias"><div id="sku-families"></div></section>
      <section class="card cardpad"><div class="flexbetween"><h2>Cores e Estampas</h2>${button('add-appearance','Nova cor ou estampa','Plus')}</div><input id="sku-appearance-search" class="search" type="search" placeholder="Buscar cor ou estampa" aria-label="Buscar cores e estampas"><div id="sku-appearances"></div></section>
    </div>
    <p class="data-note">O SKU identifica o produto em todos os canais. O EAN e os IDs de anúncios ficam em campos separados. A sequência não é reiniciada após inativação.</p>
  </div>`}

export function mountSKUs(root,toast,openProduct,refresh){
  const $=s=>root.querySelector(s);let offset=0,results=null,sequence=0,timer,dictionaries={families:[],appearances:[]};
  const modal=html=>{document.querySelector('#modal-body').innerHTML=`<button type="button" class="btn small sku-modal-close" data-sku-modal-close aria-label="Fechar janela" title="Fechar">${icon('X')}</button>${html}`;openDialog(document.querySelector('#modal'))};
  const filters=()=>({search:$('#sku-search').value.trim(),status:$('#sku-status').value,family:$('#sku-family').value,appearance:$('#sku-appearance').value,
    date_from:$('#sku-date-from').value,date_to:$('#sku-date-to').value,direction:$('#sku-direction').value,limit:$('#sku-limit').value});
  function renderDictionaries(){
    for(const [kind,rows,target,search] of [['family',dictionaries.families,'#sku-families','#sku-family-search'],['appearance',dictionaries.appearances,'#sku-appearances','#sku-appearance-search']]){
      const term=$(search).value.trim().toLocaleLowerCase('pt-BR');const visible=rows.filter(x=>(x.code+' '+x.name).toLocaleLowerCase('pt-BR').includes(term));
      $(target).innerHTML=(rows.length>=600?`<p class="notice amber">${number.format(rows.length)} de 676 códigos de duas letras cadastrados. Planeje a ampliação do padrão antes de esgotar as combinações.</p>`:'')+
        (visible.length?`<div class="sku-dict-list">${visible.map(x=>`<div class="sku-dict-row"><strong>${e(x.code)}</strong><span>${e(x.name)}${kind==='appearance'?` · ${x.type==='print'?'Estampa':'Cor'}`:''}</span><small>${number.format(x.usage||0)} SKU(s)</small><span class="tag ${x.active?'':'warning'}">${x.active?'Ativo':'Inativo'}</span>${button('edit-'+kind,'Editar','SquarePen','small')}</div>`).join('')}</div>`:'<p class="hint">Nenhum código encontrado.</p>');
      [...$(target).querySelectorAll('.sku-dict-row')].forEach((el,i)=>{el.dataset.code=visible[i].code});
    }
    for(const [selector,rows,label] of [['#sku-family',dictionaries.families,'Todas as famílias'],['#sku-appearance',dictionaries.appearances,'Todas as cores e estampas']]){
      const el=$(selector),old=el.value;el.innerHTML=`<option value="">${label}</option>`+rows.map(x=>`<option value="${e(x.code)}">${e(x.code)} · ${e(x.name)}</option>`).join('');el.value=old;
    }
  }
  async function loadDictionaries(){dictionaries=await request('skus/dictionaries');if(!root.isConnected)return;renderDictionaries()}
  async function load(){
    const current=++sequence,params=filters();
    $('#sku-results').setAttribute('aria-busy','true');
    try{
      const page=await request('skus/page?'+new URLSearchParams({...params,offset}));
      if(current!==sequence||!root.isConnected)return;
      results=page;const s=page.stats;
      $('#sku-metrics').innerHTML=[['Total',s.total,'Package'],['Ativos',s.active,'CircleCheck'],['Inativos',s.inactive,'X'],['Sem SKU',s.missing,'CircleAlert'],['Famílias',s.families,'Layers'],['Último número',s.last_number,'Calculator']]
        .map(([label,value,glyph])=>`<div class="metric"><div class="metric-top"><span>${label}</span><span class="metric-icon">${icon(glyph)}</span></div><strong>${number.format(value)}</strong></div>`).join('');
      $('#sku-results').innerHTML=page.rows.length?`<div class="tablewrap"><table class="mobile-records"><thead><tr><th>SKU</th><th>Produto / variação</th><th>Família</th><th>Cor/estampa</th><th>Status</th><th>Criado em</th><th>Ações</th></tr></thead><tbody>${page.rows.map(row=>`<tr data-product-id="${e(row.product_id)}" data-sku="${e(row.sku)}" data-status="${e(row.status)}">
        <td data-label="SKU"><button type="button" class="sku-link" data-sku-action="detail">${e(row.sku)}</button></td>
        <td data-label="Produto"><strong>${e(row.description)}</strong><small>${e([row.brand,row.category,row.model,row.color,row.size].filter(Boolean).join(' · '))||'—'}${row.gtin?' · EAN '+e(row.gtin):''}</small></td>
        <td data-label="Família">${e(row.family_name||row.family_code||'Legado')}</td>
        <td data-label="Cor/estampa">${e(row.appearance_name||row.appearance_code||'—')}</td>
        <td data-label="Status"><span class="tag ${row.status==='inactive'?'warning':''}">${row.status==='active'?'Ativo':'Inativo'}</span></td>
        <td data-label="Criado em">${date(row.issued_at)}</td>
        <td data-label="Ações"><div class="rowactions">${button('copy','Copiar','ClipboardList')}${button('edit','Abrir produto','SquarePen')}${button('history','Histórico','Eye')}${button('status',row.status==='active'?'Inativar':'Reativar',row.status==='active'?'X':'CircleCheck')}</div></td>
        </tr>`).join('')}</tbody></table></div>`:'<div class="empty"><h3>Nenhum SKU neste filtro</h3><p>Cadastre um produto para emitir o primeiro código.</p></div>';
      $('#sku-count').textContent=`${number.format(page.matches)} resultado(s) · ${number.format(s.remaining)} códigos disponíveis`;
      $('#sku-page').textContent=String(Math.floor(offset/Number(params.limit))+1);
      $('[data-sku-action=previous]').disabled=offset===0;
      $('[data-sku-action=next]').disabled=offset+Number(params.limit)>=page.matches;
      for(const [selector,format] of [['#sku-export','csv'],['#sku-export-xlsx','xlsx']]){const link=$(selector);if(link)link.href='/api/skus/export?'+new URLSearchParams({...params,format})}
    }catch(error){if(current===sequence)$('#sku-results').innerHTML=`<p class="errorbox">${e(error.message)}</p>`}
    finally{if(current===sequence)$('#sku-results').removeAttribute('aria-busy')}
  }
  function bulk(){previewItems=null;bulkKey=null;modal(`<h2>Gerar SKUs em lote</h2><p class="subtitle">Crie até 100 produtos na mesma família e cor/estampa. Cada linha recebe um número exclusivo.</p>
    <form id="sku-bulk-form"><div class="formgrid"><label>Família<select id="sku-bulk-family" required><option value="">Selecione</option>${dictionaries.families.filter(x=>x.active).map(x=>`<option value="${e(x.code)}">${e(x.code)} · ${e(x.name)}</option>`).join('')}</select></label>
    <label>Cor/estampa<select id="sku-bulk-appearance" required><option value="">Selecione</option>${dictionaries.appearances.filter(x=>x.active).map(x=>`<option value="${e(x.code)}">${e(x.code)} · ${e(x.name)}</option>`).join('')}</select></label></div>
    <label for="sku-bulk-names">Produtos (um por linha)</label><textarea id="sku-bulk-names" rows="10" placeholder="Cortina Blackout Cinza 2,80 × 1,80\nCortina Blackout Bege 2,80 × 1,80" required></textarea>
    <p class="hint">A prévia não reserva números. A confirmação grava o lote inteiro em uma transação.</p><div id="sku-bulk-preview"></div>
    <div class="formactions"><button type="button" class="btn" data-sku-modal-close>Cancelar</button><button type="button" class="btn" data-sku-bulk="preview">Ver prévia</button><button type="button" class="btn primary" data-sku-bulk="confirm" disabled>Confirmar e gerar</button></div></form>`)}
  function editDictionary(kind,record){const family=kind==='family';modal(`<h2>${record?'Editar':'Cadastrar'} ${family?'família':'cor ou estampa'}</h2>
    <form id="sku-dictionary-form" data-kind="${kind}" data-version="${record?.version??''}"><div class="formgrid">
      <label>Código de duas letras<input name="code" pattern="[A-Za-z]{2}" maxlength="2" required value="${e(record?.code||'')}" ${record?'readonly':''} autocapitalize="characters"></label>
      <label>Descrição<input name="name" maxlength="150" required value="${e(record?.name||'')}"></label>
      ${family?'':`<label>Tipo<select name="type"><option value="color" ${record?.type==='color'?'selected':''}>Cor</option><option value="print" ${record?.type==='print'?'selected':''}>Estampa</option></select></label>`}
      <label>Status<select name="active"><option value="true" ${record?.active!==false?'selected':''}>Ativo</option><option value="false" ${record?.active===false?'selected':''}>Inativo</option></select></label>
    </div><p class="hint">O código não pode ser alterado depois do cadastro. Inativar impede novas emissões e preserva os SKUs existentes.</p>
    <div class="formactions"><button type="button" class="btn" data-sku-modal-close>Cancelar</button><button type="submit" class="btn primary">Salvar</button></div></form>`)}
  let previewItems=null,bulkKey=null;
  window.__skuModalListener?.abort();const listener=new AbortController();window.__skuModalListener=listener;
  document.querySelector('#modal').addEventListener('submit',async event=>{
    if(event.target.id!=='sku-dictionary-form')return;
    event.preventDefault();event.stopPropagation();const form=event.target,button=form.querySelector('[type=submit]');button.disabled=true;
    try{const data=Object.fromEntries(new FormData(form));data.code=data.code.toUpperCase().trim();data.active=data.active==='true';if(form.dataset.version)data.version=Number(form.dataset.version);
      await request(form.dataset.kind==='family'?'skus/families':'skus/appearances',data);
      closeDialog(document.querySelector('#modal'));await loadDictionaries();await load();toast('Código salvo.');
    }catch(error){toast(error.message,true)}finally{button.disabled=false}
  },{signal:listener.signal});
  document.querySelector('#modal').addEventListener('input',event=>{
    if(!['sku-bulk-names','sku-bulk-family','sku-bulk-appearance'].includes(event.target.id))return;
    previewItems=null;bulkKey=null;
    const form=event.target.closest('form');form.querySelector('[data-sku-bulk=confirm]').disabled=true;
    form.querySelector('#sku-bulk-preview').textContent='';
  },{signal:listener.signal});
  document.querySelector('#modal').addEventListener('click',async event=>{
    if(event.target.closest('[data-sku-modal-close]')){closeDialog(event.currentTarget);return}
    const b=event.target.closest('[data-sku-bulk]');if(!b)return;
    const form=document.querySelector('#sku-bulk-form');if(!form)return;
    b.disabled=true;
    try{
      const names=form.querySelector('#sku-bulk-names').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      const family=form.querySelector('#sku-bulk-family').value,appearance=form.querySelector('#sku-bulk-appearance').value;
      const items=names.map(description=>({description,sku:'',height:'0',width:'0',length:'0',weight:'0',components:[],details:{kind:'item',stock_quantity:'0',family_code:family,appearance_code:appearance,reserve_ean:true},kit_items:[],marketplace_links:[]}));
      if(b.dataset.skuBulk==='preview'){
        previewItems=null;bulkKey=null;form.querySelector('[data-sku-bulk=confirm]').disabled=true;
        const p=await request('skus/bulk',{preview:true,items});
        if(form.querySelector('#sku-bulk-names').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).join('\n')!==names.join('\n')||form.querySelector('#sku-bulk-family').value!==family||form.querySelector('#sku-bulk-appearance').value!==appearance)return;
        previewItems=items;bulkKey=crypto.randomUUID();
        form.querySelector('#sku-bulk-preview').innerHTML=`<p class="hint">${p.count} produto(s) serão criados no padrão ${e(family)}-••••••-${e(appearance)}. Números definitivos somente na confirmação.</p><ol>${p.items.map(x=>`<li>${e(x.description)}</li>`).join('')}</ol>`;
        form.querySelector('[data-sku-bulk=confirm]').disabled=false;
      }else{
        if(!previewItems||names.join('\n')!==previewItems.map(x=>x.description).join('\n')||family!==previewItems[0].details.family_code||appearance!==previewItems[0].details.appearance_code)throw new Error('O lote mudou. Gere nova prévia antes de confirmar.');
        const created=await request('skus/bulk',{items:previewItems},'POST',bulkKey);
        form.querySelector('#sku-bulk-preview').innerHTML=`<p class="positive">${created.length} SKU(s) gerado(s).</p><ol>${created.map(x=>`<li><strong>${e(x.sku)}</strong> · ${e(x.description)}</li>`).join('')}</ol>`;
        form.querySelector('[data-sku-bulk=confirm]').disabled=true;
        await refresh(false);await load();toast('Lote salvo no banco.');
      }
    }catch(error){toast(error.message,true)}finally{if(b.dataset.skuBulk==='preview')b.disabled=false;else if(!b.closest('form')?.querySelector('.positive'))b.disabled=false}
  },{signal:listener.signal});
  root.addEventListener('click',async event=>{
    const b=event.target.closest('[data-sku-action]');if(!b)return;
    const action=b.dataset.skuAction,row=b.closest('tr');
    try{
      if(action==='new')return await openProduct();
      if(action==='bulk')return bulk();
      if(action==='previous'){offset=Math.max(0,offset-Number($('#sku-limit').value));return load()}
      if(action==='next'){offset+=Number($('#sku-limit').value);return load()}
      if(action==='add-family')return editDictionary('family');
      if(action==='add-appearance')return editDictionary('appearance');
      if(action==='edit-family'||action==='edit-appearance'){
        const kind=action.slice(5),code=b.closest('.sku-dict-row').dataset.code;
        return editDictionary(kind,dictionaries[kind==='family'?'families':'appearances'].find(x=>x.code===code));
      }
      if(action==='edit')return await openProduct(row.dataset.productId);
      if(action==='detail'){
        const detail=await request('skus/detail?product_id='+encodeURIComponent(row.dataset.productId)),p=detail.product,d=p.details||{},issued=results?.rows.find(x=>x.product_id===p.id)||{};
        return modal(`<h2>${e(p.sku)}</h2><p class="subtitle">${e(p.description)}</p><dl class="sku-detail-grid"><div><dt>Família</dt><dd>${e(issued.family_name||d.family_code||'Legado')}</dd></div><div><dt>Cor/estampa</dt><dd>${e(issued.appearance_name||d.appearance_code||'—')}</dd></div><div><dt>Cor predominante</dt><dd>${e(d.dominant_color_code||'—')}</dd></div><div><dt>GTIN/EAN</dt><dd>${e(d.gtin||'—')}</dd></div><div><dt>Status</dt><dd>${e(d.status||'active')}</dd></div><div><dt>Criado em</dt><dd>${date(issued.issued_at||p.created_at)}</dd></div><div><dt>Usuário responsável</dt><dd>${e(issued.issued_by||p.created_by||'Sistema local')}</dd></div></dl>
          <h3>Anúncios relacionados</h3>${p.marketplace_links?.length?`<ul>${p.marketplace_links.map(x=>`<li>${e(x.channel)} · ${e(x.listing_id)}${x.variation_id?' · '+e(x.variation_id):''}</li>`).join('')}</ul>`:'<p class="hint">Nenhum anúncio vinculado.</p>'}
          <h3>Histórico</h3><div class="sku-history">${detail.history.map(x=>`<div><strong>${e(x.action)}</strong><span>${date(x.created_at)}</span><small>${e(x.actor_id||'Sistema local')}</small></div>`).join('')||'<p>Nenhum evento adicional.</p>'}</div>`);
      }
      if(action==='copy'){
        const record=results?.rows.find(item=>item.product_id===row.dataset.productId)||{};
        await navigator.clipboard.writeText(skuCopyLine({...record,sku:record.sku||row.dataset.sku}));
        return toast('SKU, produto e EAN copiados.');
      }
      if(action==='diagnose'){
        const d=await request('skus/diagnosis');
        return modal(`<h2>Diagnóstico dos produtos existentes</h2><p class="subtitle">Nenhum código foi alterado.</p>
          <p>${d.products} produto(s) · ${d.without_sku.length} sem registro de SKU · ${d.legacy.length} com formato antigo.</p>
          ${d.without_sku.length?`<h3>Pendências de vínculo</h3><ul>${d.without_sku.map(x=>`<li>${e(x.description)}</li>`).join('')}</ul>`:''}
          ${d.legacy.length?`<h3>SKUs antigos preservados</h3><ul>${d.legacy.map(x=>`<li>${e(x.sku)}</li>`).join('')}</ul>`:''}
          <p class="hint">Os SKUs antigos permanecem como estão. Novos produtos recebem família, seis dígitos e cor/estampa.</p>`);
      }
      if(action==='history'){
        const rows=await request('skus/history?product_id='+encodeURIComponent(row.dataset.productId));
        return modal(`<h2>Histórico do SKU ${e(row.dataset.sku)}</h2><p class="subtitle">Últimos ${rows.length} eventos deste produto.</p><div class="sku-history">${rows.map(x=>`<div><strong>${e(x.action)}</strong><span>${date(x.created_at)}</span><small>${e(x.actor_id||'Sistema local')}</small></div>`).join('')||'<p>Nenhum evento adicional.</p>'}</div>`);
      }
      if(action==='status'){
        const status=row.dataset.status==='active'?'inactive':'active';
        if(!confirm(`${status==='inactive'?'Inativar':'Reativar'} ${row.dataset.sku}? O código permanecerá registrado.`))return;
        b.disabled=true;await request('skus/status',{product_id:row.dataset.productId,status});
        await refresh(false);await load();toast(`SKU ${status==='inactive'?'inativado':'reativado'}.`);
      }
    }catch(error){toast(error.message,true);b.disabled=false}
  });
  $('#sku-search').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{offset=0;load()},220)});
  $('#sku-status').addEventListener('change',()=>{offset=0;load()});
  for(const id of ['#sku-family','#sku-appearance','#sku-date-from','#sku-date-to','#sku-direction','#sku-limit'])$(id).addEventListener('change',()=>{offset=0;load()});
  for(const id of ['#sku-family-search','#sku-appearance-search'])$(id).addEventListener('input',renderDictionaries);
  loadDictionaries().catch(error=>toast(error.message,true));load();
}
