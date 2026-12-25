// Som de dinheiro quando entra uma venda. Só toca com o LT Gestão aberto: fechado, quem escolhe o som é o aparelho.
const KEY='lt-som-venda',FILE=new URL('./sons/dinheiro.mp3',import.meta.url).href;
export const soundFile=FILE;
export const soundOn=()=>{try{return localStorage.getItem(KEY)!=='nao'}catch{return true}};
export const setSound=on=>{try{localStorage.setItem(KEY,on?'sim':'nao')}catch{/* vale só até fechar */}};
let context=null,sample=null;
const audio=()=>{const Kind=window.AudioContext||window.webkitAudioContext;return context||=Kind?new Kind():null};
const load=()=>sample||=fetch(FILE).then(r=>{if(!r.ok)throw new Error('Som indisponível');return r.arrayBuffer()}).then(b=>audio().decodeAudioData(b)).catch(error=>{sample=null;throw error});
/** Devolve true só quando o som saiu mesmo. O navegador bloqueia até o primeiro toque na tela. */
export async function playSale(){
 try{
  const c=audio();if(!c)return false;
  if(c.state!=='running')await Promise.race([c.resume(),new Promise(r=>setTimeout(r,250))]);
  if(c.state!=='running')return false;
  const source=c.createBufferSource();source.buffer=await load();source.connect(c.destination);source.start();return true;
 }catch{return false}
}
/** O primeiro toque libera o som, e o aviso de venda pede para tocar. */
export function mountSound(){
 const unlock=()=>{if(!soundOn())return;audio()?.resume().catch(()=>{});load().catch(()=>{})};
 for(const kind of ['pointerup','keydown'])document.addEventListener(kind,unlock,{once:true,passive:true});
 navigator.serviceWorker?.addEventListener('message',async event=>{if(event.data?.type==='sale-sound')event.ports[0]?.postMessage(soundOn()&&await playSale())});
}
