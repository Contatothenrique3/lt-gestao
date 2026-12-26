import {icons} from './icones.js';

// Desenhos decorativos: herdam a cor do texto. Os controles mantêm o nome visível ou o aria-label.
export function icon(name,className=''){
  if(!Object.hasOwn(icons,name))throw new Error('Ícone não cadastrado: '+name);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="20" height="20" fill="currentColor" class="${`icon ${className}`.trim()}" aria-hidden="true" focusable="false" data-icon="${name}">${icons[name]}</svg>`;
}
// Ícone de cada indicador, pelo nome dele. Sem nome na lista, o card fica sem ícone.
const indicators={Faturamento:'DollarSign',Lucro:'Profit','Margem sobre a venda':'Percent','Markup sobre o custo':'ChartUp','Deveria receber':'Invoice',Recebido:'HandCoins','Já caiu na conta':'HandCoins','Ainda vai cair':'Invoice','Lucro no total':'Profit','Prejuízo no total':'ChartDown','Diferença':'Scales','Casos em aberto':'CircleAlert','Produtos vendidos':'Package','Carro-chefe':'Star','Maior lucro':'Profit','No prejuízo':'ChartDown','Promoções oferecidas':'Tag',Convites:'Gift','Convites abertos':'Gift','Impacto alto':'ChartUp','Próximo prazo':'Clock','Dão prejuízo':'ChartDown','Você participa':'CircleCheck',Investido:'Coins','Vendas atribuídas':'ShoppingCart',ACOS:'Crosshair','Campanhas no vermelho':'ChartDown',Atrasados:'Clock','Despachar hoje':'Truck','Pendentes no total':'ClipboardList','Vendido hoje':'DollarSign',Zerados:'CircleAlert','Estoque baixo':'LowStock',Produtos:'Package'};
export const badge=label=>Object.hasOwn(indicators,label)?`<span class="tile-icon metric-chip">${icon(indicators[label])}</span>`:'';

globalThis.document?.querySelectorAll?.('[data-static-icon]').forEach?.(placeholder=>{
  const name=placeholder.dataset.staticIcon;
  if(Object.hasOwn(icons,name))placeholder.outerHTML=icon(name);
});
