// Tela de "Recuperar campanha", dentro de Anúncios.
import {request,esc as e,money as brl,pct} from './api.js';
import {fold,facts,parts} from './recolher.js';
import {mark} from './marcas.js';
import {reviewAll,clickMath} from './especialista.js';
import {expertView,summaryView,headline,stepRow} from './especialista-tela.js';
import {recover,shift} from './campanha.js';
import {enrich} from './preco-promo.js';
import {compare} from './rivais.js';

const x1=v=>v===null||v===undefined?'—':new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(v)+'x',whole=v=>new Intl.NumberFormat('pt-BR').format(Math.round(v)),round=v=>`${Math.round(v*100)}%`;
const day=d=>d.split('-').reverse().slice(0,2).join('/'),names=l=>{const a=[...new Set(l)];return a.length>2?`${a.slice(0,2).map(e).join(', ')} e mais ${a.length-2}`:a.map(e).join(' e ')};
const labels={won:'Ganhas',lost_budget:'Perdidas por orçamento',lost_rank:'Perdidas por classificação'},words={good:'Bom',warn:'Atenção',bad:'Ruim'};
const levels={bad:['bad','Precisa de ajuda'],warn:['warn','Atenção'],good:['good','Vai bem'],none:['neutral','Sem os 3 parâmetros'],off:['neutral','Pausada']};
const tag=(tone,text)=>`<span class="sales-tag ${tone}">${text}</span>`;

