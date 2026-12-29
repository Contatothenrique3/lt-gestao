// Três jeitos de mostrar menos de uma vez: recolher, abrir numa janela e ver mais.
import {esc as e} from './api.js';
import {openDialog,closeDialog,enter} from './motion.js';

const KEY='lt-abertos-2',saved=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return {}}};
const keep=(id,open)=>{try{localStorage.setItem(KEY,JSON.stringify({...saved(),[id]:open}))}catch{/* navegação privada */}};
const arrow='<svg class="fold-arrow" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

/** Bloco que abre no lugar. O aparelho lembra o que a pessoa deixou aberto. */
export const fold=(id,head,body,open=false,kind='')=>`<details class="fold ${kind}" data-fold="${e(id)}"${saved()[id]??open?' open':''}><summary>${head}${arrow}</summary><div class="fold-body">${body}</div></details>`;
// Partes de uma mesma tela: só uma aparece por vez. A escolha vale até fechar o sistema.
const chosen=new Map();
export const showPart=(id,key)=>chosen.set(id,key);
/** list: [chave, nome, conteúdo, quantidade]. Parte vazia não entra; com uma só, não há o que escolher. */
export function parts(id,list){
 const real=list.filter(x=>x&&x[2]),on=real.some(([k])=>k===chosen.get(id))?chosen.get(id):real[0]?.[0];
 if(real.length<2)return real.map(x=>x[2]).join('');
 return `<div class="parts" data-parts="${e(id)}"><div class="parts-bar" role="group" aria-label="Partes desta tela">${real.map(([k,label,,n])=>`<button type="button" data-part-to="${k}" aria-pressed="${k===on}">${label}${n===undefined?'':` <small>${n}</small>`}</button>`).join('')}</div>${real.map(([k,,html])=>`<div data-part="${k}"${k===on?'':' hidden'}>${html}</div>`).join('')}</div>`;
}
function openPart(button){
 const box=button.closest('[data-parts]'),key=button.dataset.partTo;showPart(box.dataset.parts,key);
 for(const b of box.querySelector('.parts-bar').children)b.setAttribute('aria-pressed',String(b===button));
 for(const p of box.children)if(p.dataset.part){p.hidden=p.dataset.part!==key;if(!p.hidden)enter(p)}
 const bar=button.parentElement;bar.scrollTo?.({left:button.offsetLeft-bar.offsetLeft-20,behavior:'smooth'});
}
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
globalThis.document?.addEventListener?.('click',event=>{
 const dialog=document.querySelector('#modal');
 if(dialog?.classList.contains('sheet')&&(event.target===dialog||event.target.closest('[data-sheet-close]'))){closeDialog(dialog);return}
 const part=event.target.closest?.('[data-part-to]');if(part){openPart(part);return}
 // Guarda só o que a pessoa tocou: abrir a tela não conta como escolha.
 const head=event.target.closest?.('details[data-fold]>summary');if(head){keep(head.parentElement.dataset.fold,!head.parentElement.open);return}
 const press=event.target.closest?.('[data-press]');if(press){// Espera a janela terminar de fechar e limpar, porque o próximo passo pode usar a mesma janela.
  closeDialog(dialog).then(()=>setTimeout(()=>document.getElementById(press.dataset.press)?.click(),40));return}
 const open=event.target.closest?.('[data-sheet]');if(open){openSheet(open.dataset.sheet,open.nextElementSibling.innerHTML);return}
 const more=event.target.closest?.('[data-more]');if(!more)return;
 const step=Number(more.dataset.more),hidden=[...more.previousElementSibling.querySelectorAll('[hidden]:is(li,tr)')],left=hidden.length-step;
 for(const x of hidden.slice(0,step))x.hidden=false;hidden[0]?.querySelector('button')?.focus({preventScroll:true});
 if(left>0)more.textContent=left>step?more.textContent.replace(/\d+ de \d+/,`${step} de ${left}`):`Ver mais ${left}`;else more.remove();
});
