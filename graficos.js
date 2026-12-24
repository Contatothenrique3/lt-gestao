import {isSale} from './lucro.js';
import {esc as e} from './api.js';
import {mark} from './marcas.js';

// Barras simples em SVG: sem estilo no HTML, porque a política de segurança não aceita.
// items: {value, label (eixo), title (texto ao passar o mouse), strong (destaque)}
export function bars(items,description){
 const step=720/items.length,wide=Math.min(24,step*.8),top=Math.max(...items.map(x=>x.value),0)||1,every=Math.ceil(items.length/8);
 const marks=items.map((x,i)=>{
  const size=x.value>0?Math.max(2,Math.round(x.value/top*96)):0,left=(i*step+(step-wide)/2).toFixed(2),r=Math.min(4,size,wide/2);
  return `<g><title>${e(x.title)}</title><rect class="bars-hit" x="${(i*step).toFixed(2)}" y="0" width="${step.toFixed(2)}" height="104"/>${size?`<path class="${x.strong?'is-best':''}" d="M${left} 104V${104-size+r}q0-${r} ${r}-${r}h${(wide-2*r).toFixed(2)}q${r} 0 ${r} ${r}V104z"/>`:''}</g>`;
 }).join('');
 const axis=items.map((x,i)=>(x.mark??i%every===0)?`<text x="${((i+.5)*step).toFixed(1)}" y="122" text-anchor="middle">${e(x.label)}</text>`:'').join('');
 return `<svg class="bars" viewBox="0 0 720 128" role="img" aria-label="${e(description)}">${marks}<line x1="0" x2="720" y1="104.5" y2="104.5"/>${axis}</svg>`;
}

// Junta os pedidos por dia, semana ou mês, conforme o tamanho do período.
export function timeline(orders,from,to){
 const day=86400000,start=Date.parse(from),size=Math.round((Date.parse(to)-start)/day)+1,unit=size<=45?'dia':size<=200?'semana':'mês',groups=new Map();
 const key=d=>unit==='mês'?d.slice(0,7):unit==='dia'?d:new Date(start+Math.floor((Date.parse(d)-start)/day/7)*7*day).toISOString().slice(0,10);
 for(let i=0;i<size;i++)groups.set(key(new Date(start+i*day).toISOString().slice(0,10)),{orders:0,revenue:0,profit:0,complete:0});
 const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
 for(const o of orders){
  if(!isSale(o))continue;
  const g=groups.get(key(local.format(new Date(o.ordered_at))));if(!g)continue;
  g.orders++;g.revenue+=Number(o.revenue||0);
  if(['OK','Prejuízo','Abaixo do mínimo'].includes(o.situation)){g.profit+=Number(o.profit);g.complete++}
 }
 const label=k=>unit==='mês'?`${k.slice(5)}/${k.slice(2,4)}`:`${k.slice(8)}/${k.slice(5,7)}`;
 return {unit,points:[...groups].map(([k,g])=>({key:k,label:label(k),...g}))};
}

// Meta do mês: quanto falta por dia e como o mês fecha no ritmo atual.
export function outlook(g){
 const [y,m,d]=g.today.split('-').map(Number),days=new Date(Date.UTC(y,m,0)).getUTCDate(),sold=Number(g.sold),goal=Number(g.goal||0);
 return {days,left:days-d,share:goal?sold/goal:0,forecast:sold/d*days,daily:goal>sold?(goal-sold)/(days-d+1):0};
}