const cause={
 pausada:c=>c.text,parou:c=>c.text,
 'sem-promocao':c=>c.text.count===c.text.all?'Nenhum produto da campanha está em promoção.':`${c.text.count} de ${c.text.all} anúncios ligados estão sem promoção.`,
 pausados:c=>`${c.text.count} de ${c.text.all} anúncios da campanha estão pausados no Mercado Livre, então não aparecem.${c.text.wake.length?` Destes, ${c.text.wake.length} ${c.text.wake.length===1?'tem':'têm'} estoque.`:''}`,
 estoque:c=>`Estoque zerado em ${names(c.text.list.map(x=>x.name))}. Uma variação sem estoque prejudica o anúncio inteiro.`,
 subiu:c=>`O preço subiu nos últimos dias: ${c.text.list.slice(0,2).map(l=>`${e(l.title)}, de ${brl(l.was)} para ${brl(l.price)}`).join('; ')}. Pode ser promoção que acabou ou que o Mercado Livre mudou.`,
 concorrente:c=>`O número 1 vende ${c.text.rival.name.toLowerCase()} por ${brl(c.text.rival.first)}, e você, por ${brl(c.text.rival.price)}.`,
 roas:c=>c.text.real?`O ROAS objetivo é ${x1(c.text.target)}, mas a campanha entrega ${x1(c.text.real)}. Meta alta demais faz o Mercado Livre mostrar menos.`:`O ROAS objetivo é ${x1(c.text.target)}. Meta alta faz o Mercado Livre mostrar menos.`,
 orcamento:c=>`O dinheiro do dia acaba antes da hora: ${round(c.text.value)} das vezes em que podia aparecer.`,
 prejuizo:c=>`A campanha dá prejuízo: entrega ${x1(c.text.real)} e precisa de pelo menos ${x1(c.text.zero)}.`,
 'sem-venda':c=>`Gastou ${brl(c.text.spend)} em 30 dias e não vendeu.`,
 queda:c=>`Apareceu ${Math.abs(Math.round(c.text.change*100))}% menos do que na semana anterior.`,
};
const wait=p=>`Espere até ${day(p.wait.until)}: a campanha ainda se ajusta à mudança de ${day(p.wait.since)}.`;
const plan={
 estoque:p=>['Estoque e experiência de compra',`${p.wake.length?`Estes anúncios estão pausados, mas têm estoque. Veja o motivo no Mercado Livre e religue:<ul class="rec-offers">${[...new Map(p.wake.map(x=>[x.name,x])).values()].map(x=>`<li><span>${e(x.name)}</span><b>${whole(x.left)} ${x.left===1?'peça':'peças'}</b></li>`).join('')}</ul>`:''}${p.empty.length?`<p>Reponha ${names(p.empty.map(x=>x.name))}: o anúncio está ligado e sem estoque.</p>`:''}${p.dry.length?`<p>Pausados por falta de estoque: ${names(p.dry.map(x=>x.name))}. Reponha os que vendem.</p>`:''}${p.unknown.length?`<p>Pausados e sem produto ligado no LT Gestão: ${names(p.unknown.map(x=>x.name))}.</p>`:''}${p.wake.length||p.empty.length?'':'<p>Veja no Mercado Livre se a experiência de compra dos anúncios está boa.</p>'}`],
 promocao:p=>['Promoções',p.offers.length?`Pela minha conta, estes preços cabem. Nas vendas sem anúncio, a sua margem mínima está garantida.<ul class="rec-offers">${p.offers.slice(0,5).map(o=>`<li><span>${e(o.advice.name||o.title)}<small>${e(o.name||'Oferta do Mercado Livre')}${o.current_price?`, hoje ${brl(o.current_price)}`:''}</small></span><span class="rec-price"><b>${brl(o.advice.pick.price)}</b>${o.left===null||o.left===undefined?'':`<small>sobram ${brl(o.left)} com o anúncio</small>`}</span></li>`).join('')}</ul>${p.offers.length>5?`<p>E mais ${p.offers.length-5} em Promoções.</p>`:''}${p.bare.length?`<p>Também estão sem promoção: ${names(p.bare.map(x=>x.name))}.</p>`:''}`:p.dearer.length?'Veja na Central de promoções do Mercado Livre se a promoção acabou, e entre de novo.':p.bare.length&&p.live.length?`Crie uma promoção sua para ${names(p.bare.map(x=>x.name))}, como você já fez com os outros. Em Calcular preço você vê até onde pode ir.`:p.live.length?'Já está em promoção. Confira toda semana, porque o Mercado Livre pode desligar ou mudar.':'Nenhum convite deixa um lucro que valha a pena com o custo do anúncio. Uma promoção sua também ajuda.'],
 preco:p=>{const r=p.rival;return ['Preço',!r?'Não há concorrente comparado para este produto. Olhe os primeiros da busca.':p.state==='fazer'?`${r.name}: dá para igualar os ${brl(r.first)} do número 1. Sobram ${brl(r.match.profit)} por peça${p.left===null?', antes do anúncio':`, ou ${brl(p.left)} quando a venda vem do anúncio`}.`:p.state==='nao'?`${r.name}: não iguale os ${brl(r.first)} do número 1. Com o custo do anúncio, quase nada sobraria.`:r.state==='Mais barato'?`Você já está igual ou mais barato que o número 1 (${brl(r.first)}).`:r.state==='Não iguale'?`Não iguale os ${brl(r.first)} do número 1.${r.floor?` Seu limite é ${brl(r.floor)}, antes do anúncio.`:''}${r.reach?` Dá para cobrir os ${brl(r.reach.price)} de outro do top 3.`:''}`:r.floor?`Seu limite é ${brl(r.floor)}, antes do anúncio.`:'Olhe os primeiros da busca antes de mexer.']},
 roas:p=>{const a=p.advice,title='ROAS objetivo';
  if(p.state==='ok')return [title,'Não precisa mexer: a perda por classificação está baixa.'];
  if(a.state==='Baixe'){const text=`Baixe de ${x1(p.target)} para ${x1(a.next)}. ${a.left>0?`Se a campanha continuar entregando ${round(a.ratio)} do que você pede${p.real?', como hoje':', como é comum'}, sobram ${brl(a.left)} por venda.`:''} Não desça de ${x1(a.floor)}.${p.after?` <p><b>Se vender a ${brl(p.after.price)}</b>, ${p.after.advice.state==='Baixe'?`o limite sobe para ${x1(p.after.advice.floor)}.`:'não baixe o ROAS: as duas mudanças juntas podem dar prejuízo.'}</p>`:''}`;return [title,p.wait?`${wait(p)} Depois, b${text.slice(1)}`:text]}
  if(a.state==='No limite')return [title,`Não baixe. Abaixo de ${x1(a.floor)}, a campanha pode dar prejuízo. Trabalhe promoção e preço.`];
  if(a.state==='Prejuízo')return [title,`Não baixe: a campanha já dá prejuízo. Ela entrega ${x1(p.real)} e precisa de ${x1(p.unit.zero)}. Corrija preço e promoção primeiro.`];
  if(a.state==='Sem lucro')return [title,'Não baixe: no preço atual, o produto não deixa lucro nem sem anúncio.'];
  return [title,a.state==='Sem ROAS'?`O Mercado Livre não informou a meta. Não use menos de ${x1(a.floor)}.`:'Falta o custo ou a taxa do produto para dizer até onde pode baixar.']},
 orcamento:p=>['Orçamento',p.share===null?'Só aumente se o dinheiro do dia acabar e a campanha der lucro.':p.state==='ok'?`Não aumente. ${p.share<.005?'Nada':`Só ${round(p.share)}`} se perde por falta de dinheiro.`:!p.pays?'Não aumente ainda: a campanha não provou que dá lucro. Corrija os passos de cima.':`${p.wait?wait(p)+' Depois, aumente':'Aumente'} 20% e veja o resultado em 7 dias. A campanha dá lucro e para por falta de dinheiro.`],
 voltar:p=>['Voltar ao normal',!p.since?'Quando as vendas sem anúncio crescerem, volte o ROAS e o preço ao que eram.':p.state==='fazer'?`As vendas sem anúncio subiram de ${whole(p.was)} para ${whole(p.is)} por semana. Já pode voltar o ROAS e o preço aos poucos.`:`Vendas sem anúncio na última semana: ${whole(p.is)}. Antes da mudança: ${whole(p.was)}. ${p.until>p.today?`Confira de novo em ${day(p.until)}.`:'Ainda não é hora de voltar.'}`],
};
const states={fazer:['bad','Faça agora'],conferir:['neutral','Confira'],depois:['warn','Depois'],ok:['good','Tudo certo'],nao:['neutral','Não mexa']};
const done={estoque:'Estoque ou experiência de compra',promocao:'Entrei em promoção',preco:'Mudei o preço',roas:'Mudei o ROAS objetivo',orcamento:'Mudei o orçamento',voltar:'Voltei ao que era',pausar:'Pausei ou religuei',outro:'Outra mudança'};
const results={Funcionou:['good','Funcionou'],'Volte atrás':['bad','Volte atrás'],'Sem diferença clara':['neutral','Sem diferença clara']};

