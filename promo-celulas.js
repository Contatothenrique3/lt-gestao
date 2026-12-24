// As três respostas de cada oferta: que preço colocar, o mínimo e quanto sobra.
import {esc as e,money as brl,pct} from './api.js';
import {isFlash} from './preco-promo.js';

const missing={'Sem produto':'Falta ligar ao produto','Sem custo':'Falta o custo','Sem imposto':'Falta o imposto','Sem taxa':'Falta a tarifa'};
const wait=a=>`<span class="sales-tag warn">${missing[a?.state]||'Ainda sem cálculo'}</span>`;
export function pickCell(r){
 const a=r.advice;if(!a?.list)return wait(a);
 const bad=a.asked&&a.asked.margin<a.target-1e-9?`<small class="promo-why">Não use o preço sugerido, ${brl(r.price)}: ${a.asked.profit<0?`faltariam ${brl(-a.asked.profit)}`:`sobrariam só ${brl(a.asked.profit)} (${pct(a.asked.margin)})`}.</small>`:'';
 if(a.state==='Mantenha')return `<b class="promo-price">${brl(r.price)}</b><small><span class="sales-tag good">Mantenha</span></small>`;
 if(a.state==='Suba')return `<b class="promo-price sales-negative">${brl(r.price)}</b><small><span class="sales-tag bad">Está vazando</span></small><small class="promo-why">${a.floor?`Suba para ${brl(a.floor)} ou saia da promoção.`:'Saia da promoção.'}</small>`;
 if(a.state==='Não entre')return `<span class="sales-tag bad">Não entre</span><small class="promo-why">${r.entry_price?`A promoção aceita no máximo ${brl(a.max)}`:`O preço pedido é ${brl(r.price)}`}${a.floor?` e o seu mínimo é ${brl(a.floor)}`:''}.</small>`;
 const why=isFlash(r)?'É o preço que o Mercado Livre mostra na oferta. Acima dele, costuma recusar.':a.pick.price<a.limit-.005?`Acima disso o envio sobe e sobra menos.`:a.limit<a.max-.005?'É o que você já cobra. A promoção aceita.':'É o maior preço que a promoção aceita.';
 return `<b class="promo-price">${brl(a.pick.price)}</b><small class="promo-why">${why}</small>${bad}${a.estimated?'<small class="promo-why">Confira o envio antes: ainda não há venda nesta faixa de preço.</small>':''}`;
}
export const floorCell=r=>r.advice?.floor?brl(r.advice.floor):'—';
export function leftCell(r){const a=r.advice,p=a?.pick||(a?.state==='Não entre'?a.asked:null);return p?`<span class="${p.profit<0?'sales-negative':''}">${brl(p.profit)}</span><small>${pct(p.margin)} da venda</small>`:'—'}
