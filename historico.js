// Últimas mudanças de custo, taxa, imposto e estoque, em linguagem comum.
import {esc as e,money as brl,pct} from './api.js';

const channels={ML:'Mercado Livre',SHOPEE:'Shopee',TIKTOK:'TikTok Shop'},day=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'';
const shows={tax:['imposto',pct],ads:['anúncios',pct],min_margin:['margem mínima',pct],payout_days:['prazo do repasse',v=>`${v} dias`],audit_tolerance:['diferença aceita',brl],commission:['comissão',pct],fixed_fee:['taxa fixa',brl],program_rate:['envio',pct],amount:['valor',brl],cost:['custo',brl]};
const text=(k,v)=>v===null||v===undefined?'vazio':shows[k][1](v);
/** O que mudou em um registro: "custo: R$ 29,97 → R$ 31,00". */
export function describe(r){
 const a=r.before_json,b=r.after_json,x=b||a||{},title={custo:`Custo de ${r.product||'um produto'}`,taxa:`Taxa ${x.channel==='SHOPEE'?'da':'do'} ${channels[x.channel]||'canal'}, a partir de ${brl(x.min_price||0)}`,parametros:'Imposto e metas',bonus_anuncio:`Bônus de anúncios do ${channels[x.channel]||'canal'}`,estoque:`Estoque de ${x.nome||x.sku||'um produto'}`}[r.entity]||r.entity;
 if(r.entity==='estoque')return {title,text:`${a?.disponivel??'?'} → ${b?.disponivel??'?'} unidades`};
 if(!b)return {title,text:'Removido'};
 const keys=Object.keys(shows).filter(k=>k in b&&(!a||String(a[k])!==String(b[k])&&Number(a[k])!==Number(b[k])||a&&(a[k]===null)!==(b[k]===null))),from=b.valid_from||b.starts_on;
 return {title,text:(keys.map(k=>`${shows[k][0]}: ${a?text(k,a[k])+' → ':''}${text(k,b[k])}`).join('; ')||'Sem mudança de valor')+(from?` (vale desde ${day(from)})`:'')};
}
export function historyView(rows){
 if(!rows.length)return '';
 const when=v=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(v)).replace(',',' às');
 return `<section class="card"><div class="cardhead"><div><h2>Últimas mudanças</h2><p>Quem mudou custo, taxa, imposto ou estoque.</p></div></div><div class="tablewrap"><table><thead><tr><th scope="col">O que</th><th scope="col">Mudança</th><th scope="col">Quem</th><th scope="col">Quando</th></tr></thead><tbody>${rows.map(r=>{const d=describe(r);return `<tr><td><b>${e(d.title)}</b></td><td>${e(d.text)}</td><td>${e(r.who)}</td><td>${when(r.created_at)}</td></tr>`}).join('')}</tbody></table></div></section>`;
}
