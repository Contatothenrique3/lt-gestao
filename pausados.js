// Anúncios pausados no Mercado Livre com peças no estoque da Olist.
import {esc as e} from './api.js';
import {item,list,facts} from './recolher.js';

const whole=v=>new Intl.NumberFormat('pt-BR').format(v),pieces=n=>`${whole(n)} ${n===1?'peça':'peças'}`;
/** Um produto por linha, com todos os anúncios pausados dele. */
export function pausedProducts(rows){
 const out=new Map();
 for(const r of rows||[])if(r.status==='paused'&&Number(r.stock)>0){const k=String(r.sku).toLowerCase(),p=out.get(k)||{sku:r.sku,name:r.name||r.title||r.sku,stock:Number(r.stock),live:Boolean(r.live),ads:[]};p.ads.push(r);out.set(k,p)}
 return [...out.values()].sort((a,b)=>a.live-b.live||b.stock-a.stock);
}
export function whyPaused(p){
 const seen=p.ads.map(a=>a.available).filter(v=>v!==null&&v!==undefined).map(Number),reasons=p.ads.map(a=>a.reason);
 if(reasons.includes('out_of_stock')||(seen.length&&seen.every(v=>v===0)))return ['O Mercado Livre acha que acabou',`A Olist tem ${pieces(p.stock)}, mas o Mercado Livre está com zero. A quantidade não chegou lá. Na Olist, confira se o anúncio está ligado ao produto e envie o estoque de novo.`];
 if(reasons.some(r=>/patch|moderation|review|warning/.test(r||'')))return ['Falta corrigir o anúncio','O Mercado Livre pediu uma correção. Abra o anúncio e veja o que ele pede.'];
 if(seen.some(v=>v>0))return ['Pausado com peças nos dois lados',`O Mercado Livre também sabe que há estoque. O anúncio foi pausado por você, pela Olist ou por um aviso. Abra o anúncio, veja o motivo e reative.`];
 return ['Motivo não informado','Abra o anúncio no Mercado Livre, veja o motivo e reative.'];
}
const day=v=>new Date(Date.parse(v)-3*36e5).toISOString().slice(0,10).split('-').reverse().slice(0,2).join('/');
export function pausedCard(rows){
 const found=pausedProducts(rows);if(!found.length)return '';
 const total=found.reduce((t,p)=>t+p.stock,0);
 return `<section class="card" id="stock-paused"><div class="cardhead"><div><h2>Anúncio pausado com estoque</h2><p>${found.length===1?'1 produto parado':`${found.length} produtos parados`} no Mercado Livre, com ${pieces(total)}. Toque para ver o que fazer.</p></div></div>${list(found.map(p=>{const [title,text]=whyPaused(p),since=p.ads.map(a=>a.since).filter(Boolean).sort()[0],there=p.ads.map(a=>a.available).filter(v=>v!==null&&v!==undefined);
  return item({title:e(p.name),sub:p.live?'Outro anúncio dele está ligado':title,value:`<b>${pieces(p.stock)}</b>`,note:p.ads.length>1?`${p.ads.length} anúncios`:'',sheet:`<p><b>${title}.</b> ${text}</p>${facts([['Código',e(p.sku)],['Estoque na Olist',pieces(p.stock)],['Estoque no Mercado Livre',there.length?pieces(Math.max(...there)):'Não informado'],['Pausado desde',since?day(since):'Antes de começarmos a acompanhar'],[p.ads.length>1?'Anúncios':'Anúncio',p.ads.map(a=>e(a.listing_id)).join('<br>')]])}`})}),5,'produtos')}</section>`;
}
