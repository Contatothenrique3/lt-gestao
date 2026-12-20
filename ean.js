import {request, esc} from './api.js';
import {icon} from './icons.js';

const pageSize = 80;
const seriesSize = 9999;
const gs1Options = [
  ['779', 'Argentina'], ['789', 'Brasil'], ['790', 'Brasil'], ['784', 'Paraguai'], ['773', 'Uruguai'],
];
const formatNumber = new Intl.NumberFormat('pt-BR');
const number = value => formatNumber.format(value);
const grouped = code => `${code.slice(0, 3)} ${code.slice(3, 8)} ${code.slice(8, 12)} ${code.slice(12)}`;
const action = (name, label, glyph, className = '') =>
  `<button type="button" class="btn ${className}" data-ean-action="${name}" aria-label="${label}" title="${label}">${glyph ? icon(glyph) : ''}<span>${label}</span></button>`;

export function renderEAN(header) {
  return header('Gerador de EAN-13', 'Configure a série e associe os códigos aos seus produtos.') + `
    <div id="ean-view" class="ean-workbench">
      <aside class="ean-sidebar">
        <section class="card ean-panel">
          <h2>Configuração</h2>
          <form id="ean-config">
            <label for="ean-country">País / GS1</label>
            <select id="ean-country" name="country">
              ${gs1Options.map(([code, country]) => `<option value="${code}"${code === '773' ? ' selected' : ''}>${code} - ${country}</option>`).join('')}
            </select>
            <label for="ean-cnpj">5 primeiros números do CNPJ</label>
            <input id="ean-cnpj" name="cnpj" type="text" inputmode="numeric" pattern="[0-9]{5}" maxlength="5"
              placeholder="12345" autocomplete="off" aria-describedby="ean-cnpj-hint" required>
            <p id="ean-cnpj-hint" class="hint">Digite apenas números. Para uso comercial, use seu prefixo GS1.</p>
          </form>
        </section>
        <section class="card ean-panel">
          <h2>Resumo</h2>
          <dl class="ean-metrics">
            <div><dt>Gerados</dt><dd id="ean-total">0</dd></div>
            <div><dt>Livres</dt><dd id="ean-free">0</dd></div>
            <div><dt>Usados</dt><dd id="ean-used">0</dd></div>
            <div><dt>Página</dt><dd id="ean-page-count">—</dd></div>
          </dl>
        </section>
      </aside>
      <section class="card ean-panel ean-results">
        <h2>Códigos gerados</h2>
        <p class="subtitle">Digite o SKU e pressione Enter ou saia do campo para salvar.</p>
        <div class="ean-toolbar">
          ${action('claim', 'Copiar EAN livre e marcar usado', 'ClipboardList', 'ean-primary')}
          <form id="ean-filter">
            <input id="ean-search" name="search" type="search" maxlength="100" placeholder="Buscar EAN ou SKU" aria-label="Buscar EAN ou SKU">
            <select id="ean-status" name="status" aria-label="Status do EAN"><option value="all">Todos</option><option value="free">Livres</option><option value="used">Usados</option></select>
          </form>
        </div>
        <p id="ean-feedback" class="hint" role="status" hidden></p>
        <div id="ean-last" class="ean-last" hidden></div>
        <div id="ean-history"></div>
        <div class="ean-pagination" id="ean-pagination" hidden>
          <p id="ean-count" class="hint"></p>
          <div class="actions">
            ${action('previous', 'Anterior', '')}
            <span id="ean-page" aria-current="page"></span>
            ${action('next', 'Próxima', '')}
          </div>
        </div>
      </section>
    </div>`;
}

const badge = used => `<span class="ean-status ${used ? 'is-used' : ''}">${used ? 'Usado' : 'Livre'}</span>`;
const empty = text => `<p class="ean-empty">${esc(text)}</p>`;

