import {request,esc as e} from './api.js';

const roles={owner:['Dono','Faz tudo e cuida da equipe'],editor:['Edita','Muda custos, preços e planilhas'],viewer:['Só consulta','Vê tudo, mas não muda nada']};
export const renderTeam=header=>header('Equipe','Quem entra no LT Gestão e o que pode fazer.')+'<div id="team-view"><section class="card cardpad" role="status">Buscando a equipe…</section></div>';
const choice=(id,current)=>`<select ${id} name="role">${Object.entries(roles).map(([k,[label]])=>`<option value="${k}" ${k===current?'selected':''}>${label}</option>`).join('')}</select>`;

export function mountTeam(root,toast){
 let data=null;
 const paint=()=>{
  root.innerHTML=`<section class="card"><div class="cardhead"><h2>Pessoas</h2></div><div class="tablewrap"><table><thead><tr><th>Usuário</th><th>O que pode fazer</th><th><span class="sales-hidden">Ação</span></th></tr></thead><tbody>${data.people.map(p=>`<tr><td><b>${e(p.user)}</b>${p.me?'<small>Você</small>':''}</td><td>${data.owner&&!p.me?choice(`aria-label="Função de ${e(p.user)}" data-team-role="${e(p.user)}"`,p.role):`${roles[p.role][0]}<small>${roles[p.role][1]}</small>`}</td><td class="right">${data.owner&&!p.me?`<button type="button" class="btn small" data-team-remove="${e(p.user)}">Remover</button>`:''}</td></tr>`).join('')}</tbody></table></div></section>
  ${data.owner?`<form id="team-form" class="card cardpad" novalidate><h2>Incluir pessoa</h2><div class="formgrid team-grid"><div><label for="team-user">Usuário</label><input id="team-user" name="user" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="30"><p class="hint">Só letras minúsculas, números, ponto, hífen ou _.</p></div><div><label for="team-password">Senha inicial</label><input id="team-password" name="password" type="password" autocomplete="new-password"><p class="hint">Pelo menos 8 caracteres.</p></div><div><label for="team-role">O que pode fazer</label>${choice('id="team-role"','viewer')}<p class="hint" id="team-hint">${roles.viewer[1]}.</p></div></div><p class="sales-error" role="alert" hidden></p><div class="formactions"><button class="btn primary">Incluir pessoa</button></div></form>`:'<p class="data-note">Só o dono da loja pode incluir ou remover pessoas.</p>'}`;
 };
 const load=async()=>{try{data=await request('ops/team');if(root.isConnected)paint()}catch(error){if(root.isConnected)root.innerHTML=`<div class="errorbox sales-retry" role="alert"><p>${e(error.message)}</p><button type="button" class="btn small" data-team-retry>Tentar de novo</button></div>`}};
 root.addEventListener('change',async event=>{
  const x=event.target;if(x.id==='team-role'){root.querySelector('#team-hint').textContent=roles[x.value][1]+'.';return}
  if(!x.dataset.teamRole)return;x.disabled=true;
  try{await request('ops/team',{action:'role',user:x.dataset.teamRole,role:x.value});toast(`${x.dataset.teamRole}: ${roles[x.value][0].toLowerCase()}.`)}catch(error){toast(error.message,true)}
  load();
 });
 root.addEventListener('click',async event=>{
  if(event.target.closest('[data-team-retry]')){load();return}
  const b=event.target.closest('[data-team-remove]');if(!b)return;
  if(!b.dataset.sure){b.dataset.sure='1';b.classList.add('danger');b.textContent='Sim, tirar o acesso';return}
  b.disabled=true;try{await request('ops/team',{action:'remove',user:b.dataset.teamRemove});toast('Acesso removido.')}catch(error){toast(error.message,true)}load();
 });
 root.addEventListener('submit',async event=>{
  event.preventDefault();event.stopPropagation();const f=event.target,box=f.querySelector('.sales-error'),button=f.querySelector('button'),user=f.elements.user.value.trim().toLowerCase(),password=f.elements.password.value;
  const fail=(text,field)=>{box.textContent=text;box.hidden=false;field?.focus()};box.hidden=true;
  if(!/^[a-z0-9._-]{3,30}$/.test(user)){fail('Usuário: use de 3 a 30 letras minúsculas, números, ponto, hífen ou _.',f.elements.user);return}
  if(password.length<8){fail('A senha precisa ter pelo menos 8 caracteres.',f.elements.password);return}
  button.disabled=true;button.textContent='Incluindo…';
  try{await request('ops/team',{action:'add',user,password,role:f.elements.role.value});delete f.dataset.dirty;toast(`${user} já pode entrar.`);load()}catch(error){fail(error.message);button.disabled=false;button.textContent='Incluir pessoa'}
 });
 load();
}
