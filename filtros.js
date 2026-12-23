// Peças comuns das buscas e filtros: contagem, destaque do que está ligado e "Limpar filtros".
import {icon} from './icons.js';
const whole=v=>new Intl.NumberFormat('pt-BR').format(Number(v||0));
export const countText=(n,one,many)=>`${whole(n)} ${n===1?one:many}`;
/** Quantos itens a lista mostra agora; fica verde quando há filtro ligado. */
export const count=(n,one,many,on=false)=>`<span class="count ${on?'is-on':''}" role="status" data-count>${countText(n,one,many)}</span>`;
export const clear=on=>`<button type="button" class="clear" data-clear ${on?'':'hidden'}>Limpar filtros</button>`;
export const toggle=(key,label,on,glyph='TriangleAlert')=>`<button type="button" class="btn toggle ${on?'is-on':''}" aria-pressed="${on}" data-toggle="${key}">${icon(on?'Check':glyph)}<span>${label}</span></button>`;
export const search=(id,label,value)=>`<div class="search-control ${value?'is-on':''}">${icon('Search')}<input type="search" id="${id}" placeholder="${label}" aria-label="${label}" value="${value}"></div>`;
/** Atualiza a barra sem redesenhar o campo em que a pessoa está digitando. */
export function sync(bar,{n,one,many,on}){
 const box=bar.querySelector('[data-count]'),text=countText(n,one,many);
 if(box.textContent!==text){box.textContent=text;box.classList.remove('bump');void box.offsetWidth;box.classList.add('bump')}
 box.classList.toggle('is-on',on);bar.querySelector('[data-clear]').hidden=!on;
 for(const field of bar.querySelectorAll('input[type=search]'))field.closest('.search-control').classList.toggle('is-on',Boolean(field.value.trim()));
 for(const field of bar.querySelectorAll('select'))field.classList.toggle('is-on',Boolean(field.value));
}
export function setToggle(button,on,glyph='TriangleAlert'){button.classList.toggle('is-on',on);button.setAttribute('aria-pressed',String(on));button.querySelector('.icon').outerHTML=icon(on?'Check':glyph)}
