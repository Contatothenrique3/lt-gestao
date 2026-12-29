import {request,esc as e,money as brl,pct,numeric,date} from './api.js';
import {icon,badge} from './icons.js';
import {brand,mark} from './marcas.js';
import {ALL,pick,adSummary,joinHours} from './anuncios.js';
import {count,clear,search as searchBox,sync} from './filtros.js';
import {expand,enter,stagger} from './motion.js';
import {bars,timeline} from './graficos.js';
import {productsView,listenProducts} from './produtos.js';
import {mountSheets} from './planilhas.js';
import {promoTester,mountTester} from './promocoes.js';
import {enrich} from './preco-promo.js';
import {mix,ticketView} from './ticket.js';
import {fold,item,list,facts,parts,showPart} from './recolher.js';
import {offerFold,titleOf} from './promo-grupos.js';
import {historyView} from './historico.js';
import {findLeaks,leaksView,sizeLeaks} from './vazamentos.js';
import {centralView} from './central.js';
import {cancelView} from './cancelados.js';
import {statement} from './conta.js';
import {cashFlow,cashView} from './caixa.js';
import {mountRecovery} from './campanha-tela.js';

const channelNames={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'};
const tabs=[['report','Vendas'],['products','Produtos'],['cash','Depósitos'],['audit','Auditoria'],['ads','Resultados'],['recovery','Recuperar campanhas'],['center','Central de promoções'],['promotions','Impacto no lucro'],['setup','Custos e taxas'],['connections','Conexões']];
const tones={OK:'good',Conferido:'good','Dá lucro':'good',Prejuízo:'bad','Recebido a menos':'bad','Repasse atrasado':'bad','Dá prejuízo':'bad','Gastou sem vender':'bad','Cancelado com custo':'bad',Cancelado:'neutral','A receber':'neutral','Sem extrato':'neutral','Sem gasto':'neutral','Aguardando pagamento':'neutral',Repetido:'neutral',Amostra:'neutral',Alto:'good',Baixo:'neutral'};
const fixes={'Sem custo':'Informe o custo em Custos e taxas.','Sem imposto':'Informe o imposto em Custos e taxas.','Sem taxa':'Preencha as taxas do canal em Custos e taxas.','Sem envio':'O custo de envio do Mercado Livre ainda não chegou.','Sem valor':'O pedido chegou com valor zero.','Sem itens':'O pedido chegou sem produtos.'};
const notes={Amostra:'Peça enviada de graça a um criador. Não conta como venda, mas o custo sai do lucro.','Aguardando pagamento':'O comprador ainda não pagou. Só entra nas vendas depois do pagamento.',Repetido:'É a mesma amostra que já veio do TikTok. Fica fora da conta.'};
const reviews={open:'A verificar',claimed:'Contestado',resolved:'Resolvido',accepted:'Aceito'};
const ratio=v=>v===null||v===undefined?'—':new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(Number(v))+'×';
const whole=v=>new Intl.NumberFormat('pt-BR').format(Number(v||0));
const percent=v=>v===null||v===undefined?'':String(Number((Number(v)*100).toFixed(4))).replace('.',',');
const share=v=>String(v??'').trim()===''?'':String(Number(numeric(v))/100);
const tag=text=>`<span class="sales-tag ${tones[text]||'warn'}">${e(text)}</span>`;
const signed=v=>v===null||v===undefined?'—':`<span class="${Number(v)<0?'sales-negative':''}">${brl(v)}</span>`;
const isoDay=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(d);
const daysAgo=n=>isoDay(new Date(Date.now()-n*86400000));
const metric=(label,value,hint)=>`<div class="metric">${badge(label)}<div class="sales-metric-label">${label}</div><strong>${value}</strong><p>${hint}</p></div>`;
const table=(head,rows)=>`<div class="tablewrap"><table><thead><tr>${head.map(([label,right])=>`<th scope="col"${right?' class="right"':''}>${label}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const blank=(title,text,action='')=>`<div class="empty"><div class="emptyicon">${icon('Inbox')}</div><h3>${title}</h3><p>${text}</p>${action}</div>`;
const goTo=(id,label)=>`<button type="button" class="btn small" data-sales-tab="${id}">${label}</button>`;
const help={
 report:[['Faturamento','Soma dos pedidos válidos, sem os cancelados, os não pagos e o valor devolvido.'],['Ticket por compra e por produto','Faturamento dividido pelas compras e pelos produtos. Uma compra pode levar vários produtos, por isso o ticket por produto compara melhor as plataformas.'],['Lucro','Venda menos taxas, envio, custo do produto, anúncios e imposto. Quando a plataforma já pagou, vale o valor do extrato.'],['Margem','De cada R$ 100 vendidos, quanto sobra.'],['Markup','De cada R$ 100 gastos com o produto, quanto volta de lucro.'],['Prejuízo','O pedido custou mais do que rendeu.'],['Abaixo do mínimo','Deu lucro, mas menos do que a margem mínima que você definiu.']],
 products:[['Carro-chefe','Os produtos que, somados, trazem 80% das suas vendas. São os que não podem faltar no estoque.'],['Lucro por peça','Quanto sobra em cada unidade vendida, depois de tudo pago.'],['Sem lucro','Nenhum pedido do produto tem custo, taxa, envio e imposto completos.']],
 cash:[['Já caiu na conta','Dinheiro que a plataforma já depositou. Vem sem as taxas, mas ainda paga o produto e o imposto.'],['Próximo depósito','Já foi liberado pela plataforma e sai no próximo pagamento.'],['Em espera','Vendas que a plataforma ainda não liberou, quase sempre por causa da entrega.'],['Lucro','O que sobra do dinheiro depois de pagar produto, amostras, imposto e anúncios.']],
 audit:[['Vazou','O que faltou para cada venda deixar a margem mínima, mais as amostras e o anúncio que você pagou sem retorno.'],['Preço sugerido','O menor preço com final ,90 que deixa a margem mínima, com o custo e as taxas de hoje.'],['Esperado','O que a plataforma deveria pagar: venda menos taxas e envio.'],['Recebido','O que entrou no extrato da plataforma.'],['Recebido a menos','Faltou dinheiro acima da diferença que você aceita.'],['Sem extrato','A plataforma ainda não mandou extrato para o sistema. Não dá para conferir quanto foi recebido.'],['Repasse sem pedido','Houve pagamento, mas o pedido não está no sistema.'],['Conferência','Use Contestado ao abrir um chamado, Resolvido quando a plataforma pagar e Aceito quando decidir não cobrar.']],
 recovery:[['Ganhas','De todas as vezes em que o anúncio podia aparecer, em quantas ele apareceu.'],['Perdidas por orçamento','O dinheiro do dia acabou e o anúncio parou de aparecer.'],['Perdidas por classificação','O Mercado Livre preferiu mostrar outro vendedor. Melhora com promoção, preço, estoque e ROAS objetivo menor.'],['ROAS objetivo','Quanto você pede de volta para cada R$ 1. Quanto maior, menos o anúncio aparece.'],['ROI e ROAS','Quanto volta em vendas para cada R$ 1 de anúncio. O TikTok chama de ROI, e as outras, de ROAS.'],['Empata','Com este retorno, o anúncio leva todo o lucro da peça e você fica no zero.'],['Em aprendizagem','Cerca de 7 dias em que o Mercado Livre se ajusta depois de uma mudança.']],
 ads:[['ACOS','De cada R$ 100 vendidos pelo anúncio, quanto foi gasto nele.'],['ACOS máximo','Até onde o gasto pode ir sem a campanha dar prejuízo.'],['ROAS','Quanto voltou em vendas para cada R$ 1 investido.'],['Lucro a confirmar','A plataforma soma vendas que aconteceriam sem anúncio.'],['Melhor horário','As 3 horas seguidas com mais vendas nos últimos 60 dias. Com 14 dias de anúncios lidos, passa a valer o maior retorno por real investido.']],
 center:[['Preço para colocar','O preço que mais deixa dinheiro dentro do que a promoção aceita. Nunca fica abaixo da sua margem mínima nem acima do que o cliente já paga hoje.'],['Nunca abaixo de','O menor preço que ainda deixa a margem mínima cadastrada em Custos e taxas. Anúncio pago não entra na conta.'],['Impacto para o comprador','Mede o quanto a oferta chama atenção, sem usar custo nem taxa. Alto: 20% ou mais de desconto, ou oferta relâmpago e do dia a partir de 10%. Médio: de 10% a 20%. Baixo: menos de 10%.'],['De onde vem','A plataforma informa o preço, o desconto, o prazo e quanto ela paga. A nota de impacto é calculada pelo LT Gestão.'],['Só o que oferecem','As campanhas criadas por você ficam no fim da lista. A conta de cada produto delas está em Impacto no lucro.']],
 promotions:[['Preço para colocar','O preço que mais deixa dinheiro dentro do que a promoção aceita. Nunca fica abaixo da sua margem mínima nem acima do que o cliente já paga hoje.'],['Nunca abaixo de','O menor preço que ainda deixa a margem mínima cadastrada em Custos e taxas, com tarifa, envio e imposto pagos. Anúncio pago não entra na conta.'],['Impacto alto','O cliente vê pelo menos 10% de desconto e bastam até 25% a mais de vendas para você ganhar o mesmo que hoje.'],['Impacto médio','Desconto de pelo menos 5% e até 60% a mais de vendas.'],['Impacto baixo','O desconto é pequeno ou exige vender muito mais.'],['Dá prejuízo','Cada peça vendida nessa promoção tira dinheiro do caixa.'],['Shopee e TikTok Shop','Essas plataformas não enviam os convites para o sistema. Você digita o preço pedido e vê o nível na hora, com a mesma regra.'],['Mercado Livre paga','Parte do desconto que a plataforma cobre. Não sai do seu bolso.']],
 setup:[['Custo do produto','Quanto você paga pela peça pronta, com a embalagem.'],['Vale desde','A data em que o valor começa a valer. Pedidos anteriores mantêm o valor antigo.'],['Taxa fixa','Valor cobrado por unidade vendida, além da comissão.'],['Diferença aceita','Diferenças menores do que isso não aparecem como problema na auditoria.']],
 connections:[['Planilha de anúncios','Traz gasto, cliques e vendas das campanhas. Se a planilha não separa por dia, o gasto conta no último dia do período.'],['Conectar','Você entra na sua conta, na página da própria plataforma, e autoriza a leitura dos dados. O LT Gestão não vê a sua senha.'],['Só leitura','O sistema busca pedidos, anúncios e promoções. Ele não entra em promoção nem muda preços, estoque ou verba.'],['Planilha','Serve para trazer vendas e repasses sem conexão. Enviar a mesma planilha duas vezes não duplica nada.']]
};
const last=(a,b)=>(a.profit===null)-(b.profit===null);
const sorts={recent:['Mais recentes',(a,b)=>b.ordered_at.localeCompare(a.ordered_at)||b.external_id.localeCompare(a.external_id,undefined,{numeric:true})],worst:['Menor lucro primeiro',(a,b)=>last(a,b)||a.profit-b.profit],best:['Maior lucro primeiro',(a,b)=>last(a,b)||b.profit-a.profit],value:['Maior venda primeiro',(a,b)=>b.revenue-a.revenue]};
// Preferências deste navegador; sem acesso ao armazenamento, a tela usa os padrões.
const remember=(key,value)=>{try{if(value===undefined)return localStorage.getItem('icomm-sales-'+key);localStorage.setItem('icomm-sales-'+key,value)}catch{return null}};
const plain=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const clock=()=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}).format(new Date());
const dated=id=>!['cash','setup','connections','promotions','center','recovery'].includes(id);
const presets=['0','ontem','6','29','89'],savedPreset=remember('days'),savedTab=remember('tab');
/** Datas de cada período rápido; "ontem" é um dia só, já fechado. */
export const presetSpan=(id,ago=daysAgo)=>id==='ontem'?{from:ago(1),to:ago(1)}:{from:ago(Number(id)),to:ago(0)};
let preset=presets.includes(savedPreset)?savedPreset:'29';
const period=presetSpan(preset);
// Cada tela do menu mostra só as suas áreas.
const areas={sales:['report','products','cash','audit','setup'],ads:['ads','recovery'],promos:['center','promotions'],connections:['connections']};
const titles={sales:['Financeiro','Quanto sobra de cada pedido, se o repasse veio certo e o custo de cada produto.'],ads:['Anúncios','Quanto cada campanha gastou, quanto trouxe e o melhor horário para aumentar a verba.'],promos:['Promoções','O que as plataformas oferecem para a sua conta e o que vale a pena.'],connections:['Integrações','As contas ligadas ao LT Gestão e as planilhas enviadas.']};
const areaOf=id=>Object.keys(areas).find(a=>areas[a].includes(id));
let area='sales';
let tab=tabs.some(([id])=>id===savedTab)?savedTab:'report',situation='',search='',sort='recent',data=null,sequence=0;

