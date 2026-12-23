// Plataformas: cor e logo de cada uma. Os arquivos foram enviados pela loja e ficam em static/marcas.
// Sem arquivo (Olist), o selo mostra as iniciais.
const files={ML:'mercado-livre.png',SHOPEE:'shopee.png',TIKTOK:'tiktok-shop.png'};
export const brands={ML:['Mercado Livre','ML'],SHOPEE:['Shopee','SH'],TIKTOK:['TikTok Shop','TT'],OLIST:['Olist','OL']};
export const codeOf=name=>Object.keys(brands).find(k=>brands[k][0]===name)||'';
const base=()=>globalThis.window?.LT_NUVEM?'./marcas/':'/marcas/';
export const mark=(code,size='')=>brands[code]?`<i class="mark mark-${code} ${files[code]?'has-logo':''} ${size}" aria-hidden="true">${files[code]?`<img src="${base()}${files[code]}" alt="">`:brands[code][1]}</i>`:'';
/** Selo e nome juntos. */
export const brand=(code,size='')=>`<span class="brandname">${mark(code,size)}${brands[code]?.[0]||code}</span>`;
/** Etiqueta com o fundo claro da plataforma. */
export const brandTag=(code,name)=>`<span class="chan chan-${code||'OUTRO'}">${mark(code)}${name}</span>`;