// ---------------------------------------------------------------- Evolução das vendas: período atual e anterior
const DAY=86400000,localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}),addDays=(d,n)=>new Date(Date.parse(d)+n*DAY).toISOString().slice(0,10);
const shortDate=d=>new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',timeZone:'UTC'}).format(new Date(d)).replace('.','');
/** Divide o período em blocos iguais e soma a receita de cada um, junto com o bloco equivalente do período anterior. */
export function compareSeries(now,before,from,to){
 const size=Math.round((Date.parse(to)-Date.parse(from))/DAY)+1,step=size<=14?1:size<=31?3:size<=100?7:30,n=Math.ceil(size/step),start=addDays(from,-size);
 const total=(orders,first)=>{const out=Array(n).fill(0);for(const o of orders){if(!isSale(o))continue;const i=Math.floor((Date.parse(localDay.format(new Date(o.ordered_at)))-Date.parse(first))/DAY/step);if(i>=0&&i<n)out[i]+=Number(o.revenue||0)}return out};
 const a=total(now,from),b=total(before,start);
 return a.map((value,i)=>{const first=addDays(from,i*step),last=addDays(from,Math.min(size,(i+1)*step)-1);return {value,previous:b[i],first,last,label:shortDate(first),name:first===last?shortDate(first):`${shortDate(first)} a ${shortDate(last)}`}});
}
const hourOf=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',hourCycle:'h23'}),hourAt=v=>Number(hourOf.format(new Date(v)));
/** Um dia só: soma a receita a cada 2 horas. Com o dia em andamento, para na hora atual. */
export function hourSeries(now,before,until=null){
 const n=until?Math.max(2,Math.floor(hourAt(until)/2)+1):12,total=orders=>{const out=Array(12).fill(0);for(const o of orders)if(isSale(o))out[Math.floor(hourAt(o.ordered_at)/2)]+=Number(o.revenue||0);return out},a=total(now),b=total(before);
 return a.slice(0,n).map((value,i)=>({value,previous:b[i],label:`${i*2}h`,name:`${i*2}h às ${i*2+2}h`}));
}
// Curva suave que não passa do valor real entre dois pontos.
function curve(p){
 if(p.length<2)return `M${p[0]?.join(' ')||'0 0'}`;
 const d=p.slice(1).map((q,i)=>(q[1]-p[i][1])/(q[0]-p[i][0])),m=p.map((_,i)=>i===0?d[0]:i===d.length?d[i-1]:d[i-1]*d[i]<=0?0:2*d[i-1]*d[i]/(d[i-1]+d[i]));
 return `M${p[0].map(v=>v.toFixed(1)).join(' ')}`+p.slice(1).map((q,i)=>{const w=(q[0]-p[i][0])/3;return `C${(p[i][0]+w).toFixed(1)} ${(p[i][1]+m[i]*w).toFixed(1)} ${(q[0]-w).toFixed(1)} ${(q[1]-m[i+1]*w).toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`}).join('');
}
const ceiling=v=>{if(!(v>0))return 100;const unit=10**Math.floor(Math.log10(v));return [1,1.2,1.6,2,2.4,3,4,5,6,8,10].map(k=>k*unit).find(k=>k>=v)};
const compact=v=>v>=1000?`R$ ${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(v/1000)} mil`:`R$ ${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}).format(v)}`;
const brl=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v);
/** Gráfico com os dois períodos. Passe o mouse, toque ou use as setas para ver os valores de cada ponto. */
export function mountEvolution(box,points,animate=true){
 const H=262,top=12,bottom=30,left=66,right=10,max=ceiling(Math.max(...points.flatMap(p=>[p.value,p.previous])));let chosen=-1,xs=[],width=0;
 const change=p=>p.previous>0?` (${p.value>=p.previous?'+':'−'}${Math.abs(Math.round((p.value/p.previous-1)*100))}%)`:'';
 box.innerHTML='<div class="evo-plot" role="slider" tabindex="0" aria-label="Vendas do período atual e do anterior. Use as setas para percorrer." aria-valuemin="1"></div><div class="evo-tip" hidden></div>';
 const plot=box.firstChild,tip=box.lastChild;plot.setAttribute('aria-valuemax',points.length);plot.setAttribute('aria-valuenow',1);
 const say=p=>`${p.name}: atual ${brl(p.value)}, anterior ${brl(p.previous)}`;plot.setAttribute('aria-valuetext','Nenhum ponto escolhido');
 const y=v=>top+(H-top-bottom)*(1-v/max);
 function draw(first){
  width=Math.max(260,box.clientWidth);xs=points.map((_,i)=>points.length===1?(left+width-right)/2:left+(width-left-right)*i/(points.length-1));
  const a=curve(points.map((p,i)=>[xs[i],y(p.value)])),b=curve(points.map((p,i)=>[xs[i],y(p.previous)])),base=y(0),every=Math.max(1,Math.ceil(points.length/Math.max(2,Math.floor((width-left)/96))));
  const ticks=[0,.25,.5,.75,1].map(k=>`<line class="evo-grid" x1="${left}" x2="${width-right}" y1="${y(max*k)}" y2="${y(max*k)}"/><text x="${left-10}" y="${y(max*k)+4}" text-anchor="end">${compact(max*k)}</text>`).join('');
  const shown=points.map((p,i)=>i%every===0&&(points.length-1-i>=every*.7||i===points.length-1)||i===points.length-1?`<text x="${xs[i].toFixed(1)}" y="${H-6}" text-anchor="${i===0&&points.length>1?'start':i===points.length-1&&i?'end':'middle'}">${esc2(p.label)}</text>`:'').join('');
  plot.innerHTML=`<svg class="evo ${first?'is-new':''}" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" aria-hidden="true"><defs><linearGradient id="evo-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="evo-stop"/><stop offset="1" class="evo-stop is-end"/></linearGradient></defs>${ticks}${shown}<path class="evo-area" d="${a}L${xs.at(-1).toFixed(1)} ${base}L${xs[0].toFixed(1)} ${base}Z" fill="url(#evo-fill)"/><path class="evo-before" d="${b}"/><path class="evo-now" pathLength="1" d="${a}"/><g class="evo-mark" hidden><line y1="${top}" y2="${base}"/><circle class="is-before" r="4"/><circle class="is-now" r="5.5"/></g></svg>`;
  if(chosen>=0)show(chosen);
 }
 function show(i){
  chosen=i;const p=points[i],mark=plot.querySelector('.evo-mark'),[line,b,a]=mark.children;mark.removeAttribute('hidden');
  for(const k of ['x1','x2'])line.setAttribute(k,xs[i]);b.setAttribute('cx',xs[i]);b.setAttribute('cy',y(p.previous));a.setAttribute('cx',xs[i]);a.setAttribute('cy',y(p.value));
  tip.innerHTML=`<b>${esc2(p.name)}</b><span class="is-now">Atual · ${brl(p.value)}${change(p)}</span><span>Anterior · ${brl(p.previous)}</span>`;tip.hidden=false;
  const w=tip.offsetWidth,x=xs[i]+w+20>width?xs[i]-w-14:xs[i]+14;tip.style.transform=`translate(${Math.max(0,Math.min(width-w,x))}px,${Math.max(0,y(Math.max(p.value,p.previous))-tip.offsetHeight-14)}px)`;
  plot.setAttribute('aria-valuenow',i+1);plot.setAttribute('aria-valuetext',say(p));
 }
 const hide=()=>{chosen=-1;tip.hidden=true;plot.querySelector('.evo-mark')?.setAttribute('hidden','')};
 const near=event=>{const x=event.clientX-plot.getBoundingClientRect().left;let best=0;xs.forEach((v,i)=>{if(Math.abs(v-x)<Math.abs(xs[best]-x))best=i});if(best!==chosen||tip.hidden)show(best)};
 plot.addEventListener('pointermove',near);plot.addEventListener('pointerdown',near);
 // No toque, os valores ficam na tela até tocar fora.
 plot.addEventListener('pointerleave',event=>{if(event.pointerType==='mouse'&&document.activeElement!==plot)hide()});
 plot.addEventListener('blur',hide);
 plot.addEventListener('keydown',event=>{
  const at=chosen<0?points.length-1:chosen,next={ArrowLeft:chosen<0?at:at-1,ArrowDown:chosen<0?at:at-1,ArrowRight:chosen<0?0:at+1,ArrowUp:chosen<0?0:at+1,Home:0,End:points.length-1}[event.key];
  if(event.key==='Escape'){hide();return}if(next===undefined)return;event.preventDefault();show(Math.max(0,Math.min(points.length-1,next)));
 });
 draw(animate);let last=box.clientWidth;new ResizeObserver(()=>{if(box.clientWidth!==last&&box.clientWidth){last=box.clientWidth;draw(false)}}).observe(box);
}
const esc2=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/** Rosca das vendas por canal. A fatia e a legenda se destacam juntas. */
export function mountDonut(box,parts,center){
 const total=parts.reduce((s,p)=>s+p.value,0)||1,r=54,round=2*Math.PI*r;let at=0;
 const arcs=parts.map((p,i)=>{const share=p.value/total,arc=`<circle class="donut-part part-${p.code}" data-part="${i}" cx="70" cy="70" r="${r}" stroke-dasharray="${Math.max(1,share*round-(parts.length>1?2.5:0)).toFixed(2)} ${round.toFixed(2)}" stroke-dashoffset="${(-at*round).toFixed(2)}"/>`;at+=share;return arc}).join('');
 const whole=share=>share>0&&share<.01?'<1%':`${Math.round(share*100)}%`;
 box.innerHTML=`<div class="donut"><svg viewBox="0 0 140 140" aria-hidden="true"><g transform="rotate(-90 70 70)">${arcs}</g></svg><div class="donut-center"><span>${esc2(center)}</span><b>${brl(total)}</b></div></div><ul class="donut-key">${parts.map((p,i)=>`<li><button type="button" data-part="${i}" aria-label="${esc2(p.label)}: ${brl(p.value)}, ${whole(p.value/total)}">${mark(p.code)}<span>${esc2(p.label)}</span><b>${whole(p.value/total)}</b></button></li>`).join('')}</ul>`;
 const label=box.querySelector('.donut-center span'),value=box.querySelector('.donut-center b');
 const pick=i=>{for(const part of box.querySelectorAll('.donut-part,.donut-key button')){part.classList.toggle('is-on',i!==null&&part.dataset.part===i);part.classList.toggle('is-off',i!==null&&part.dataset.part!==i)}label.textContent=i===null?center:parts[i].label;value.textContent=brl(i===null?total:parts[i].value)};
 const over=event=>pick(event.target.closest?.('[data-part]')?.dataset.part??null);
 box.addEventListener('pointerover',over);box.addEventListener('focusin',over);box.addEventListener('pointerleave',()=>pick(null));box.addEventListener('focusout',()=>pick(null));
}