const bar=s=>{const all=s.won+s.lost_budget+s.lost_rank||1,a=s.won/all*100,b=s.lost_budget/all*100;return `<svg class="rec-bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect class="rec-won" width="${a.toFixed(2)}" height="4"/><rect class="rec-budget" x="${a.toFixed(2)}" width="${b.toFixed(2)}" height="4"/><rect class="rec-rank" x="${(a+b).toFixed(2)}" width="${(100-a-b).toFixed(2)}" height="4"/></svg>`};
function trio(r){
 if(!r.shares)return '<p class="fold-text">O Mercado Livre ainda não informou os 3 parâmetros desta campanha.</p>';
 const old=r.before.shares;
 return `${bar(r.shares)}<p class="data-note rec-when">Últimos 7 dias, com números fechados até ${day(r.closed)}. O Mercado Livre demora 1 ou 2 dias para fechar cada dia.</p><dl class="rec-trio">${Object.entries(labels).map(([k,label])=>{const d=old?Math.round((r.shares[k]-old[k])*100):null;return `<div class="rec-${k}"><dt>${label}</dt><dd><b>${round(r.shares[k])}</b> ${tag(r.tones[k],words[r.tones[k]])}<small>${d===null?'sem semana anterior':d===0?'igual à semana anterior':`${d>0?'+':'−'}${Math.abs(d)} ${Math.abs(d)===1?'ponto':'pontos'} em 7 dias`}</small></dd></div>`}).join('')}</dl>`;
}
function history(r,edit){
 if(!r.actions.length)return '';
 return `<h3>O que você já fez</h3><ul class="rec-log">${r.actions.slice(0,6).map(a=>{const f=a.follow,b=f.before,c=f.after,pair=(label,x,y)=>`<div><dt>${label}</dt><dd>${x} → <b>${y}</b></dd></div>`;
  return `<li><div class="rec-line"><span><b>${done[a.step]}</b> em ${day(a.done_on)}${a.note?`<small>${e(a.note)}</small>`:''}</span>${f.ready?tag(...results[f.state]):tag('neutral','Aguardando')}</div>${f.ready?`<dl class="facts">${b.shares&&c.shares?pair('Ganhas',round(b.shares.won),round(c.shares.won))+pair('Perdidas por classificação',round(b.shares.lost_rank),round(c.shares.lost_rank))+pair('Perdidas por orçamento',round(b.shares.lost_budget),round(c.shares.lost_budget)):''}${pair('Vendas pelo anúncio',brl(b.revenue),brl(c.revenue))}${pair('Gasto',brl(b.spend),brl(c.spend))}${c.result===null?'':pair('Lucro estimado',brl(b.result),brl(c.result))}</dl>`:`<p>Resultado a partir de ${day(f.until)}, depois do período de aprendizagem.</p>`}${edit?`<button type="button" class="link" data-rec-undo="${e(a.id)}">Apagar anotação</button>`:''}</li>`}).join('')}</ul>`;
}
function form(r,today,channel='ML'){
 const id=(channel+'-'+r.campaign.campaign_id).replace(/[^\w-]+/g,'-');
 return `<details class="rec-add"><summary>Fiz uma mudança</summary><form class="rec-form" data-campaign="${e(r.campaign.campaign_id)}" data-channel="${channel}" novalidate><div><label for="rec-s-${e(id)}">O que você mudou</label><select id="rec-s-${e(id)}" name="step">${Object.entries(done).map(([k,v])=>`<option value="${k}"${r.next?.id===k?' selected':''}>${v}</option>`).join('')}</select></div><div><label for="rec-d-${e(id)}">Quando</label><input id="rec-d-${e(id)}" type="date" name="done_on" value="${today}" max="${today}" required></div><div class="rec-wide"><label for="rec-n-${e(id)}">De quanto para quanto (opcional)</label><input id="rec-n-${e(id)}" name="note" maxlength="300" placeholder="Ex.: ROAS de 9,9 para 8"></div><p class="sales-error" role="alert" hidden></p><button class="btn primary">Guardar</button></form></details>`;
}
/** A mesma conta do clique usada nas outras plataformas. */
function click(r){const k=clickMath(r.month,r.unit.profit);return k?[['Custo do clique',brl(k.cost)],['Vendas a cada 100 cliques',`${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(k.rate*100)}${k.need?` (empata com ${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(k.need*100)})`:''}`]]:[]}
function guard(r){
 const u=r.unit;if(!u.all.length)return '<p class="data-note">Falta o custo ou a taxa do produto para calcular o ROAS mínimo.</p>';
 return facts([['Sobra por venda, antes do anúncio',`${brl(u.profit)} (${pct(u.margin)})`],['ROAS para não ter prejuízo',u.zero?x1(u.zero):'Já dá prejuízo'],[`ROAS para sobrar ${pct(u.target)}`,u.keep?x1(u.keep):'Não alcança neste preço'],...click(r)])+(u.all.length>1?`<p class="data-note">Conta feita com ${e(u.name)}, o que menos sobra na campanha.</p>`:'');
}
function campaign(r,today,open){
 const c=r.campaign,[tone,word]=levels[r.level],steps=r.active?r.plan:[];
 const head=`<span class="fold-main"><b>${e(c.name||c.campaign_id)}</b><small>${r.shares&&r.kind?`Problema: ${r.kind==='os dois'?'classificação e orçamento':r.kind}`:r.active?'Últimos 7 dias':'Pausada no Mercado Livre'}</small></span>${r.shares?`<span class="fold-nums">${[['won','Ganhas'],['lost_budget','Orçamento'],['lost_rank','Classificação']].map(([k,l])=>`<span><small>${l}</small><b>${round(r.shares[k])}</b></span>`).join('')}</span>`:''}<span class="fold-tags">${r.learning&&r.active?tag('neutral','Em aprendizagem'):''}${tag(tone,word)}</span>`;
 const calm=r.change!==null&&Math.abs(r.change)<=.2?'Variação normal':r.change!==null&&r.change<=-.3?'Queda forte':'';
 return fold('rec-'+c.campaign_id,head,`${trio(r)}${facts([['ROAS objetivo',x1(r.target)],['ROAS em 30 dias',r.month.spend>0&&!r.month.orders?'Sem vendas':x1(r.month.roas)],['Orçamento por dia',r.budget===null?'—':brl(r.budget)],['Gasto por dia',brl(r.now.spend/7)],['Apareceu em 7 dias',`${whole(r.now.impressions)}${r.change===null?'':` (${r.change<0?'−':'+'}${Math.abs(Math.round(r.change*100))}%)`}`],calm?['Em relação à semana anterior',calm]:null])}
 ${r.learning&&r.active?`<div class="notice"><div><strong>Em aprendizagem até cerca de ${day(r.learning.until)}</strong><p>Não mexa no ROAS nem no orçamento até lá. Estoque, promoção e preço podem ser corrigidos agora.</p></div></div>`:''}
 ${r.causes.length?`<h3>Por que está assim</h3><ul class="rec-causes">${r.causes.map(x=>`<li>${cause[x.id](x)}</li>`).join('')}</ul>`:r.shares?'<p class="fold-text">Nenhum problema encontrado nesta semana.</p>':''}
 ${steps.length?`<h3>Plano, nesta ordem</h3><ol class="rec-plan">${steps.map(p=>{const [title,text]=plan[p.id]({...p,today});return stepRow(p.state,title,tag(...states[p.state]),text,p===(r.next||steps[0]))}).join('')}</ol>`:''}
 <h3>Proteção do lucro</h3>${guard(r)}${history(r,true)}${form(r,today)}`,open,'card');
}
export function recoveryView(list,today){
 if(!list.length)return '<section class="card"><div class="empty"><h3>Nenhuma campanha do Mercado Livre</h3><p>As campanhas aparecem aqui depois da próxima busca.</p></div></section>';
 const live=list.filter(r=>r.active),off=list.filter(r=>!r.active),first=live.find(r=>['bad','warn'].includes(r.level)),blind=live.length&&live.every(r=>!r.shares);
 const what=first?.next?plan[first.next.id]({...first.next,today}):null;
 return `<section id="recovery">
 ${blind?'<div class="notice amber"><div><strong>Os 3 parâmetros ainda não chegaram</strong><p>Eles aparecem depois da próxima busca no Mercado Livre.</p></div></div>':''}
 ${first?`<section class="card cardpad rec-first"><p class="rec-kicker">Comece por aqui</p><h2>${e(first.campaign.name)}</h2><div class="rec-text">${what?`<b>${what[0]}.</b> ${what[1]}`:first.learning?`Espere até ${day(first.learning.until)}. A campanha ainda está em aprendizagem.`:'Abra a campanha e confira os passos do plano.'}</div></section>`:live.length&&!blind?'<section class="card cardpad rec-first"><h2>Nenhuma campanha precisa de ajuda agora</h2></section>':''}
 ${live.map((r,i)=>campaign(r,today,i===0)).join('')}${off.map(r=>campaign(r,today,false)).join('')}
 <p class="data-note">Você faz as mudanças no Mercado Livre; o sistema só lê e orienta. Bom, atenção e ruim são referências do LT Gestão, porque o Mercado Livre não publica um número oficial.</p></section>`;
}
/** Junta o que o servidor mandou com o preço recomendado de cada promoção e a comparação com os concorrentes. */
export const prepare=d=>{let rivals=null;try{rivals=d.rivals?compare(d.rivals):null}catch{/* sem retrato de concorrentes */}return {...d,promos:enrich(d.promos||[],d.base),rivals}};
const verdicts={bad:['bad','Precisa de ajuda'],warn:['warn','Dá para melhorar'],good:['good','Vai bem'],none:['neutral','Sem leitura']};
/** As três plataformas: primeiro o resumo, depois cada uma com o seu plano. */
export function allView(d){
 const ml=recover(d),others=d.others||{campaigns:[]},data={...others,base:d.base,offers:d.offers,stock:d.stock,today:d.today},tk=reviewAll(data,'TIKTOK'),sh=reviewAll(data,'SHOPEE'),tools={done,form};
 const rows=[...tk.filter(r=>r.active&&r.products.length).map(r=>({channel:'TIKTOK',r})),...ml.filter(r=>r.active).map(r=>({channel:'ML',r})),...sh.filter(r=>r.products.length).map(r=>({channel:'SHOPEE',r}))].map(({channel,r})=>({name:r.campaign.name,icon:mark(channel,'is-small'),verdict:channel==='ML'?verdicts[r.level]||verdicts.none:r.verdict,text:channel!=='ML'?headline(r,d.today):r.next?(([t,x])=>`<p><b>${t}.</b></p><div>${x}</div>`)(plan[r.next.id]({...r.next,today:d.today})):r.learning?`<p>Espere até ${day(r.learning.until)}. A campanha ainda está em aprendizagem.</p>`:'<p>Nada para mudar agora.</p>'}));
 return parts('recuperar',[['resumo','Resumo',summaryView(rows)],['ML',`${mark('ML','is-small')}Mercado Livre`,recoveryView(ml,d.today)],['TIKTOK',`${mark('TIKTOK','is-small')}TikTok Shop`,expertView(tk,'TIKTOK',d.today,tools)],['SHOPEE',`${mark('SHOPEE','is-small')}Shopee`,expertView(sh,'SHOPEE',d.today,tools)]]);
}
export function mountRecovery(box,toast,current,first){
 let d=prepare(first);
 const paint=()=>{box.innerHTML=allView(d)},load=async()=>{const r=prepare(await request('sales/recovery'));if(!current()||!box.isConnected)return;d=r;paint()};
 // A caixa cuida dos próprios cliques e formulários; a tela de fora não precisa saber deles.
 box.addEventListener('input',event=>event.stopPropagation());
 box.addEventListener('click',async event=>{
  const undo=event.target.closest('[data-rec-undo]');if(!undo)return;undo.disabled=true;
  try{await request('sales/ad-action-delete',{id:undo.dataset.recUndo});toast('Anotação apagada.');await load()}catch(error){toast(error.message,true);undo.disabled=false}
 });
 box.addEventListener('submit',async event=>{
  event.preventDefault();event.stopPropagation();const f=event.target,button=f.querySelector('button'),fail=text=>{const p=f.querySelector('.sales-error');p.textContent=text;p.hidden=false};
  if(!f.elements.done_on.value||f.elements.done_on.value>d.today){fail('Escolha a data da mudança, até hoje.');f.elements.done_on.focus();return}
  button.disabled=true;
  try{await request('sales/ad-action',{campaign_id:f.dataset.campaign,channel:f.dataset.channel,step:f.elements.step.value,done_on:f.elements.done_on.value,note:f.elements.note.value});toast(`Guardado. O resultado aparece a partir de ${day(shift(f.elements.done_on.value,8))}.`);await load()}
  catch(error){fail(error.message);button.disabled=false}
 });
 paint();
}
