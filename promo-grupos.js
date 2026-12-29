// Ofertas curtas: cores com a mesma resposta viram uma linha, e o detalhe abre numa janela.
import {esc as e,money as brl,pct} from './api.js';
import {fold,item,list,facts} from './recolher.js';
import {pickCell} from './promo-celulas.js';

const whole=v=>new Intl.NumberFormat('pt-BR').format(Number(v||0)),many=(n,one,more)=>`${whole(n)} ${Number(n)===1?one:more}`;
/** "Lençol Casal com 2 fronhas - Azul" vira [Lençol Casal, Azul]; "SOLTEIRO LISO Bege", [Solteiro liso, Bege]. */
export function splitName(text){
 const t=String(text||'').trim(),m=t.match(/^(solteiro \S+) (.+)$/i);if(m)return [m[1][0].toUpperCase()+m[1].slice(1).toLowerCase(),m[2].replace(/^\p{Extended_Pictographic}\s*/u,'')];
 const at=t.indexOf(' - ');return at<0?[t,'']:[t.slice(0,at).replace(/ com 2 fronhas$/i,''),t.slice(at+3)];
}
/** Junta as linhas de mesmo nome e mesma resposta, na ordem em que chegaram. */
export function join(rows,key){
 const found=new Map();for(const r of rows){const [name,color]=splitName(r.title||r.sku||r.listing_id),k=name+'|'+key(r);if(!found.has(k))found.set(k,{name,rows:[],colors:[]});const g=found.get(k);g.rows.push(r);if(color)g.colors.push(color)}
 return [...found.values()];
}
export const colorsOf=g=>g.rows.length>1?many(g.rows.length,'cor','cores'):g.colors[0]?e(g.colors[0]):'';
export const colorList=g=>g.rows.length>1||g.rows[0].sku?`<h3>${g.rows.length>1?'Cores':'Código'}</h3><ul class="sheet-list">${g.rows.map((r,i)=>`<li>${g.colors[i]?`<span>${e(g.colors[i])}</span>`:''}<small>${e(r.sku||r.listing_id||'')}${Number(r.units)?`, ${many(r.units,'vendida','vendidas')}`:''}</small></li>`).join('')}</ul>`:'';

const order={Suba:0,Coloque:1,Mantenha:2,'Não entre':4},bad=t=>`<span class="sales-tag bad">${t}</span>`;
const stateOf=r=>r.advice?.list?r.advice.state:'Falta dado';
function row(g){
 const r=g.rows[0],a=r.advice||{},s=stateOf(r),p=a.pick,sold=g.rows.reduce((t,x)=>t+Number(x.units||0),0);
 const value=s==='Coloque'?`<b class="promo-price">${brl(p.price)}</b>`:s==='Mantenha'?`<b class="promo-price">${brl(r.price)}</b>`:s==='Suba'?bad('Está vazando'):s==='Não entre'?bad('Não entre'):'<span class="sales-tag warn">Falta dado</span>';
 const note=s==='Mantenha'?'pode manter':a.floor?`mínimo ${brl(a.floor)}`:'';
 const sub=[colorsOf(g),e(a.kind||''),p?`sobram ${brl(p.profit)}`:''].filter(Boolean).join(' · ');
 return item({title:e(g.name),sub,value,note,sheet:`<div class="sheet-pick">${pickCell(r)}</div>${facts([a.floor&&['Nunca abaixo de',`<b>${brl(a.floor)}</b>`],p&&['Sobra por peça',`${brl(p.profit)} (${pct(p.margin)})`],r.current_price&&['Cliente paga hoje',brl(r.current_price)],['Preço sugerido',`${brl(r.price)}${a.asked?`, ${a.asked.profit<0?'faltam':'sobram'} ${brl(Math.abs(a.asked.profit))}`:''}`],Number(r.original_price)&&['Preço sem promoção',brl(r.original_price)],p&&Number(r.original_price)>p.price&&['O comprador vê',`${pct(1-p.price/Number(r.original_price))} de desconto`],Number(r.platform_amount)&&['O Mercado Livre paga',brl(r.platform_amount)],r.stock_min&&['Estoque mínimo',many(r.stock_min,'peça','peças')],sold&&['Vendidas em 30 dias',whole(sold)]])}${colorList(g)}`});
}
/** Nome que o Mercado Livre mostra no painel. Na conexão, a campanha com redução de tarifas vem com outro nome. */
export const titleOf=(r,kinds)=>r.kind==='SMART'?{name:'Com redução de tarifas',also:r.name||''}:{name:r.name||kinds[r.kind]||'Promoção',also:''};
/** Uma promoção inteira num bloco: fechada, mostra o prazo e quantos produtos valem a pena. */
export function offerFold({id,name,rows,when='',info=[]},open=false){
 const groups=join(rows,r=>[stateOf(r),r.advice?.kind,r.advice?.pick?.price,r.advice?.floor,r.price].join('|')).sort((a,b)=>(order[stateOf(a.rows[0])]??3)-(order[stateOf(b.rows[0])]??3)),n=s=>rows.filter(r=>stateOf(r)===s).length;
 const tags=[n('Suba')&&bad(`${whole(n('Suba'))} vazando`),n('Coloque')&&`<span class="sales-tag good">${many(n('Coloque'),'vale a pena','valem a pena')}</span>`,n('Mantenha')&&`<span class="sales-tag good">${many(n('Mantenha'),'pode manter','podem manter')}</span>`,n('Não entre')&&bad(`${whole(n('Não entre'))} não entre`),n('Falta dado')&&`<span class="sales-tag warn">${many(n('Falta dado'),'sem dado','sem dados')}</span>`].filter(Boolean).join(' ');
 return fold('oferta-'+id,`<span class="fold-main"><b>${e(name)}</b><small>${when}</small></span><span class="fold-tags">${tags}</span>`,`${info.length?facts(info):''}${groups.length?list(groups.map(row),8,'produtos'):'<p class="data-note">Nenhum produto nesta lista.</p>'}`,open,'card');
}
