import {createElement,icons} from './vendor/lucide-1.8.0.js';

// Decorative SVGs inherit color. Controls keep their visible label or aria-label.
export function icon(name,className=''){
  if(!Object.hasOwn(icons,name))throw new Error('Ícone não cadastrado: '+name);
  return createElement(icons[name],{
    width:20,height:20,'stroke-width':1.8,
    class:`icon lucide-icon ${className}`.trim(),
    'aria-hidden':'true',focusable:'false','data-icon':name
  }).outerHTML;
}

for(const placeholder of document.querySelectorAll('[data-static-icon]')){
  const name=placeholder.dataset.staticIcon;
  if(Object.hasOwn(icons,name))placeholder.outerHTML=icon(name);
}
