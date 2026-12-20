import {esc as e} from './api.js';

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
  if(o.situation==='Cancelado')continue;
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