function historyRows(rows, canEdit) {
  if (!rows.length) return empty('Nenhum código encontrado.');
  return `<div class="tablewrap ean-table-wrap" tabindex="0" role="region" aria-label="Lista de códigos EAN">
    <table class="ean-table mobile-records">
      <thead><tr><th>EAN-13</th><th>Status</th><th>Produto / SKU</th><th>Ações</th></tr></thead>
      <tbody>${rows.map(row => `
        <tr data-ean="${esc(row.code)}" data-version="${row.version}" data-used="${Number(row.used)}">
          <td data-label="EAN-13"><code>${esc(grouped(row.code))}</code></td>
          <td data-label="Status" class="ean-row-status">${badge(row.used)}</td>
          <td data-label="Produto / SKU"><input aria-label="Produto ou SKU do EAN ${esc(row.code)}" maxlength="100"
            placeholder="Produto ou SKU" value="${esc(row.sku)}" ${canEdit ? '' : 'readonly'}></td>
          <td class="record-actions" data-label=""><div class="actions ean-row-actions">
            ${action('copy', 'Copiar código', 'ClipboardList', 'ean-icon-button')}
            ${canEdit && !row.used ? action('use', 'Marcar como usado', 'Check', 'ean-icon-button') : ''}
          </div></td>
        </tr>`).join('')}</tbody>
    </table>
  </div>`;
}

