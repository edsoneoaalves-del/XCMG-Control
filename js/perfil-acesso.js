/* XCMG CONNECT 6.13.93 — mudança administrativa de perfil vinculado. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),dialog=$('perfilTrocaDialog'),title=$('perfilTrocaTitulo'),person=$('perfilTrocaPessoa'),info=$('perfilTrocaInfo'),
 vinculo=$('perfilTrocaVinculo'),buscaCadastro=$('perfilTrocaBuscaCadastro'),cadastro=$('perfilTrocaCadastro'),loginAviso=$('perfilTrocaLoginAviso'),
 permBox=$('perfilTrocaPermBox'),buscaPerm=$('perfilTrocaBuscaPerm'),perms=$('perfilTrocaPerms'),status=$('perfilTrocaStatus'),save=$('perfilTrocaSalvar'),close=$('perfilTrocaFechar');
 if(!dialog||!save)return;
 let ctx,token=null,epoch=0,uid=null,dest=null,data=null,busy=false,selected=new Set();
 const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const node=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
 const allowed=()=>!!ctx?.admin()&&!!ctx?.token();
 const valid=(t,e)=>allowed()&&ctx.token()===t&&token===t&&epoch===e;
 function clear(){
   epoch++;token=null;uid=null;dest=null;data=null;busy=false;selected.clear();perms.replaceChildren();cadastro.replaceChildren();buscaCadastro.value='';buscaPerm.value='';
   title.textContent='Alterar perfil';person.textContent='';info.textContent='';loginAviso.textContent='';status.textContent='';
   vinculo.hidden=true;permBox.hidden=true;save.disabled=true;close.disabled=false;if(dialog.open)dialog.close();
 }
 function syncSave(){save.disabled=busy||!data||!allowed()||(data.tipo==='manual'&&dest==='colaborador'&&!cadastro.value);close.disabled=busy}
 function updateLogin(){
   const c=(data?.candidatos||[]).find(x=>String(x.id)===cadastro.value);
   loginAviso.textContent=c?(norm(c.matricula)===norm(data.login)?'Login mantido: '+c.matricula:'O login passará de '+data.login+' para a matrícula '+c.matricula+'. A senha será mantida.'):'';
   syncSave();
 }
 function renderCadastros(){
   const anterior=cadastro.value,term=norm(buscaCadastro.value),opts=[node('option','Selecione o colaborador')];opts[0].value='';
   for(const c of data?.candidatos||[]){if(!norm(c.nome+' '+c.matricula).includes(term))continue;const opt=node('option',c.nome+' · '+c.matricula);opt.value=String(c.id);opts.push(opt)}
   cadastro.replaceChildren(...opts);cadastro.value=opts.some(x=>x.value===anterior)?anterior:'';updateLogin();
 }
 function renderPerms(){
   perms.replaceChildren();const allowedPerm=new Set(data?.permitidas||[]),query=norm(buscaPerm.value);
   const groups=[...document.querySelectorAll('#permissoesUsuario .permission-group')];
   const used=new Set();
   function add(container,key,label){
    if(!allowedPerm.has(key)||used.has(key))return;used.add(key);
    if(query&&!norm(label+' '+key).includes(query))return;
    const l=node('label','','perfil-troca-check'),check=node('input');check.type='checkbox';check.value=key;check.checked=selected.has(key)||key==='epi_solicitar';check.disabled=key==='epi_solicitar'||busy;
    check.addEventListener('change',()=>{if(check.checked)selected.add(key);else selected.delete(key)});
    l.append(check,node('span',label+(key==='epi_solicitar'?' (mantido)':'')));container.append(l);
   }
   for(const g of groups){
    const group=node('section','','perfil-troca-group'),heading=g.querySelector('summary span')?.textContent||'Permissões';
    group.append(node('h3',heading));for(const input of g.querySelectorAll('input[type=checkbox]'))add(group,input.value,input.closest('label')?.textContent.trim()||input.value);
    if(group.children.length>1)perms.append(group);
   }
   const fallback=node('section','','perfil-troca-group');fallback.append(node('h3','Outras permissões'));for(const p of allowedPerm)add(fallback,p,p);if(fallback.children.length>1)perms.append(fallback);
 }
 async function open(id,target){
   if(!allowed()||busy||!['colaborador','lideranca'].includes(target))return;
   clear();token=ctx.token();uid=String(id);dest=target;const t=token,e=epoch;
   title.textContent=target==='lideranca'?'Alterar para Liderança':'Alterar para Colaborador';status.textContent='Carregando perfil...';busy=true;syncSave();dialog.showModal();
   try{
    const {data:result,error}=await ctx.db.rpc('xcmg_perfil_troca_ler',{p_token:t,p_uid:uid});
    if(!valid(t,e))return;if(error)throw error;
    if(!result||!Array.isArray(result.permissoes)||!Array.isArray(result.permitidas)||!Array.isArray(result.candidatos))throw Error('Resposta inválida.');
    if(target==='lideranca'&&!['colaborador','lideranca'].includes(result.tipo)||target==='colaborador'&&!['manual','lideranca'].includes(result.tipo))throw Error('O perfil mudou. Atualize a lista.');
    data=result;person.textContent=result.nome+' · Login: '+result.login;
    title.textContent=result.tipo==='lideranca'&&target==='lideranca'?'Editar acesso de Liderança':title.textContent;
    busy=false;status.textContent='';
    if(target==='lideranca'){
      info.textContent='Selecione os acessos deste líder. As permissões são independentes do perfil geral dos colaboradores. Solicitar EPI pessoal é mantido. A sessão anterior será encerrada.';
      selected=new Set(result.permissoes.filter(p=>result.permitidas.includes(p)));selected.add('epi_solicitar');permBox.hidden=false;renderPerms();
    }else{
      info.textContent='Serão removidos os acessos exclusivos da liderança e aplicadas as permissões gerais dos colaboradores. A senha e o histórico serão preservados; a sessão anterior será encerrada.';
      if(result.tipo==='manual'){
        vinculo.hidden=false;renderCadastros();
        if(!result.candidatos.length)status.textContent='Não há cadastro ativo sem vínculo disponível. Não é possível juntar duas contas por este recurso.';
      }
    }
    syncSave();
   }catch(err){if(valid(t,e)){busy=false;data=null;status.textContent=err?.message||'Não foi possível consultar o perfil.';syncSave()}}
 }
 async function submit(){
   if(!allowed()||busy||!data||save.disabled)return;
   const c=(data.candidatos||[]).find(x=>String(x.id)===cadastro.value);
   const loginChange=c?' Vincular a '+c.nome+' (matrícula '+c.matricula+').'+(norm(c.matricula)!==norm(data.login)?' O login passará a ser '+c.matricula+'.':''):'';
   const label=dest==='lideranca'?'Liderança':'Colaborador';
   if(!confirm('Confirmar '+label+' para '+data.nome+'?'+loginChange+' A sessão anterior será encerrada.'))return;
   const t=token,e=epoch,target=dest,id=uid,body={p_token:t,p_uid:id,p_destino:target,p_esperado:data.tipo,p_anteriores:data.permissoes,p_permissoes:target==='lideranca'?[...selected]:[],p_cid:target==='colaborador'&&data.tipo==='manual'?cadastro.value:null};
   busy=true;syncSave();if(target==='lideranca')renderPerms();status.textContent='Salvando...';
   try{
     const {error}=await ctx.db.rpc('xcmg_perfil_troca_salvar',body);
     if(!valid(t,e))return;if(error)throw error;
     await ctx.saved(target);
     if(!valid(t,e))return;clear();
   }catch(err){if(valid(t,e)){busy=false;status.textContent=err?.message||'Não foi possível salvar.';if(target==='lideranca')renderPerms();syncSave()}}
 }
 close.addEventListener('click',()=>{if(!busy)clear()});dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)clear()});
 buscaCadastro.addEventListener('input',renderCadastros);cadastro.addEventListener('change',updateLogin);buscaPerm.addEventListener('input',renderPerms);save.addEventListener('click',submit);
 window.XCMGPerfil={init(c){ctx=c},open,clear,permissions(){if(token&&!valid(token,epoch))clear()}};
})();
