// Roda antes do desenho da página, para não piscar claro no modo escuro.
(()=>{
 // Outro site não pode mostrar o sistema dentro dele para enganar quem toca na tela.
 if(self!==top){document.documentElement.hidden=true;try{top.location=self.location.href}catch{/* fica escondido */}}
 const root=document.documentElement,system=matchMedia('(prefers-color-scheme: dark)'),read=()=>{try{return localStorage.getItem('lt-tema')||'auto'}catch{return 'auto'}};
 let chosen=read();
 const apply=()=>{const dark=chosen==='dark'||(chosen==='auto'&&system.matches);root.dataset.theme=dark?'dark':'light';
  // As barras do celular (em cima e embaixo) seguem a cor informada aqui.
  for(const [name,value] of [['theme-color',dark?'#15211d':'#ffffff'],['color-scheme',dark?'dark':'light']])document.querySelector(`meta[name=${name}]`)?.setAttribute('content',value)};
 system.addEventListener('change',apply);apply();
 window.ltTema={get:()=>chosen,set:value=>{chosen=value;try{localStorage.setItem('lt-tema',value)}catch{/* vale só até fechar */}apply()}};
})();