export function mountEAN(root, toast, workspace) {
  const get = id => root.querySelector('#ean-' + id);
  const config = get('config');
  const filter = get('filter');
  const history = get('history');
  const claim = root.querySelector('[data-ean-action="claim"]');
  const {country, cnpj} = config.elements;
  const prefKey = 'icomm.ean.prefix.' + workspace;
  const selectedPrefix = () => /^[0-9]{5}$/.test(cnpj.value) ? country.value + cnpj.value : '';
  const updates = new Map();
  const preparations = new Map();
  let data = null;
  let activePrefix = '';
  let filters = {};
  let page = 0;
  let loadId = 0;
  let configTimer;
  let searchTimer;
  let claiming = false;

  function report(message) {
    get('feedback').textContent = message;
    get('feedback').hidden = !message;
  }

  function summary() {
    const total = data?.total ?? 0;
    const used = data?.used ?? 0;
    const pages = Math.ceil((data?.matches ?? 0) / pageSize);
    get('total').textContent = number(total);
    get('used').textContent = number(used);
    get('free').textContent = number(total - used);
    get('page-count').textContent = pages ? `${page + 1}/${pages}` : '—';
    claim.disabled = claiming || !data?.can_edit || used === total || selectedPrefix() !== activePrefix;
  }

  async function load(target) {
    const prefix = activePrefix;
    if (!prefix || prefix !== selectedPrefix()) return;
    const id = ++loadId;
    const isCurrent = () => id === loadId && root.isConnected;
    history.setAttribute('aria-busy', 'true');
    get('pagination').hidden = true;
    try {
      const query = new URLSearchParams({prefix, ...filters, offset: target * pageSize});
      const path = 'ean/series?' + query;
      let result = await request(path);
      if (!isCurrent()) return;
      if (result.can_edit && result.total < seriesSize) {
        history.innerHTML = empty('Preparando a série de 9.999 códigos…');
        if (!preparations.has(prefix)) {
          preparations.set(prefix, request('ean/series', {prefix}).finally(() => preparations.delete(prefix)));
        }
        await preparations.get(prefix);
        if (!isCurrent()) return;
        result = await request(path);
      }
      if (!isCurrent()) return;
      if (target && !result.rows.length) return load(Math.max(0, Math.ceil(result.matches / pageSize) - 1));
      data = result;
      page = target;
      history.innerHTML = historyRows(result.rows, result.can_edit);
      get('count').textContent = `Mostrando ${number(result.rows.length)} de ${number(result.matches)} resultados.`;
      get('page').textContent = String(page + 1);
      get('pagination').hidden = !result.matches;
      root.querySelector('[data-ean-action="previous"]').disabled = page === 0;
      root.querySelector('[data-ean-action="next"]').disabled = (page + 1) * pageSize >= result.matches;
      summary();
      if (result.total) {
        try { localStorage.setItem(prefKey, prefix); } catch {}
      }
    } catch (error) {
      if (!isCurrent()) return;
      history.innerHTML = empty(error.message);
      report('Revise a configuração ou atualize a tela para tentar novamente.');
    } finally {
      if (isCurrent()) history.removeAttribute('aria-busy');
    }
  }

  function configure() {
    clearTimeout(configTimer);
    clearTimeout(searchTimer);
    if (!root.isConnected) return;
    const prefix = selectedPrefix();
    ++loadId;
    activePrefix = prefix;
    data = null;
    filters = {};
    page = 0;
    filter.reset();
    get('last').hidden = true;
    get('pagination').hidden = true;
    history.removeAttribute('aria-busy');
    report('');
    history.innerHTML = empty(prefix ? 'Consultando códigos…' : 'Selecione o país e digite os cinco números do CNPJ para carregar a série.');
    summary();
    if (prefix) load(0);
  }

  function applyFilters() {
    clearTimeout(searchTimer);
    filters = Object.fromEntries(new FormData(filter));
    load(0);
  }

  function applyRecord(row, result) {
    if (!row?.isConnected || !data) return;
    const wasUsed = row.dataset.used === '1';
    row.dataset.version = result.version;
    row.dataset.used = Number(result.used);
    row.querySelector('.ean-row-status').innerHTML = badge(result.used);
    const field = row.querySelector('input');
    field.value = result.sku;
    field.defaultValue = result.sku;
    if (result.used) row.querySelector('[data-ean-action="use"]')?.remove();
    if (!wasUsed && result.used) data.used += 1;
    summary();
  }

  function saveRow(row, markUsed = false) {
    if (!data?.can_edit || selectedPrefix() !== activePrefix || updates.has(row)) return;
    const field = row.querySelector('input');
    const sku = field.value.trim();
    if (!markUsed && sku === field.defaultValue) return;
    const code = row.dataset.ean;
    field.readOnly = true;
    const save = request('ean/edit', {code, version: Number(row.dataset.version), sku,
      used: markUsed || Boolean(sku) || row.dataset.used === '1'})
      .then(result => {
        applyRecord(row, result);
        if (row.isConnected) report(sku ? `SKU salvo para o EAN ${code}.` : `EAN ${code} atualizado.`);
      })
      .catch(error => {
        if (row.isConnected) report(error.message);
        if (root.isConnected) toast(error.message, true);
      })
      .finally(() => { field.readOnly = false; updates.delete(row); });
    updates.set(row, save);
  }

  config.addEventListener('submit', event => {
    event.preventDefault();
    event.stopPropagation();
    configure();
  });
  country.addEventListener('change', configure);
  cnpj.addEventListener('input', () => {
    cnpj.value = cnpj.value.replace(/[^0-9]/g, '');
    clearTimeout(configTimer);
    ++loadId;
    claim.disabled = true;
    get('last').hidden = true;
    history.innerHTML = empty('Informe os cinco números do CNPJ para carregar a série.');
    if (cnpj.value.length === 5) configTimer = setTimeout(configure, 450);
    else configure();
  });
  filter.addEventListener('submit', event => {
    event.preventDefault();
    event.stopPropagation();
    applyFilters();
  });
  filter.elements.search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applyFilters, 220);
  });
  filter.elements.status.addEventListener('change', applyFilters);
  history.addEventListener('focusout', event => {
    if (event.target.matches('input')) saveRow(event.target.closest('tr'));
  });
  history.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !event.target.matches('input')) return;
    event.preventDefault();
    saveRow(event.target.closest('tr'));
  });

  async function copy(code) {
    try {
      await navigator.clipboard.writeText(code);
      toast('EAN copiado.');
    } catch {
      toast('Selecione o número do EAN para copiá-lo.', true);
    }
  }

  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-ean-action]');
    if (!button) return;
    const row = button.closest('[data-ean]');
    switch (button.dataset.eanAction) {
      case 'previous': return load(page - 1);
      case 'next': return load(page + 1);
      case 'copy': return copy(row.dataset.ean);
      case 'use': return saveRow(row, true);
      case 'claim': {
        const prefix = selectedPrefix();
        if (claiming || !data?.can_edit || prefix !== activePrefix) return;
        claiming = true;
        summary();
        try {
          await Promise.all(updates.values());
          if (prefix !== selectedPrefix() || !root.isConnected) return;
          const result = await request('ean/claim', {prefix});
          if (prefix !== selectedPrefix() || !root.isConnected) return;
          get('last').innerHTML = `<div data-ean="${esc(result.code)}"><code>${esc(result.code)}</code>
            ${action('copy', 'Copiar código', 'ClipboardList', 'ean-icon-button')}</div>`;
          get('last').hidden = false;
          report(`EAN ${result.code} marcado como usado.`);
          await copy(result.code);
          await load(page);
        } catch (error) {
          if (prefix === selectedPrefix()) report(error.message);
        } finally {
          claiming = false;
          summary();
        }
        break;
      }
    }
  });

  try {
    const saved = localStorage.getItem(prefKey);
    if (saved && gs1Options.some(([code]) => code === saved.slice(0, 3)) && /^[0-9]{8}$/.test(saved)) {
      country.value = saved.slice(0, 3);
      cnpj.value = saved.slice(3);
    }
  } catch {}
  configure();
}