export function renderSales(header,route='sales'){
 // Com o sistema aberto de um dia para o outro, "Hoje" e "Ontem" acompanham a data.
 if(preset)Object.assign(period,presetSpan(preset));
 area=route;if(!areas[area].includes(tab)){const last=remember('tab-'+area);tab=areas[area].includes(last)?last:areas[area][0];situation='';search=''}
 return header(...titles[area])+`<div id="sales-view">
  <div class="sales-controls"><div class="tabs" role="group" aria-label="Áreas de vendas" ${areas[area].length>1?'':'hidden'}>${tabs.filter(([id])=>areas[area].includes(id)).map(([id,label])=>`<button type="button" data-sales-tab="${id}" aria-pressed="${tab===id}" class="${tab===id?'selected':''}">${label}</button>`).join('')}</div>
  <form id="sales-period" novalidate ${dated(tab)?'':'hidden'}><select name="preset" aria-label="Período rápido"><option value="">Personalizado</option><option value="0">Hoje</option><option value="ontem">Ontem</option><option value="6">7 dias</option><option value="29">30 dias</option><option value="89">90 dias</option></select><input type="date" name="from" aria-label="Data inicial" value="${period.from}" required><input type="date" name="to" aria-label="Data final" value="${period.to}" required><button class="btn small">Consultar</button><p id="sales-period-error" class="sales-error" role="alert" hidden></p></form></div>
  <div class="sales-status"><p id="sales-status" role="status"></p><details id="sales-help"><summary>Entenda os termos</summary><dl></dl></details></div>
  <div id="sales-content"></div></div>`;
}

