// Interaction motion only. No operational state, calculations or storage.
import {icon} from './icons.js';
const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')||{matches:true,addEventListener(){}};
const easing='cubic-bezier(.22,1,.36,1)';
const active=new Map();

export function animate(element,keyframes,options={}){
  if(!element||reducedMotion.matches||typeof element.animate!=='function')return null;
  active.get(element)?.cancel();
  const animation=element.animate(keyframes,{duration:340,easing,...options});
  active.set(element,animation);
  animation.finished.catch(()=>{}).finally(()=>{if(active.get(element)===animation)active.delete(element)});
  return animation;
}

function reveal(element,delay=0,initialOpacity=0){
  return animate(element,[{opacity:initialOpacity,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{delay,fill:'backwards'});
}

const main=globalThis.document?.querySelector('#main');
const seen=new WeakSet();
if(main)new MutationObserver(()=>{
  for(const element of main.querySelectorAll('#quote-result .result-main, #quote-result .errorbox, #import-preview > .card, #evidence-result pre, #tariff-result .tablewrap, .component')){
    if(seen.has(element))continue;
    seen.add(element);reveal(element);
  }
}).observe(main,{childList:true,subtree:true});

const dialogGenerations=new WeakMap();
export function openDialog(dialog){
  dialogGenerations.set(dialog,(dialogGenerations.get(dialog)||0)+1);
  if(!dialog.open)dialog.showModal();
  animate(dialog,[{opacity:0,transform:'translateY(16px) scale(.97)'},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:280});
}
export async function closeDialog(dialog){
  if(!dialog.open)return;
  const generation=(dialogGenerations.get(dialog)||0)+1;
  dialogGenerations.set(dialog,generation);
  const animation=animate(dialog,[{opacity:1,transform:'translateY(0) scale(1)'},{opacity:0,transform:'translateY(8px) scale(.98)'}],{duration:150,easing:'cubic-bezier(.4,0,1,1)'});
  if(animation)await animation.finished.catch(()=>{});
  if(dialogGenerations.get(dialog)===generation&&dialog.open)dialog.close();
}
globalThis.document?.querySelector('#modal')?.addEventListener('cancel',event=>{
  event.preventDefault();
  if(event.currentTarget.querySelector('form[data-dirty="true"]')){
    showToast(document.querySelector('#toast'),'Há alterações no formulário. Use Cancelar para sair.');
    return;
  }
  closeDialog(event.currentTarget);
});

// Entrada de uma tela: os blocos aparecem em sequência curta.
export function enter(container){
  if(reducedMotion.matches)return;
  let blocks=[...container.children];if(blocks.length===2&&blocks[1].children.length)blocks=[blocks[0],...blocks[1].children];
  blocks.slice(0,8).forEach((block,i)=>animate(block,[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:320,delay:i*35,fill:'backwards'}));
}
export function stagger(elements){[...elements].slice(0,14).forEach((element,i)=>animate(element,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:300,delay:i*40,fill:'backwards'}))}
// O número sobe até o valor final. Quem pede menos movimento já vê o valor pronto.
export function countUp(element,value,format){
  if(reducedMotion.matches||document.hidden){element.textContent=format(value);return}
  const start=performance.now(),run=now=>{if(!element.isConnected)return;const t=Math.min(1,(now-start)/650);element.textContent=format(t===1?value:value*(1-(1-t)**4));if(t<1)requestAnimationFrame(run)};
  element.textContent=format(0);requestAnimationFrame(run);
}
// Abre e fecha um bloco com altura animada. O botão leva aria-expanded.
export function expand(panel,open){
  if(open)panel.hidden=false;
  const height=panel.scrollHeight,animation=animate(panel,open?[{height:'0px',opacity:0},{height:height+'px',opacity:1}]:[{height:height+'px',opacity:1},{height:'0px',opacity:0}],{duration:open?320:220});
  if(animation)panel.style.overflow='hidden';
  const done=()=>{panel.style.overflow='';if(!open)panel.hidden=true};
  if(animation)animation.finished.then(done).catch(()=>{});else done();
}

let toastGeneration=0;
// action: {label, run}. Com ação, a mensagem fica mais tempo e pausa enquanto o mouse ou o foco estiver nela.
export function showToast(element,text,error=false,action=null){
  const generation=++toastGeneration;let left=action?10000:6500,since=Date.now(),timer=null;
  element.innerHTML='';element.className=error?'error':'';element.style.display='block';
  if(action){
    const row=document.createElement('div'),label=document.createElement('span'),button=document.createElement('button'),time=document.createElement('i');
    row.className='toast-row';row.innerHTML=icon('CircleCheck');label.textContent=text;button.type='button';button.textContent=action.label;time.className='toast-time';time.style.animationDuration=left+'ms';
    button.addEventListener('click',()=>{hide();action.run()});row.append(label,button);element.append(row,time);
  }else element.textContent=text;
  reveal(element);
  const hide=async()=>{
    clearTimeout(timer);if(toastGeneration!==generation)return;
    const animation=animate(element,[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(8px)'}],{duration:160});
    if(animation)await animation.finished.catch(()=>{});
    if(toastGeneration===generation)element.style.display='none';
  };
  const wait=()=>{since=Date.now();clearTimeout(timer);timer=setTimeout(hide,left)};
  element.onpointerenter=element.onfocusin=()=>{if(!timer)return;clearTimeout(timer);timer=null;left=Math.max(1500,left-(Date.now()-since))};
  element.onpointerleave=element.onfocusout=()=>{if(!timer&&toastGeneration===generation)wait()};
  wait();
}

window.addEventListener('icomm:network',event=>{
  document.querySelector('#refresh').classList.toggle('is-loading',event.detail.active>0);
});
reducedMotion.addEventListener('change',()=>{
  if(reducedMotion.matches){for(const animation of active.values())animation.cancel();active.clear()}
});
