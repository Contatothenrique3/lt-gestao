// Três jeitos de mostrar menos de uma vez: recolher, abrir numa janela e ver mais.
import {esc as e} from './api.js';
import {openDialog,closeDialog} from './motion.js';

const KEY='lt-abertos',saved=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return {}}};
const keep=(id,open)=>{try{localStorage.setItem(KEY,JSON.stringify({...saved(),[id]:open}))}catch{/* navegação privada */}};
const arrow='<svg class="fold-arrow" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

/** Bloco que abre no lugar. O aparelho lembra o que a pessoa deixou aberto. */
export const fold=(id,head,body,open=false,kind='')=>`<details class="fold ${kind}" data-fold="${e(id)}"${saved()[id]??open?' open':''}><summary>${head}${arrow}</summary><div class="fold-body">${body}</div></details>`;
/** Pares de nome e valor, usados dentro do bloco e da janela. */
export const facts=list=>`<dl class="facts">${list.filter(Boolean).map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
/** Linha tocável. O detalhe fica guardado ao lado e só aparece na janela. */
export const item=({title,sub='',value='',note='',sheet,extra='',icon=''})=>`<li class="item"><button type="button" class="item-open" data-sheet="${title.replace(/<[^>]+>/g,"").replace(/"/g,"&quot;")}">${icon}<span class="item-main"><b>${title}</b>${sub?`<small>${sub}</small>`:''}</span><span class="item-side">${value}${note?`<small>${note}</small>`:''}</span></button><template>${sheet}</template>${extra}</li>`;
/** Mostra os primeiros e deixa o resto a um toque. */
export function list(items,first=10,what='itens'){
 const rest=items.length-first;
 return `<ul class="items">${items.map((x,i)=>i<first?x:x.replace('<li class="item"','<li class="item" hidden')).join('')}</ul>${rest>0?`<button type="button" class="btn small more" data-more="${first}">${rest>first?`Ver mais ${first} de ${rest} ${what}`:`Ver mais ${rest}`}</button>`:''}`;
}
export function openSheet(title,html){
 const dialog=document.querySelector('#modal'),body=dialog.querySelector('#modal-body');
 dialog.classList.add('sheet');dialog.setAttribute('aria-labelledby','sheet-title');
 body.innerHTML=`<div class="sheet-head"><h2 id="sheet-title">${e(title)}</h2><button type="button" class="iconbtn" data-sheet-close aria-label="Fechar">✕</button></div><div class="sheet-body">${html}</div>`;
 dialog.addEventListener('close',()=>{dialog.classList.remove('sheet');dialog.removeAttribute('aria-labelledby');body.innerHTML=''},{once:true});
 openDialog(dialog);dialog.scrollTop=0;
}
globalThis.document?.addEventListener?.('toggle',event=>{const d=event.target;if(d.matches?.('details[data-fold]'))keep(d.dataset.fold,d.open)},true);
globalThis.document?.addEventListener?.('click',event=>{
 const dialog=document.querySelector('#modal');
 if(dialog?.classList.contains('sheet')&&(event.target===dialog||event.target.closest('[data-sheet-close]'))){closeDialog(dialog);return}
 const press=event.target.closest?.('[data-press]');if(press){// Espera a janela terminar de fechar e limpar, porque o próximo passo pode usar a mesma janela.
  closeDialog(dialog).then(()=>setTimeout(()=>document.getElementById(press.dataset.press)?.click(),40));return}
 const open=event.target.closest?.('[data-sheet]');if(open){openSheet(open.dataset.sheet,open.nextElementSibling.innerHTML);return}
 const more=event.target.closest?.('[data-more]');if(!more)return;
 const step=Number(more.dataset.more),hidden=[...more.previousElementSibling.querySelectorAll('[hidden]:is(li,tr)')],left=hidden.length-step;
 for(const x of hidden.slice(0,step))x.hidden=false;hidden[0]?.querySelector('button')?.focus({preventScroll:true});
 if(left>0)more.textContent=left>step?more.textContent.replace(/\d+ de \d+/,`${step} de ${left}`):`Ver mais ${left}`;else more.remove();
});