const unitNames={dia:['por dia','Dia'],semana:['por semana','Semana de'],mês:['por mês','Mês']};
function paceCard(orders){
 const {unit,points}=timeline(orders,period.from,period.to);if(points.length<2)return '';
 const [name,head]=unitNames[unit],top=points.reduce((a,b)=>b.revenue>a.revenue?b:a),sales=n=>`${whole(n)} ${n===1?'pedido':'pedidos'}`;
 return `<section class="card cardpad chart-card"><h2>Vendas ${name}</h2><p class="subtitle" id="sales-compare">O melhor foi ${top.label}, com ${brl(top.revenue)}.</p>${bars(points.map(p=>({value:p.revenue,label:p.label,strong:true,title:`${unit==='semana'?'Semana de ':''}${p.label}: ${brl(p.revenue)}, ${sales(p.orders)}${p.complete?`, lucro de ${brl(p.profit)}`:''}`})),`Vendas ${name} no período`)}<details><summary>Ver os números</summary>${table([[head],['Pedidos',1],['Vendas',1],['Lucro',1]],points.filter(p=>p.orders).map(p=>`<tr><td>${p.label}</td><td class="right">${whole(p.orders)}</td><td class="right">${brl(p.revenue)}</td><td class="right">${p.complete?signed(p.profit):'—'}</td></tr>`))}</details></section>`;
}
const noLeaks='<p class="data-note">Nenhuma venda neste período para calcular.</p>';
// Vem depois da tela pronta: se falhar, a tela principal continua inteira.
let leaks=null;
async function showLeaks(root,mine,current){
 const put=()=>{const box=root.querySelector('#sales-leaks'),prices=root.querySelector('#sales-prices');if(!box||!current())return;const [first,second='']=leaks.view.split('<!--precos-->');box.innerHTML=first||noLeaks;if(prices)prices.innerHTML=second||noLeaks;sizeLeaks(box)};
 if(leaks?.mine===mine)return put();
 try{const view=leaksView(findLeaks(await request('sales/leaks?'+new URLSearchParams(period))));if(!current())return;leaks={mine,view};put()}
 catch{for(const box of root.querySelectorAll('#sales-leaks,#sales-prices'))if(current())box.innerHTML='<div class="errorbox" role="alert"><p>Não foi possível calcular os vazamentos. Clique em Consultar para tentar de novo.</p></div>'}
}
const noMix='<p class="data-note">Sem produtos vendidos para calcular a média neste período.</p>';
/** A conta de produtos chega depois; se falhar, o resto da tela continua. */
async function showMix(root,mine,current){
 try{const view=ticketView(mix(mine.orders,await request('sales/catalog?'+new URLSearchParams(period)))),box=root.querySelector('#sales-mix');if(box&&current())box.innerHTML=view||noMix}catch{const box=root.querySelector('#sales-mix');if(box&&current())box.innerHTML=noMix}
}
async function compare(root,summary,current){
 const size=Math.round((Date.parse(period.to)-Date.parse(period.from))/86400000)+1;
 try{
  const before=await request('sales/previous?'+new URLSearchParams(period)),box=root.querySelector('#sales-compare');if(!box||!current())return;
  const old=Number(before.revenue),now=Number(summary.revenue),label=size===1?'No dia anterior':`Nos ${size} dias anteriores`;
  if(!(old>0)){box.append(` ${label} não houve vendas.`);return}
  const change=Math.round((now/old-1)*100);box.append(` ${label}, foram ${brl(old)}: `,Object.assign(document.createElement('b'),{className:change<0?'sales-negative':'',textContent:change===0?'o mesmo ritmo.':`${Math.abs(change)}% a ${change>0?'mais':'menos'} agora.`}));
 }catch{/* sem comparação */}
}
// De onde vem o lucro: valor pago pela plataforma quando existe, e média ou gasto real no resto.
function basisText(b,s,orders){
 if(!b)return '';const parts=[],many=(n,one,more)=>`${whole(n)} ${n===1?one:more}`;
 if(b.paid)parts.push(`${many(b.paid,'pedido usa','pedidos usam')} o valor pago no extrato.`);
 if(b.expected)parts.push(`${many(b.expected,'pedido usa','pedidos usam')} o valor que o TikTok prevê pagar.`);
 if(orders.some(o=>o.ads_origin==='media'))parts.push(`Nos outros pedidos do TikTok ainda não pagos, entram ${pct(Math.round(b.extra*1000)/1000)} de anúncio e afiliado, a média dos pedidos recentes.`);
 if(orders.some(o=>o.channel==='TIKTOK'&&['extrato','prevista'].includes(o.fees_origin)))parts.push('No TikTok, os anúncios já estão dentro das taxas.');
 for(const [c,v] of Object.entries(b.spending||{}))if(v.total>0){const bonus=v.total-v.own;parts.push(`Anúncios ${c==='ML'?'do Mercado Livre':'da Shopee'}: ${brl(v.total)}${bonus>0.005?v.own>0.005?`, com ${brl(bonus)} pagos por bônus`:', pagos com bônus da plataforma, sem custo para você':''}.`)}
 if(s.samples)parts.push(`${many(s.samples,'amostra enviada','amostras enviadas')} a criadores ${s.samples===1?'custou':'custaram'} ${brl(s.samples_cost)} e ${s.samples===1?'entra':'entram'} no lucro.`);
 return parts.length?' '+parts.join(' '):'';
}
function reportView({summary:s,orders,basis}){
 if(!orders.length)return `<section class="card">${blank('Nenhum pedido neste período','Escolha um período maior ou confira se as plataformas estão conectadas.',goTo('connections','Ver conexões'))}</section>`;
 const pending=s.orders-s.complete;
 return `${parts('vendas',[['resumo','Resumo',`<div class="metrics">${metric('Faturamento',brl(s.revenue),`${whole(s.orders)} ${s.orders===1?'pedido':'pedidos'}${s.units?`, ${whole(s.units)} ${s.units===1?'produto':'produtos'}`:''}`)}${metric('Lucro',signed(s.profit),`Calculado em ${whole(s.complete)} de ${whole(s.orders)} pedidos`)}${metric('Margem sobre a venda',pct(s.margin),'Quanto sobra de cada real vendido')}${metric('Markup sobre o custo',pct(s.markup),'Lucro comparado ao custo do produto')}</div>
 ${pending?`<div class="notice sales-notice"><span>${icon('CircleAlert')}</span><div><strong>${whole(pending)} ${pending===1?'pedido ficou':'pedidos ficaram'} fora do lucro</strong><p>${Object.keys(s.situations).filter(k=>fixes[k]).map(k=>`${e(k)}: ${fixes[k]}`).join(' ')}</p>${Object.keys(s.situations).some(k=>/Custos e taxas/.test(fixes[k]||''))?goTo('setup','Corrigir em Custos e taxas'):''}</div></div>`:''}
 <div class="side-by-side">${paceCard(orders)}
 <section class="card"><div class="cardhead"><div><h2>Resultado por canal</h2><p>Toque para ver taxas, envio e custos.</p></div></div>${s.channels.map(c=>fold('canal-'+c.channel,`<span class="fold-main"><b>${brand(c.channel)}</b></span><span class="fold-nums"><span><small>Faturamento</small><b>${brl(c.revenue)}</b></span><span><small>Lucro</small><b>${signed(c.profit)}</b></span><span><small>Margem</small><b>${pct(c.margin)}</b></span></span>`,facts([['Pedidos',c.complete===c.orders?whole(c.orders):`${whole(c.complete)} de ${whole(c.orders)} no lucro`],['Produtos',whole(c.units)],['Taxas',brl(c.fees)],['Envio',brl(c.shipping)],['Custo',brl(c.cost)],['Imposto',brl(c.tax)],['Anúncios',brl(c.ads)]]))).join('')}<details class="fold fold-more fold-note"><summary>Como esta conta é feita</summary><p>Custos e lucro somam só os pedidos com todos os dados.${basisText(basis,s,orders)}</p></details></section></div>`],['pedidos','Pedidos',`<section class="card"><div class="cardhead"><div><h2>Pedidos</h2><p>Toque em um pedido para ver a conta completa.</p></div><button type="button" class="btn small" data-sales-export>${icon('Download')}<span>Baixar planilha</span></button></div>
 <div class="toolbar in-card" id="sales-bar">${searchBox('sales-search','Buscar pedido, produto ou SKU',e(search))}<select id="sales-sort" aria-label="Ordenar pedidos">${Object.entries(sorts).map(([k,[label]])=>`<option value="${k}" ${sort===k?'selected':''}>${label}</option>`).join('')}</select>${count(selectOrders(orders).length,'pedido','pedidos',Boolean(search.trim()||situation))}${clear(Boolean(search.trim()||situation))}</div>
 <div class="sales-filters" role="group" aria-label="Filtrar por situação"><button type="button" class="btn small ${situation?'':'primary'}" aria-pressed="${!situation}" data-sales-situation="">Todos (${orders.length})</button>${Object.entries(s.situations).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<button type="button" class="btn small ${situation===k?'primary':''}" aria-pressed="${situation===k}" data-sales-situation="${e(k)}">${e(k)} (${n})</button>`).join('')}</div>
 <div id="sales-orders">${orderRows(orders)}</div></section>`,whole(orders.length)],['ticket','Ticket médio','<div id="sales-mix"><p class="data-note" role="status">Calculando o ticket médio…</p></div>'],['cancelados','Cancelados',cancelView(orders,{title:brief,date}),whole(s.cancelled)]])}`;
}
function selectOrders(orders){
 const words=plain(search).split(/\s+/).filter(Boolean);
 const matches=o=>{const text=plain([o.external_id,o.number&&'#'+o.number,o.market_id,channelNames[o.channel],...o.items.flatMap(x=>[x.title,x.sku])].join(' '));return words.every(w=>text.includes(w))};
 return orders.filter(o=>(!situation||o.situation===situation)&&matches(o)).sort(sorts[sort][1]);
}
/** Título curto para a lista: tira o que é igual em todos os anúncios. O nome inteiro fica na janela. */
export const brief=text=>{const seen=new Set(),t=String(text||'').replace(/\b(jogos? (de )?(cama|len[çc]ol)|com el[áa]stico|c\/ el[áa]stico|malha|100% algod[ãa]o|(com )?\d (fronhas?|pe[çc]as)|fronhas? com z[íi]per|com z[íi]per|e renda|estampado floral|acabamento em renda)(?![\p{L}])/giu,' ').split(/[\s,]+/).filter(w=>{const k=w.toLowerCase();if(!w||w==='-'||seen.has(k))return false;seen.add(k);return true}).join(' ').replace(/(^|\s)(e|em|com|\.)(?=\s+(e|em|com|\.)(\s|$))/gi,'$1').replace(/\s+\.(?=\s|$)|\b(super macio|pr[áa]tico|dur[áa]vel)\.?(?![\p{L}])/giu,' ').replace(/estampado com estampa/i,'estampado').replace(/(casal|queen|king|solteiro)\s+(e|em|com)\s+/i,'$1 ').replace(/\s+\./g,' ').replace(/\s{2,}/g,' ').trim();return t?(/^(casal|queen|solteiro|king)/i.test(t)?'Lençol ':'')+t:String(text||'')};
/** Número da Olist; sem ele, o fim do número da plataforma. */
const short=o=>o.number?`<span class="order-id">#${e(o.number)}</span>`:`final ${e(String(o.external_id).slice(-4))}`;
function orderRows(orders){
 const shown=selectOrders(orders);
 if(!shown.length)return blank('Nenhum pedido com esses filtros','Mude a busca ou a situação escolhida.','<button type="button" class="btn small" data-sales-clear>Limpar filtros</button>');
 return list(shown.map(o=>{const first=o.items[0],more=o.items.length-1,units=o.items.reduce((t,x)=>t+Number(x.quantity),0);return item({title:first?e(brief(first.title)||first.sku||'Sem identificação'):e(o.external_id),sub:`${mark(o.channel,'is-small')}${short(o)} · ${date(o.ordered_at).slice(0,17).replace(/\/\d{4}/,'')}${units>1?` · ${whole(units)} produtos`:''}`,value:`<b>${brl(o.revenue)}</b>`,note:o.situation==='OK'?`lucro ${signed(o.profit)}`:tag(o.situation),
  sheet:`${o.situation==='OK'?'':`<p>${tag(o.situation)}</p>`}${facts([o.number&&['Pedido na Olist','#'+e(o.number)],['Pedido na plataforma',e(o.market_id||o.external_id)],['Plataforma',channelNames[o.channel]],['Data',date(o.ordered_at)],['Margem',pct(o.margin)]])}${o.items.length?`<h3>Produtos</h3><ul class="sheet-list">${o.items.map(x=>`<li><span>${whole(x.quantity)}× ${e(x.title||x.sku||'Sem identificação')}</span><small>${brl(x.unit_price)}</small></li>`).join('')}</ul>`:''}<h3>A conta</h3>${account(o)}`})}),10,'pedidos');
}
function orderSheet(orders){
 // Texto que começa como fórmula recebe apóstrofo para não ser executado na planilha.
 const cell=v=>{let t=String(v??'');if(/^[=+@\t\r]|^-(?![\d,]+$)/.test(t))t="'"+t;return /[;"\n\r]/.test(t)?'"'+t.replaceAll('"','""')+'"':t},n=(v,by=1)=>v===null?'':(Number(v)*by).toFixed(2).replace('.',',');
 return '\ufeff'+[['Pedido','Canal','Data','Produtos','Venda','Taxas','Envio','Custo','Imposto','Anúncios','Lucro','Margem (%)','Situação'],...selectOrders(orders).map(o=>[o.external_id,channelNames[o.channel],date(o.ordered_at),o.items.map(x=>`${whole(x.quantity)}x ${x.title||x.sku}`).join(' | '),n(o.revenue),n(o.fees),n(o.shipping),n(o.cost),n(o.tax_amount),n(o.ads_amount),n(o.profit),n(o.margin,100),o.situation])].map(row=>row.map(cell).join(';')).join('\r\n');
}
function account(o){
 const small=r=>[r.rate===undefined||r.rate===null?'':pct(r.rate),r.each?`${whole(r.units)} × ${brl(r.each)}`:'',r.note||''].filter(Boolean).join(', ');
 const line=r=>`<div class="${r.strong?'is-strong':''}${r.soft?'is-soft':''}"><dt>${r.label}${small(r)?`<small>${small(r)}</small>`:''}</dt><dd>${r.value===null||r.value===undefined?r.missing||'Falta informar':r.soft?brl(r.value):signed(r.value)}</dd></div>`;
 return `<dl class="sales-account">${statement(o).map(line).join('')}</dl>${fixes[o.situation]||notes[o.situation]?`<p class="data-note">${fixes[o.situation]||notes[o.situation]}</p>`:''}`;
}

function auditView({summary:s,rows}){
 const top='<div id="sales-leaks"><p class="data-note" role="status">Calculando onde o dinheiro vaza…</p></div>',prices='<div id="sales-prices"><p class="data-note" role="status">Calculando os preços…</p></div>',split=pay=>parts('auditoria',[['vaza','Onde vaza',top],['precos','Preço sugerido',prices],['repasses','Repasses',pay]]);
 if(!rows.length)return split(`<section class="card">${blank('Nada para auditar neste período','Escolha um período maior ou confira se as plataformas estão conectadas.',goTo('connections','Ver conexões'))}</section>`);
 const issues=rows.filter(r=>!['Conferido','A receber','Cancelado','Sem extrato'].includes(r.finding)),shown=situation==='all'?rows:issues;
 return split(`<div class="metrics">${metric('Deveria receber',brl(s.expected),`${whole(s.compared)} pedidos com repasse`)}${metric('Recebido',brl(s.received),`${whole(s.waiting)} ainda a receber${s.unseen?`, ${whole(s.unseen)} sem extrato para conferir`:''}`)}${metric('Diferença',signed(s.difference),'Recebido menos esperado')}${metric('Casos em aberto',whole(s.open),`${whole(s.issues)} divergências no período`)}</div>
 <section class="card"><div class="cardhead"><div><h2>${situation==='all'?'Todos os pedidos':'O que precisa de verificação'}</h2><p>Pedidos conferidos não aparecem na lista de verificação.</p></div><button type="button" class="btn small" data-sales-situation="${situation==='all'?'':'all'}">${situation==='all'?'Ver só divergências':'Ver todos'}</button></div>
 ${shown.length?table([['Pedido'],['Esperado',1],['Recebido',1],['Diferença',1],['Resultado'],['Conferência']],shown.slice(0,200).map(r=>`<tr><td><b>${e(r.external_id)}</b><small>${mark(r.channel,'is-small')}${channelNames[r.channel]} · ${date(r.ordered_at||r.last_release)}</small></td><td class="right">${brl(r.expected)}${r.deduction?`<small>já sem ${brl(r.deduction)} de anúncio e afiliado</small>`:''}</td><td class="right">${brl(r.received)}</td><td class="right">${signed(r.difference)}</td><td>${tag(r.finding)}</td><td><form class="sales-review" data-channel="${r.channel}" data-external="${e(r.external_id)}"><select name="status" aria-label="Conferência do pedido ${e(r.external_id)}">${Object.entries(reviews).map(([k,v])=>`<option value="${k}" ${r.review_status===k?'selected':''}>${v}</option>`).join('')}</select><input name="note" maxlength="2000" placeholder="Anotação" aria-label="Anotação do pedido ${e(r.external_id)}" value="${e(r.review_note||'')}"><button class="btn small">Salvar</button><p class="sales-error" role="alert" hidden></p></form></td></tr>`)):blank('Nenhuma divergência','Os repasses recebidos batem com o esperado.')}${shown.length>200?`<p class="data-note sales-foot">Mostrando 200 de ${whole(shown.length)}.</p>`:''}</section>`);
}

const hour=h=>String(h).padStart(2,'0')+'h';
// A plataforma escolhida vale para a tela inteira. "Todas" soma os valores.
let adChannel=remember('ads-channel')||ALL;if(adChannel!==ALL&&!channelNames[adChannel])adChannel=ALL;
const inside=c=>c===ALL?'somando todas as plataformas':c==='ML'?'no Mercado Livre':c==='SHOPEE'?'na Shopee':'no TikTok Shop';
function adTabs(rows){
 return `<div class="tabs ad-channels" role="group" aria-label="Plataforma">${[ALL,...Object.keys(channelNames)].map(c=>`<button type="button" data-ad-channel="${c}" aria-pressed="${c===adChannel}" class="${c===adChannel?'selected':''} tab-${c}">${c===ALL?'Todas':`${mark(c)}${channelNames[c]}`} <small>(${whole(pick(rows,c).length)})</small></button>`).join('')}</div>`;
}
function hoursCard(all){
 if(!all)return '';
 const joined=adChannel===ALL,h=joined?joinHours(all):all[adChannel];if(!h)return '';
 const b=h.best,within=x=>b&&x.hour>=b.start&&x.hour<b.end,where=inside(adChannel);
 const text=!b?`Ainda faltam vendas para apontar um horário com segurança. São ${whole(h.sales)} com hora certa nos últimos 60 dias; o mínimo é 30.${adChannel==='ML'?'':' Planilha que só traz a data, sem a hora, não entra nesta conta.'}`:b.source==='ads'?`Cada R$ 1 investido nesse horário trouxe ${brl(b.roas)} em vendas. No dia todo, a média é ${brl(h.roas)}.`:`Saem ${Math.round(b.share*100)}% das suas vendas nessas 3 horas, ${where}.`;
 const chart=bars(h.hours.map(x=>({value:Number(x.sales),label:hour(x.hour),mark:[0,6,12,18,23].includes(x.hour),strong:within(x),title:`${hour(x.hour)}: ${whole(x.sales)} ${Number(x.sales)===1?'venda':'vendas'}${Number(x.spend)?`, ${brl(x.spend)} em anúncios`:''}`})),`Vendas por hora do dia, ${where}, nos últimos 60 dias`);
 const title=!b?'Melhor horário para aumentar a verba':joined?`Horário que mais vende: das ${hour(b.start)} às ${hour(b.end)}`:`Melhor horário para aumentar a verba: das ${hour(b.start)} às ${hour(b.end)}`;
 const foot=joined?'Cada plataforma tem o seu melhor horário. Para mudar a verba, abra a aba dela.':b?`O aviso chega às ${hour(b.start)} nos aparelhos cadastrados em Ajustes. Depois das ${hour(b.end)}, volte a verba ao normal.`:'Quando houver um horário seguro, o aviso chega sozinho.';
 return `<section class="card cardpad hours" id="hours-card"><h2>${title}</h2><p class="subtitle">${text}</p>${Number(h.sales)?`${chart}<p class="data-note">Vendas por hora, ${where}, últimos 60 dias.</p><details><summary>Ver os números</summary>${table([['Hora'],['Vendas',1],['Gasto em anúncios',1],['Vendas pelos anúncios',1]],h.hours.filter(x=>Number(x.sales)||Number(x.spend)).map(x=>`<tr><td>${hour(x.hour)}</td><td class="right">${whole(x.sales)}</td><td class="right">${brl(x.spend)}</td><td class="right">${brl(x.revenue)}</td></tr>`))}</details>`:''}<p class="data-note">${foot}</p></section>`;
}
const kinds={DEAL:'Campanha tradicional',MARKETPLACE_CAMPAIGN:'Com ajuda do Mercado Livre',DOD:'Oferta do dia',LIGHTNING:'Oferta relâmpago',SMART_LIGHTNING:'Relâmpago com ajuda',PRICE_DISCOUNT:'Desconto individual',PRE_NEGOTIATED:'Desconto combinado',SELLER_CAMPAIGN:'Campanha sua',SMART:'Com ajuda do Mercado Livre',PRICE_MATCHING:'Preço competitivo',UNHEALTHY_STOCK:'Liquidação do Full'};
const levels=['Alto','Médio','Baixo','Dá prejuízo','Sem custo','Sem imposto','Sem histórico'],impact={Alto:'Impacto alto',Médio:'Impacto médio',Baixo:'Impacto baixo'};
const why={'Sem custo':'Informe o custo do produto em Custos e taxas.','Sem imposto':'Informe o imposto em Custos e taxas.','Sem histórico':'Este anúncio ainda não vendeu, então não dá para saber a tarifa e o envio.','Dá prejuízo':'Não entre com este preço.'};
function effort(r){
 if(why[r.level])return why[r.level];
 if(Number(r.growth||0)<=1)return 'Você ganha por peça o mesmo que hoje, ou mais.';
 const extra=`Para ganhar o mesmo que hoje, venda ${Math.ceil((r.growth-1)*100)}% a mais`;
 return Number(r.units)?`${extra}: ${whole(Math.ceil(r.units*r.growth))} peças por mês em vez de ${whole(r.units)}.`:extra+'.';
}
// Resultados dia a dia: buscados só quando a campanha é aberta.
const dayName=d=>new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',timeZone:'UTC'}).format(new Date(d)).replace('.','');
const adDays=rows=>rows.length?rows.map(d=>`<div><span>${d.period_start&&d.period_start!==d.day?`${dayName(d.period_start)} a ${dayName(d.day)}`:dayName(d.day)}</span><span>${whole(d.clicks)} ${Number(d.clicks)===1?'clique':'cliques'}</span><span>${brl(d.spend)} investidos</span><b>${brl(d.revenue)} em vendas</b></div>`).join(''):'<p class="data-note">Sem gasto dia a dia neste período.</p>';
let promoChannel='';
const central={channel:'',high:false};
function promotionsView(d){
 const rows=enrich(d.rows,d.base);
 promoChannel||=rows.length?'ML':'SHOPEE';
 return `<div class="tabs promo-channels" role="group" aria-label="Plataforma">${Object.entries(channelNames).map(([id,name])=>`<button type="button" data-promo-channel="${id}" aria-pressed="${id===promoChannel}" class="${id===promoChannel?'selected':''} tab-${id}">${mark(id)}${name}</button>`).join('')}</div>${promoChannel==='ML'?invitesView(rows):promoTester(promoChannel)}`;
}
/** As ofertas da plataforma vêm antes das campanhas da própria loja. */
function byPromotion(rows){
 const found=new Map();for(const r of rows){const id=r.kind==='LIGHTNING'?r.kind:r.promotion_id;if(!found.has(id))found.set(id,{id:'i-'+id,...titleOf(r,kinds),own:/^SELLER/.test(r.kind),kind:kinds[r.kind]||'Promoção',rows:[]});found.get(id).rows.push(r)}
 return [...found.values()].sort((a,b)=>a.own-b.own).map(g=>{const until=g.rows.map(r=>r.deadline_at||r.ends_at).filter(Boolean).sort()[0];return {...g,when:`${g.also?`${e(g.also)} · `:''}${e(g.kind)}${until?` · até ${date(until).slice(0,10)}`:''}`}});
}
function invitesView(rows){
 if(!rows.length)return `<section class="card">${blank('Nenhuma promoção encontrada','Os convites do Mercado Livre aparecem aqui depois da conexão.',goTo('connections','Ver conexões'))}</section>`;
 const order=(a,b)=>levels.indexOf(a.level)-levels.indexOf(b.level)||Number(a.growth||0)-Number(b.growth||0)||b.discount-a.discount,open=situation!=='joined',joined=rows.filter(r=>r.status!=='candidate'),invites=rows.filter(r=>r.status==='candidate'),shown=(open?invites:joined).sort(order),high=invites.filter(r=>r.level==='Alto');
 return `<div class="metrics">${metric('Convites abertos',whole(invites.length),'Você ainda pode entrar')}${metric('Impacto alto',whole(high.length),'Comece por estes')}${metric('Dão prejuízo',whole(rows.filter(r=>r.level==='Dá prejuízo').length),'Evite ou saia')}${metric('Você participa',whole(joined.length),'Ativas ou programadas')}</div>
 <div class="central-bar"><h2>${open?'Convites':'Promoções em que você está'}</h2><button type="button" class="btn small" data-sales-situation="${open?'joined':''}">${open?'Ver as que participo':'Ver convites'}</button></div>
 ${shown.length?byPromotion(shown).map(g=>offerFold(g)).join(''):`<section class="card">${blank(open?'Nenhum convite aberto':'Você não está em nenhuma promoção',open?'Novos convites aparecem aqui.':'Veja os convites abertos.')}</section>`}`;
}

function adsView({rows:every,hours}){
 const rows=pick(every,adChannel),s=adSummary(rows),joined=adChannel===ALL,used=Object.keys(channelNames).filter(c=>pick(every,c).length);
 const numbers=`<div class="metrics">${metric('Investido',brl(s.spend),joined?'Soma de todas as plataformas':`Só ${inside(adChannel)}`)}${metric('Vendas atribuídas',brl(s.revenue),joined?'Segundo as plataformas':'Segundo a plataforma')}${metric('ACOS',pct(s.acos),'Gasto dividido pelas vendas')}${metric('Campanhas no vermelho',whole(s.losing),`ROAS geral ${ratio(s.roas)}`)}</div>`,top=adTabs(every);
 const split=joined&&used.length?`<section class="card"><div class="cardhead"><h2>Por plataforma</h2></div>${table([['Plataforma'],['Campanhas',1],['Investido',1],['Vendas',1],['ACOS',1],['ROAS',1]],[...used.map(c=>{const x=adSummary(pick(every,c));return `<tr><td><b>${brand(c)}</b></td><td class="right">${whole(x.campaigns)}</td><td class="right">${brl(x.spend)}</td><td class="right">${brl(x.revenue)}</td><td class="right">${pct(x.acos)}</td><td class="right">${ratio(x.roas)}</td></tr>`}),`<tr class="total-row"><td><b>Todas</b></td><td class="right">${whole(s.campaigns)}</td><td class="right">${brl(s.spend)}</td><td class="right">${brl(s.revenue)}</td><td class="right">${pct(s.acos)}</td><td class="right">${ratio(s.roas)}</td></tr>`])}</section>`:'';
 if(!rows.length)return `${top}${numbers}<section class="card">${blank(joined?'Nenhuma campanha neste período':`Nenhuma campanha ${inside(adChannel)} neste período`,'Envie a planilha de anúncios em Integrações, ou escolha um período maior.',goTo('connections','Enviar planilha'))}</section>${hoursCard(hours)}`;
 return `${top}${parts('anuncios',[['campanhas','Campanhas',`${numbers}${s.includes_organic?`<div class="notice sales-notice"><span>${icon('Info')}</span><div><strong>O retorno do TikTok parece maior do que é</strong><p>As campanhas GMV Max somam vendas orgânicas. Por isso, aparecem como “Lucro a confirmar”.</p></div></div>`:''}
 ${rows.some(r=>r.period_start&&r.period_start<period.from)?`<div class="notice sales-notice"><span>${icon('Info')}</span><div><strong>Parte do gasto é de antes do período escolhido</strong><p>Planilha sem dia a dia conta o gasto inteiro no último dia. Aqui entra gasto desde ${date(rows.filter(r=>r.period_start).map(r=>r.period_start).sort()[0]+'T12:00:00-03:00')}. Para separar certo, baixe o relatório dia a dia.</p></div></div>`:''}<section class="card"><div class="cardhead"><div><h2>Campanhas</h2><p>O ACOS máximo é a sua margem no canal antes dos anúncios. Acima dele, a campanha perde dinheiro.</p></div></div><div class="ad-list">${rows.map(r=>[r,every.indexOf(r)]).map(([r,i])=>`<article class="ad-row"><button type="button" class="ad-head" aria-expanded="false" aria-controls="ad-${i}" data-ad="${i}"><span class="ad-name"><b>${e(r.name||r.campaign_id)}</b><small>${mark(r.channel,'is-small')}${channelNames[r.channel]}${r.status==='active'?'':r.status==='paused'?' · pausada':' · encerrada'}</small></span><span class="ad-num"><small>Investido</small>${brl(r.spend)}</span><span class="ad-num"><small>Vendas</small>${brl(r.revenue)}</span><span class="ad-num"><small>Resultado</small>${signed(r.result)}</span>${tag(r.situation)}<span class="ad-more"><em>Ver resultados diários</em>${icon('ChevronDown')}</span></button>
 <div class="ad-panel" id="ad-${i}" hidden><dl class="ad-facts">${[['Pedidos',whole(r.orders)],['Custo por clique',brl(r.cpc)],['ACOS',pct(r.acos)],['ACOS máximo',pct(r.break_even_acos)]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl><div class="ad-days" role="region" tabindex="0" aria-label="Resultados diários de ${e(r.name||r.campaign_id)}"></div></div></article>`).join('')}</div></section>`,whole(rows.length)],['plataformas','Por plataforma',split],['horario','Melhor horário',hoursCard(hours)]])}`;
}

function setupView({costs,fees,params}){
 const p=params[0]||{},missing=costs.filter(c=>c.cost===null).length,first=isoDay(new Date()).slice(0,8)+'01';
 const steps=[['Informar o imposto sobre a venda',p.tax!==undefined&&p.tax!==null],['Preencher as taxas da Shopee e do TikTok Shop',fees.length>0],[`Informar o custo dos produtos${missing?` (faltam ${whole(missing)} de ${whole(costs.length)})`:''}`,costs.length>0&&!missing]],ready=steps.filter(x=>x[1]).length;
 const input=(name,label,value,extra='',hint='')=>`<div><label for="sales-${name}">${label}</label><input id="sales-${name}" name="${name}" inputmode="decimal" value="${e(value)}" ${extra}>${hint?`<p class="hint">${hint}</p>`:''}</div>`;
 return `${ready<steps.length?`<section class="card cardpad sales-steps"><h2>Para o lucro ser calculado</h2><p class="subtitle">${ready} de ${steps.length} etapas prontas.</p><ul>${steps.map(([label,done])=>`<li class="${done?'done':''}">${icon(done?'CircleCheck':'CircleAlert')}<span>${label}</span><b>${done?'Pronto':'Falta'}</b></li>`).join('')}</ul></section>`:''}${parts('custos',[['taxas','Imposto e taxas',`<div class="grid2 sales-setup"><section class="card cardpad"><h2>Imposto e metas</h2><form id="sales-params" novalidate><div class="formgrid">${input('tax','Imposto sobre a venda (%)',percent(p.tax),'placeholder="Falta informar"','Sem ele, o lucro não é calculado.')}${input('min_margin','Margem mínima sobre a venda (%)',percent(p.min_margin))}${input('ads','Anúncios, média sobre a venda (%)',percent(p.ads??0))}${input('payout_days','Prazo do repasse (dias)',p.payout_days??30,'required')}${input('audit_tolerance','Diferença aceita por pedido (R$)',String(p.audit_tolerance??1).replace('.',','),'required')}<div><label for="sales-valid">Vale desde</label><input id="sales-valid" type="date" name="valid_from" value="${first}" required><p class="hint">Pedidos anteriores mantêm a regra antiga.</p></div></div><p class="sales-error" role="alert" hidden></p><div class="formactions"><button class="btn primary">Salvar</button></div></form></section>
 <section class="card cardpad"><h2>Taxas das plataformas</h2>${fees.length?table([['Canal'],['A partir de',1],['Comissão',1],['Taxa fixa',1],['Envio',1],['Desde']],fees.map(f=>`<tr><td>${brand(f.channel)}</td><td class="right">${brl(f.min_price)}</td><td class="right">${pct(f.commission)}</td><td class="right">${brl(f.fixed_fee)}</td><td class="right">${Number(f.program_rate)?pct(f.program_rate):'—'}</td><td>${f.valid_from.slice(2).split('-').reverse().join('/')}${f.valid_from>daysAgo(0)?'<small>ainda vai valer</small>':''}</td></tr>`)):`<p class="subtitle">Comece pelas tabelas publicadas da Shopee (CNPJ) e do TikTok Shop. Confira no painel do vendedor.</p><form id="sales-defaults"><label class="sales-check"><input type="checkbox" name="program" checked> Participo do programa de envio do TikTok Shop (6%)</label><div class="formactions"><button class="btn primary">Preencher taxas</button></div></form>`}<p class="data-note">A taxa do Mercado Livre vem de cada pedido.</p></section></div>`],['produtos','Custo dos produtos',`<section class="card"><div class="cardhead"><div><h2>Custo dos produtos</h2><p>${missing?`${whole(missing)} de ${whole(costs.length)} produtos sem custo. Informe o custo total, com a embalagem. Tecle Enter para salvar e ir ao próximo.`:'Todos os produtos têm custo.'}</p></div></div>${costs.length?table([['Produto'],['Custo atual',1],['Novo custo']],[...costs].sort((a,b)=>(a.cost!==null)-(b.cost!==null)).map(c=>`<tr><td><b>${e(c.description)}</b><small>${e(c.sku)}</small></td><td class="right">${c.cost===null?tag('Sem custo'):brl(c.cost)}</td><td><form class="sales-cost" data-product="${e(c.product_id)}" novalidate><input name="cost" inputmode="decimal" placeholder="0,00" aria-label="Novo custo de ${e(c.description)}" required><input type="date" name="valid_from" value="${daysAgo(0)}" aria-label="Vale desde, ${e(c.description)}" required><button class="btn small">Salvar</button><p class="sales-error" role="alert" hidden></p></form></td></tr>`)):blank('Nenhum produto cadastrado','Cadastre os produtos para informar os custos.')}</section>`,missing?`faltam ${whole(missing)}`:whole(costs.length)],['mudancas','Últimas mudanças','<div id="setup-history"><p class="data-note" role="status">Buscando as mudanças…</p></div>']])}`;
}

function connectionsView({connections}){
 const about={ML:'Pedidos, tarifa, envio, anúncios e promoções.',SHOPEE:'Pedidos, taxas, repasses e anúncios.',TIKTOK:'Pedidos, taxas, repasses e anúncios.'},states={connected:['Conectado','good'],expired:['Precisa entrar de novo','bad'],error:['Com erro','bad']};
 return `<div class="sales-connections">${Object.entries(channelNames).map(([id,name])=>{const c=connections.find(x=>x.channel===id),[label,tone]=c?states[c.status]:['Não conectado','neutral'];return `<section class="card cardpad conn conn-${id}"><div class="sales-connection-head">${mark(id,'is-big')}<h2>${name}</h2><span class="sales-tag ${tone}">${label}</span></div><p class="subtitle">${about[id]}</p>${c?`<dl class="sales-account"><div><dt>Conta</dt><dd>${e(c.account_name||'Sem nome')}</dd></div><div><dt>Última atualização</dt><dd>${c.last_sync_at?date(c.last_sync_at):'Ainda não buscou dados'}</dd></div></dl>${c.last_error?`<p class="sales-error">${e(c.last_error)}</p>`:''}`:`<p class="data-note">${id==='ML'?'Disponível depois que o Mercado Livre aprovar o cadastro.':'Enquanto a plataforma não libera o acesso, envie a planilha abaixo.'}</p>`}${id==='ML'?`<div class="formactions">${c&&c.status!=='expired'?'<button type="button" class="btn" data-sales-link="sync">Buscar agora</button>':`<button type="button" class="btn primary" data-sales-link="connect">${c?'Entrar de novo':'Conectar'}</button>`}</div>`:''}</section>`}).join('')}<section class="card cardpad" id="olist-card"><div class="sales-connection-head"><h2>Olist</h2><span class="sales-tag neutral">Conferindo</span></div><p class="subtitle">Pedidos para enviar, prazos e estoque.</p></section></div><div id="sales-sheets"></div>`;
}
async function showOlist(card){
 try{const {status}=await request('ops/alerts');if(!card.isConnected)return;const on=status.olist_connected;
  card.classList.add('conn','conn-OLIST');card.innerHTML=`<div class="sales-connection-head">${mark('OLIST','is-big')}<h2>Olist</h2><span class="sales-tag ${on?'good':'bad'}">${on?'Conectado':'Desconectado'}</span></div><p class="subtitle">Pedidos para enviar, prazos e estoque.</p><dl class="sales-account"><div><dt>Última atualização</dt><dd>${status.last_poll_at?date(status.last_poll_at):'Ainda não buscou dados'}</dd></div></dl>${status.last_error?`<p class="sales-error">${e(status.last_error)}</p>`:''}<div class="formactions">${on?'<button type="button" class="btn" data-olist="check-now">Buscar agora</button>':'<button type="button" class="btn primary" data-olist="connect">Conectar</button>'}</div>`;
 }catch(error){if(card.isConnected)card.querySelector('.sales-tag').textContent='Sem resposta'}
}

// Abre uma área já filtrada; usada pelos atalhos da tela inicial.
export function openSales(id,filter='',part=''){if(part)showPart(...part.split(':'));tab=id;situation=filter;search='';remember('tab',id);window.dispatchEvent(new CustomEvent('icomm:navigate',{detail:{route:areaOf(id)}}))}

/** "Ver lucro" do aviso de venda: abre os pedidos dos últimos 7 dias, com o mais novo em cima. */
function openProfit(){tab='report';situation='';search='';sort='recent';preset='6';showPart('vendas','pedidos')}
// Volta da página do Mercado Livre: abre Conexões e limpa o endereço.
{const opened=new URLSearchParams(location.search).get('tab');if(opened==='anuncios')tab='ads';if(opened==='recuperar')tab='recovery';if(opened==='lucro')openProfit()}
window.addEventListener('icomm:navigate',event=>{if(event.detail?.area==='anuncios')tab='ads';if(event.detail?.area==='recuperar')tab='recovery';if(event.detail?.area==='lucro')openProfit()});
let returned=new URLSearchParams(location.search).get('conexao')||'';
export const firstRoute=returned?'connections':'';
if(returned){tab='connections';history.replaceState(null,'',location.pathname+location.hash)}

export function mountSales(root,toast){
 const $=q=>root.querySelector(q),content=$('#sales-content'),form=$('#sales-period'),status=$('#sales-status');
 const views={report:reportView,products:d=>productsView(d,{metric,blank,goTo}),cash:d=>cashView(cashFlow(d.orders,d.lines,daysAgo(0),d.idle),{metric,blank}),audit:auditView,ads:adsView,recovery:()=>'<div id="ad-recovery"></div>',promotions:promotionsView,center:d=>centralView(d,central,{metric,blank,goTo}),setup:setupView,connections:connectionsView};
 let leaving=null,failed=false;
 const paint=()=>{if(!data)return;content.innerHTML=views[tab](data);if(tab==='connections'){mountSheets($('#sales-sheets'),toast);showOlist($('#olist-card'))}if(tab==='promotions'&&promoChannel!=='ML')mountTester($('#promo-test'));if(tab==='setup'){const mine=data,box=$('#setup-history'),none='<p class="data-note">Nenhuma mudança registrada ainda.</p>';request('sales/changes').then(r=>{if(data===mine)box.innerHTML=historyView(r.rows)||none}).catch(()=>{if(data===mine)box.innerHTML='<p class="data-note">Não foi possível buscar as mudanças.</p>'})}if(tab==='recovery'){const mine=data;mountRecovery($('#ad-recovery'),toast,()=>data===mine,mine)}if(tab==='audit'){const mine=data;showLeaks(root,mine,()=>data===mine)}if(tab==='report'&&data.orders.length){const mine=data;compare(root,data.summary,()=>data===mine);showMix(root,mine,()=>data===mine)}};
 listenProducts(root,()=>data.rows);
 const paintHelp=()=>{$('#sales-help dl').innerHTML=help[tab].map(([term,text])=>`<div><dt>${term}</dt><dd>${text}</dd></div>`).join('')};
 const fail=(box,text,field)=>{box.textContent=text;box.hidden=false;if(field){field.setAttribute('aria-invalid','true');field.focus()}};
 const clean=f=>{for(const x of f.querySelectorAll('[aria-invalid]'))x.removeAttribute('aria-invalid');const box=f.querySelector('.sales-error');if(box)box.hidden=true};
 const submitButton=f=>f.querySelector('button:not([type=button])');
 const load=async()=>{
  const current=++sequence;data=null;status.textContent='Buscando dados…';content.innerHTML='<section class="card cardpad sales-loading" aria-hidden="true"><i></i><i></i><i></i></section>';
  try{const result=await request('sales/'+tab+(dated(tab)?'?'+new URLSearchParams(period):''));if(current!==sequence||!root.isConnected)return;data=result;paint();enter(content);stagger(content.querySelectorAll('.metric'));if(failed){failed=false;window.dispatchEvent(new CustomEvent('icomm:data-mode',{detail:{offline:false}}))}status.textContent=`Atualizado às ${clock()}`}
  catch(error){if(current===sequence&&root.isConnected){failed=true;status.textContent='Não foi possível atualizar.';content.innerHTML=`<div class="errorbox sales-retry" role="alert"><p>${e(error.message)}</p><button type="button" class="btn small" data-sales-retry>Tentar de novo</button></div>`}}
 };
 const open=id=>{
  if(!areas[area].includes(id)){openSales(id);return}
  tab=id;remember('tab-'+area,id);situation='';search='';leaving=null;remember('tab',tab);
  for(const button of root.querySelectorAll('.tabs [data-sales-tab]')){const on=button.dataset.salesTab===tab;button.classList.toggle('selected',on);button.setAttribute('aria-pressed',String(on))}
  form.hidden=!dated(tab);paintHelp();load();
 };
 const unsaved=()=>Boolean(content.querySelector('form[data-changed]'));
 const custom=()=>form.classList.toggle('is-custom',form.elements.preset.value===''),syncPreset=()=>{preset=presets.find(n=>{const x=presetSpan(n);return x.from===period.from&&x.to===period.to})||'';form.elements.preset.value=preset;custom()};
 form.elements.preset.addEventListener('change',()=>{const n=form.elements.preset.value;custom();if(n==='')return;const x=presetSpan(n);form.elements.from.value=x.from;form.elements.to.value=x.to;remember('days',n);form.requestSubmit()});
 root.addEventListener('input',event=>{
  const f=event.target.closest('form');
  if(f&&f!==form&&!['sales-defaults','sheet-form'].includes(f.id)){f.dataset.changed='1';leaving=null;delete f.dataset.confirm;clean(f);submitButton(f).textContent='Salvar'}
  if(event.target.id==='sales-search'){search=event.target.value;$('#sales-orders').innerHTML=orderRows(data.orders);sync($('#sales-bar'),{n:selectOrders(data.orders).length,one:'pedido',many:'pedidos',on:Boolean(search.trim()||situation)})}
 });
 root.addEventListener('change',event=>{if(event.target.id==='sales-sort'){sort=event.target.value;$('#sales-orders').innerHTML=orderRows(data.orders)}});
 root.addEventListener('click',async event=>{
  const hit=q=>event.target.closest(q),selected=hit('[data-sales-tab]'),filter=hit('[data-sales-situation]'),undo=hit('[data-sales-undo]');
  if(selected){
   const id=selected.dataset.salesTab;
   if(unsaved()&&leaving!==id){leaving=id;toast('Há valores que não foram salvos. Salve ou toque de novo para descartar.',true);return}
   open(id);
  }else if(hit('[data-sales-link]')){
   const button=hit('[data-sales-link]'),action=button.dataset.salesLink,text=button.textContent;button.disabled=true;button.textContent=action==='sync'?'Buscando…':'Abrindo…';
   try{
    const result=await request('sales/'+action,{});
    if(action==='connect'){location.assign(result.url);return}
    if(result.error)throw new Error(result.error);
    toast(result.skipped?'Já existe uma busca em andamento.':result.complete?'Dados do Mercado Livre atualizados.':'Parte dos dados chegou. O restante vem nas próximas buscas.');load();
   }catch(error){toast(error.message,true);button.disabled=false;button.textContent=text}
  }else if(hit('[data-olist]')){
   const button=hit('[data-olist]'),action=button.dataset.olist,text=button.textContent;button.disabled=true;button.textContent=action==='connect'?'Abrindo…':'Buscando…';
   try{if(action==='connect'){location.assign((await request('ops/olist',{action})).url);return}await request('ops/push',{action});toast('Olist atualizada.');showOlist($('#olist-card'))}
   catch(error){toast(error.message,true);button.disabled=false;button.textContent=text}
  }else if(hit('[data-sales-retry]'))load();
  else if(hit('[data-ad]')){
   const head=hit('[data-ad]'),panel=root.querySelector('#ad-'+head.dataset.ad),opening=head.getAttribute('aria-expanded')!=='true',box=panel.querySelector('.ad-days');
   head.setAttribute('aria-expanded',String(opening));head.querySelector('.ad-more em').textContent=opening?'Ocultar resultados':'Ver resultados diários';
   if(opening&&!box.dataset.ready){
    const r=data.rows[Number(head.dataset.ad)];head.setAttribute('aria-busy','true');
    try{const {days}=await request('sales/ad-days?'+new URLSearchParams({...period,channel:r.channel,campaign:r.campaign_id}));box.innerHTML=adDays(days);box.dataset.ready='1'}
    catch(error){box.innerHTML=`<p class="sales-error">${e(error.message)}</p>`}
    head.removeAttribute('aria-busy');if(head.getAttribute('aria-expanded')!=='true')return;
   }
   expand(panel,opening);
  }
  else if(hit('[data-ad-channel]')){adChannel=hit('[data-ad-channel]').dataset.adChannel;remember('ads-channel',adChannel);paint();const box=content.querySelector('.ad-channels'),chosen=$(`[data-ad-channel=${adChannel}]`);enter(content);chosen.focus({preventScroll:true});box.scrollLeft=chosen.offsetLeft-box.offsetLeft-20}
  else if(hit('[data-promo-channel]')){promoChannel=hit('[data-promo-channel]').dataset.promoChannel;situation='';paint();$(`[data-promo-channel=${promoChannel}]`).focus()}
  else if(hit('[data-central-channel]')){central.channel=hit('[data-central-channel]').dataset.centralChannel;central.high=false;paint();$(`[data-central-channel=${central.channel}]`).focus()}
  else if(hit('[data-central-high]')){central.high=!central.high;paint();$('[data-central-high]')?.focus()}
  else if(hit('[data-sales-clear],[data-clear]')){situation='';search='';paint();$('#sales-search').focus()}
  else if(hit('[data-sales-export]')){
   const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([orderSheet(data.orders)],{type:'text/csv;charset=utf-8'}));link.download=`vendas-${period.from}-a-${period.to}.csv`;link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),1000);toast('Planilha baixada com os pedidos da lista.');
  }else if(filter){
   if(unsaved()){toast('Salve a conferência antes de mudar a lista.',true);return}
   situation=filter.dataset.salesSituation;paint();const buttons=[...root.querySelectorAll('[data-sales-situation]')];(buttons.find(x=>x.dataset.salesSituation===situation)||buttons[0])?.focus();
  }else if(undo){
   undo.disabled=true;
   try{const {path,body,shown}=JSON.parse(undo.dataset.salesUndo);await request('sales/'+path,body);toast('Alteração desfeita.');
    if(!unsaved()){await load();return}
    // Outro campo ainda não foi salvo: atualiza só esta linha, sem recarregar a tela.
    if(path==='cost-undo'){data.costs.find(c=>c.product_id===body.product_id).cost=shown;undo.closest('tr').children[1].innerHTML=shown===null?tag('Sem custo'):brl(shown)}
    else{const f=undo.closest('form'),row=data.rows.find(r=>r.external_id===body.external_id&&r.channel===body.channel);Object.assign(row,{review_status:body.status,review_note:body.note});f.elements.status.value=body.status;f.elements.note.value=body.note}
    undo.remove()}
   catch(error){toast(error.message,true);undo.disabled=false}
  }
 });
 const offerUndo=(f,path,body,shown=null)=>{f.querySelector('[data-sales-undo]')?.remove();f.insertAdjacentHTML('beforeend',`<button type="button" class="btn small" data-sales-undo="${e(JSON.stringify({path,body,shown}))}">Desfazer</button>`)};
 // Devolve o número digitado, '' quando opcional e vazio, ou null quando há erro já explicado no campo.
 const value=(f,name,label,min,max,optional=false)=>{
  const field=f.elements[name],text=field.value.trim().replace(/^R\$\s*/,''),n=Number(numeric(text));
  if(!text&&optional)return '';
  const problem=!text?'preencha este campo.':!Number.isFinite(n)?'use só números, como 32,50.':n<min||n>max?`use um valor entre ${new Intl.NumberFormat('pt-BR').format(min)} e ${new Intl.NumberFormat('pt-BR').format(max)}.`:'';
  if(problem){fail(f.querySelector('.sales-error'),`${label}: ${problem}`,field);return null}
  return numeric(text);
 };
 const readParams=f=>{
  const body={valid_from:f.elements.valid_from.value};
  for(const [name,label,min,max,optional] of [['tax','Imposto',0,100,true],['min_margin','Margem mínima',-100,100,true],['ads','Anúncios',0,100,true],['payout_days','Prazo do repasse',1,120],['audit_tolerance','Diferença aceita',0,1000000]]){
   const typed=value(f,name,label,min,max,optional);if(typed===null)return null;
   body[name]=['tax','min_margin','ads'].includes(name)?share(typed):typed;
  }
  return body;
 };
 root.addEventListener('submit',async event=>{
  // O formulário é tratado aqui; o ouvinte geral do aplicativo não deve recebê-lo.
  event.preventDefault();event.stopPropagation();
  const f=event.target,button=submitButton(f);if(button.disabled)return;clean(f);
  if(f===form){
   const from=f.elements.from,to=f.elements.to,box=$('#sales-period-error'),days=(new Date(to.value)-new Date(from.value))/86400000;
   if(!from.value||!to.value)fail(box,'Escolha a data inicial e a final.',from.value?to:from);
   else if(days<0)fail(box,'A data final não pode ser antes da inicial.',to);
   else if(days>366)fail(box,'Escolha no máximo um ano por vez.',from);
   else if(unsaved())toast('Salve a conferência antes de mudar o período.',true);
   else{Object.assign(period,{from:from.value,to:to.value});syncPreset();load()}
   return;
  }
  if(f.elements.valid_from&&!f.elements.valid_from.value){fail(f.querySelector('.sales-error'),'Vale desde: escolha uma data.',f.elements.valid_from);return}
  let path,body,question='';
  if(f.id==='sales-params'){
   path='params';body=readParams(f);if(!body)return;
   if(Number(body.tax)>0.35)question=`Imposto de ${pct(body.tax)} sobre a venda é bem alto. Está certo?`;
  }else if(f.id==='sales-defaults'){path='defaults';body={tiktok_shipping_program:f.elements.program.checked}}
  else if(f.classList.contains('sales-cost')){
   const cost=value(f,'cost','Custo',0.01,1000000);if(cost===null)return;
   const old=Number(data.costs.find(c=>c.product_id===f.dataset.product).cost||0);
   path='cost';body={product_id:f.dataset.product,cost,valid_from:f.elements.valid_from.value};
   if(old&&(cost>old*1.5||cost<old*0.5))question=`O custo vai de ${brl(old)} para ${brl(cost)}. Está certo?`;
  }else{path='review';body={status:f.elements.status.value,note:f.elements.note.value,channel:f.dataset.channel,external_id:f.dataset.external}}
  // Valor fora do comum não é bloqueado; o próprio botão pede a confirmação.
  if(question&&!f.dataset.confirm){f.dataset.confirm='1';fail(f.querySelector('.sales-error'),question);button.textContent='Sim, salvar';return}
  button.disabled=true;button.textContent='Salvando…';
  try{
   const answer=await request('sales/'+path,body);delete f.dataset.changed;delete f.dataset.confirm;
   if(path==='params'){toast('Imposto e metas salvos.');if(!unsaved())await load()}
   else if(path==='defaults'){toast('Taxas preenchidas. Confira no painel do vendedor.');if(!unsaved())await load()}
   else if(path==='cost'){
    const item=data.costs.find(c=>c.product_id===body.product_id),shown=item.cost;
    // Custo com data futura só vira o atual quando a data chegar.
    if(body.valid_from<=daysAgo(0)||item.cost===null){item.cost=body.cost;f.closest('tr').children[1].textContent=brl(body.cost)}
    f.elements.cost.value='';offerUndo(f,'cost-undo',{...body,previous:answer.previous},shown);toast(`Custo salvo: ${item.sku}.`);
    const forms=[...content.querySelectorAll('.sales-cost')];forms.slice(forms.indexOf(f)+1).find(x=>data.costs.find(c=>c.product_id===x.dataset.product).cost===null)?.elements.cost.focus();
   }else{
    const row=data.rows.find(r=>r.external_id===body.external_id&&r.channel===body.channel),before={...body,status:row.review_status||'open',note:row.review_note||''};
    Object.assign(row,{review_status:body.status,review_note:body.note});offerUndo(f,'review',before);toast('Conferência salva.');
   }
  }catch(error){const box=f.querySelector('.sales-error');if(box)fail(box,error.message);else toast(error.message,true)}
  finally{button.disabled=false;button.textContent=f.id==='sales-defaults'?'Preencher taxas':'Salvar'}
 });
 syncPreset();paintHelp();load();
 if(returned){toast(returned==='ok'?'Mercado Livre conectado. Toque em Buscar agora para trazer os pedidos.':'A conexão não foi concluída. Tente de novo.',returned!=='ok');returned=''}
}
