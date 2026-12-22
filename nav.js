// Uma só estrutura de menu para computador e celular.
const all=[
 {label:'Início',glyph:'LayoutDashboard',routes:[['overview','Início']]},
 {label:'Pedidos',glyph:'Truck',badge:'orders',routes:[['orders','Pedidos']]},
 {label:'Vendas',glyph:'ChartColumn',routes:[['sales','Vendas e lucro']]},
 {label:'Produtos',glyph:'Package',badge:'stock',routes:[['stock','Estoque'],['products','Produtos'],['materials','Materiais'],['skus','SKUs'],['ean','Códigos EAN']]},
 {label:'Preços',glyph:'Calculator',routes:[['price','Calcular preço'],['competitors','Concorrentes'],['finance','Despesas'],['pricing','Simulador da planilha'],['reports','Simulações']]},
 {label:'Ajustes',glyph:'Settings',routes:[['settings','Configurações'],['alerts','Avisos'],['team','Equipe'],['import','Planilha ICOMM']]}
];
// Hospedado só como página, as telas que dependem do motor da planilha antiga ficam de fora.
const local=['pricing','reports','import'],hosted=Boolean(globalThis.window?.LT_NUVEM?.url);
export const sections=hosted?all.map(s=>({...s,routes:s.routes.filter(([id])=>!local.includes(id))})):all;
export const routeIds=sections.flatMap(section=>section.routes.map(([id])=>id));
export const sectionOf=route=>sections.find(section=>section.routes.some(([id])=>id===route))||sections[0];
