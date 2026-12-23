// Uma só estrutura de menu para computador e celular.
const all=[
 {title:'Operação',items:[
  {label:'Visão geral',glyph:'LayoutGrid',routes:[['overview','Visão geral']]},
  {label:'Pedidos',glyph:'ShoppingBag',badge:'orders',routes:[['orders','Pedidos']]},
  {label:'Produtos e SKUs',glyph:'Package',routes:[['products','Produtos'],['materials','Materiais'],['skus','SKUs'],['ean','Códigos EAN']]},
  {label:'Estoque',glyph:'Archive',badge:'stock',routes:[['stock','Estoque']]}
 ]},
 {title:'Desempenho',items:[
  {label:'Financeiro',glyph:'Wallet',routes:[['sales','Financeiro']]},
  {label:'Anúncios',glyph:'Megaphone',routes:[['ads','Anúncios']]},
  {label:'Promoções',glyph:'Tag',routes:[['promos','Promoções']]},
  {label:'Calcular preço',glyph:'Calculator',routes:[['price','Calcular preço'],['pricing','Simulador da planilha'],['reports','Simulações']]}
 ]},
 {title:'Gestão',items:[
  {label:'Metas',glyph:'Target',routes:[['goals','Metas']]},
  {label:'Concorrentes',glyph:'Users',routes:[['competitors','Concorrentes']]},
  {label:'Despesas',glyph:'Receipt',routes:[['finance','Despesas']]},
  {label:'Integrações',glyph:'Plug',routes:[['connections','Integrações'],['import','Planilha ICOMM']]},
  {label:'Ajustes',glyph:'Settings',routes:[['settings','Configurações'],['alerts','Avisos'],['team','Equipe']]}
 ]}
];
// Hospedado só como página, as telas que dependem do motor da planilha antiga ficam de fora.
const local=['pricing','reports','import'],hosted=Boolean(globalThis.window?.LT_NUVEM?.url);
export const groups=hosted?all.map(g=>({...g,items:g.items.map(s=>({...s,routes:s.routes.filter(([id])=>!local.includes(id))}))})):all;
export const sections=groups.flatMap(g=>g.items);
export const routeIds=sections.flatMap(section=>section.routes.map(([id])=>id));
export const sectionOf=route=>sections.find(section=>section.routes.some(([id])=>id===route))||sections[0];
// Barra de baixo do celular: as quatro telas do dia a dia. O restante abre pelo botão Menu.
export const quick=['overview','orders','stock','sales'].map(route=>({...sectionOf(route),route}));
