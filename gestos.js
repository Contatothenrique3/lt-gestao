// Gestos da tela: a marca que desliza entre as opções (ideia do RubberSegment) e a luz que segue o mouse (SpotlightCard), do React Bits.
const groups='.tabs,.parts-bar,#subnavigation,#navigation',chosen='.selected,.active,[aria-pressed=true]';
const last=new Map(),waiting=new Set();
/** Chave estável: a tela é redesenhada a cada toque, e a marca precisa saber de onde partir. */
const keyOf=box=>box.id||box.closest('[data-parts]')?.dataset.parts||[...box.querySelectorAll('button')].map(b=>b.firstChild?.textContent||b.textContent).join('|').replace(/\d+/g,'');
export const rectOf=(box,on)=>({x:on.offsetLeft,y:on.offsetTop,w:on.offsetWidth,h:on.offsetHeight});
function set(box,r){for(const k of ['x','y','w','h'])box.style.setProperty('--thumb-'+k,r[k]+'px')}
function place(box){
 const on=[...box.querySelectorAll(chosen)].find(x=>x.offsetWidth);if(!on){delete box.dataset.thumb;return}
 const now=rectOf(box,on),key=keyOf(box),before=last.get(key),same=box.style.getPropertyValue('--thumb-x')===now.x+'px'&&box.style.getPropertyValue('--thumb-y')===now.y+'px'&&box.style.getPropertyValue('--thumb-w')===now.w+'px';
 if(same&&box.dataset.thumb)return;
 if(!box.dataset.thumb){box.dataset.thumb='still';set(box,before||now);void box.offsetWidth}
 box.dataset.thumb='on';set(box,now);last.set(key,now);
}
function later(box){if(!waiting.size)requestAnimationFrame(()=>{const list=[...waiting];waiting.clear();for(const b of list)if(b.isConnected)place(b)});waiting.add(box)}
const all=()=>{for(const box of document.querySelectorAll(groups))later(box)};
if(globalThis.document?.body&&globalThis.MutationObserver){
 new MutationObserver(list=>{for(const m of list){if(m.type==='childList'){all();return}const box=m.target.closest?.(groups);if(box)later(box);else if(m.attributeName==='hidden')all()}}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','aria-pressed','hidden']});
 addEventListener('resize',all);document.fonts?.ready.then(all);all();
 if(matchMedia('(hover:hover) and (pointer:fine)').matches)document.addEventListener('pointermove',event=>{
  const card=event.target.closest?.('main .metrics,main .card');if(!card)return;const box=card.getBoundingClientRect();
  card.style.setProperty('--mouse-x',event.clientX-box.left+'px');card.style.setProperty('--mouse-y',event.clientY-box.top+'px');
 },{passive:true});
}
