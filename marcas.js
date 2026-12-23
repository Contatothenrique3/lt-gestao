// Plataformas: cor e logo de cada uma. Os arquivos foram enviados pela loja e ficam em static/marcas.
// Sem arquivo (Olist), o selo mostra as iniciais.
const files={ML:'mercado-livre.png',SHOPEE:'shopee.png',TIKTOK:'tiktok-shop.png'};
const base=()=>globalThis.window?.LT_NUVEM?'./marcas/':'/marcas/';
export const brands={ML:['Mercado Livre','ML'],SHOPEE:['Shopee','SH'],TIKTOK:['TikTok Shop','TT'],OLIST:['Olist','OL']};
/** Logo do LT Gestão; o CSS mostra a versão certa para o modo claro ou escuro. */
export const logo=(width,height)=>['claro','escuro'].map(m=>`<img class="logo-${m}" src="${base()}lt-gestao${m==='escuro'?'-escuro':''}.png" width="${width}" height="${height}" alt="">`).join('');
export const codeOf=name=>Object.keys(brands).find(k=>brands[k][0]===name)||'';

export const mark=(code,size='')=>brands[code]?`<i class="mark mark-${code} ${files[code]?'has-logo':''} ${size}" aria-hidden="true">${files[code]?`<img src="${base()}${files[code]}" alt="">`:brands[code][1]}</i>`:'';
/** Selo e nome juntos. */
export const brand=(code,size='')=>`<span class="brandname">${mark(code,size)}${brands[code]?.[0]||code}</span>`;
/** Etiqueta com o fundo claro da plataforma. */
export const brandTag=(code,name)=>`<span class="chan chan-${code||'OUTRO'}">${mark(code)}${name}</span>`;
