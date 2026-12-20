// Interaction motion only. No operational state, calculations or storage.
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
const easing='cubic-bezier(.22,1,.36,1)';
const active=new Map();

function animate(element,keyframes,options={}){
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

const main=document.querySelector('#main');
const seen=new WeakSet();
new MutationObserver(()=>{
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
document.querySelector('#modal').addEventListener('cancel',event=>{
  event.preventDefault();
  if(event.currentTarget.querySelector('form[data-dirty="true"]')){
    showToast(document.querySelector('#toast'),'Há alterações no formulário. Use Cancelar para sair.');
    return;
  }
  closeDialog(event.currentTarget);
});

let toastTimer=null,toastGeneration=0;
export function showToast(element,text,error=false){
  const generation=++toastGeneration;
  clearTimeout(toastTimer);
  element.textContent=text;element.className=error?'error':'';element.style.display='block';
  reveal(element);
  toastTimer=setTimeout(async()=>{
    const animation=animate(element,[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(8px)'}],{duration:160});
    if(animation)await animation.finished.catch(()=>{});
    if(toastGeneration===generation)element.style.display='none';
  },6500);
}

window.addEventListener('icomm:network',event=>{
  document.querySelector('#refresh').classList.toggle('is-loading',event.detail.active>0);
});
reducedMotion.addEventListener('change',()=>{
  if(reducedMotion.matches){for(const animation of active.values())animation.cancel();active.clear()}
});
