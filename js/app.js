(function(){
'use strict';
const $=id=>document.getElementById(id);
const SUPABASE_URL='https://exsvzguzgfwuclincgov.supabase.co';
const SUPABASE_KEY='sb_publishable_UhqP2AmVQ2zg7wfllbJSvg_xmiD5sFM';
const REG_KEY='xcmg_registros_v2',CFG_KEY='xcmg_config_v2',COL_KEY='xcmg_colaboradores_cache_v1',FERIAS_KEY='xcmg_programacao_ferias_v1',FERIAS_TABLE='xcmg_programacao_ferias',FERIAS_CICLOS_KEY='xcmg_ferias_ciclos_manuais_v1',QUEUE_KEY='xcmg_fila_offline_v1',MIG_KEY='xcmg_supabase_migrado_v41',VIEW_KEY='xcmg_mostrar_todos_registros',MOTIVOS_KEY='xcmg_motivos_rh_v2',CATEGORIAS_KEY='xcmg_categorias_rh_v3',HF_KEY='xcmg_homem_frota_v1',HF_TABLE='xcmg_homem_frota';
const CATS=['Férias','Atestado','Falta não justificada','Desligamento','Outras justificativas','Folga compensada'];
const MOTIVOS_POR_CATEGORIA={
  'Férias':['Férias','Folga compensada'],
  'Saúde':['Atestado Médico','Exame Periódico'],
  'Ausências':['Falta justificada','Falta Não Justificada'],
  'Afastamentos':['INSS/Afastado','Licença-maternidade','Licença-paternidade','Outros afastamentos/licenças'],
  'Falta de mão de obra':['Falta de Operador','Falta de Sinaleiro']
};
const MOTIVOS_PADRAO=Object.values(MOTIVOS_POR_CATEGORIA).flat();
const ICONES_CATEGORIA={'Férias':'📅','Saúde':'🏥','Ausências':'⚠️','Afastamentos':'↗️','Falta de mão de obra':'🚨'};
let categoriasRH=[];
const PADRAO={turma:'Turma D',efetivoTotal:0,nomeSistema:'XCMG CONNECT',desenvolvedor:'Edson de Oliveira Alves',estiloSimbolos:'completo',periodosFechamento:[]};
let registros=[],colaboradores=[],homemFrota=lerLocal(HF_KEY,[]),programacaoFerias=[],ajustesCiclosFerias=lerLocal(FERIAS_CICLOS_KEY,{}),feriasNuvemDisponivel=false,config={...PADRAO},editando=null,editandoEfetivoId=null,editandoFeriasId=null,cicloProgramacaoSelecionado=null,canalRealtime=null,carregando=false,importandoColaboradores=false,fotoAtual={url:'',path:''},removerFotoAtual=false,editandoPeriodoId=null,editandoHFId=null,hfVinculoId=null,hfNuvemDisponivel=false;
const VP_CANCEL_KEY='xcmg_ferias_canceladas_v98';let vpCanceladas=lerLocal(VP_CANCEL_KEY,[]);if(!Array.isArray(vpCanceladas))vpCanceladas=[];
const VP=window.XCMGFeriasPlanejamento, VP_CFG_KEY='xcmg_ferias_planejamento_v95';let vpConfig=VP.regras(lerLocal(VP_CFG_KEY,{})),vpConfigOnline=false,vpTab='programacoes',vpSugestoes=[],vpSemVaga=[],vpAnoPrevia=null,vpGravando=false,vpPreviaEditada=false;let vpModoJanela='planejamento',vpDetalheAberto=null;
let conexaoReal=navigator.onLine!==false,verificandoConexao=false;
const AUTH_KEY='xcmg_auth_v5',LAST_LOGIN_KEY='xcmg_ultimo_login_v5',OFFLINE_CRED_KEY='xcmg_credencial_offline_v1';let usuarioAtual=null,editandoUsuarioId=null,recadosBloqueadoToken=null;

let asoFerias=[],asoData=[],asoReady=false,asoEditing=null,asoLoading=false;
let asoRenderedSnapshot=null, asoEfetivo=null, asoSnapshot=null;
const asoDefaults={limit:3,different:true,first:true,minDays:15,maxDays:60,strictTeams:['D']};
let asoRules={...asoDefaults};
let asoLoadToken=null,asoLoadScope='',asoLoadSeq=0,asoLoadError='',asoDashboardToken=null;
const asoDashboardExpanded=new Set();
const THEME_KEY='xcmg_tema_v6';
function aplicarTema(tema){
  const escolhido=tema==='light'?'light':'dark';
  document.documentElement.dataset.theme=escolhido;
  const claro=escolhido==='light';
  try{localStorage.setItem(THEME_KEY,escolhido)}catch{}
  const botao=$('btnTema');
  if(botao){
    const icone=botao.querySelector('.theme-icon');
    const texto=botao.querySelector('.theme-label');
    if(icone)icone.textContent=claro?'☾':'☀';
    if(texto)texto.textContent=claro?'Escuro':'Claro';
    botao.title=claro?'Ativar tema escuro':'Ativar tema claro';
    botao.setAttribute('aria-label',botao.title);
  }
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.setAttribute('content',claro?'#f4f7fb':'#061625');
}
function alternarTema(){aplicarTema(document.documentElement.dataset.theme==='dark'?'light':'dark')}

const db=window.supabase?.createClient?window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}):null;

window.XCMGTreinamentos?.init({db,token:()=>usuarioAtual?.token,can:temPermissao,open:abrirPagina,escape:escapar,today:hoje});
window.XCMGMonitor?.init({db,token:()=>usuarioAtual?.token,online:estaOnline,dashboard:()=>$('dashboard')?.classList.contains('active')});
window.XCMGPerfil?.init({db,token:()=>usuarioAtual?.token,admin:()=>Boolean(usuarioAtual?.administrador),async saved(destino){await carregarUsuarios();if(usuarioAtual?.administrador)selecionarGrupoUsuarios(destino==='lideranca'?'lideranca':'colaboradores')}});



/* XCMG CONNECT — acesso individual por matrícula e consulta administrativa de senhas iniciais. Nenhuma senha é persistida no navegador. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const options=[
 ['escala_ver','Consultar escala'],['escala_exportar_pdf','Exportar escala em PDF'],
 ['ferias_ver','Consultar férias'],['epi_solicitar','Solicitar EPI'],
 ['dashboard_ver','Visualizar Dashboard'],['dashboard_efetivo','Efetivo'],['dashboard_disponiveis','Disponíveis'],
 ['dashboard_ferias','Férias do dia'],['dashboard_falta_mao_obra','Falta de mão de obra'],
 ['dashboard_proximas_ferias','Próximas férias'],['dashboard_disponibilidade','Disponibilidade'],
 ['dashboard_distribuicao_local','Distribuição por local'],['homem_frota_ver','Consultar Homem × Frota'],['ativos_ver','Consultar ativos']
 ];
 let rows=[],selected=new Set(),issued=[],busy=false,scopeToken=null,ctx,singleMode=false,baseGeracao=null;
 const el=$('colabAcessosDialog'),button=$('btnGerarAcessos'),vault=$('colabSenhaDialog'),vaultButton=$('btnSenhasColaboradores');
 let vaultRows=[],vaultToken=null,vaultEpoch=0,vaultBusy=false,vaultBatchBusy=false,vaultLoaded=false,revealed=null;
 const perfilDialog=$('colabPerfilDialog'),perfilButton=$('btnEditarAcessoGeral');
 let perfilToken=null,perfilEpoch=0,perfilBusy=false,perfilData=null,perfilUid=null,perfilSet=new Set();
 if(!el||!button)return;
 const admin=()=>!!ctx?.admin()&&!!ctx.token();
 const status=t=>{$('colabAcessosStatus').textContent=t};
 function clear(){
  rows=[];selected.clear();issued=[];scopeToken=null;busy=false;baseGeracao=null;closeVault(true);closePerfil(true);
  $('colabAcessosLista').replaceChildren();$('colabAcessosCredenciais').replaceChildren();
  $('colabAcessosConfirmar').checked=false;status('');if(el.open)el.close();
 }
 function permissions(){button.hidden=!admin();if(vaultButton)vaultButton.hidden=!admin();if(perfilButton)perfilButton.hidden=!admin();if(!admin()||(scopeToken&&scopeToken!==ctx.token())||(vaultToken&&vaultToken!==ctx.token())||(perfilToken&&perfilToken!==ctx.token()))clear()}
 async function rpc(name,args={}){
  if(!admin()||scopeToken!==ctx.token())throw Error('Sessão alterada.');
  const t=scopeToken,{data,error}=await ctx.db.rpc(name,{p_token:t,...args});
  if(t!==ctx.token()||scopeToken!==t)throw Error('Sessão alterada.');
  if(error)throw Error(error.message||'Falha de comunicação.');return data;
 }
 function text(tag,value,cls){const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n}
 function update(){
  $('colabAcessosTotal').textContent=rows.filter(r=>r.status==='Pendente').length+' pendente(s) · '+selected.size+' selecionado(s)';
  $('colabAcessosGerar').disabled=busy||!selected.size||!$('colabAcessosConfirmar').checked||!Array.isArray(baseGeracao);
  $('colabAcessosConfirmar').disabled=busy;
  $('colabAcessosPerms').querySelectorAll('input').forEach(x=>x.disabled=true);
  $('colabAcessosFechar').disabled=busy;
 }
 function render(){
  const q=$('colabAcessosBusca').value.trim().toLowerCase(),list=$('colabAcessosLista');
  list.replaceChildren();
  for(const r of rows.filter(r=>(r.nome+' '+r.matricula+' '+r.funcao).toLowerCase().includes(q))){
   const lab=document.createElement('label');lab.className='colab-acessos-row';
   const cb=document.createElement('input');cb.type='checkbox';cb.disabled=busy||r.status!=='Pendente';cb.checked=selected.has(r.id);
   cb.onchange=()=>{if(cb.checked){if(singleMode)selected.clear();selected.add(r.id)}else selected.delete(r.id);if(singleMode){render();list.querySelector('input:checked')?.focus({preventScroll:true})}else update()};
   const name=document.createElement('div');name.append(text('strong',r.nome),text('small',r.matricula+' · '+r.funcao));
   lab.append(cb,name,text('small',r.status,'colab-acessos-state'));list.append(lab);
  }
  update();
 }
 function catalogoPermissoes(){
  const mapa=new Map();
  for(const g of document.querySelectorAll('#permissoesUsuario .permission-group')){
   const grupo=g.querySelector('summary span')?.textContent?.trim()||'Outras permissões';
   for(const input of g.querySelectorAll('input[type="checkbox"][value]')){
    if(!mapa.has(input.value))mapa.set(input.value,{id:input.value,label:input.closest('label')?.textContent?.trim()||input.value,grupo});
   }
  }
  for(const [id,label] of options)if(!mapa.has(id))mapa.set(id,{id,label,grupo:'Outras permissões'});
  return mapa;
 }
 function getPerms(){return Array.isArray(baseGeracao)?[...baseGeracao]:[]}
 function renderPerms(p){
  const perms=$('colabAcessosPerms'),mapa=catalogoPermissoes();perms.replaceChildren();
  if(!p.length){perms.append(text('small','Nenhuma permissão geral selecionada.'));return}
  for(const id of p){const lab=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=id;input.checked=true;input.disabled=true;lab.append(input,text('span',mapa.get(id)?.label||id));perms.append(lab)}
 }
 function perfilCurrent(epoch){return admin()&&perfilDialog?.open&&perfilToken===ctx.token()&&epoch===perfilEpoch}
 function closePerfil(force=false){
  if(perfilBusy&&!force)return;
  perfilEpoch++;perfilToken=null;perfilData=null;perfilUid=null;perfilSet.clear();perfilBusy=false;
  if(perfilDialog){$('colabPerfilLista').replaceChildren();$('colabPerfilStatus').textContent='';$('colabPerfilSalvar').disabled=true;if(perfilDialog.open)perfilDialog.close()}
 }
 function perfilStatus(t){$('colabPerfilStatus').textContent=t}
 function renderPerfil(){
  const list=$('colabPerfilLista'),mapa=catalogoPermissoes();list.replaceChildren();
  if(!perfilData)return;
  const base=new Set(perfilData.gerais),individual=perfilUid!==null;
  const allowed=new Set(individual?[...perfilData.permitidas_individuais,...perfilData.adicionais]:perfilData.permitidas_gerais);
  if(individual)for(const id of base)allowed.add(id);
  const grupos=new Map();
  for(const id of allowed){const meta=mapa.get(id)||{label:id,grupo:'Permissões anteriores'};if(!grupos.has(meta.grupo))grupos.set(meta.grupo,[]);grupos.get(meta.grupo).push({id,label:meta.label})}
  for(const [grupo,items] of grupos){
   const det=document.createElement('details');det.className='permission-group';det.open=items.some(x=>perfilSet.has(x.id)||individual&&base.has(x.id));
   const sum=text('summary',grupo);det.append(sum);const rows=document.createElement('div');rows.className='colab-perfil-items';
   for(const {id,label} of items){
    const row=document.createElement('label');row.className='colab-perfil-item';const cb=document.createElement('input');cb.type='checkbox';cb.value=id;cb.checked=perfilSet.has(id);cb.disabled=perfilBusy;
    cb.onchange=()=>{if(cb.checked)perfilSet.add(id);else perfilSet.delete(id);perfilStatus('Alterações não salvas.')};
    row.append(cb,text('span',label));if(individual&&base.has(id))row.append(text('small','Herdada','colab-herdada'));rows.append(row);
   }det.append(rows);list.append(det);
  }
  $('colabPerfilSalvar').disabled=perfilBusy;
  $('colabPerfilFechar').disabled=perfilBusy;
 }
 async function openPerfil(uid=null,nome=''){
  if(!admin()||!perfilDialog||perfilDialog.open)return;
  if(!navigator.onLine)return alert('Conecte-se à internet para editar permissões.');
  closePerfil(true);perfilUid=uid===null?null:Number(uid);perfilToken=ctx.token();const epoch=++perfilEpoch;
  $('colabPerfilTitulo').textContent=perfilUid===null?'Editar acesso geral':'Acesso individual — '+nome;
  $('colabPerfilInfo').textContent=perfilUid===null?'Carregando perfil geral…':'Carregando permissões herdadas e adicionais…';
  $('colabPerfilFechar').disabled=false;$('colabPerfilSalvar').disabled=true;perfilDialog.showModal();perfilBusy=true;perfilStatus('Carregando…');
  // Permite cancelar uma leitura pendente, sem cancelar gravações.
  perfilBusy=false;
  try{const {data,error}=await ctx.db.rpc('xcmg_colab_perfil_ler',{p_token:perfilToken,p_uid:perfilUid});if(!perfilCurrent(epoch))return;if(error)throw Error(error.message);
   if(!data||!Array.isArray(data.gerais)||!Array.isArray(data.adicionais)||!Array.isArray(data.permitidas_gerais)||!Array.isArray(data.permitidas_individuais))throw Error('Resposta inválida.');
   perfilData=data;perfilSet=new Set(perfilUid===null?data.gerais:data.adicionais);
   $('colabPerfilInfo').textContent=perfilUid===null?('As permissões gerais serão aplicadas a '+data.total+' conta(s) vinculada(s), inclusive futuras. Permissões administrativas críticas ficam na edição individual.'):'Marque somente os acessos adicionais. A indicação Herdada significa que a permissão já faz parte do perfil geral; marcar também mantém esse acesso se a base mudar.';
   $('colabPerfilSalvar').textContent=perfilUid===null?'Salvar acesso geral':'Salvar adicionais';perfilStatus('');renderPerfil();
  }catch(e){if(perfilCurrent(epoch))perfilStatus('Não foi possível carregar: '+e.message)}
 }
 async function salvarPerfil(){
  if(!perfilData||perfilBusy||!perfilCurrent(perfilEpoch))return;
  const individual=perfilUid!==null,permissoes=[...perfilSet];
  if(!confirm(individual?'Salvar os adicionais deste colaborador?':'Salvar o acesso geral para '+perfilData.total+' colaborador(es) e novos cadastros? As permissões individuais serão preservadas. Sessões com permissões alteradas serão encerradas.'))return;
  const epoch=perfilEpoch,t=perfilToken;perfilBusy=true;renderPerfil();perfilStatus('Salvando…');
  try{
   const args={p_token:t,p_permissoes:permissoes,p_revisao:perfilData.revisao};
   if(individual){args.p_uid=perfilUid;args.p_anteriores=perfilData.adicionais}
   const {data,error}=await ctx.db.rpc(individual?'xcmg_colab_adicionais_salvar':'xcmg_colab_perfil_salvar',args);
   if(!perfilCurrent(epoch))return;if(error)throw Error(error.message);
   try{await ctx.refreshUsers()}catch(e){console.warn('Perfil salvo; atualize a lista de usuários.',e)}if(!perfilCurrent(epoch))return;
   closePerfil(true);alert(individual?'Adicionais salvos.':'Perfil geral salvo. '+data+' conta(s) tiveram as permissões atualizadas.');
  }catch(e){if(perfilCurrent(epoch)){perfilStatus('Não foi possível salvar: '+e.message);perfilBusy=false;renderPerfil()}}
 }
 async function load(){const r=await rpc('xcmg_colab_acessos_listar');if(!Array.isArray(r))throw Error('Resposta inválida.');rows=r.map(x=>({...x,id:String(x.id)}));selected=new Set([...selected].filter(id=>rows.some(r=>r.id===id&&r.status==='Pendente')));render()}
 async function open(single=false){
  if(!admin()||busy||el.open)return;if(!navigator.onLine)return alert('Conecte-se à internet para gerar acessos.');
  singleMode=single===true;
  $('colabAcessosTitulo').textContent=singleMode?'Novo usuário — Colaborador':'Gerar usuários pelo efetivo';
  $('colabAcessosTodos').hidden=singleMode;
  $('colabAcessosGerar').textContent=singleMode?'Gerar acesso':'Gerar acessos selecionados';
  scopeToken=ctx.token();issued=[];rows=[];selected.clear();$('colabAcessosBusca').value='';$('colabAcessosConfirmar').checked=false;
  $('colabAcessosCredenciais').replaceChildren();$('colabAcessosLista').replaceChildren();$('colabAcessosResultados').hidden=true;
  baseGeracao=null;renderPerms([]);status('Consultando efetivo e permissões…');busy=true;update();el.showModal();
  try{
   await ctx.refreshUsers();
   if(scopeToken!==ctx.token())return;
   const modelo=await rpc('xcmg_colab_perfil_ler',{p_uid:null});
   if(!modelo||!Array.isArray(modelo.gerais))throw Error('Perfil geral indisponível. Execute o SQL 6.13.77.');
   baseGeracao=modelo.gerais;renderPerms(baseGeracao);
   $('colabAcessosOrigem').textContent='Acesso herdado do perfil geral. Para mudar, use Editar acesso geral.';
   await load();status(singleMode?'Selecione um colaborador e confira as permissões.':'Selecione os colaboradores e confira as permissões.');
  }catch(e){if(scopeToken===ctx.token())status('Não foi possível carregar: '+e.message)}
  finally{if(scopeToken===ctx.token()){busy=false;render()}}
 }
 function credentials(){
  const list=$('colabAcessosCredenciais');list.replaceChildren();$('colabAcessosResultados').hidden=!issued.length;
  for(const a of issued){
   const r=document.createElement('div');r.className='colab-acessos-credential';
   const info=document.createElement('div');info.append(text('strong',a.nome),text('small','Matrícula: '+a.matricula),text('code',a.senha));
   const actions=document.createElement('div');actions.className='colab-senha-actions';
   const copy=(label,raw)=>{const b=text('button',label,raw?'primary':'secondary');b.type='button';b.onclick=async()=>{
    const t=scopeToken;if(!admin()||!t||t!==ctx.token()||!el.open||!issued.includes(a))return;
    try{await navigator.clipboard.writeText(raw?a.senha:'XCMG CONNECT\nUsuário: '+a.matricula+'\nSenha: '+a.senha);if(scopeToken===t&&ctx.token()===t){status(raw?'Senha copiada. Envie apenas ao colaborador.':'Acesso copiado. Envie apenas ao colaborador.');}}
    catch{if(scopeToken===t&&ctx.token()===t)status('Não foi possível copiar. Selecione manualmente a senha exibida.')}
   };actions.append(b)};
   copy('Copiar senha',true);copy('Copiar acesso',false);r.append(info,actions);list.append(r);
  }
 }
 async function generate(){
  const ids=[...selected],perms=getPerms();if(!admin()||busy||!ids.length||(singleMode&&ids.length!==1)||!Array.isArray(baseGeracao)||!$('colabAcessosConfirmar').checked)return;
  if(!confirm('Gerar '+ids.length+' acesso(s) individual(is) com o perfil geral vigente? Contas existentes não serão alteradas.'))return;
  const t=scopeToken;busy=true;render();let done=0,skipped=0;
  try{
   for(let i=0;i<ids.length;i+=10){
    if(t!==ctx.token()||scopeToken!==t)return;
    status('Gerando acessos… '+i+' de '+ids.length);
    const data=await rpc('xcmg_colab_acessos_gerar',{p_ids:ids.slice(i,i+10),p_permissoes:perms});
    if(!Array.isArray(data))throw Error('Resposta de geração inválida.');
    for(const r of data){if(r.status==='Criado'){issued.push(r);done++;}else skipped++;selected.delete(String(r.id))}
    credentials();
   }
   await load();await ctx.refreshUsers();
   if(scopeToken===t)status(done+' acesso(s) criado(s); '+skipped+' ignorado(s). Copie e distribua as senhas individualmente.');
  }catch(e){if(scopeToken===t){status('Operação interrompida: '+e.message+'. '+done+' acesso(s) confirmado(s). Se houve falha de rede, consulte a lista antes de repetir.');try{await load();await ctx.refreshUsers()}catch{}}}
  finally{if(scopeToken===t){busy=false;$('colabAcessosConfirmar').checked=false;render()}}
 }
 function close(){if(busy)return;clear()}
 function closeVault(force=false){
  if(vaultBatchBusy&&force!==true)return;
  vaultEpoch++;vaultToken=null;vaultRows=[];revealed=null;vaultBusy=false;vaultBatchBusy=false;vaultLoaded=false;
  if(!vault)return;$('colabSenhaLista').replaceChildren();$('colabSenhaBusca').value='';$('colabSenhaStatus').textContent='';if(vault.open)vault.close();
 }
 const vaultCurrent=(epoch)=>admin()&&vault?.open&&vaultToken===ctx.token()&&epoch===vaultEpoch;
 function vaultStatus(message){$('colabSenhaStatus').textContent=message}
 async function vaultRpc(name,args,epoch){
  if(!vaultCurrent(epoch))throw Error('Sessão alterada.');
  const {data,error}=await ctx.db.rpc(name,{p_token:vaultToken,...args});
  if(!vaultCurrent(epoch))throw Error('Sessão alterada.');
  if(error)throw Error(error.message||'Falha de comunicação.');return data;
 }
 function renderVault(){
  const list=$('colabSenhaLista'),q=$('colabSenhaBusca').value.trim().toLowerCase();list.replaceChildren();
  $('colabSenhaAtualizar').disabled=vaultBusy;$('colabSenhaBusca').disabled=vaultBusy;$('colabSenhaFechar').disabled=vaultBatchBusy;
  const pendentes=vaultRows.filter(r=>!r.disponivel).length;
  if($('colabSenhaDisponiveis'))$('colabSenhaDisponiveis').textContent=vaultLoaded?vaultRows.length-pendentes:'—';
  if($('colabSenhaPendentes'))$('colabSenhaPendentes').textContent=vaultLoaded?pendentes:'—';
  const gerar=$('colabSenhaGerarPendentes');if(gerar){gerar.disabled=vaultBusy||!vaultLoaded||!pendentes;gerar.textContent=vaultBatchBusy?'Gerando senhas…':'Gerar senhas pendentes'+(vaultLoaded&&pendentes?' ('+pendentes+')':'')}

  const matches=vaultRows.filter(r=>(r.nome+' '+r.matricula).toLowerCase().includes(q));
  if(!matches.length){list.append(text('p','Nenhum acesso encontrado.'));return}
  for(const a of matches){
   const row=document.createElement('div');row.className='colab-acessos-credential colab-senha-row';
   const info=document.createElement('div'),shown=revealed&&revealed.id===a.id;
   info.append(text('strong',a.nome),text('small','Matrícula: '+a.matricula),text('code',shown?revealed.senha:a.disponivel?'••••••••••':'Senha inicial indisponível'));
   const actions=document.createElement('div');actions.className='colab-senha-actions';
   const action=(label,fn,cls='secondary')=>{const b=text('button',label,cls);b.type='button';b.disabled=vaultBusy;b.onclick=fn;actions.append(b);return b};
   if(a.disponivel||shown)action(shown?'Ocultar':'Mostrar',()=>{if(shown){revealed=null;renderVault()}else vaultOperate(a,false)});
   if(shown){
    const copy=async(raw)=>{const epoch=vaultEpoch;if(!vaultCurrent(epoch)||vaultBusy||revealed?.id!==a.id)return;
     const senha=revealed.senha;
     try{await navigator.clipboard.writeText(raw?senha:'XCMG CONNECT\nUsuário: '+a.matricula+'\nSenha: '+senha);if(vaultCurrent(epoch))vaultStatus(raw?'Senha copiada. Envie apenas ao colaborador.':'Acesso copiado. Envie apenas ao colaborador.')}
     catch{if(vaultCurrent(epoch))vaultStatus('Não foi possível copiar. Selecione manualmente a senha exibida.')}
    };
    action('Copiar senha',()=>copy(true),'primary');
    action('Copiar acesso',()=>copy(false));
   }
   action(a.disponivel?'Redefinir senha':'Gerar nova senha',()=>vaultOperate(a,true),a.disponivel?'secondary':'success');
   row.append(info,actions);list.append(row);
  }
 }
 async function loadVault(){
  if(vaultBusy||!vaultCurrent(vaultEpoch))return;
  const epoch=++vaultEpoch;revealed=null;vaultBusy=true;vaultLoaded=false;vaultStatus('Consultando acessos…');renderVault();
  try{const data=await vaultRpc('xcmg_colab_senhas_listar',{},epoch);if(!Array.isArray(data))throw Error('Resposta inválida.');vaultRows=data.map(a=>({...a,id:String(a.id)}));vaultLoaded=true;vaultStatus(vaultRows.length+' colaborador(es) com acesso individual.')}
  catch(e){if(vaultCurrent(epoch)){vaultRows=[];vaultLoaded=false;vaultStatus('Não foi possível consultar: '+e.message)}}
  finally{if(vaultCurrent(epoch)){vaultBusy=false;renderVault()}}
 }
 async function vaultOperate(a,reset){
  if(vaultBusy||!vaultCurrent(vaultEpoch))return;
  if(reset&&!confirm('Gerar uma nova senha para '+a.nome+'? A senha anterior deixará de funcionar e as sessões serão encerradas.'))return;
  const epoch=++vaultEpoch;revealed=null;vaultBusy=true;renderVault();vaultStatus(reset?'Gerando nova senha…':'Consultando senha inicial…');
  try{const senha=await vaultRpc(reset?'xcmg_colab_senha_nova':'xcmg_colab_senha_revelar',{p_uid:a.id},epoch);if(typeof senha!=='string'||!senha)throw Error('Senha indisponível.');a.disponivel=true;revealed={id:a.id,senha};vaultStatus(reset?'Nova senha gerada. Copie e envie individualmente.':'Senha inicial exibida.')}
  catch(e){if(vaultCurrent(epoch))vaultStatus('Não foi possível concluir: '+e.message+' Atualize a lista antes de tentar novamente.')}
  finally{if(vaultCurrent(epoch)){vaultBusy=false;renderVault()}}
 }
 async function vaultGerarPendentes(){
  if(vaultBusy||!vaultLoaded||!vaultCurrent(vaultEpoch))return;
  const ids=[...new Set(vaultRows.filter(r=>!r.disponivel).map(r=>r.id))];
  if(!ids.length)return;
  if(!confirm('Gerar '+ids.length+' senha(s) inicial(is) pendente(s) de todos os colaboradores elegíveis, inclusive fora da busca atual? As senhas anteriores desses acessos deixarão de funcionar e suas sessões serão encerradas. As senhas já disponíveis serão preservadas.'))return;
  const epoch=++vaultEpoch;revealed=null;vaultBusy=true;vaultBatchBusy=true;let geradas=0,ignoradas=0,erro='';
  renderVault();
  try{
   for(let i=0;i<ids.length;i+=10){
    if(!vaultCurrent(epoch))return;
    vaultStatus('Gerando senhas pendentes… '+i+' de '+ids.length);
    const lote=ids.slice(i,i+10),data=await vaultRpc('xcmg_colab_senhas_pendentes_gerar',{p_ids:lote},epoch);
    if(!data||!Number.isInteger(data.geradas)||!Number.isInteger(data.ignoradas)||data.geradas<0||data.ignoradas<0||data.geradas+data.ignoradas!==lote.length)throw Error('Resposta de geração inválida.');
    geradas+=data.geradas;ignoradas+=data.ignoradas;
   }
  }catch(e){if(vaultCurrent(epoch))erro=e.message||'Falha de comunicação.'}
  finally{
   if(vaultCurrent(epoch)){
    try{const data=await vaultRpc('xcmg_colab_senhas_listar',{},epoch);if(!Array.isArray(data))throw Error('Resposta inválida.');vaultRows=data.map(a=>({...a,id:String(a.id)}));vaultLoaded=true}
    catch(e){if(vaultCurrent(epoch)){vaultRows=[];vaultLoaded=false;erro+=(erro?' ':'')+'Lista não atualizada. Clique Atualizar.'}}
    if(vaultCurrent(epoch)){vaultBusy=false;vaultBatchBusy=false;renderVault();vaultStatus((erro?'Geração interrompida. '+erro+' ':'')+geradas+' senha(s) gerada(s) confirmada(s); '+ignoradas+' preservada(s) ou não elegível(is). '+(erro?'Consulte a lista atual antes de repetir.':'Consulte e copie cada acesso individualmente.'))}
   }
  }
 }
 function openVault(busca=''){
  if(!admin()||!vault||vault.open)return;if(!navigator.onLine)return alert('Conecte-se à internet para consultar senhas.');
  closeVault();$('colabSenhaBusca').value=typeof busca==='string'?busca:'';vaultToken=ctx.token();vault.showModal();loadVault();
 }
 function init(api){
  ctx=api;button.onclick=()=>open(false);
  if(perfilDialog&&perfilButton){perfilButton.onclick=()=>openPerfil();$('colabPerfilFechar').onclick=()=>closePerfil();$('colabPerfilSalvar').onclick=salvarPerfil;perfilDialog.addEventListener('cancel',e=>{e.preventDefault();closePerfil()});}
  if(vault&&vaultButton){
   vaultButton.onclick=openVault;$('colabSenhaFechar').onclick=()=>closeVault();if($('colabSenhaGerarPendentes'))$('colabSenhaGerarPendentes').onclick=vaultGerarPendentes;
   vault.addEventListener('cancel',e=>{e.preventDefault();closeVault()});
   $('colabSenhaBusca').oninput=()=>{revealed=null;renderVault()};$('colabSenhaAtualizar').onclick=loadVault;
  }$('colabAcessosFechar').onclick=close;
  el.addEventListener('cancel',e=>{e.preventDefault();close()});
  $('colabAcessosBusca').oninput=render;$('colabAcessosTodos').onclick=()=>{if(!busy&&!singleMode){rows.filter(r=>r.status==='Pendente').forEach(r=>selected.add(r.id));render()}};
  $('colabAcessosNenhum').onclick=()=>{if(!busy){selected.clear();render()}};
  $('colabAcessosConfirmar').onchange=update;$('colabAcessosGerar').onclick=generate;permissions();
 }
 window.XCMGAcessos={init,permissions,clear,openSingle:()=>open(true),openVaultFor:login=>openVault(String(login||'')),openExtras:(uid,nome)=>openPerfil(uid,nome)};
})();
window.XCMGAcessos?.init({db,token:()=>usuarioAtual?.token,admin:()=>Boolean(usuarioAtual?.administrador),users:()=>window.__xcmgUsuarios||[],refreshUsers:carregarUsuarios,perms:permissoesEfetivas});


function lerLocal(k,p){try{const v=JSON.parse(localStorage.getItem(k));return v??p}catch{return p}}

async function hashCredencial(login,senha){
  const texto=`${String(login||'').trim().toLowerCase()}::${String(senha||'')}`;
  if(window.crypto?.subtle){
    const bytes=new TextEncoder().encode(texto);
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,'0')).join('');
  }
  let h=2166136261;for(let i=0;i<texto.length;i++){h^=texto.charCodeAt(i);h=Math.imul(h,16777619)}return String(h>>>0);
}
function acessoColaboradorIndividual(usuario){return Array.isArray(usuario?.permissoes)&&usuario.permissoes.includes("colaborador_acesso_individual_v1")}
function liderancaVinculada(usuario){return acessoColaboradorIndividual(usuario)&&usuario.permissoes.includes("lideranca_vinculada_v1")}
async function salvarCredencialOffline(login,senha,usuario){
  if(acessoColaboradorIndividual(usuario)){localStorage.removeItem(OFFLINE_CRED_KEY);return}
  try{gravarLocal(OFFLINE_CRED_KEY,{login:String(login).trim().toLowerCase(),hash:await hashCredencial(login,senha),usuario,atualizado_em:new Date().toISOString()})}catch(e){console.warn('Não foi possível salvar o acesso offline',e)}
}
async function autenticarOffline(login,senha){
  const cred=lerLocal(OFFLINE_CRED_KEY,null);
  if(!cred?.usuario||acessoColaboradorIndividual(cred.usuario)||cred.login!==String(login).trim().toLowerCase())return null;
  const hash=await hashCredencial(login,senha);
  return hash===cred.hash?cred.usuario:null;
}
function abrirAplicacaoComUsuario(usuario,mensagem='Acesso liberado.'){
  recadosBloqueadoToken=null;usuarioAtual=usuario;localStorage.setItem(AUTH_KEY,JSON.stringify(usuario));
  $('loginStatus').textContent=mensagem;$('loginScreen').classList.add('hidden');$('appShell').classList.remove('hidden');$('loginSenha').value='';$('loginSenha').type='password';$('btnVerSenhaLogin').textContent='👁';
  aplicarPermissoes();const primeira=Array.from(document.querySelectorAll('.nav-item:not(.hidden)'))[0];if(primeira)abrirPagina(primeira.dataset.page);else document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  setTimeout(()=>{carregarDepoisDoLogin();window.recadosAtualizar?.();window.epiAbrirLinkFoto?.();},0);
}

function gravarLocal(k,v){localStorage.setItem(k,JSON.stringify(v))}
function salvarCacheLocal(){gravarLocal(REG_KEY,registros);gravarLocal(CFG_KEY,config);gravarLocal(COL_KEY,colaboradores);gravarLocal(HF_KEY,homemFrota)}
function filaOffline(){return lerLocal(QUEUE_KEY,[])}
function adicionarFilaOffline(acao){const fila=filaOffline();fila.push({...acao,criado_em:new Date().toISOString()});gravarLocal(QUEUE_KEY,fila);statusNuvem(`Offline • ${fila.length} alteração(ões) pendente(s)`,true)}
function estaOnline(){return navigator.onLine!==false&&conexaoReal!==false}
async function verificarConexaoReal(){
  if(verificandoConexao)return estaOnline();
  if(navigator.onLine===false){conexaoReal=false;statusNuvem('Offline');return false}
  verificandoConexao=true;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3500);
  try{
    const r=await fetch(`${SUPABASE_URL}/rest/v1/`,{method:'GET',headers:{apikey:SUPABASE_KEY},cache:'no-store',signal:controller.signal});
    conexaoReal=true;statusNuvem('Online');return true;
  }catch(e){
    conexaoReal=false;statusNuvem('Offline');return false;
  }finally{clearTimeout(timer);verificandoConexao=false}
}
function carregarCacheOffline(){registros=lerLocal(REG_KEY,[]);homemFrota=lerLocal(HF_KEY,[]);config={...PADRAO,...lerLocal(CFG_KEY,{})};colaboradores=lerLocal(COL_KEY,[]);carregarProgramacaoFeriasLocal();reconstruirProgramacaoFeriasDosRegistros();carregarConfig();atualizarTudo();statusNuvem(`Offline • ${filaOffline().length} alteração(ões) pendente(s)`,true)}
async function sincronizarFilaOffline(){if(!estaOnline()||!usuarioAtual||!db)return;const fila=filaOffline();if(!fila.length){statusNuvem('Sincronizado');return}statusNuvem(`Sincronizando ${fila.length} alteração(ões)...`);const restante=[];for(const item of fila){try{if(item.entidade==='registro'){if(item.operacao==='insert'){const dados={...item.dados};delete dados.id_local;const {error}=await db.from('xcmg_registros').insert(dados);if(error)throw error}else if(item.operacao==='update'){const {error}=await db.from('xcmg_registros').update(item.dados).eq('id',item.id);if(error)throw error}else if(item.operacao==='delete'){const {error}=await db.from('xcmg_registros').delete().eq('id',item.id);if(error)throw error}}else if(item.entidade==='colaborador'){if(item.operacao==='insert'){const dados={...item.dados};delete dados.id_local;const {error}=await db.from('xcmg_colaboradores').insert(dados);if(error)throw error}else if(item.operacao==='delete'){const {error}=await db.from('xcmg_colaboradores').delete().eq('id',item.id);if(error)throw error}}else if(item.entidade==='config'){const {error}=await db.from('xcmg_config').upsert(item.dados);if(error)throw error}else if(item.entidade==='categorias'){const {error}=await db.from('xcmg_config').update({categorias_rh:item.dados}).eq('id',1);if(error)throw error}else if(item.entidade==='ferias_programacao'){const {error}=await db.from(FERIAS_TABLE).upsert(item.dados,{onConflict:'nome_chave,inicio,fim'});if(error)throw error}}catch(e){console.error('Falha ao sincronizar item offline',item,e);restante.push(item)}}gravarLocal(QUEUE_KEY,restante);if(restante.length){statusNuvem(`Online • ${restante.length} pendência(s)`,true)}else{await carregarNuvem(true);statusNuvem('Sincronizado')}}

function hoje(){const d=new Date(),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`}
function dataBR(v){if(!v)return'';const [a,m,d]=v.split('-');return `${d}/${m}/${a}`}
function dataHoraBR(d=new Date()){return d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}
function periodoPadrao(data){if(!data)return null;const [a,m,d]=data.split('-').map(Number);let inicio,fim;if(d>=10){inicio=new Date(a,m-1,10);fim=new Date(a,m,9)}else{inicio=new Date(a,m-2,10);fim=new Date(a,m-1,9)}const iso=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;return{inicio:iso(inicio),fim:iso(fim),personalizado:false}}
function normalizarPeriodosFechamento(){const lista=Array.isArray(config.periodosFechamento)?config.periodosFechamento:[];config.periodosFechamento=lista.filter(p=>p&&p.inicio&&p.fim&&p.fim>=p.inicio).map((p,i)=>({id:String(p.id||`periodo-${p.inicio}-${p.fim}-${i}`),inicio:p.inicio,fim:p.fim})).sort((a,b)=>a.inicio.localeCompare(b.inicio));return config.periodosFechamento}
function periodoFechamentoInfo(data){if(!data)return null;const custom=normalizarPeriodosFechamento().find(p=>data>=p.inicio&&data<=p.fim);if(custom)return{...custom,personalizado:true};return periodoPadrao(data)}
function periodoFechamento(data){const p=periodoFechamentoInfo(data);return p?`${dataBR(p.inicio)} a ${dataBR(p.fim)}`:''}
function valorPeriodoFechamento(data){return periodoFechamento(data)}
function periodo(i,f){if(i&&f)return i===f?dataBR(i):`${dataBR(i)} a ${dataBR(f)}`;if(i)return`A partir de ${dataBR(i)}`;if(f)return`Até ${dataBR(f)}`;return''}
function ehEspelhoProgramacaoFerias(r){
  if(!r||normalizarTexto(r.tipo)!=='ferias')return false;
  const descricao=normalizarTexto(r.descricao||'');
  const obs=normalizarTexto(r.observacao||'');
  return descricao.includes('ferias programadas')||obs.includes('retorno previsto');
}
function identidadePessoa(r){
  const nome=normalizarTexto(r?.nome_completo||r?.nome||'').replace(/\s+/g,' ').trim();
  const matricula=String(r?.matricula||'').trim();
  // O nome é a chave visual mais estável entre registros antigos e a programação.
  // A matrícula fica como fallback quando o nome não estiver disponível.
  return nome?`n:${nome}`:(matricula?`m:${matricula}`:'');
}
function chavePessoaPeriodo(r){
  // v6.12.07.10 — registros sintéticos do Homem × Frota representam POSIÇÕES, não pessoas.
  // A chave precisa preservar TAG + tipo da falta; caso contrário, duas posições de operador
  // (ex.: 1JA374 e 1JA230) viram a mesma ocorrência por terem o mesmo nome "Falta de Operador".
  if(r?.origem_homem_frota){
    const tag=normalizarTexto(r?.funcao||r?.equipamento||'');
    const falta=normalizarTexto(r?.motivo||r?.tipo||'');
    return `hf|${tag}|${falta}|${dataISOFlex(r?.inicio)}|${dataISOFlex(r?.fim)}`;
  }
  return `${normalizarTexto(r?.tipo||'')}|${identidadePessoa(r)}|${dataISOFlex(r?.inicio)}|${dataISOFlex(r?.fim)}`;
}
function mesmaPessoa(a,b){
  const ma=String(a?.matricula||'').trim(),mb=String(b?.matricula||'').trim();
  if(ma&&mb&&ma===mb)return true;
  const na=normalizarTexto(a?.nome_completo||a?.nome||'').replace(/\s+/g,' ').trim();
  const nb=normalizarTexto(b?.nome_completo||b?.nome||'').replace(/\s+/g,' ').trim();
  return Boolean(na&&nb&&na===nb);
}
function mesmoPeriodoFerias(a,b){
  return dataISOFlex(a?.inicio)===dataISOFlex(b?.inicio)&&dataISOFlex(a?.fim)===dataISOFlex(b?.fim);
}
function programacaoComoRegistro(p){
  const item=normalizarProgramacaoFerias(p);if(!item)return null;
  return {
    ...item,
    id:`ferias-prog-${chaveProgramacaoFerias(item)}`,
    tipo:'Férias',categoria:'Férias',motivo:'Férias',descricao:'Férias programadas',
    funcao_colaborador:item.funcao_colaborador||item.funcao||'',
    funcao:item.funcao_colaborador||item.funcao||'',
    local:item.local||item.area||'',area:item.area||item.local||'',
    observacao:item.retorno?`Retorno: ${dataBR(item.retorno)}`:'',
    origem_programacao:true
  };
}
function deduplicarRegistros(lista){
  const map=new Map();
  for(const r of lista||[]){
    if(!r)continue;
    const k=chavePessoaPeriodo(r);
    const atual=map.get(k);
    // Se houver a mesma férias nas duas fontes, a programação oficial do Supabase prevalece.
    if(!atual||r.origem_programacao||!atual.origem_programacao)map.set(k,r);
  }
  return [...map.values()];
}
function contarPessoasUnicas(lista){
  const chaves=new Set();
  for(const r of lista||[]){const id=identidadePessoa(r);if(id)chaves.add(id)}
  return chaves.size;
}
// v6.10.21 — a Relação de Férias é exclusiva do Efetivo ATIVO. Registros de ex-colaboradores permanecem no banco/histórico, mas não entram na relação nem nos indicadores atuais.
function feriasColaboradorAtivo(c){return !!c&&normalizarTexto(c.status||'')==='ativo'}
function resolverColaboradorFerias(r){
  const lista=Array.isArray(colaboradores)?colaboradores:[],id=String(r?.colaborador_id??'').trim(),mat=String(r?.matricula||'').trim(),nome=normalizarTexto(r?.nome_completo||r?.nome||'').replace(/\s+/g,' ').trim();
  if(id){const porId=lista.filter(c=>String(c.id??'').trim()===id);if(porId.length)return porId.length===1?porId[0]:null}
  if(mat){const porMat=lista.filter(c=>String(c.matricula||'').trim()===mat);return porMat.length===1&&(!id||!nome||normalizarTexto(porMat[0].nome_completo||porMat[0].nome_exibicao||'').replace(/\s+/g,' ').trim()===nome)?porMat[0]:null}
  if(id||!nome)return null;
  const porNome=lista.filter(c=>normalizarTexto(c.nome_completo||c.nome_exibicao||'').replace(/\s+/g,' ').trim()===nome);
  return porNome.length===1?porNome[0]:null;
}
function programacaoPertenceEfetivoAtivo(r){return feriasColaboradorAtivo(resolverColaboradorFerias(r))}
function programacoesFeriasEfetivoAtivo(){return consolidarProgramacaoFeriasCanonica(programacaoFerias).filter(programacaoPertenceEfetivoAtivo)}
function programacoesAtivasNaData(data){
  const ref=dataISOFlex(data);if(!ref)return[];
  return programacoesFeriasEfetivoAtivo().filter(r=>statusFeriasControle(r,ref)==='EM FÉRIAS').map(programacaoComoRegistro).filter(Boolean);
}
function historicoProgramacaoFeriasAte(data){
  const ref=dataISOFlex(data);if(!ref)return[];
  return consolidarProgramacaoFeriasCanonica(programacaoFerias).filter(r=>statusFeriasControle(r,ref)==='REALIZADO').map(programacaoComoRegistro).filter(Boolean);
}
function registrosManuais(){return registros.filter(r=>!ehEspelhoProgramacaoFerias(r))}
function ativosNaData(data){
  if(!data)return deduplicarRegistros(registrosManuais());
  const ref=dataISOFlex(data);
  const programadas=programacoesAtivasNaData(ref);
  const manuaisAtivos=registrosManuais().filter(r=>ref>=(dataISOFlex(r.inicio)||'0000-01-01')&&ref<=(dataISOFlex(r.fim)||'9999-12-31'));
  const manuaisSemDuplicarFerias=manuaisAtivos.filter(r=>{
    if(normalizarTexto(r.tipo)!=='ferias')return true;
    // Férias da programação oficial têm prioridade. Um registro manual equivalente não entra novamente.
    return !programadas.some(p=>mesmaPessoa(r,p)&&mesmoPeriodoFerias(r,p));
  });
  return deduplicarRegistros([...manuaisSemDuplicarFerias,...programadas]);
}
function historicoAteData(data){
  const ref=dataISOFlex(data)||hoje();
  const manuais=registrosManuais().filter(r=>{
    if(normalizarTexto(r.tipo)!=='ferias')return true;
    return !ehEspelhoProgramacaoFerias(r);
  });
  return deduplicarRegistros([...manuais,...historicoProgramacaoFeriasAte(ref)]);
}
// Consulta consolidada da tela Registros:
// - nunca mostra férias futuras;
// - mostra férias programadas que estão ativas na Data do painel, mesmo sem lançamento manual;
// - mantém férias concluídas no histórico;
// - a programação oficial prevalece sobre uma cópia manual equivalente.
function registrosConsultaAteData(data){
  const ref=dataISOFlex(data)||hoje();
  const manuais=registrosManuais().filter(r=>{
    const inicio=dataISOFlex(r.inicio)||'0000-01-01';
    // Registros manuais futuros também não entram na consulta até a data do painel.
    if(inicio>ref)return false;
    if(normalizarTexto(r.tipo)!=='ferias')return true;
    return !ehEspelhoProgramacaoFerias(r);
  });
  const programadasAtivas=programacoesAtivasNaData(ref);
  const programadasConcluidas=historicoProgramacaoFeriasAte(ref);
  const programadas=[...programadasAtivas,...programadasConcluidas];
  const manuaisSemDuplicarFerias=manuais.filter(r=>{
    if(normalizarTexto(r.tipo)!=='ferias')return true;
    return !programadas.some(p=>mesmaPessoa(r,p)&&mesmoPeriodoFerias(r,p));
  });
  return deduplicarRegistros([...manuaisSemDuplicarFerias,...programadas]);
}
function escapar(t){return String(t??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]))}
function classeTipo(t){return t==='Férias'?'type-ferias':t==='Atestado'||t==='Atestado Médico'?'type-atestado':t==='Desligamento'?'type-desligamento':t==='Folga compensada'?'type-folga':t==='Outras justificativas'?'type-outras':'type-falta'}
function iconeTipo(t){return t==='Férias'?'☂':t==='Atestado'||t==='Atestado Médico'?'✚':t==='Desligamento'?'▯':t==='Folga compensada'?'↻':t==='Outras justificativas'?'●':'!'}
function statusNuvem(texto,erro=false){
  const el=$('cloudStatus');if(!el)return;
  const t=String(texto||'');
  el.classList.remove('cloud-error','cloud-syncing','cloud-online','cloud-offline');
  if(!estaOnline() || erro || /^offline/i.test(t) || /^desconectado/i.test(t)){
    el.textContent='● OFFLINE';
    el.classList.add('cloud-offline');
    el.title=t || 'Sem conexão com a internet';
    return;
  }
  if(/sincronizando|carregando|salvando|enviando|restabelecida/i.test(t)){
    el.textContent='● SINCRONIZANDO...';
    el.classList.add('cloud-syncing');
    el.title=t;
    return;
  }
  el.textContent='● ONLINE';
  el.classList.add('cloud-online');
  el.title=t || 'Conectado';
}
function abrirPagina(nome){const nav=document.querySelector('.nav-item[data-page="'+nome+'"]');if(!usuarioAtual||!nav||nav.classList.contains('hidden')||(nome==='recados'&&!podeAcessarRecados())||(nome==='epi'&&!podeAcessarEpi())||(nome==='dashboard'&&!temPermissao('dashboard_ver')))return; atualizarDataPainelBloqueada(); document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===nome));document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===nome));const tit={indicadoresAtestados:'Indicadores de Atestados',recados:'Recados',epi:'Solicitações de EPI',aso:'Exame Periódico',treinamentos:'Treinamentos',dashboard:'Dashboard',ocorrencias:editando?'Editar ocorrência':'Ocorrências',colaboradores:'Efetivo',ativos:'Ativos',homemfrota:'Homem × Frota',escala:'Escala',ferias:'Férias',registros:'Registros',mensagem:'WhatsApp',configuracoes:'Configurações',usuarios:'Usuários'};const sub={epi:'Equipamentos de proteção individual',recados:'Comunicação interna',dashboard:'Sistema Integrado de Gestão Operacional',ocorrencias:'Cadastro e atualização de ocorrências.',colaboradores:'Cadastro e importação da lista de colaboradores.',ativos:'Cadastro mestre dos equipamentos da frota.',homemfrota:'Cobertura automática das posições operacionais por área, função e equipamento.',escala:'Calendário automático do regime 3×3 das Turmas A, B, C e D.',ferias:'Planejamento anual, aprovação do RH e acompanhamento dos prazos.',registros:'Consulta e manutenção dos registros.',mensagem:'Geração de relatório para WhatsApp.',configuracoes:'Preferências e backup do aplicativo.',usuarios:'Cadastro de usuários e permissões individuais.'};$('pageTitle').textContent=tit[nome]||'XCMG CONNECT';$('pageSubtitle').textContent=sub[nome]||'';window.scrollTo({top:0,behavior:'smooth'});setTimeout(atualizarStickyMobileDashboard,80);if(nome==='indicadoresAtestados')iaRenderSeguro();if(nome==='aso')asoLoad();if(nome==='treinamentos'||nome==='dashboard')window.XCMGTreinamentos?.load();if(nome==='dashboard'&&podeVerDashboardItem('dashboard_proximos_exames'))asoLoad();if(nome==='recados')window.recadosAtualizar?.();if(nome==='epi')window.epiAbrir?.();if(nome==='usuarios'){window.XCMGAcessos?.permissions();selecionarGrupoUsuarios('lideranca');if(estaOnline()&&temPermissao('usuarios_gerenciar'))carregarUsuarios().catch(console.error);}if(nome==='ferias'){if(vpTab==='planejamento'&&!vpGravando&&!vpPreviaEditada)vpAnoPrevia=null;vpRender()}}
function contar(lista,tipo){return lista.filter(x=>x.tipo===tipo).length}
function diferencaDiasISO(inicio,fim){if(!inicio||!fim)return null;const a=new Date(`${inicio}T12:00:00`),b=new Date(`${fim}T12:00:00`);if(Number.isNaN(a.getTime())||Number.isNaN(b.getTime()))return null;return Math.round((b-a)/86400000)}
function diasInclusivosISO(inicio,fim){const d=diferencaDiasISO(inicio,fim);return d===null||d<0?'':d+1}
function somarDiasInclusivosISO(inicio,dias){const qtd=Number.parseInt(dias,10);if(!inicio||!Number.isInteger(qtd)||qtd<1)return'';const d=new Date(`${inicio}T12:00:00`);if(Number.isNaN(d.getTime()))return'';d.setDate(d.getDate()+qtd-1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function atualizarPeriodoPorDias(){const inicio=$('inicio')?.value||'',dias=$('dias')?.value||'';if(!inicio||!dias)return;const fim=somarDiasInclusivosISO(inicio,dias);if(fim)$('fim').value=fim}
function atualizarDiasPorPeriodo(){const inicio=$('inicio')?.value||'',fim=$('fim')?.value||'';if(!inicio||!fim){if($('dias'))$('dias').value='';return}const qtd=diasInclusivosISO(inicio,fim);if($('dias'))$('dias').value=qtd||''}
function ehRegistroFerias(r){const campos=[r?.tipo,r?.categoria,r?.motivo,r?.descricao].map(normalizarTexto);return campos.some(v=>v==='ferias'||v.includes('ferias programad'))}
function dataISOFlex(v){if(!v)return'';if(v instanceof Date&&!Number.isNaN(v.getTime())){const y=v.getFullYear(),m=String(v.getMonth()+1).padStart(2,'0'),d=String(v.getDate()).padStart(2,'0');return `${y}-${m}-${d}`};const s=String(v).trim();let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;m=s.match(/^(\d{1,2})[\/. -](\d{1,2})[\/. -](\d{2,4})$/);if(m){let a=m[3];if(a.length===2)a=`20${a}`;return `${a}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`};return''}
function normalizarProgramacaoFerias(r){if(!r)return null;const inicio=dataISOFlex(r.inicio||r.inicio_ferias||r.data_inicio),fim=dataISOFlex(r.fim||r.fim_ferias||r.data_fim),retorno=dataISOFlex(r.retorno||r.data_retorno);if(!inicio)return null;return{...r,tipo:'Férias',categoria:'Férias',motivo:r.motivo||'Férias',descricao:r.descricao||'Férias programadas',nome_completo:String(r.nome_completo||r.nome||'').trim().toUpperCase(),nome:String(r.nome_completo||r.nome||'').trim().toUpperCase(),inicio,fim,retorno,dias:Number(r.dias||diasInclusivosISO(inicio,fim)||30),status_aprovacao:r.status_aprovacao||'A PROGRAMAR',abono:r.abono||'NÃO',decimo_terceiro:r.decimo_terceiro||'NÃO',observacao:r.observacao||'',data_admissao:dataISOFlex(r.data_admissao)}}
function dadosEfetivoFerias(r){
  // v6.10.6 — normaliza a programação e recompõe dados do Efetivo sem depender da planilha.
  const item=normalizarProgramacaoFerias(r);if(!item)return null;
  const c=resolverColaboradorFerias(item);
  if(!c)return item;
  const nomeEfetivo=String(c.nome_completo||c.nome_exibicao||item.nome_completo||item.nome||'').trim().toUpperCase();
  return{...item,colaborador_id:item.colaborador_id||c.id||null,nome_completo:nomeEfetivo,nome:nomeEfetivo,matricula:String(c.matricula||item.matricula||'').trim(),funcao:String(c.funcao||item.funcao_colaborador||item.funcao||'').trim().toUpperCase(),funcao_colaborador:String(c.funcao||item.funcao_colaborador||item.funcao||'').trim().toUpperCase(),area:String(c.area||item.area||item.local||'').trim().toUpperCase(),local:String(c.area||item.area||item.local||'').trim().toUpperCase(),data_admissao:dataISOFlex(c.data_admissao||item.data_admissao)};
}
function chaveProgramacaoFerias(r){const mat=String(r?.matricula||'').trim(),nome=normalizarTexto(r?.nome_completo||r?.nome||'');return `${mat||nome}|${dataISOFlex(r?.inicio)}|${dataISOFlex(r?.fim)}`}
// v6.10.11 — chave canônica: depois de recompor os dados pelo Efetivo, a mesma pessoa/período
// sempre gera uma única chave, mesmo que um registro antigo tenha vindo sem matrícula ou colaborador_id.
function chaveProgramacaoFeriasCanonica(r){
  const item=dadosEfetivoFerias(r)||normalizarProgramacaoFerias(r);if(!item)return'';
  const id=String(item.colaborador_id||'').trim(),mat=String(item.matricula||'').replace(/\D/g,''),nome=normalizarTexto(item.nome_completo||item.nome||'').replace(/\s+/g,' ').trim();
  const pessoa=id?`id:${id}`:mat?`mat:${mat}`:`nome:${nome}`;
  return `${pessoa}|${dataISOFlex(item.inicio)}|${dataISOFlex(item.fim)}`;
}
// Correção pontual 6.12.07.18: mantém a programação confirmada de Marley.
// O registro antigo não deve voltar pelo cache, importação ou reconstrução legada.
function feriasMarleyRegistroAntigo(r){
  const mat=String(r?.matricula||'').replace(/\D/g,'');
  const nome=normalizarTexto(r?.nome_completo||r?.nome||'');
  return (mat==='3632'||nome==='marley da silva dias')&&
    dataISOFlex(r?.inicio)==='2026-12-04'&&dataISOFlex(r?.fim)==='2026-12-23';
}
function feriasMarleyRegistroCorreto(r){
  const mat=String(r?.matricula||'').replace(/\D/g,'');
  const nome=normalizarTexto(r?.nome_completo||r?.nome||'');
  return (mat==='3632'||nome==='marley da silva dias')&&
    dataISOFlex(r?.inicio)==='2026-12-05'&&dataISOFlex(r?.fim)==='2026-12-24';
}
function consolidarProgramacaoFeriasCanonica(lista){
  const map=new Map();
  for(const bruto of (Array.isArray(lista)?lista:[])){
    if(feriasMarleyRegistroAntigo(bruto))continue;
    const item=dadosEfetivoFerias(bruto)||normalizarProgramacaoFerias(bruto);if(!item)continue;
    const chave=chaveProgramacaoFeriasCanonica(item);if(!chave)continue;
    const anterior=map.get(chave);
    if(!anterior){map.set(chave,item);continue}
    // Mantém um único registro por colaborador + período, preferindo o mais recente/completo.
    const ta=String(anterior.atualizado_em||anterior.updated_at||anterior.created_at||''),tb=String(item.atualizado_em||item.updated_at||item.created_at||'');
    const escolhido=tb>=ta?{...anterior,...item}:{...item,...anterior};
    map.set(chave,escolhido);
  }
  return [...map.values()];
}
function carregarProgramacaoFeriasLocal(){
  // v6.13.20 — uma lista oficial vazia também é soberana. Recuperar legados apenas sem cache oficial.
  const principal=lerLocal(FERIAS_KEY,null);
  if(Array.isArray(principal)){
    programacaoFerias=consolidarProgramacaoFeriasCanonica(principal);
    gravarLocal(FERIAS_KEY,programacaoFerias);
    return programacaoFerias;
  }
  const recuperadas=[];
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i)||'';
      if(k===FERIAS_KEY)continue;
      if(/ferias/i.test(k)&&/program/i.test(k)){
        let v=[];try{v=JSON.parse(localStorage.getItem(k)||'[]')}catch{}
        if(Array.isArray(v))recuperadas.push(...v);
      }
    }
  }catch(e){console.warn('Recuperação de férias legadas ignorada',e)}
  programacaoFerias=consolidarProgramacaoFeriasCanonica(recuperadas);
  if(programacaoFerias.length)gravarLocal(FERIAS_KEY,programacaoFerias);
  return programacaoFerias;
}
function salvarProgramacaoFerias(lista){programacaoFerias=consolidarProgramacaoFeriasCanonica([...carregarProgramacaoFeriasLocal(),...(Array.isArray(lista)?lista:[])]).sort((a,b)=>String(a.inicio).localeCompare(String(b.inicio))||nomeCompletoRegistro(a).localeCompare(nomeCompletoRegistro(b),'pt-BR'));gravarLocal(FERIAS_KEY,programacaoFerias);return programacaoFerias}

function chaveNomeFerias(nome){return normalizarTexto(nome).replace(/\s+/g,' ').trim()}
function payloadProgramacaoFerias(r){const item=normalizarProgramacaoFerias(r);if(!item)return null;return{nome_chave:chaveNomeFerias(item.nome_completo||item.nome||''),nome_completo:String(item.nome_completo||item.nome||'').trim().toUpperCase(),matricula:String(item.matricula||'').trim(),funcao:String(item.funcao_colaborador||item.funcao||'').trim().toUpperCase(),area:String(item.area||item.local||'').trim().toUpperCase(),inicio:item.inicio,fim:item.fim||item.inicio,retorno:item.retorno||null,origem:item.origem||'planilha',atualizado_em:new Date().toISOString(),colaborador_id:item.colaborador_id||null,data_admissao:item.data_admissao||null,dias:Number(item.dias||30),abono:item.abono||'NÃO',decimo_terceiro:item.decimo_terceiro||'NÃO',status_aprovacao:item.status_aprovacao||'A PROGRAMAR',observacao:item.observacao||'',justificativa_conflito:item.justificativa_conflito||''}}
async function carregarProgramacaoFeriasNuvem(){
  // v6.10.14 — Supabase é a fonte oficial quando online. Cache/legados apenas recuperam chaves ausentes.
  const cacheSalvo=lerLocal(FERIAS_KEY,null),temCache=Array.isArray(cacheSalvo);
  const cache=(temCache?cacheSalvo:[]).map(normalizarProgramacaoFerias).filter(Boolean);
  const legados=(Array.isArray(registros)?registros:[]).filter(ehRegistroFerias).map(r=>normalizarProgramacaoFerias({...r,origem:r.origem||'registro'})).filter(Boolean);
  if(!db||!estaOnline()){
    programacaoFerias=consolidarProgramacaoFeriasCanonica(temCache?cache:legados);
    gravarLocal(FERIAS_KEY,programacaoFerias);
    return false;
  }
  try{
    const {data,error}=await db.from(FERIAS_TABLE).select('*').order('inicio',{ascending:true});
    if(error)throw error;
    const canceladas=(data||[]).filter(r=>normalizarTexto(r?.status_aprovacao)==='cancelado');
    if(canceladas.length){
      // v6.10.18: registro cancelado fica apenas como histórico/túmulo no banco.
      // O nome_chave é alterado para liberar a restrição única e permitir nova programação no mesmo período.
      for(const r of canceladas){
        if(r?.id&&!String(r.nome_chave||'').startsWith('cancelado-')){
          const {error:erroLiberacao}=await db.from(FERIAS_TABLE).update({nome_chave:chaveCancelamentoFerias(r),atualizado_em:new Date().toISOString()}).eq('id',r.id);
          if(erroLiberacao)console.warn('Não foi possível liberar uma programação cancelada antiga.',erroLiberacao);
        }
      }
    }
    // v6.12.07.17 — saneamento definitivo: no modelo do XCMG CONNECT existe somente
    // uma programação ativa por colaborador + período aquisitivo. Se versões anteriores
    // criaram duas linhas com datas diferentes no mesmo ciclo, mantém a mais recentemente
    // atualizada e remove a duplicata real do Supabase (não apenas da tela).
    vpCanceladas=canceladas.map(r=>normalizarProgramacaoFerias(dadosEfetivoFerias({...r,nome:r.nome_completo,funcao_colaborador:r.funcao||'',local:r.area||''}))).filter(Boolean);gravarLocal(VP_CANCEL_KEY,vpCanceladas);
    let dadosAtivos=(data||[]).filter(r=>normalizarTexto(r?.status_aprovacao)!=='cancelado');
    // v6.12.95: a sincronização é somente leitura das programações existentes.
    // v6.12.94: parcelas distintas do mesmo ciclo são preservadas; nunca apagar por ciclo.
    await carregarDireitosFerias();
    const nuvem=dadosAtivos.map(r=>normalizarProgramacaoFerias(dadosEfetivoFerias({...r,nome:r.nome_completo,funcao_colaborador:r.funcao||'',local:r.area||''}))).filter(Boolean);
    // Supabase é a fonte exclusiva online: dados locais/legados não podem ressuscitar exclusões.
    programacaoFerias=nuvem.sort((a,b)=>String(a.inicio||'').localeCompare(String(b.inicio||''))||nomeCompletoRegistro(a).localeCompare(nomeCompletoRegistro(b),'pt-BR'));
    gravarLocal(FERIAS_KEY,programacaoFerias);
    feriasNuvemDisponivel=true;atualizarStatusFonteFerias();
    const ref=dataReferenciaPainel();if(podeVerDashboardItem('dashboard_proximas_ferias'))renderizarProximasFerias(ref);renderizarProgramacaoFerias();
    if($('aso')?.classList.contains('active'))asoRender();
    return true;
  }catch(e){
    feriasNuvemDisponivel=false;console.warn('Tabela de programação de férias indisponível; preservando cache.',e);
    programacaoFerias=consolidarProgramacaoFeriasCanonica(temCache?cache:legados);gravarLocal(FERIAS_KEY,programacaoFerias);atualizarStatusFonteFerias(e);
    const ref=dataReferenciaPainel();if(podeVerDashboardItem('dashboard_proximas_ferias'))renderizarProximasFerias(ref);renderizarProgramacaoFerias();
    return false;
  }
}
function atualizarStatusFonteFerias(erro){const el=$('statusFonteFerias');if(!el)return;if(feriasNuvemDisponivel){el.textContent=direitosFeriasOnline?(vpConfigOnline?'Fonte: Supabase • programação, direitos e planejamento sincronizados':'Programações e direitos sincronizados • execute migração v6.12.95'):'Programações sincronizadas • execute a migração v6.12.94 para habilitar faltas e saldo';el.classList.remove('cloud-error')}else{el.textContent='Fonte local ativa. Para sincronizar entre dispositivos, execute supabase_migracao_v6.4.0_ferias.sql no Supabase.';el.classList.add('cloud-error');if(erro)el.title=erro.message||String(erro)}}
function projetoSupabaseAtual(){try{return new URL(SUPABASE_URL).hostname.split('.')[0]}catch{return SUPABASE_URL}}
async function salvarProgramacaoFeriasNuvem(lista){
  const bruto=(Array.isArray(lista)?lista:[]).map(payloadProgramacaoFerias).filter(x=>x&&x.nome_chave&&x.inicio&&x.fim);
  const unicos=new Map();for(const x of bruto)unicos.set(`${x.nome_chave}|${x.inicio}|${x.fim}`,x);
  const payload=[...unicos.values()];
  if(!payload.length)throw new Error('Nenhuma programação válida foi preparada para gravação.');
  if(!estaOnline()||!db)throw new Error('Sem conexão com o Supabase. A importação não foi concluída.');
  const projeto=projetoSupabaseAtual();
  try{
    const teste=await db.from(FERIAS_TABLE).select('id',{count:'exact',head:true});
    if(teste.error)throw new Error(`Tabela ${FERIAS_TABLE} indisponível no projeto ${projeto}: ${teste.error.message||teste.error.details||teste.error}`);
    let gravadas=0;
    const lote=100;
    for(let i=0;i<payload.length;i+=lote){
      const parte=payload.slice(i,i+lote);
      const {data,error}=await db.from(FERIAS_TABLE).upsert(parte,{onConflict:'nome_chave,inicio,fim'}).select('id,nome_chave,inicio,fim');
      if(error)throw new Error(`Falha ao gravar lote ${Math.floor(i/lote)+1}: ${error.message||error.details||error}`);
      gravadas+=(data||[]).length;
    }
    const {data:confirmacao,error:erroConfirmacao,count}=await db.from(FERIAS_TABLE).select('id,nome_chave,nome_completo,inicio,fim,retorno',{count:'exact'}).in('nome_chave',[...new Set(payload.map(x=>x.nome_chave))]);
    if(erroConfirmacao)throw new Error(`Gravação enviada, mas a conferência falhou: ${erroConfirmacao.message||erroConfirmacao}`);
    const chavesConfirmadas=new Set((confirmacao||[]).map(x=>`${x.nome_chave}|${dataISOFlex(x.inicio)}|${dataISOFlex(x.fim)}`));
    const faltantes=payload.filter(x=>!chavesConfirmadas.has(`${x.nome_chave}|${x.inicio}|${x.fim}`));
    if(faltantes.length)throw new Error(`${faltantes.length} programação(ões) não foram encontradas após a gravação no Supabase.`);
    feriasNuvemDisponivel=true;
    await carregarProgramacaoFeriasNuvem();
    return{gravadas:payload.length,nuvem:true,duplicadasRemovidas:bruto.length-payload.length,totalTabela:count??programacaoFerias.length,projeto};
  }catch(e){
    feriasNuvemDisponivel=false;console.error('IMPORTAÇÃO DE FÉRIAS — ERRO SUPABASE',e);atualizarStatusFonteFerias(e);throw e;
  }
}
function reconstruirProgramacaoFeriasDosRegistros(){if(programacaoFerias.length||feriasNuvemDisponivel)return programacaoFerias;if(Array.isArray(lerLocal(FERIAS_KEY,null)))return carregarProgramacaoFeriasLocal();const ferias=registros.filter(r=>ehRegistroFerias(r)).map(r=>normalizarProgramacaoFerias({...r,retorno:r.retorno||''})).filter(Boolean);if(ferias.length)salvarProgramacaoFerias(ferias);else carregarProgramacaoFeriasLocal();return programacaoFerias}
function espelhoFeriasLocal(){return carregarProgramacaoFeriasLocal()}
function salvarEspelhoFerias(lista){return salvarProgramacaoFerias(lista)}
function proximasFerias(data){
  const ref=dataISOFlex(data);if(!ref)return[];
  if(!programacaoFerias.length)reconstruirProgramacaoFeriasDosRegistros();
  // v6.13.21 — Dashboard: apenas férias futuras com confirmação definitiva do RH.
  // PROGRAMADO é a situação exibida; APROVADO é o status persistido na confirmação.
  return programacoesFeriasEfetivoAtivo()
    .filter(r=>aprovacaoRHConfirmada(r)&&!['cancelado','excluido'].includes(normalizarTexto(r.status)))
    .map(r=>({...r,diasAte:diferencaDiasISO(ref,r.inicio),situacao:statusFeriasControle(r,ref)}))
    .filter(r=>r.diasAte!==null&&r.diasAte>=1&&r.situacao==='PROGRAMADO')
    .sort((a,b)=>a.diasAte-b.diasAte||String(a.inicio).localeCompare(String(b.inicio))||nomeCompletoRegistro(a).localeCompare(nomeCompletoRegistro(b),'pt-BR'));
}
function statusProgramacaoFerias(r,ref){const hojeRef=dataISOFlex(ref)||hoje(),inicio=dataISOFlex(r.inicio),fim=dataISOFlex(r.fim),retorno=dataISOFlex(r.retorno);if(retorno&&hojeRef>=retorno)return'Concluída';if(inicio&&fim&&hojeRef>=inicio&&hojeRef<=fim)return'Em férias';if(inicio&&hojeRef<inicio)return'Programada';return'Concluída'}
function renderizarProgramacaoFeriasLegacyA(){const el=$('listaProgramacaoFerias'),total=$('totalProgramacaoFerias');if(!el)return;if(!programacaoFerias.length)reconstruirProgramacaoFeriasDosRegistros();const ref=dataReferenciaPainel();const q=normalizarTexto($('pesquisaProgramacaoFerias')?.value||'');const filtro=$('filtroStatusFerias')?.value||'Todos';const base=[...programacaoFerias].sort((a,b)=>String(a.inicio).localeCompare(String(b.inicio)));const lista=base.filter(r=>{const st=statusProgramacaoFerias(r,ref);const nome=normalizarTexto(nomeCompletoRegistro(r));const dados=normalizarTexto([r.matricula,r.funcao_colaborador||r.funcao].filter(Boolean).join(' '));return(!q||nome.includes(q)||dados.includes(q))&&(filtro==='Todos'||st===filtro)});if(total)total.textContent=`${base.length} programação(ões)`;if(!lista.length){el.innerHTML='<div class="vacation-program-empty">Nenhuma programação encontrada para este filtro.</div>';return}el.innerHTML=`<div class="vacation-program-table"><div class="vacation-program-head"><span>Colaborador</span><span>Início</span><span>Fim</span><span>Retorno</span><span>Status</span></div>${lista.map(r=>{const st=statusProgramacaoFerias(r,ref);return`<div class="vacation-program-row"><span><strong>${escapar(nomeCompletoRegistro(r))}</strong><small>${escapar([r.matricula,r.funcao_colaborador||r.funcao].filter(Boolean).join(' • '))}</small></span><span>${dataBR(r.inicio)||'—'}</span><span>${dataBR(r.fim)||'—'}</span><span>${dataBR(r.retorno)||'—'}</span><span><b class="vacation-program-status ${st.toLowerCase().replace(' ','-').normalize('NFD').replace(/[\u0300-\u036f]/g,'')}">${st}</b></span></div>`}).join('')}</div>`}
function renderizarProximasFerias(data){const painel=$('painelProximasFerias'),lista=$('listaProximasFerias'),total=$('totalProximasFerias');if(!painel||!lista)return;const itens=proximasFerias(data);painel.hidden=false;if(total)total.textContent=itens.length;if(!itens.length){lista.innerHTML='<div class="vacation-alert-empty">Nenhum período de férias programado.</div>';return}const visiveis=itens.slice(0,5);lista.innerHTML=visiveis.map(r=>{const d=r.diasAte;const faixa=d<=2?'urgent':d<=6?'attention':d<=10?'notice':'future';const texto=d===1?'Falta 1 dia':`Faltam ${d} dias`;return `<div class="vacation-alert-row ${faixa}"><div class="vacation-alert-person"><strong title="${escapar(nomeCompletoRegistro(r))}">${escapar(nomeCompletoRegistro(r))}</strong><small>${escapar(r.funcao_colaborador||r.funcao||'Função não informada')}</small></div><div class="vacation-alert-period"><span>${dataBR(r.inicio)}${r.fim?` → ${dataBR(r.fim)}`:''}</span><b>${texto}</b></div></div>`}).join('')+(itens.length>5?`<div class="vacation-alert-more">+${itens.length-5} período(s) de férias programado(s)</div>`:'')}
function statusEfetivo(c){return String(c?.status||'Ativo').trim()||'Ativo'}
function colaboradorAtivo(c){return normalizarTexto(statusEfetivo(c))==='ativo'}
function efetivoAtual(){
  const vistos=new Set();
  for(const c of colaboradores.filter(colaboradorAtivo)){
    const matricula=String(c?.matricula||'').trim();
    const nome=normalizarTexto(c?.nome_completo||c?.nome_exibicao||'');
    const chave=matricula?`m:${matricula}`:(nome?`n:${nome}`:'');
    if(chave)vistos.add(chave);
  }
  return vistos.size;
}
function sincronizarEfetivoVisual(){
  const total=efetivoAtual();
  config.efetivoTotal=total;
  const campo=$('efetivoTotal');
  if(campo)campo.value=total;
  return total;
}

function renderizarAniversariantes(data){
  const ref=dataISOFlex(data)||hoje(), lista=$('listaAniversariantes'), total=$('totalAniversariantes'), titulo=$('tituloAniversariantes');
  if(!lista)return;
  const [ano,mes,dia]=ref.split('-').map(Number);
  const meses=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  if(titulo)titulo.textContent=`Aniversariantes de ${meses[mes-1]||'mês'}`;
  const itens=colaboradores.filter(colaboradorAtivo).map(c=>{
    const nasc=dataISOFlex(c.data_nascimento);if(!nasc)return null;
    const [,m,d]=nasc.split('-').map(Number);if(m!==mes)return null;
    return{...c,dia:d,hoje:d===dia};
  }).filter(Boolean).sort((a,b)=>a.dia-b.dia||String(a.nome_completo||a.nome_exibicao||'').localeCompare(String(b.nome_completo||b.nome_exibicao||''),'pt-BR'));
  if(total)total.textContent=itens.length;
  if(!itens.length){lista.innerHTML='<div class="birthday-empty">Nenhum aniversariante ativo neste mês.</div>';return;}
  const visiveis=itens.slice(0,8);
  lista.innerHTML=visiveis.map(c=>{
    const passado=c.dia<dia?' past':'';
    const nome=organizarNome(c.nome_completo||c.nome_exibicao||'Colaborador');
    return `<div class="birthday-row${c.hoje?' today':''}${passado}"><span class="birthday-day">${String(c.dia).padStart(2,'0')}/${String(mes).padStart(2,'0')}</span><div class="birthday-person"><strong title="${escapar(nome)}">${escapar(nome)}</strong><small>${escapar([c.funcao,c.area].filter(Boolean).join(' • ')||'Dados não informados')}</small></div>${c.hoje?'<b class="birthday-today">🎉 HOJE</b>':''}</div>`;
  }).join('')+(itens.length>8?`<div class="birthday-more">+${itens.length-8} aniversariante(s) neste mês</div>`:'');
}
function atualizarDashboard(){sincronizarDataPainel();const dataPainelAtual=dataReferenciaPainel();if(podeVerDashboardItem('dashboard_aniversariantes'))renderizarAniversariantes(dataPainelAtual);const faltaMaoObraHF=homemFrota.filter(p=>hfAusencia(p,dataPainelAtual).status==='PENDENTE').length;if($('kpiFaltaMaoObra'))$('kpiFaltaMaoObra').textContent=faltaMaoObraHF;const ativos=ativosNaData(dataPainelAtual);const efetivo=sincronizarEfetivoVisual();const ausentes=contarPessoasUnicas(ativos.filter(x=>x.tipo!=='Desligamento'));const disponiveis=Math.max(efetivo-ausentes,0);const disponibilidadePct=efetivo>0?Math.round((disponiveis/efetivo)*1000)/10:0;$('kpiEfetivo').textContent=efetivo;$('kpiDisponiveis').textContent=disponiveis;if($('kpiDisponibilidadePct'))$('kpiDisponibilidadePct').textContent=`${String(disponibilidadePct).replace('.',',')}%`;if($('kpiDisponibilidadeTexto'))$('kpiDisponibilidadeTexto').textContent=podeVerDashboardItem('dashboard_efetivo')&&podeVerDashboardItem('dashboard_disponiveis')?`${disponiveis} de ${efetivo} disponíveis`:'Percentual de disponibilidade';if($('kpiDisponibilidadeBar'))$('kpiDisponibilidadeBar').style.width=`${Math.max(0,Math.min(disponibilidadePct,100))}%`;// v6.10.2 — Efetivo de férias calculado pela DATA, independente do texto do Status/RH.
const feriasAtivasOficiais=programacoesAtivasNaData(dataPainelAtual);
const feriasAtivasManuais=registrosManuais().filter(r=>normalizarTexto(r.tipo)==='ferias'&&dataPainelAtual>=(dataISOFlex(r.inicio)||'0000-01-01')&&dataPainelAtual<=(dataISOFlex(r.fim)||'9999-12-31'));
const efetivoFerias=contarPessoasUnicas(deduplicarRegistros([...feriasAtivasManuais,...feriasAtivasOficiais]));
$('kpiFerias').textContent=efetivoFerias;$('kpiAtestados').textContent=contarPessoasUnicas(ativos.filter(x=>x.tipo==='Atestado'||x.tipo==='Atestado Médico'));$('kpiAfastamentos').textContent=contarPessoasUnicas(ativos.filter(x=>normalizarTexto(x.categoria)==='afastamentos'));$('kpiFaltas').textContent=contarPessoasUnicas(ativos.filter(x=>{const tipo=normalizarTexto(x.tipo);const motivo=normalizarTexto(x.motivo);return tipo==='falta nao justificada'||tipo==='falta justificada'||motivo==='falta nao justificada'||motivo==='falta justificada'}));renderizarOcorrenciasPainel(ativos,dataPainelAtual);if(podeVerDashboardItem('dashboard_proximas_ferias'))renderizarProximasFerias(dataPainelAtual);if(podeVerDashboardItem('dashboard_distribuicao_local'))atualizarLocais(ativos);if(podeVerDashboardItem('dashboard_distribuicao_categoria'))atualizarResumoCategorias(ativos);aplicarPermissoesDashboard();$('ultimaAtualizacao').textContent=dataHoraBR();$('teamBadge').textContent=config.turma||'Turma D';$('developerSidebar').textContent=(config.desenvolvedor||'Edson Alves').replace(' de Oliveira','')}
function nomeCompacto(nome){const n=String(nome||'Colaborador não informado').trim();if(n.length<=13)return n;const partes=n.split(/\s+/).filter(Boolean);if(partes.length===1)return n.slice(0,12)+'…';return `${partes[0]} ${partes[partes.length-1].charAt(0).toUpperCase()}.`}
let visualizacaoOcorrenciasDashboard='dia';
function selecionarVisualizacaoOcorrencias(modo){
  const alvo=modo==='atuais'?'atuais':'dia';if(!podeVerDashboardItem('dashboard_ocorrencias_'+alvo))return;visualizacaoOcorrenciasDashboard=alvo;
  const data=dataReferenciaPainel();
  const ativos=ativosNaData(data);
  renderizarOcorrenciasPainel(ativos,data);
}
window.selecionarVisualizacaoOcorrencias=selecionarVisualizacaoOcorrencias;
function dataCurtaDashboard(v){const br=dataBR(v);return br?`${br.slice(0,6)}${br.slice(-2)}`:'—'}
// v6.12.07.8 — Ponte EXCLUSIVA Homem × Frota -> Registro/ ocorrência do dia.
// Não altera ativosNaData(), férias, afastamentos, faltas ou qualquer outro fluxo existente.
function hfMotivoFaltaMaoObra(p){
  const f=normalizarTexto(p?.funcao||'');
  return f.includes('sinaleiro')?'Falta de Sinaleiro':'Falta de Operador';
}
function hfRegistrosPendentes(data){
  const ref=dataISOFlex(data);if(!ref)return[];
  // v6.12.07.9 — a trava de duplicidade considera somente registros que REALMENTE
  // aparecem ativos na data selecionada. Chave: TAG + tipo da falta (Operador/Sinaleiro).
  // Assim a mesma TAG pode ter simultaneamente Falta de Operador e Falta de Sinaleiro.
  const existentes=ativosNaData(ref).filter(ehFaltaMaoObraRegistro);
  return homemFrota.filter(p=>hfAusencia(p,ref).status==='PENDENTE').map(p=>{
    const motivo=hfMotivoFaltaMaoObra(p),equip=String(p?.equipamento||'').trim().toUpperCase(),area=String(p?.area||'').trim();
    const duplicado=existentes.some(r=>normalizarTexto(r?.motivo)===normalizarTexto(motivo)&&normalizarTexto(r?.funcao)===normalizarTexto(equip));
    if(duplicado)return null;
    return {id:`hf-pendente-${String(p.id||hfChave(p))}-${ref}`,tipo:'Outras justificativas',categoria:'Falta de mão de obra',motivo,nome:motivo,nome_completo:motivo,matricula:'',funcao_colaborador:String(p?.funcao||'').trim(),area,funcao:equip,local:area,inicio:ref,fim:'',descricao:'Gerado automaticamente pelo Homem × Frota',observacao:'',created_at:p?.updated_at||p?.created_at||'',origem_homem_frota:true};
  }).filter(Boolean);
}
function ocorrenciasDoDia(data){const ref=dataISOFlex(data);if(!ref)return[];return deduplicarRegistros([...ativosNaData(ref),...hfRegistrosPendentes(ref)])}
// v6.13.26 — código de permissão legado preservado para não exigir migração no Supabase.
// Para usuários não administradores, a aba do dia permite exclusivamente férias vigentes.
function modoOcorrenciasDashboard(){
  const dia=podeVerDashboardItem('dashboard_ocorrencias_dia'),atuais=podeVerDashboardItem('dashboard_ocorrencias_atuais');
  if(!dia&&!atuais)return '';
  if(visualizacaoOcorrenciasDashboard==='dia'&&!dia)visualizacaoOcorrenciasDashboard='atuais';
  if(visualizacaoOcorrenciasDashboard==='atuais'&&!atuais)visualizacaoOcorrenciasDashboard='dia';
  return visualizacaoOcorrenciasDashboard==='dia'?(usuarioAtual?.administrador?'dia':'ferias'):'atuais';
}
function feriasVigentesDashboard(data){
  const ref=dataISOFlex(data);if(!ref)return[];
  // Mesma fonte consolidada do Dashboard: registros manuais + férias oficiais confirmadas.
  return ativosNaData(ref).filter(r=>{
    if(normalizarTexto(r.tipo)!=='ferias'||r.origem_homem_frota)return false;
    const inicio=dataISOFlex(r.inicio);
    const fim=dataISOFlex(r.fim)||(r.origem_programacao&&inicio?somarDiasInclusivosISO(inicio,r.dias||30):'');
    const cancelado=[r.status,r.status_aprovacao].some(v=>['cancelado','cancelada','excluido','excluida','nao aprovado','reprogramar'].includes(normalizarTexto(v)));
    return !cancelado&&inicio&&fim&&inicio<=ref&&ref<=fim;
  }).map(r=>({...r,tipo:'Férias',motivo:'Férias',fim:dataISOFlex(r.fim)||somarDiasInclusivosISO(r.inicio,r.dias||30)}));
}
function atualizarRotulosOcorrenciasDashboard(modo){
  const restrito=!!usuarioAtual&&!usuarioAtual.administrador;
  const aba=$('tabOcorrenciasDia'),titulo=$('tituloPainelOcorrencias');
  if(aba)aba.textContent=restrito?'Férias do dia':'Ocorrências do dia';
  if(titulo)titulo.textContent=modo==='ferias'&&!podeVerDashboardItem('dashboard_ocorrencias_atuais')?'Férias':'Ocorrências';
  const btn=$('btnVerTodos');if(btn)btn.classList.toggle('hidden',modo==='ferias'||!temPermissao('registros_ver'));
}
function renderizarOcorrenciasPainel(ativos,data){
  const modo=modoOcorrenciasDashboard(),el=$('ocorrenciasAtuais');
  atualizarRotulosOcorrenciasDashboard(modo);
  if(!modo){el.textContent='';delete el.dataset.escopo; $('totalOcorrenciasAtuais').textContent='';return}
  // A aba independente "Ocorrências atuais" mantém a autorização e a fonte já existentes.
  const lista=modo==='ferias'?feriasVigentesDashboard(data):modo==='dia'?ocorrenciasDoDia(data):ativosNaData(hoje());
  renderizarOcorrenciasDia(lista,modo==='ferias');
  el.dataset.escopo=modo;
  document.querySelectorAll('[data-occurrence-view]').forEach(b=>b.classList.toggle('active',b.dataset.occurrenceView===visualizacaoOcorrenciasDashboard));
  const sub=$('ocorrenciasPainelSubtitulo');
  if(sub){sub.textContent='';sub.style.display='none';}
  const total=$('totalOcorrenciasAtuais');
  if(total){const n=lista.length;total.textContent=modo==='ferias'?`${n} período${n===1?'':'s'} de férias no dia selecionado.`:modo==='dia'?`${n} ocorrência${n===1?'':'s'} no dia selecionado.`:`${n} ocorrência${n===1?' atual':'s atuais'}.`}
}
function renderizarOcorrenciasDia(lista,somenteFerias=false){
  const visiveis=somenteFerias?lista:lista.slice(0,20),el=$('ocorrenciasAtuais');if(!el)return;
  const dataCurta=v=>{const iso=dataISOFlex(v);if(!iso)return'—';const [a,m,d]=iso.split('-');return `${d}/${m}/${String(a).slice(-2)}`};
  el.innerHTML=visiveis.length?visiveis.map(r=>{const inicio=dataCurta(r.inicio);const fimRaw=r.fim||r.retorno||'';const final=(fimRaw&&String(fimRaw).startsWith('9999-'))?'Em aberto':(fimRaw?dataCurta(fimRaw):'Em aberto');const area=String(r.local||'').trim()||areaRegistroPainel(r);return `<div class="current-row occurrence-day-row ${classeTipo(r.tipo)}"><div class="person"><span class="type-icon${(['Falta não justificada','Falta Não Justificada'].includes(r.tipo)||ehFaltaMaoObraRegistro(r))?' occurrence-falta-alert':''}">${iconeTipo(r.tipo)}</span><div class="person-text"><strong title="${escapar(nomeCompletoRegistro(r))}">${escapar(ehFaltaMaoObraRegistro(r)?funcaoOcorrenciaPainel(r):nomeCompletoRegistro(r))}</strong><small title="${escapar(ehFaltaMaoObraRegistro(r)?('Registrado '+(dataHoraRegistro(r)||dataBR(r.inicio))):funcaoOcorrenciaPainel(r))}">${escapar(ehFaltaMaoObraRegistro(r)?('Registrado '+(dataHoraRegistro(r)||dataBR(r.inicio))):funcaoOcorrenciaPainel(r))}</small></div></div><div class="occurrence-day-bottom"><div class="row-meta occurrence-day-local"><b>${escapar(area)}</b></div><span class="occurrence-day-separator">•</span><div class="row-meta occurrence-day-period"><b><span class="occurrence-day-area-mobile">${escapar(area)} <span class="occurrence-day-area-dot">•</span> </span>${inicio} <span class="occ-date-arrow">→</span> ${final}</b></div></div><span class="tag occurrence-day-tag${(['Falta não justificada','Falta Não Justificada'].includes(r.tipo)||ehFaltaMaoObraRegistro(r))?' occurrence-day-falta-farol':''}">${escapar(String(r.motivo||r.tipo||'').toUpperCase())}</span></div>`}).join(''):(somenteFerias?'<div class="empty">Nenhum colaborador em férias nesta data.</div>':'<div class="empty">Nenhuma ocorrência ativa nesta data.</div>');
}
function renderizarAtuais(lista){const visiveis=lista.slice(0,20);$('ocorrenciasAtuais').innerHTML=visiveis.length?visiveis.map(r=>{const falta=['Falta não justificada','Falta Não Justificada'].includes(r.tipo)||ehFaltaMaoObraRegistro(r);return `<div class="current-row ${classeTipo(r.tipo)}${falta?' occurrence-falta-row':''}"><div class="person"><span class="type-icon${falta?' occurrence-falta-alert':''}">${iconeTipo(r.tipo)}</span><div class="person-text"><strong title="${escapar(nomeCompletoRegistro(r))}">${escapar(ehFaltaMaoObraRegistro(r)?funcaoOcorrenciaPainel(r):nomeCompletoRegistro(r))}</strong><small title="${escapar(ehFaltaMaoObraRegistro(r)?('Registrado '+(dataHoraRegistro(r)||dataBR(r.inicio))):funcaoOcorrenciaPainel(r))}">${escapar(ehFaltaMaoObraRegistro(r)?('Registrado '+(dataHoraRegistro(r)||dataBR(r.inicio))):funcaoOcorrenciaPainel(r))}</small></div></div><div class="row-meta"><span>▣</span><b>${(r.fim&&String(r.fim).startsWith('9999-'))?`Desde ${dataBR(r.inicio)}`:(periodo(r.inicio,r.fim)||'Período não informado')}</b></div><div class="row-meta"><span>●</span><b>${escapar(areaRegistroPainel(r))}</b></div><span class="tag${falta?' occurrence-day-falta-farol':''}">${escapar(String(r.motivo||r.tipo||'').toUpperCase())}</span></div>`}).join(''):'<div class="empty">Nenhuma ocorrência ativa nesta data.</div>'}
function atualizarLocais(ativos){const locais=[['Mina','▲'],['Usina','▥'],['Base Externa','▦'],['Não informado','?']];$('resumoLocais').innerHTML=locais.map(([l,i])=>`<div class="location-row"><span>${i}</span><span>${l}</span><strong>${ativos.filter(x=>l==='Não informado'?!x.local:x.local===l).length}</strong></div>`).join('')}
function normalizarTexto(t){return String(t??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()}
function organizarNome(nome){const limpo=String(nome||'').replace(/\s+/g,' ').trim();if(!limpo)return'';const minusculas=new Set(['da','das','de','do','dos','e']);return limpo.toLowerCase().split(' ').map((p,i,a)=>minusculas.has(p)&&i>0&&i<a.length-1?p:p.charAt(0).toUpperCase()+p.slice(1)).join(' ')}
function nomeExibicao(nome){const partes=organizarNome(nome).split(/\s+/).filter(Boolean);return partes.length<=2?partes.join(' '):`${partes[0]} ${partes[partes.length-1]}`}
function preencherSelectColaboradores(){
  const select=$('nome');if(!select)return;
  const atual=select.value;
  select.innerHTML='<option value="">Selecione o colaborador</option>'+colaboradores.filter(colaboradorAtivo).map(c=>{const completo=organizarNome(c.nome_completo||c.nome_exibicao||'');return `<option value="${escapar(completo)}" data-id="${c.id}" title="${escapar(completo)}">${escapar(completo)}</option>`}).join('');
  if(atual&&!Array.from(select.options).some(o=>o.value===atual)){const c=colaboradores.find(x=>x.nome_exibicao===atual||x.nome_completo===atual);if(c){select.value=organizarNome(c.nome_completo||c.nome_exibicao||atual);return}const op=document.createElement('option');op.value=atual;op.textContent=atual;select.appendChild(op)}
  select.value=atual;
}
function colaboradorSelecionado(){const nome=$('nome')?.value||'';const opt=$('nome')?.selectedOptions?.[0],id=opt?.dataset?.id;return colaboradores.find(c=>String(c.id)===String(id))||colaboradores.find(c=>c.nome_completo===nome||c.nome_exibicao===nome)||null}
function nomeCompletoRegistro(r){if(r?.nome_completo)return organizarNome(r.nome_completo);const c=colaboradores.find(x=>(r?.matricula&&x.matricula===r.matricula)||x.nome_completo===r?.nome||x.nome_exibicao===r?.nome);return organizarNome(c?.nome_completo||r?.nome||'Colaborador não informado')}
function funcaoOcorrenciaPainel(r){const mat=String(r?.matricula||'').trim();const nome=normalizarTexto(r?.nome_completo||r?.nome||'');const c=colaboradores.find(x=>(mat&&String(x?.matricula||'').trim()===mat)||(nome&&normalizarTexto(x?.nome_completo||x?.nome_exibicao||'')===nome));return String(c?.funcao||r?.funcao_colaborador||r?.funcao||'').trim()||'Função não informada'}
function areaRegistroPainel(r){const direta=String(r?.area||'').trim();if(direta)return direta;const mat=String(r?.matricula||'').trim();const nome=normalizarTexto(r?.nome_completo||r?.nome||'');const c=colaboradores.find(x=>(mat&&String(x?.matricula||'').trim()===mat)||(nome&&normalizarTexto(x?.nome_completo||x?.nome_exibicao||'')===nome));const areaColab=String(c?.area||'').trim();if(areaColab)return areaColab;return String(r?.local||'').trim()||'Não informado'}
function preencherDadosColaborador(){const c=colaboradorSelecionado();$('matricula').value=c?.matricula||'';$('funcaoColaborador').value=c?.funcao||'';$('area').value=c?.area||'';if(c?.area&&['Mina','Usina','Base Externa'].includes(c.area))$('local').value=c.area}
function cpfExibicao(cpf){return String(cpf||'').trim()||'—'}
function classeStatusEfetivo(s){const n=normalizarTexto(s).replace(/\s+/g,'-').replace('/','-');return `effective-status-${n||'ativo'}`}
function atualizarFiltrosEfetivo(){const atualizar=(id,valores,rotulo)=>{const el=$(id);if(!el)return;const atual=el.value;el.innerHTML=`<option value="">${rotulo}</option>`+[...new Set(valores.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR')).map(v=>`<option>${escapar(v)}</option>`).join('');el.value=atual};atualizar('filtroEfetivoArea',colaboradores.map(c=>c.area),'Todas as áreas');atualizar('filtroEfetivoTurma',colaboradores.map(c=>c.turma),'Todas as turmas')}
function listaEfetivoFiltrada(){const q=normalizarTexto($('pesquisaColaborador')?.value||''),area=$('filtroEfetivoArea')?.value||'',turma=$('filtroEfetivoTurma')?.value||'',status=$('filtroEfetivoStatus')?.value||'';return colaboradores.filter(c=>(!q||normalizarTexto(`${c.area} ${c.matricula} ${c.nome_completo} ${c.funcao} ${c.cpf} ${c.turma} ${statusEfetivo(c)}`).includes(q))&&(!area||c.area===area)&&(!turma||c.turma===turma)&&(!status||statusEfetivo(c)===status)).sort((a,b)=>String(a.nome_completo).localeCompare(String(b.nome_completo),'pt-BR'))}
function renderizarColaboradores(){
  const box=$('listaColaboradores');if(!box)return;atualizarFiltrosEfetivo();const lista=listaEfetivoFiltrada();
  $('totalColaboradores').textContent=`${colaboradores.length} cadastrados`;if($('totalEfetivoAtivo'))$('totalEfetivoAtivo').textContent=`${efetivoAtual()} ativos`;
  if(!lista.length){box.innerHTML='<div class="empty">Nenhum colaborador encontrado.</div>';return}
  if(window.matchMedia('(max-width:720px)').matches){
    box.innerHTML='<div class="effective-mobile-list">'+lista.map(c=>`<details class="effective-mobile-person"><summary><span class="effective-mobile-person-main"><strong>${escapar(c.nome_completo||c.nome_exibicao)}</strong><small>${escapar(c.funcao||'—')}</small><span class="effective-mobile-meta">Mat. ${escapar(c.matricula||'—')} · ${escapar(c.area||'—')} · Turma ${escapar(c.turma||'—')}</span></span><span class="effective-mobile-right"><span class="effective-status ${classeStatusEfetivo(statusEfetivo(c))}">${escapar(statusEfetivo(c))}</span><span class="effective-mobile-chevron">⌄</span></span></summary><div class="effective-mobile-extra"><div><small>Admissão</small><span>${dataBR(c.data_admissao)||'—'}</span></div><div><small>Nascimento</small><span>${dataBR(c.data_nascimento)||'—'}</span></div><div><small>CPF</small><span>${escapar(cpfExibicao(c.cpf))}</span></div><div><small>Área / Turma</small><span>${escapar(c.area||'—')} / ${escapar(c.turma||'—')}</span></div><div class="effective-mobile-buttons"><button class="secondary small-button" type="button" data-edit-colaborador="${c.id}">Editar</button><button class="secondary small-button" type="button" data-history-colaborador="${c.id}">Histórico</button></div></div></details>`).join('')+'</div>';
    return;
  }
  box.innerHTML=`<table class="effective-table effective-table-manager"><thead><tr><th>Área</th><th>Matrícula</th><th>Nome completo</th><th>Função</th><th>Data Admis</th><th>Data Nasc</th><th>CPF</th><th>Turma</th><th>Status</th><th>Ações</th></tr></thead><tbody>${lista.map(c=>`<tr><td>${escapar(c.area||'—')}</td><td>${escapar(c.matricula||'—')}</td><td class="effective-name" title="${escapar(c.nome_completo||c.nome_exibicao)}">${escapar(c.nome_completo||c.nome_exibicao)}</td><td class="effective-function" title="${escapar(c.funcao||'—')}">${escapar(c.funcao||'—')}</td><td>${dataBR(c.data_admissao)||'—'}</td><td>${dataBR(c.data_nascimento)||'—'}</td><td>${escapar(cpfExibicao(c.cpf))}</td><td>${escapar(c.turma||'—')}</td><td><span class="effective-status ${classeStatusEfetivo(statusEfetivo(c))}">${escapar(statusEfetivo(c))}</span></td><td class="effective-actions-cell"><details class="effective-action-menu"><summary>Ações <span aria-hidden="true">▾</span></summary><div class="effective-action-dropdown"><button class="secondary small-button" type="button" data-edit-colaborador="${c.id}">Editar</button><button class="secondary small-button" type="button" data-history-colaborador="${c.id}">Histórico</button></div></details></td></tr>`).join('')}</tbody></table>`
}

// v6.10.20 — preserva no Efetivo de férias quem possui programação, mesmo fora da Relação do efetivo atual.
function chavePessoaEfetivoFerias(r){
  const mat=String(r?.matricula||'').replace(/\D/g,'');
  const nome=normalizarTexto(r?.nome_completo||r?.nome||r?.nome_exibicao||'').replace(/\s+/g,' ').trim();
  return mat?`m:${mat}`:(nome?`n:${nome}`:'');
}
function efetivoFeriasForaDaRelacao(){
  const chavesEfetivo=new Set((Array.isArray(colaboradores)?colaboradores:[]).map(chavePessoaEfetivoFerias).filter(Boolean));
  const mapa=new Map();
  for(const bruto of consolidarProgramacaoFeriasCanonica(programacaoFerias)){
    const r=dadosEfetivoFerias(bruto)||normalizarProgramacaoFerias(bruto);if(!r)continue;
    const status=statusFeriasControle(r,dataReferenciaPainel());
    if(['CANCELADO','NÃO APROVADO','REPROGRAMAR'].includes(status))continue;
    const chave=chavePessoaEfetivoFerias(r);if(!chave||chavesEfetivo.has(chave))continue;
    const atual=mapa.get(chave);
    if(!atual||String(r.inicio||'')>String(atual.inicio||''))mapa.set(chave,r);
  }
  return [...mapa.values()].sort((a,b)=>nomeCompletoRegistro(a).localeCompare(nomeCompletoRegistro(b),'pt-BR'));
}
function renderizarEfetivoFeriasFora(){
  const box=$('listaEfetivoFeriasFora'),total=$('totalEfetivoFeriasFora');if(!box)return;
  const lista=efetivoFeriasForaDaRelacao();if(total)total.textContent=`${lista.length} colaborador(es)`;
  if(!lista.length){box.innerHTML='<div class="empty">Nenhum colaborador de férias está fora da Relação do efetivo.</div>';return}
  const ref=dataReferenciaPainel();
  box.innerHTML=`<table class="effective-table"><thead><tr><th>Área</th><th>Matrícula</th><th>Nome completo</th><th>Função</th><th>Data Admis.</th><th>Status férias</th><th>Início</th><th>Fim</th><th>Retorno</th><th>Origem</th></tr></thead><tbody>${lista.map(r=>{const st=statusFeriasControle(r,ref);return `<tr><td>${escapar(r.area||r.local||'—')}</td><td>${escapar(r.matricula||'—')}</td><td class="effective-name">${escapar(String(r.nome_completo||r.nome||'—').toUpperCase())}</td><td>${escapar(r.funcao_colaborador||r.funcao||'—')}</td><td>${dataBR(r.data_admissao)||'—'}</td><td><span class="effective-status">${escapar(st)}</span></td><td>${dataBR(r.inicio)||'—'}</td><td>${dataBR(r.fim)||'—'}</td><td>${dataBR(r.retorno)||'—'}</td><td><span class="vacation-outside-badge">Fora do efetivo ativo</span></td></tr>`}).join('')}</tbody></table>`;
}

function recuperarColaboradoresLocais(){
  const mapa=new Map();
  const adicionar=c=>{if(!c)return;const matricula=String(c.matricula||'').trim(),nome=String(c.nome_completo||c.nome_exibicao||c.nome||'').trim();if(!matricula&&!nome)return;const chave=matricula||normalizarTexto(nome);const atual=mapa.get(chave)||{};mapa.set(chave,{...atual,...c,matricula:matricula||atual.matricula||'',nome_completo:String(c.nome_completo||atual.nome_completo||nome).trim().toUpperCase(),nome_exibicao:String(c.nome_exibicao||atual.nome_exibicao||nome).trim(),funcao:c.funcao||c.funcao_colaborador||atual.funcao||'',area:c.area||c.local||atual.area||'',data_admissao:dataISOFlex(c.data_admissao||atual.data_admissao),status:c.status||atual.status||'Ativo'});};
  const principal=lerLocal(COL_KEY,[]);if(Array.isArray(principal))principal.forEach(adicionar);
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i)||'';if(k===COL_KEY)continue;let v;try{v=JSON.parse(localStorage.getItem(k)||'null')}catch{continue}if(Array.isArray(v)&&v.some(x=>x&&typeof x==='object'&&(x.matricula||x.nome_completo||x.nome_exibicao))){v.forEach(adicionar)}}}catch(e){console.warn('Busca de efetivo legado ignorada',e)}
  (Array.isArray(registros)?registros:[]).forEach(r=>adicionar({matricula:r.matricula,nome_completo:r.nome_completo||r.nome,funcao:r.funcao_colaborador,area:r.area,data_admissao:r.data_admissao,status:'Ativo'}));
  return [...mapa.values()];
}
async function carregarColaboradores(){const cache=lerLocal(COL_KEY,[]);if(!estaOnline()){colaboradores=cache;preencherSelectColaboradores();preencherSelectFerias();renderizarColaboradores();renderizarProgramacaoFerias();atualizarDashboard();return}const {data,error}=await db.from('xcmg_colaboradores').select('*').order('nome_exibicao',{ascending:true});if(error)throw error;const nuvem=Array.isArray(data)?data:[];colaboradores=nuvem;gravarLocal(COL_KEY,colaboradores);preencherSelectColaboradores();preencherSelectFerias();renderizarColaboradores();renderizarProgramacaoFerias();atualizarDashboard()}
function limparFormEfetivo(){editandoEfetivoId=null;['novoColaboradorMatricula','novoColaboradorNome','novoColaboradorFuncao','novoColaboradorArea','novoColaboradorAdmissao','novoColaboradorNascimento','novoColaboradorCpf','novoColaboradorTurma','novoColaboradorMotivo'].forEach(id=>{if($(id))$(id).value=''});$('novoColaboradorStatus').value='Ativo';$('tituloFormEfetivo').textContent='Cadastrar colaborador';$('btnAdicionarColaborador').textContent='Salvar colaborador';$('btnCancelarEdicaoEfetivo').classList.add('hidden');$('effectiveCadastroBox')?.classList.remove('effective-edit-drawer');document.body.classList.remove('effective-drawer-open')}
function dadosFormEfetivo(){const nomeCompleto=String($('novoColaboradorNome').value||'').replace(/\s+/g,' ').trim().toUpperCase();return{matricula:$('novoColaboradorMatricula').value.trim(),nome_completo:nomeCompleto,nome_exibicao:nomeExibicao(nomeCompleto),funcao:$('novoColaboradorFuncao').value.trim().toUpperCase(),area:$('novoColaboradorArea').value.trim().toUpperCase(),data_admissao:$('novoColaboradorAdmissao').value||null,data_nascimento:$('novoColaboradorNascimento').value||null,cpf:$('novoColaboradorCpf').value.trim(),turma:$('novoColaboradorTurma').value.trim().toUpperCase(),status:$('novoColaboradorStatus').value||'Ativo'} }
function painelEfetivo(tipo, abrir=true){
  const cadastro=$('effectiveCadastroBox'),importacao=$('effectiveImportBox');
  if(!cadastro||!importacao)return;
  if(tipo==='cadastro'){
    cadastro.classList.toggle('hidden',!abrir);
    if(!abrir){cadastro.classList.remove('effective-edit-drawer');document.body.classList.remove('effective-drawer-open')}
    if(abrir)importacao.classList.add('hidden');
  }else if(tipo==='importacao'){
    importacao.classList.toggle('hidden',!abrir);
    if(abrir)cadastro.classList.add('hidden');
  }
}
function alternarPainelEfetivo(tipo){
  if(tipo==='importacao'&&!exigirPermissao('colaboradores_importar')){
    painelEfetivo('importacao',false);
    return;
  }
  if(tipo==='cadastro'&&!exigirPermissao('colaboradores_cadastrar')){
    painelEfetivo('cadastro',false);
    return;
  }
  const alvo=tipo==='cadastro'?$('effectiveCadastroBox'):$('effectiveImportBox');
  if(!alvo)return;
  painelEfetivo(tipo,alvo.classList.contains('hidden'));
}
function editarColaboradorEfetivo(id){const c=colaboradores.find(x=>String(x.id)===String(id));if(!c)return;const scrollAtual=window.scrollY;painelEfetivo('cadastro',true);const box=$('effectiveCadastroBox');box?.classList.add('effective-edit-drawer');document.body.classList.add('effective-drawer-open');editandoEfetivoId=c.id;$('novoColaboradorMatricula').value=c.matricula||'';$('novoColaboradorNome').value=c.nome_completo||'';$('novoColaboradorFuncao').value=c.funcao||'';$('novoColaboradorArea').value=c.area||'';$('novoColaboradorAdmissao').value=c.data_admissao||'';$('novoColaboradorNascimento').value=c.data_nascimento||'';$('novoColaboradorCpf').value=c.cpf||'';$('novoColaboradorTurma').value=c.turma||'';$('novoColaboradorStatus').value=statusEfetivo(c);$('novoColaboradorMotivo').value='';$('tituloFormEfetivo').textContent='Editar colaborador';$('btnAdicionarColaborador').textContent='Salvar alterações';$('btnCancelarEdicaoEfetivo').classList.remove('hidden');requestAnimationFrame(()=>window.scrollTo({top:scrollAtual,behavior:'auto'}))}
async function registrarHistoricoEfetivo(colaboradorId,anterior,novo,motivo){const alteracoes=[];const labels={matricula:'Matrícula',nome_completo:'Nome',funcao:'Função',area:'Área',data_admissao:'Data de admissão',data_nascimento:'Data de nascimento',cpf:'CPF',turma:'Turma',status:'Status'};for(const [campo,label] of Object.entries(labels)){if(String(anterior?.[campo]??'')!==String(novo?.[campo]??''))alteracoes.push({colaborador_id:colaboradorId,tipo:campo==='status'?'Alteração de status':'Atualização cadastral',campo,valor_anterior:String(anterior?.[campo]??''),valor_novo:String(novo?.[campo]??''),motivo:motivo||'',descricao:`${label}: ${anterior?.[campo]||'—'} → ${novo?.[campo]||'—'}`})}if(alteracoes.length&&estaOnline()){const {error}=await db.from('xcmg_efetivo_historico').insert(alteracoes);if(error)console.warn('Não foi possível gravar o histórico do efetivo.',error)}}
async function adicionarColaborador(){const permissao=editandoEfetivoId?'colaboradores_editar':'colaboradores_cadastrar';if(!exigirPermissao(permissao))return;
  const nomeCompleto=organizarNome($('novoColaboradorNome').value);
  if(!nomeCompleto){alert('Informe o nome completo do colaborador.');$('novoColaboradorNome').focus();return}
  const dados=dadosFormEfetivo(),anterior=editandoEfetivoId?colaboradores.find(c=>String(c.id)===String(editandoEfetivoId)):null,motivo=$('novoColaboradorMotivo').value.trim();
  if(anterior&&statusEfetivo(anterior)!==dados.status&&!motivo){alert('Informe o motivo da alteração de status.');$('novoColaboradorMotivo').focus();return}
  if(dados.matricula&&colaboradores.some(c=>String(c.id)!==String(editandoEfetivoId)&&String(c.matricula||'').trim()===dados.matricula)){alert('Já existe um colaborador com esta matrícula.');return}
  if(!estaOnline()){if(anterior){alert('Para preservar o histórico, a edição do efetivo precisa ser feita com conexão.');return}const local={...dados,id:`local-col-${Date.now()}`};colaboradores.push(local);adicionarFilaOffline({entidade:'colaborador',operacao:'insert',dados:{...dados,id_local:local.id}});gravarLocal(COL_KEY,colaboradores);preencherSelectColaboradores();renderizarColaboradores();limparFormEfetivo();$('statusColaborador').textContent='Cadastro salvo offline. Será sincronizado quando a internet voltar.';return}
  const resposta=anterior?await db.from('xcmg_colaboradores').update(dados).eq('id',anterior.id):await db.from('xcmg_colaboradores').insert(dados).select('id').single(),error=resposta.error;
  if(error){alert(error.code==='23505'?'Este colaborador já está cadastrado ou existe um conflito de matrícula.':'Não foi possível salvar o colaborador. '+(error.message||''));return}
  const idSalvo=anterior?.id||resposta.data?.id;if(anterior)await registrarHistoricoEfetivo(idSalvo,anterior,dados,motivo);else await db.from('xcmg_efetivo_historico').insert({colaborador_id:idSalvo,tipo:'Cadastro',campo:'cadastro',valor_novo:'Cadastrado',motivo:motivo||'',descricao:'Colaborador cadastrado no efetivo'});
  limparFormEfetivo();$('statusColaborador').textContent=anterior?'Colaborador atualizado e histórico registrado.':'Colaborador cadastrado e sincronizado.';await carregarColaboradores();setTimeout(()=>$('statusColaborador').textContent='',3500)
}
function extrairNomesPlanilha(file){return new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>{try{
  if(!window.XLSX)throw new Error('Biblioteca de planilha não carregada. Verifique a conexão com a internet.');
  const wb=XLSX.read(fr.result,{type:'array',cellDates:true}),ws=wb.Sheets[wb.SheetNames[0]],linhas=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true});
  if(!linhas.length)throw new Error('A planilha está vazia.');
  const aliases={matricula:['matricula','matrícula','registro'],nome:['nome','nome completo','colaborador','funcionario','funcionário'],funcao:['funcao','função','cargo'],area:['area','área','local'],admissao:['data admis','data admissão','data admissao','admissão','admissao'],nascimento:['data nasc','data nascimento','nascimento'],cpf:['cpf'],turma:['turma'],status:['status','situação','situacao']};
  let linhaCab=-1,map={};
  for(let i=0;i<Math.min(linhas.length,15);i++){const row=linhas[i]||[];const found={};row.forEach((v,j)=>{const n=normalizarTexto(v);Object.entries(aliases).forEach(([k,arr])=>{if(arr.map(normalizarTexto).includes(n))found[k]=j});if(n.includes('admis'))found.admissao=j;if(n.includes('nasc'))found.nascimento=j;if(n==='nome completo'||n==='nome do colaborador')found.nome=j});if(found.nome!==undefined){linhaCab=i;map=found;break}}
  if(linhaCab<0){linhaCab=-1;map={nome:0}}
  const inicio=linhaCab+1,vistos=new Set(),lista=[];
  for(let i=inicio;i<linhas.length;i++){
    const row=linhas[i]||[],completo=String(row[map.nome]||'').replace(/\s+/g,' ').trim().toUpperCase();if(!completo)continue;
    const chave=normalizarTexto(completo);if(vistos.has(chave))continue;vistos.add(chave);
    const statusBruto=map.status!==undefined?String(row[map.status]??'').trim():'Ativo';const statusMapa={ativo:'Ativo',inss:'INSS/Afastado',afastado:'INSS/Afastado','inss-afastado':'INSS/Afastado',mudanca:'Mudança de turma','mudanca de turma':'Mudança de turma',deslig:'Desligado',desligado:'Desligado',inativo:'Inativo'};const status=statusMapa[normalizarTexto(statusBruto)]||statusBruto||'Ativo';
    lista.push({matricula:map.matricula!==undefined?String(row[map.matricula]??'').trim():'',nome_completo:completo,nome_exibicao:nomeExibicao(completo),funcao:map.funcao!==undefined?String(row[map.funcao]??'').trim().toUpperCase():'',area:map.area!==undefined?String(row[map.area]??'').trim().toUpperCase():'',data_admissao:map.admissao!==undefined?dataPlanilhaISO(row[map.admissao]):null,data_nascimento:map.nascimento!==undefined?dataPlanilhaISO(row[map.nascimento]):null,cpf:map.cpf!==undefined?String(row[map.cpf]??'').trim():'',turma:map.turma!==undefined?String(row[map.turma]??'').trim().toUpperCase():'',status});
  }
  lista.sort((a,b)=>a.nome_exibicao.localeCompare(b.nome_exibicao,'pt-BR'));if(!lista.length)throw new Error('Nenhum nome válido foi encontrado na planilha.');resolve(lista)
}catch(e){reject(e)}};fr.onerror=()=>reject(new Error('Não foi possível ler a planilha.'));fr.readAsArrayBuffer(file)})}
async function importarColaboradores(){if(!exigirPermissao('colaboradores_importar'))return;const input=$('planilhaColaboradores'),file=input.files[0];if(!file){alert('Selecione uma planilha.');return}const btn=$('btnImportarColaboradores'),status=$('statusImportacao');try{const nomes=await extrairNomesPlanilha(file),semMatricula=nomes.filter(x=>!x.matricula).length;if(semMatricula)throw new Error(`${semMatricula} linha(s) estão sem matrícula. A matrícula é obrigatória para uma importação segura.`);if(!confirm(`Foram encontrados ${nomes.length} colaboradores. Os existentes serão atualizados pela matrícula e os novos serão incluídos. Nenhum cadastro será apagado. Continuar?`))return;importandoColaboradores=true;btn.disabled=true;status.textContent=`Importando ${nomes.length} colaborador(es) sem apagar o histórico...`;const chamada=db.rpc('xcmg_importar_efetivo',{lista:nomes});const limite=new Promise((_,reject)=>setTimeout(()=>reject(new Error('A importação ultrapassou 60 segundos. Verifique a conexão e tente novamente.')),60000));const {data,error}=await Promise.race([chamada,limite]);if(error)throw error;await carregarColaboradores();atualizarTudo();input.value='';status.textContent=`Importação concluída: ${data??nomes.length} linha(s) processadas. Efetivo ativo: ${efetivoAtual()}.`;setTimeout(()=>{if(status.textContent.startsWith('Importação concluída'))status.textContent=''},7000)}catch(e){console.error('Falha ao importar efetivo:',e);status.textContent='Falha na importação. Nenhum cadastro existente foi apagado.';alert(`Não foi possível importar a planilha.

${e.message||e.details||'Erro desconhecido.'}`)}finally{importandoColaboradores=false;btn.disabled=false}}

function linhasExportacaoEfetivo(){return listaEfetivoFiltrada().map(c=>({Área:String(c.area||'').toUpperCase(),Matrícula:c.matricula||'','Nome completo':String(c.nome_completo||'').toUpperCase(),Função:String(c.funcao||'').toUpperCase(),'Data Admis':dataBR(c.data_admissao),'Data Nasc':dataBR(c.data_nascimento),CPF:c.cpf||'',Turma:String(c.turma||'').toUpperCase(),Status:statusEfetivo(c)}))}
async function exportarEfetivoExcel(){
  if(!exigirPermissao('colaboradores_exportar'))return;
  const dados=linhasExportacaoEfetivo();
  if(!dados.length){alert('Não há colaboradores neste filtro.');return}
  if(!window.ExcelJS){alert('A biblioteca de formatação do Excel não carregou. Verifique a conexão e tente novamente.');return}
  try{
    const wb=new ExcelJS.Workbook();wb.creator='XCMG CONNECT';wb.subject='Relatório executivo de efetivo';
    const ws=wb.addWorksheet('EFETIVO',{views:[{state:'frozen',ySplit:1}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.2,right:0.2,top:0.4,bottom:0.4,header:0.15,footer:0.2}}});
    const green='28C65B',light='EAF2F8',ink='172B40';
    ws.columns=[{width:14},{width:15},{width:40},{width:43},{width:16},{width:16},{width:20},{width:11},{width:23}];
    const headers=Object.keys(dados[0]);const head=ws.getRow(1);head.values=headers;head.height=31;
    head.eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+green}};c.font={name:'Aptos',size:10,bold:true,color:{argb:'FF071E13'}};c.alignment={vertical:'middle',horizontal:'center',wrapText:true};c.border={bottom:{style:'medium',color:{argb:'FF167C38'}}};});
    dados.forEach((item,i)=>{const row=ws.addRow(headers.map(k=>String(item[k]??'')));row.height=24;row.eachCell((c,j)=>{c.font={name:'Aptos',size:10,color:{argb:'FF'+ink},bold:j===3};c.alignment={vertical:'middle',horizontal:(j===2||j===8)?'center':'left',wrapText:j===3||j===4};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+(i%2?light:'FFFFFF')}};c.border={bottom:{style:'hair',color:{argb:'FFD8E3ED'}}};c.numFmt='@';});const st=row.getCell(9);const active=String(item.Status).toUpperCase()==='ATIVO';st.font={name:'Aptos',size:10,bold:true,color:{argb:'FF'+(active?'166534':'991B1B')}};st.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+(active?'DCFCE7':'FEE2E2')}};st.alignment={horizontal:'center',vertical:'middle'};});
    ws.autoFilter={from:{row:1,column:1},to:{row:1+dados.length,column:9}};
    ws.printTitlesRow='1:1';ws.pageSetup.printArea='A1:I'+(1+dados.length);
    ws.headerFooter.oddFooter='&LXCMG CONNECT  •  EFETIVO&CEmissão: '+new Date().toLocaleDateString('pt-BR')+'&RPágina &P de &N';
    const buffer=await wb.xlsx.writeBuffer();const blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`XCMG_Efetivo_${hoje()}.xlsx`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(error){console.error('Erro ao gerar relatório de efetivo:',error);alert('Não foi possível gerar o relatório formatado. '+(error.message||''));}
}
async function copiarTabelaEfetivo(){
  if(!exigirPermissao('colaboradores_exportar'))return;
  const dados=linhasExportacaoEfetivo();
  if(!dados.length){alert('Não há colaboradores neste filtro.');return}
  const texto=dados.map(r=>[r['Matrícula'],r['Nome completo'],r['Função']].map(v=>String(v??'').trim()).join(' - ')).join('\n');
  try{await navigator.clipboard.writeText(texto)}catch{
    const ta=document.createElement('textarea');ta.value=texto;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();
  }
  $('statusAcoesEfetivo').textContent=`${dados.length} colaborador(es) copiado(s), sem cabeçalho.`;
  setTimeout(()=>$('statusAcoesEfetivo').textContent='',4000);
}

async function abrirHistoricoEfetivo(id){const c=colaboradores.find(x=>String(x.id)===String(id));if(!c)return;$('subtituloHistoricoEfetivo').textContent=`${c.nome_completo} • Matrícula ${c.matricula||'não informada'}`;$('listaHistoricoEfetivo').innerHTML='<div class="empty">Carregando histórico...</div>';$('modalHistoricoEfetivo').classList.remove('hidden');if(!estaOnline()){$('listaHistoricoEfetivo').innerHTML='<div class="empty">O histórico detalhado requer conexão.</div>';return}const {data,error}=await db.from('xcmg_efetivo_historico').select('*').eq('colaborador_id',id).order('created_at',{ascending:false});if(error){$('listaHistoricoEfetivo').innerHTML='<div class="empty">Execute a migração do módulo Efetivo para visualizar o histórico.</div>';return}$('listaHistoricoEfetivo').innerHTML=data?.length?data.map(h=>`<div class="effective-history-row"><div><strong>${escapar(h.tipo)}</strong><span>${escapar(h.descricao||`${h.valor_anterior||'—'} → ${h.valor_novo||'—'}`)}</span>${h.motivo?`<small>Motivo: ${escapar(h.motivo)}</small>`:''}</div><time>${new Date(h.created_at).toLocaleString('pt-BR')}</time></div>`).join(''):'<div class="empty">Nenhuma movimentação registrada.</div>'}

function dataPlanilhaISO(valor){
  if(valor===null||valor===undefined||valor==='')return'';
  if(valor instanceof Date&&!Number.isNaN(valor.getTime()))return `${valor.getFullYear()}-${String(valor.getMonth()+1).padStart(2,'0')}-${String(valor.getDate()).padStart(2,'0')}`;
  if(typeof valor==='number'&&window.XLSX?.SSF?.parse_date_code){const d=XLSX.SSF.parse_date_code(valor);if(d?.y)return `${String(d.y).padStart(4,'0')}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`}
  const s=String(valor).trim();
  let m=s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);if(m)return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  m=s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/);if(m){let a=m[3];if(a.length===2)a=`20${a}`;return `${a}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`}
  const dt=new Date(s);if(!Number.isNaN(dt.getTime()))return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
  return'';
}
function extrairFeriasPlanilha(file){return new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>{try{
  if(!window.XLSX)throw new Error('Biblioteca de planilha não carregada. Verifique a conexão com a internet.');
  const wb=XLSX.read(fr.result,{type:'array',cellDates:true});
  const aliases={nome:['colaborador','nome','nome completo','funcionario','funcionário'],inicio:['inicio ferias','início férias','inicio férias','início ferias','inicio','data inicio','data início'],fim:['fim','fim ferias','fim férias','data fim'],retorno:['retorno','data retorno'],dias:['dias','quantidade de dias'],abono:['abono'],decimo:['1ª parc 13º','1a parc 13o','13º','decimo terceiro','décimo terceiro'],antecipada:['prog. antecipada','prog antecipada','programação antecipada','programacao antecipada'],status_planilha:['status'],situacao_planilha:['situação','situacao'],matricula:['matricula','matrícula'],area:['area','área'],funcao:['funcao','função']};
  let escolhido=null;
  for(const nomeAba of wb.SheetNames){
    const ws=wb.Sheets[nomeAba],linhas=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true});
    if(!linhas.length)continue;
    let linhaCab=-1,map={};
    for(let i=0;i<Math.min(linhas.length,20);i++){
      const row=linhas[i]||[],found={};
      row.forEach((v,j)=>{const n=normalizarTexto(v);Object.entries(aliases).forEach(([k,arr])=>{if(arr.map(normalizarTexto).includes(n))found[k]=j})});
      if(found.nome!==undefined&&found.inicio!==undefined&&found.fim!==undefined){linhaCab=i;map=found;break}
    }
    if(linhaCab>=0){escolhido={nomeAba,linhas,linhaCab,map};break}
  }
  if(!escolhido)throw new Error('Não encontrei em nenhuma aba as colunas Colaborador, Início Férias e Fim.');
  const {nomeAba,linhas,linhaCab,map}=escolhido,lista=[];
  for(let i=linhaCab+1;i<linhas.length;i++){
    const row=linhas[i]||[],nome=organizarNome(row[map.nome]);if(!nome)continue;
    const inicio=dataPlanilhaISO(row[map.inicio]),fim=dataPlanilhaISO(row[map.fim]),retorno=map.retorno!==undefined?dataPlanilhaISO(row[map.retorno]):'';
    if(!inicio||!fim){lista.push({linha:i+1,nome,inicio,fim,retorno,erro:'Data inválida',aba:nomeAba});continue}
    if(fim<inicio){lista.push({linha:i+1,nome,inicio,fim,retorno,erro:'Fim anterior ao início',aba:nomeAba});continue}
    lista.push({linha:i+1,nome,inicio,fim,retorno,aba:nomeAba,dias:map.dias!==undefined?Number(String(row[map.dias]||'').replace(/\D/g,''))||diasInclusivosISO(inicio,fim):diasInclusivosISO(inicio,fim),abono:map.abono!==undefined?String(row[map.abono]||'NÃO').trim().toUpperCase():'NÃO',decimo_terceiro:map.decimo!==undefined?String(row[map.decimo]||'NÃO').trim().toUpperCase():'NÃO',programacao_antecipada:map.antecipada!==undefined&&normalizarTexto(row[map.antecipada])==='sim'?'SIM':'NÃO',status_planilha:map.status_planilha!==undefined?String(row[map.status_planilha]||'').trim():(map.situacao_planilha!==undefined?String(row[map.situacao_planilha]||'').trim():''),matricula:map.matricula!==undefined?String(row[map.matricula]||'').trim():'',area:map.area!==undefined?String(row[map.area]||'').trim().toUpperCase():'',funcao:map.funcao!==undefined?String(row[map.funcao]||'').trim().toUpperCase():''});
  }
  if(!lista.length)throw new Error(`Nenhuma programação de férias foi encontrada na aba ${nomeAba}.`);
  resolve(lista)
}catch(e){reject(e)}};fr.onerror=()=>reject(new Error('Não foi possível ler a planilha de férias.'));fr.readAsArrayBuffer(file)})}
function localizarColaboradorFerias(nome,matricula=''){
  const mat=String(matricula||'').replace(/\D/g,''),chave=normalizarTexto(nome).replace(/\s+/g,' ').trim();
  if(mat){const porMatricula=colaboradores.find(c=>String(c.matricula||'').replace(/\D/g,'')===mat);if(porMatricula)return{colaborador:porMatricula,criterio:'MATRÍCULA',divergenciaNome:chave!==normalizarTexto(porMatricula.nome_completo||porMatricula.nome_exibicao).replace(/\s+/g,' ').trim()}}
  const porNome=colaboradores.find(c=>normalizarTexto(c.nome_completo||c.nome_exibicao).replace(/\s+/g,' ').trim()===chave)||null;
  return porNome?{colaborador:porNome,criterio:'NOME',divergenciaMatricula:!!mat&&String(porNome.matricula||'').replace(/\D/g,'')!==mat}:null
}
function registroFeriasJaExiste(c,inicio,fim){const mat=String(c?.matricula||'').trim();const nome=normalizarTexto(c?.nome_completo||'');if(!programacaoFerias.length)reconstruirProgramacaoFeriasDosRegistros();return programacaoFerias.some(r=>dataISOFlex(r.inicio)===dataISOFlex(inicio)&&dataISOFlex(r.fim)===dataISOFlex(fim)&&((mat&&String(r.matricula||'').trim()===mat)||normalizarTexto(r.nome_completo||r.nome)===nome))}
async function salvarProgramacaoFeriasREST(lista,onStatus){
  const bruto=(Array.isArray(lista)?lista:[]).map(payloadProgramacaoFerias).filter(x=>x&&x.nome_chave&&x.inicio&&x.fim);
  const unicos=new Map();for(const x of bruto)unicos.set(`${x.nome_chave}|${x.inicio}|${x.fim}`,x);
  const payload=[...unicos.values()];
  if(!payload.length)throw new Error('Nenhuma programação válida foi preparada para gravação.');
  if(!navigator.onLine)throw new Error('Sem conexão com a internet.');
  const projeto=projetoSupabaseAtual(),urlBase=`${SUPABASE_URL}/rest/v1/${FERIAS_TABLE}`;
  const headers={'Content-Type':'application/json','apikey':SUPABASE_KEY,'Authorization':`Bearer ${SUPABASE_KEY}`};
  onStatus?.(`Conexão confirmada com ${projeto}. Enviando ${payload.length} programação(ões)...`);
  let gravadas=0;const lote=75;
  for(let i=0;i<payload.length;i+=lote){
    const parte=payload.slice(i,i+lote);
    const resp=await fetch(`${urlBase}?on_conflict=nome_chave%2Cinicio%2Cfim`,{method:'POST',headers:{...headers,'Prefer':'resolution=merge-duplicates,return=representation'},body:JSON.stringify(parte),cache:'no-store'});
    const texto=await resp.text();let dados=null;if(texto){try{dados=JSON.parse(texto)}catch{dados=texto}}
    if(!resp.ok){const msg=dados?.message||dados?.details||dados?.hint||texto||`HTTP ${resp.status}`;throw new Error(`Supabase recusou o lote ${Math.floor(i/lote)+1}: ${msg}`)}
    gravadas+=Array.isArray(dados)?dados.length:parte.length;
    onStatus?.(`Gravando no Supabase... ${Math.min(i+lote,payload.length)}/${payload.length}`);
  }
  onStatus?.('Gravação enviada. Conferindo diretamente no Supabase...');
  const conf=await fetch(`${urlBase}?select=*&order=inicio.asc`,{headers:{...headers,'Prefer':'count=exact'},cache:'no-store'});
  const textoConf=await conf.text();let rows=[];if(textoConf){try{rows=JSON.parse(textoConf)}catch{}}
  if(!conf.ok)throw new Error(`Não foi possível conferir a tabela: ${textoConf||`HTTP ${conf.status}`}`);
  const presentes=new Set((Array.isArray(rows)?rows:[]).map(x=>`${x.nome_chave}|${dataISOFlex(x.inicio)}|${dataISOFlex(x.fim)}`));
  const faltantes=payload.filter(x=>!presentes.has(`${x.nome_chave}|${x.inicio}|${x.fim}`));
  if(faltantes.length)throw new Error(`A conferência encontrou ${faltantes.length} programação(ões) ausente(s) no banco após o envio.`);
  programacaoFerias=consolidarProgramacaoFeriasCanonica((Array.isArray(rows)?rows:[]).map(r=>normalizarProgramacaoFerias(dadosEfetivoFerias({...r,nome:r.nome_completo,funcao_colaborador:r.funcao||'',local:r.area||''}))).filter(Boolean));
  gravarLocal(FERIAS_KEY,programacaoFerias);feriasNuvemDisponivel=true;atualizarStatusFonteFerias();
  return{gravadas:payload.length,totalTabela:programacaoFerias.length,duplicadasRemovidas:bruto.length-payload.length,projeto};
}
function statusPlanilhaParaApp(valor){
  const n=normalizarTexto(valor||'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
  if(!n)return'PRÉ-PROGRAMADO';
  if(n.includes('cancelado'))return'CANCELADO';
  if(n.includes('nao aprovado'))return'NÃO APROVADO';
  if(n.includes('reprogramar'))return'REPROGRAMAR';
  if(n.includes('realizado')||n.includes('concluido'))return'REALIZADO';
  if(n.includes('lancado no gl')||n.includes('enviar ao rh')||n.includes('aviso'))return'ALERTA PARA ENVIAR AO RH';
  if((n.includes('aguardando')||n.includes('pendente'))&&n.includes('rh'))return'AGUARDANDO APROVAÇÃO RH';
  if(n.includes('pre programado')||n.includes('a programar')||n.includes('em dia'))return'PRÉ-PROGRAMADO';
  if(n.includes('programado')||n.includes('aprovado pelo rh')||n==='aprovado')return'PROGRAMADO';
  if(n.includes('ferias')||n.includes('em gozo'))return'PROGRAMADO';
  if(n.includes('pre-programado')||n.includes('pre programado')||n.includes('a programar')||n.includes('em dia'))return'PRÉ-PROGRAMADO';
  return'A PROGRAMAR';
}
async function importarFerias(){
  const input=$('planilhaFerias'),file=input?.files?.[0],btn=$('btnImportarFerias'),status=$('statusImportacaoFerias');
  if(!status)return alert('Falha de interface: área de status da importação não encontrada.');
  status.textContent='BOTÃO ACIONADO • iniciando leitura da planilha...';status.classList.remove('cloud-error');
  if(!file){status.textContent='Selecione a planilha de férias antes de importar.';alert('Selecione a planilha de férias.');return}
  btn.disabled=true;
  try{
    const linhas=await extrairFeriasPlanilha(file);status.textContent=`Planilha lida • aba ${linhas[0]?.aba||'identificada'} • ${linhas.length} linha(s) encontrada(s). Validando...`;
    const validas=[],invalidas=[],vinculadas=[],naoVinculadas=[],divergencias=[];
    for(const f of linhas){
      if(f.erro){invalidas.push(f);continue}
      const vinculo=localizarColaboradorFerias(f.nome,f.matricula),c=vinculo?.colaborador;
      if(!c){naoVinculadas.push(f);continue}
      const nomeCompleto=organizarNome(c.nome_completo||c.nome_exibicao);
      const p={tipo:'Férias',categoria:'Férias',motivo:'Férias',colaborador_id:c.id,nome:nomeCompleto,nome_completo:nomeCompleto,matricula:String(c.matricula||'').trim(),funcao_colaborador:String(c.funcao||'').trim(),area:String(c.area||'').trim(),funcao:String(c.funcao||'').trim(),local:String(c.area||'').trim(),data_admissao:c.data_admissao||null,inicio:f.inicio,fim:f.fim,retorno:f.retorno||'',dias:f.dias||diasInclusivosISO(f.inicio,f.fim),abono:f.abono||'NÃO',decimo_terceiro:f.decimo_terceiro||'NÃO',status_aprovacao:statusPlanilhaParaApp(f.status_planilha),cid:'',descricao:'Férias programadas',atestado_fisico:'N/A',enviado_grupo:'N/A',observacao:[f.retorno?`Retorno previsto: ${dataBR(f.retorno)}`:'',f.programacao_antecipada==='SIM'?'Prog. Antecipada: SIM':'',f.status_planilha?`Status planilha: ${String(f.status_planilha).trim()}`:''].filter(Boolean).join(' • '),foto_url:'',foto_path:'',origem:'planilha'};
      validas.push(p);vinculadas.push(p);if(vinculo.divergenciaNome||vinculo.divergenciaMatricula)divergencias.push({linha:f.linha,nome:f.nome,matriculaPlanilha:f.matricula,matriculaEfetivo:c.matricula,criterio:vinculo.criterio})
    }
    if(!validas.length)throw new Error(`Nenhuma programação válida. ${invalidas.length} linha(s) com erro de data.`);
    if(!confirm(`Planilha lida com sucesso.\n\nVinculadas ao Efetivo: ${vinculadas.length}\nNão importadas por falta de vínculo: ${naoVinculadas.length}\nDivergências corrigidas pelo Efetivo: ${divergencias.length}\nInválidas: ${invalidas.length}\n\nSomente colaboradores reconhecidos no Efetivo serão gravados. Continuar?`)){status.textContent='Importação cancelada pelo usuário.';return}
    const resultado=await salvarProgramacaoFeriasREST(validas,msg=>status.textContent=msg);
    // A programação futura permanece somente na tabela própria de férias.
    // Ela só entra no operacional durante o período e no histórico a partir do retorno.
    input.value='';
    const ref=dataReferenciaPainel(),prox=proximasFerias(ref)[0];
    renderizarProgramacaoFerias();if(podeVerDashboardItem('dashboard_proximas_ferias'))renderizarProximasFerias(ref);atualizarDashboard();
    status.textContent=`✅ IMPORTAÇÃO CONFIRMADA • ${resultado.gravadas} programação(ões) atualizada(s) conforme o STATUS individual da planilha • ${vinculadas.length} vinculada(s) ao Efetivo • ${naoVinculadas.length} não importada(s) por falta de vínculo • ${divergencias.length} divergência(s) corrigida(s) com os dados oficiais do Efetivo • ${invalidas.length} inválida(s).${prox?` Próxima: ${nomeCompletoRegistro(prox)} em ${dataBR(prox.inicio)} (${prox.diasAte===1?'falta 1 dia':`faltam ${prox.diasAte} dias`}).`:''}`;
  }catch(e){console.error('IMPORTAÇÃO FÉRIAS 6.10.14:',e);status.classList.add('cloud-error');status.textContent=`❌ ERRO NA IMPORTAÇÃO: ${e.message||String(e)}`;alert(`Falha na importação de férias:\n\n${e.message||e}`)}finally{btn.disabled=false;if(estaOnline())statusNuvem('Sincronizado')}
}

function preencherSelectFerias(){const el=$('feriasColaborador');if(!el)return;const atual=el.value;el.innerHTML='<option value="">Selecione o colaborador</option>'+colaboradores.filter(feriasColaboradorAtivo).sort((a,b)=>String(a.nome_completo).localeCompare(String(b.nome_completo),'pt-BR')).map(c=>`<option value="${c.id}">${escapar(String(c.nome_completo||'').toUpperCase())}</option>`).join('');el.value=atual}
function colaboradorFeriasSelecionado(){return colaboradores.find(c=>feriasColaboradorAtivo(c)&&String(c.id)===String($('feriasColaborador')?.value))||null}
function preencherDadosFerias(){const c=colaboradorFeriasSelecionado();$('feriasMatricula').value=c?.matricula||'';$('feriasArea').value=String(c?.area||'').toUpperCase();$('feriasFuncao').value=String(c?.funcao||'').toUpperCase();$('feriasAdmissao').value=c?.data_admissao||'';validarCadastroFerias()}
function calcularDatasFerias(){const inicio=$('feriasInicio')?.value||'',dias=Number($('feriasDias')?.value||30),fim=somarDiasInclusivosISO(inicio,dias);$('feriasFim').value=fim;if(fim){const d=new Date(`${fim}T12:00:00`);d.setDate(d.getDate()+1);$('feriasRetorno').value=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}else $('feriasRetorno').value='';validarCadastroFerias()}
function conflitoFeriasAtual(){const c=colaboradorFeriasSelecionado(),inicio=$('feriasInicio')?.value||'',fim=$('feriasFim')?.value||'';if(!c||!inicio||!fim)return[];return VP.alertasProgramados({pessoa:vpPessoa(c),id:editandoFeriasId,funcao:c.funcao,inicio,fim},vpExistentes())}
function antecedenciaFerias(inicio){return diferencaDiasISO(hoje(),inicio)}
function statusFeriasControleLegacy(r){const base=String(r.status_aprovacao||'A PROGRAMAR').toUpperCase();if(base==='APROVADO'){if(hoje()>r.fim)return'REALIZADO';if(hoje()>=r.inicio&&hoje()<=r.fim)return'EM FÉRIAS'}return base}
function validarCadastroFerias(){const el=$('alertaCadastroFerias');if(!el)return[];const inicio=$('feriasInicio')?.value||'',avisos=[],ant=antecedenciaFerias(inicio),conflitos=conflitoFeriasAtual(),c=colaboradorFeriasSelecionado();if(inicio&&ant<60)avisos.push(`ANTECEDÊNCIA: ${ant} dia(s). O recomendado é programar com no mínimo 60 dias.`);avisos.push(...conflitos);if(inicio&&c){const regra=validarInicioFeriasNaEscala(c,inicio);if(!regra.valido)avisos.push(regra.mensagem)}el.innerHTML=avisos.map(x=>`<div>${x.startsWith('⚠')?'':'⚠ '}${escapar(x)}</div>`).join('');el.classList.toggle('hidden',!avisos.length);return avisos}
function limparFormFerias(){['feriasColaborador','feriasMatricula','feriasArea','feriasFuncao','feriasAdmissao','feriasInicio','feriasFim','feriasRetorno','feriasObservacao'].forEach(id=>{if($(id))$(id).value=''});$('feriasDias').value='30';$('feriasAbono').value='NÃO';$('feriasDecimo').value='NÃO';$('alertaCadastroFerias').classList.add('hidden')}
async function salvarFeriasManual(){if(!exigirPermissao('ferias_cadastrar'))return;const c=colaboradorFeriasSelecionado(),inicio=$('feriasInicio').value,fim=$('feriasFim').value,retorno=$('feriasRetorno').value;if(!c||!inicio||!fim){alert('Selecione o colaborador e informe a data de início.');return}const avisos=validarCadastroFerias();let justificativa='';if(avisos.length){if(!confirm(`${avisos.join('\n\n')}\n\nDeseja continuar mesmo assim?`))return;justificativa=prompt('Informe a justificativa para continuar com o alerta:')?.trim()||'';if(!justificativa){alert('A justificativa é obrigatória.');return}}const payload=payloadProgramacaoFerias({colaborador_id:c.id,nome_completo:c.nome_completo,matricula:c.matricula,funcao:c.funcao,area:c.area,data_admissao:c.data_admissao,inicio,fim,retorno,dias:$('feriasDias').value,abono:$('feriasAbono').value,decimo_terceiro:$('feriasDecimo').value,status_aprovacao:'PRÉ-PROGRAMADO',observacao:$('feriasObservacao').value.trim(),justificativa_conflito:justificativa,origem:'aplicativo'});const {data,error}=await db.from(FERIAS_TABLE).upsert(payload,{onConflict:'nome_chave,inicio,fim'}).select('*').single();if(error){alert(`Não foi possível salvar as férias. ${error.message||''}`);return}await db.from('xcmg_ferias_historico').insert({programacao_id:data.id,acao:'CADASTRO',status_novo:'PRÉ-PROGRAMADO',usuario:usuarioAtual?.nome||usuarioAtual?.login||'Usuário'});$('statusCadastroFerias').textContent='Programação salva como PRÉ-PROGRAMADO. Aguardando aprovação do RH.';limparFormFerias();await carregarProgramacaoFeriasNuvem()}
async function acaoProgramacaoFerias(id,acao){const r=programacaoFerias.find(x=>String(x.id)===String(id));if(!r)return;if(acao==='aprovar'&&!exigirPermissao('ferias_aprovar'))return;if(acao==='reprogramar'&&!exigirPermissao('ferias_editar'))return;const novo=acao==='aprovar'?'APROVADO':'REPROGRAMAR';if(acao==='aprovar'){const conflitos=programacaoFerias.filter(x=>String(x.id)!==String(id)&&normalizarTexto(x.funcao_colaborador||x.funcao)===normalizarTexto(r.funcao_colaborador||r.funcao)&&x.inicio<=r.fim&&x.fim>=r.inicio&&statusFeriasControle(x)!=='REALIZADO');if(conflitos.length&&!confirm(`ATENÇÃO: existe conflito com ${conflitos.map(x=>x.nome_completo).join(', ')}. Deseja aprovar mesmo assim?`))return}const motivo=acao==='reprogramar'?(prompt('Informe o motivo da reprogramação:')||'').trim():'';if(acao==='reprogramar'&&!motivo)return;const dados={status_aprovacao:novo,aprovado_por:acao==='aprovar'?(usuarioAtual?.nome||usuarioAtual?.login||'RH'):'',aprovado_em:acao==='aprovar'?new Date().toISOString():null,atualizado_em:new Date().toISOString()};const {error}=await db.from(FERIAS_TABLE).update(dados).eq('id',id);if(error){alert('Não foi possível atualizar a programação.');return}await db.from('xcmg_ferias_historico').insert({programacao_id:id,acao:novo,status_anterior:r.status_aprovacao||'A PROGRAMAR',status_novo:novo,usuario:usuarioAtual?.nome||usuarioAtual?.login||'Usuário',observacao:motivo});await carregarProgramacaoFeriasNuvem()}
function renderizarProgramacaoFeriasLegacyB(){const el=$('listaProgramacaoFerias'),total=$('totalProgramacaoFerias');if(!el)return;const q=normalizarTexto($('pesquisaProgramacaoFerias')?.value||''),filtro=$('filtroStatusFerias')?.value||'Todos';const lista=[...programacaoFerias].filter(r=>{const st=statusFeriasControle(r,dataReferenciaPainel());return(!q||normalizarTexto(`${r.nome_completo} ${r.matricula} ${r.funcao}`).includes(q))&&(filtro==='Todos'||st===filtro)}).sort((a,b)=>a.inicio.localeCompare(b.inicio));if(total)total.textContent=`${lista.length} programação(ões)`;if($('resumoFeriasModulo'))$('resumoFeriasModulo').textContent=`${programacaoFerias.length} programações`;const conflitosTodos=programacaoFerias.filter((r,i,a)=>a.some((x,j)=>j!==i&&normalizarTexto(x.funcao)===normalizarTexto(r.funcao)&&x.inicio<=r.fim&&x.fim>=r.inicio&&statusFeriasControle(x)!=='REALIZADO')).length;if($('kpiFeriasAProgramar'))$('kpiFeriasAProgramar').textContent=programacaoFerias.filter(r=>statusFeriasControle(r,dataReferenciaPainel())==='A PROGRAMAR').length;if($('kpiFeriasAprovadas'))$('kpiFeriasAprovadas').textContent=programacaoFerias.filter(r=>statusFeriasControle(r,dataReferenciaPainel())==='APROVADO').length;if($('kpiFerias60Dias'))$('kpiFerias60Dias').textContent=programacaoFerias.filter(r=>statusFeriasControle(r,dataReferenciaPainel())==='A PROGRAMAR'&&antecedenciaFerias(r.inicio)<=60).length;if($('kpiFeriasConflitos'))$('kpiFeriasConflitos').textContent=conflitosTodos;if(!lista.length){el.innerHTML='<div class="empty">Nenhuma programação encontrada.</div>';return}el.innerHTML=`<div class="vacation-control-table"><table><thead><tr><th>Área</th><th>Matrícula</th><th>Colaborador</th><th>Função</th><th>Início</th><th>Fim</th><th>Retorno</th><th>Dias</th><th>Status</th><th>Ações</th></tr></thead><tbody>${lista.map(r=>{const st=statusFeriasControle(r,dataReferenciaPainel()),ant=antecedenciaFerias(r.inicio);return`<tr><td>${escapar(r.area||'—')}</td><td>${escapar(r.matricula||'—')}</td><td><strong>${escapar(r.nome_completo)}</strong>${ant<=60&&st==='A PROGRAMAR'?'<small class="vacation-deadline-alert">⚠ Prazo de 60 dias</small>':''}</td><td>${escapar(r.funcao||'—')}</td><td>${dataBR(r.inicio)}</td><td>${dataBR(r.fim)}</td><td>${dataBR(r.retorno)}</td><td>${r.dias}</td><td><span class="vacation-status-control">${escapar(st)}</span></td><td><div class="effective-row-actions">${st==='A PROGRAMAR'?`<button class="success small-button" data-approve-vacation="${r.id}">Aprovar RH</button>`:''}<button class="secondary small-button" data-reschedule-vacation="${r.id}">Reprogramar</button></div></td></tr>`}).join('')}</tbody></table></div>`}

function preencherSelectFerias(){const el=$('feriasColaborador');if(!el)return;const atual=el.value;el.innerHTML='<option value="">Selecione o colaborador</option>'+colaboradores.filter(feriasColaboradorAtivo).sort((a,b)=>String(a.nome_completo).localeCompare(String(b.nome_completo),'pt-BR')).map(c=>`<option value="${c.id}">${escapar(String(c.nome_completo||'').toUpperCase())}</option>`).join('');el.value=atual}
function colaboradorFeriasSelecionado(){return colaboradores.find(c=>feriasColaboradorAtivo(c)&&String(c.id)===String($('feriasColaborador')?.value))||null}
function preencherDadosFerias(){const c=colaboradorFeriasSelecionado();$('feriasMatricula').value=c?.matricula||'';$('feriasArea').value=String(c?.area||'').toUpperCase();$('feriasFuncao').value=String(c?.funcao||'').toUpperCase();$('feriasAdmissao').value=dataISOFlex(c?.data_admissao);/* v6.12.07.15: não recalcula nem sobrescreve aqui o ciclo das férias. O ciclo correto é definido pela linha selecionada ou pela própria data de início no salvamento. */calcularDatasFerias()}
function calcularDatasFerias(){const inicio=$('feriasInicio')?.value||'',dias=Number($('feriasDias')?.value||0),fim=somarDiasInclusivosISO(inicio,dias);if($('feriasFim'))$('feriasFim').value=fim;const ret=fim?somarDiasInclusivosISO(fim,2):'';if($('feriasRetorno'))$('feriasRetorno').value=ret;validarCadastroFerias();atualizarSaldoFeriasFormulario();vpCalSincronizarManual()}
function ehFeriasImportada(r){
  const origem=normalizarTexto(r?.origem||'');
  return origem==='planilha'||origem.includes('planilha');
}
function aprovacaoRHConfirmada(r){
  const base=String(r?.status_aprovacao||'').trim().toUpperCase();
  return ['APROVADO','PROGRAMADO','APROVADO PELO RH'].includes(base)
}
function statusFeriasControle(r,ref){
 const referencia=dataISOFlex(ref||dataReferenciaPainel())||hoje(),item=normalizarProgramacaoFerias(r);if(!item?.inicio)return'';
 const inicio=item.inicio,fim=item.fim||somarDiasInclusivosISO(inicio,item.dias||30),base=statusPlanilhaParaApp(item.status_aprovacao);
 if(['CANCELADO','NÃO APROVADO','REPROGRAMAR'].includes(base))return base;
 // Apenas confirmação explícita ou registro oficial legado de gozo/realização.
 const confirmado=aprovacaoRHConfirmada(item)||base==='REALIZADO'||(ehFeriasImportada(item)&&base==='PROGRAMADO')||normalizarTexto(item.origem)==='registro';
 if(confirmado){if(referencia>fim)return'REALIZADO';if(referencia>=inicio)return'EM FÉRIAS';return'PROGRAMADO'}
 if(inicio<=referencia)return'APROVAÇÃO RH PENDENTE';
 // Aprovação interna explícita: não voltar a PRÉ-PROGRAMADO pela antecedência.
 if(String(item.status_aprovacao||'').trim().toUpperCase()==='AGUARDANDO APROVAÇÃO RH')return'AGUARDANDO APROVAÇÃO RH';
 const ante=diferencaDiasISO(referencia,inicio);
 if(ehFeriasImportada(item)&&['ALERTA PARA ENVIAR AO RH','AGUARDANDO APROVAÇÃO RH','APROVAÇÃO RH PENDENTE'].includes(base))return base;
 if(ante>60)return'PRÉ-PROGRAMADO';
 if(ante>=51)return'ALERTA PARA ENVIAR AO RH';if(ante>=44)return'AGUARDANDO APROVAÇÃO RH';
 return'APROVAÇÃO RH PENDENTE';
}
function diasAntecedenciaFerias(inicio,ref){return diferencaDiasISO(dataISOFlex(ref||dataReferenciaPainel())||hoje(),dataISOFlex(inicio))}
function adicionarAnosISO(data,anos){const iso=dataISOFlex(data);if(!iso)return'';const d=new Date(`${iso}T12:00:00`);if(Number.isNaN(d.getTime()))return'';d.setFullYear(d.getFullYear()+Number(anos||0));return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function cicloPorReferencia(dataAdmissao,ref){
  const adm=dataISOFlex(dataAdmissao),referencia=dataISOFlex(ref||dataReferenciaPainel())||hoje();
  if(!adm)return{periodo:'',aquisitivo:'',limite:''};
  let inicio=adm;let aquisitivo=adicionarAnosISO(inicio,1);
  // Avança o ciclo enquanto o próximo aquisitivo já ficou para trás.
  let guard=0;while(aquisitivo&&referencia>adicionarAnosISO(aquisitivo,1)&&guard++<80){inicio=aquisitivo;aquisitivo=adicionarAnosISO(inicio,1)}
  return{periodo:inicio,aquisitivo,limite:adicionarAnosISO(aquisitivo,1)};
}
function cicloAquisitivoFerias(r){return cicloPorReferencia(r?.data_admissao||dadosEfetivoFerias(r)?.data_admissao,r?.inicio||dataReferenciaPainel())}
function conflitoFerias(r,idIgnorar){
 const c=colaboradorDaProgramacaoFerias(r);
 return VP.conflitosProgramados({...r,id:idIgnorar??r.id,pessoa:vpPessoa(c||{colaborador_id:r.colaborador_id,matricula:r.matricula,nome_completo:r.nome_completo}),funcao:c?.funcao||r.funcao_colaborador||r.funcao,funcao_colaborador:c?.funcao||r.funcao_colaborador||r.funcao},vpExistentes());
}
function alertaLimiteConcessao(r){const ciclo=cicloAquisitivoFerias(r),dias=diferencaDiasISO(dataReferenciaPainel(),ciclo?.limite);if(dias===null)return'';if(dias<0)return`CONCESSIVO VENCIDO HÁ ${Math.abs(dias)} DIA(S)`;if(dias<=30)return`CONCESSIVO URGENTE • ${dias} DIA(S) PARA O LIMITE`;if(dias<=60)return`CONCESSIVO CRÍTICO • ${dias} DIA(S) PARA O LIMITE`;if(dias<=90)return`CONCESSIVO EM ALERTA • ${dias} DIA(S)`;if(dias<=120)return`PLANEJAR PRÓXIMO CICLO • ${dias} DIA(S)`;return''}

function fecharEditorLateralFerias(){const area=document.getElementById('vacationFormArea');area?.classList.remove('vacation-edit-drawer');document.body.classList.remove('vacation-drawer-open')}
function limparFormFerias(){editandoFeriasId=null;cicloProgramacaoSelecionado=null;chaveFormFerias='';$('feriasFaltas').value='0';$('feriasDireito').value='30 dias';$('feriasPeriodo').innerHTML='<option value="">Selecione o colaborador</option>';$('feriasPeriodo').disabled=false;$('feriasConcordancia').checked=false;$('resumoSaldoFeriasCadastro').textContent='Selecione o colaborador e o período para consultar o saldo.';$('feriasColaborador').disabled=false;$('feriasInicio').disabled=false;$('feriasDias').disabled=false;$('feriasAbono').disabled=false;$('btnCorrigirAbonoFerias').classList.add('hidden');$('btnSalvarFerias').disabled=false;$('btnSalvarFerias').classList.toggle('hidden',!temPermissao('ferias_cadastrar'));$('feriasInicio').removeAttribute('min');['feriasColaborador','feriasMatricula','feriasArea','feriasFuncao','feriasAdmissao','feriasInicio','feriasFim','feriasRetorno','feriasObservacao'].forEach(id=>{if($(id))$(id).value=''});$('feriasDias').value='30';$('feriasAbono').value='NÃO';$('feriasDecimo').value='NÃO';$('alertaCadastroFerias').classList.add('hidden');$('alertaCadastroFerias').innerHTML='';$('tituloFormFerias').textContent='Cadastrar programação';$('btnSalvarFerias').textContent='Salvar como PRÉ-PROGRAMADO';$('btnCancelarFerias').classList.add('hidden');fecharEditorLateralFerias();vpCalSincronizarManual()}
function editarProgramacaoFerias(id){if(!exigirPermissao('ferias_editar'))return;const r=programacaoFerias.find(x=>String(x.id)===String(id));if(!r)return;if(!programacaoPertenceEfetivoAtivo(r)){alert('Registro de colaborador fora do efetivo ativo: somente consulta.');return;}const protegido=['REALIZADO','EM FÉRIAS'].includes(statusFeriasControle(r,hoje()));const d=dadosEfetivoFerias(r);const areaForm=document.getElementById('vacationFormArea');areaForm?.classList.remove('hidden');areaForm?.classList.add('vacation-edit-drawer');document.body.classList.add('vacation-drawer-open');editandoFeriasId=r.id;cicloProgramacaoSelecionado=cicloRegistroFerias(colaboradorDaProgramacaoFerias(r)||r,r);chaveFormFerias='';$('feriasColaborador').disabled=true;$('feriasInicio').disabled=protegido;$('feriasDias').disabled=protegido;$('feriasAbono').disabled=false;$('btnCorrigirAbonoFerias').classList.toggle('hidden',!protegido);$('btnSalvarFerias').disabled=protegido;$('btnSalvarFerias').classList.toggle('hidden',protegido);$('feriasConcordancia').checked=!!r.concordancia_fracionamento;$('feriasColaborador').value=String(d.colaborador_id||'');preencherDadosFerias();$('feriasInicio').value=dataISOFlex(d.inicio);$('feriasDias').value=String(diasInclusivosISO(d.inicio,d.fim)||d.dias||30);$('feriasAbono').value=temAbonoFerias(d)?'SIM':'NÃO';$('feriasDecimo').value=d.decimo_terceiro||'NÃO';$('feriasObservacao').value=d.observacao||'';carregarFaltasFormularioFerias(false);calcularDatasFerias();$('tituloFormFerias').textContent=protegido?'Ajustar faltas / abono (datas preservadas)':'Editar / reprogramar férias';$('btnSalvarFerias').textContent='Salvar alterações e enviar ao RH';$('btnCancelarFerias').classList.remove('hidden');setTimeout(()=>$('feriasInicio')?.focus(),50)}
function iniciarProgramacaoColaborador(id,indiceCiclo=null){
  if(!colaboradores.some(c=>String(c.id)===String(id)&&feriasColaboradorAtivo(c))){alert('Colaborador não pertence ao efetivo ativo.');return}
  if(!exigirPermissao('ferias_cadastrar','Usuário sem permissão para programar férias.'))return;
  // v6.10.41 — ao programar a partir de Pendências, preserva a posição atual da rolagem.
  // Só troca para a página Férias quando a chamada vier de outra página; dentro de Férias não volta ao topo.
  const scrollAtual=window.scrollY||document.documentElement.scrollTop||0;
  const paginaFerias=document.getElementById('ferias');
  const jaNaPaginaFerias=!!paginaFerias?.classList.contains('active');
  if(!jaNaPaginaFerias)abrirPagina('ferias');
  const areaForm=document.getElementById('vacationFormArea');
  areaForm?.classList.remove('hidden');
  areaForm?.classList.add('vacation-edit-drawer');
  document.body.classList.add('vacation-drawer-open');
  limparFormFerias();areaForm?.classList.add('vacation-edit-drawer');document.body.classList.add('vacation-drawer-open');
  $('feriasColaborador').value=String(id);
  preencherDadosFerias();
  const c=colaboradorFeriasSelecionado();
  const idx=indiceCiclo===null?null:Number(indiceCiclo);
  // v6.12.07.14 — correção pontual: o botão "Programar" já informa o índice
  // exato do período aquisitivo exibido na linha. Esse ciclo deve ter prioridade;
  // o cálculo automático fica apenas como fallback quando não há índice informado.
  const cicloSolicitado=(c&&Number.isInteger(idx))?cicloFeriasPorIndice(c.data_admissao,idx):null;
  const cicloPendenteAtual=c?cicloPendenteFerias(c,dataReferenciaPainel()):null;
  cicloProgramacaoSelecionado=cicloSolicitado||cicloPendenteAtual;
  ['feriasInicio','feriasFim','feriasRetorno','feriasObservacao'].forEach(campoId=>{if($(campoId))$(campoId).value=''});
  if($('feriasDias'))$('feriasDias').value='30';
  if($('feriasAbono'))$('feriasAbono').value='NÃO';
  if($('feriasDecimo'))$('feriasDecimo').value='NÃO';
  $('tituloFormFerias').textContent='Programar férias';
  $('btnSalvarFerias').textContent='Salvar como PRÉ-PROGRAMADO';
  $('btnCancelarFerias').classList.add('hidden');
  $('alertaCadastroFerias')?.classList.add('hidden');
  carregarFaltasFormularioFerias(true);
  const campo=$('feriasInicio');
  if(campo){
    if(cicloProgramacaoSelecionado?.inicioConcessao)campo.min=cicloProgramacaoSelecionado.inicioConcessao;
    else campo.removeAttribute('min');
    setTimeout(()=>{try{$('vpCalManual').focus({preventScroll:true})}catch(_){campo.focus()}if(jaNaPaginaFerias)window.scrollTo({top:scrollAtual,left:0,behavior:'auto'})},50);
  }
}
async function registrarHistoricoFerias(programacaoId,acao,statusAnterior,statusNovo,observacao=''){
  if(!db||!estaOnline())return false;
  try{
    const payload={programacao_id:programacaoId,acao:String(acao||''),status_anterior:String(statusAnterior||''),status_novo:String(statusNovo||''),usuario:usuarioAtual?.nome||usuarioAtual?.login||'Usuário',observacao:String(observacao||'')};
    const {error}=await db.from('xcmg_ferias_historico').insert(payload);
    if(error){console.warn('Não foi possível registrar o histórico de férias.',error);return false}
    return true;
  }catch(e){console.warn('Histórico de férias indisponível.',e);return false}
}
function chaveCancelamentoFerias(r){
  const base=chaveNomeFerias(r?.nome_completo||r?.nome||'colaborador')||'colaborador';
  return `cancelado-${r?.id||Date.now()}-${base}`.slice(0,240);
}
// Controle de saldo por período aquisitivo: parcelas e abono contabilizados uma única vez.
const FERIAS_DIREITOS_KEY='xcmg_ferias_direitos_v94';
let direitosFerias=lerLocal(FERIAS_DIREITOS_KEY,{}), direitosFeriasOnline=false, chaveFormFerias='';
function direitoPorFaltasFerias(f){return f<=5?30:f<=14?24:f<=23?18:f<=32?12:0}
function chaveDireitoFerias(c,ciclo){return c?.id&&ciclo?.inicio?String(c.id)+'|'+ciclo.inicio:''}
function faltasCicloFerias(c,ciclo){return Number(direitosFerias[chaveDireitoFerias(c,ciclo)]?.faltas||0)}
function temAbonoFerias(r){return ['sim','10','10 dias','8','8 dias','6','6 dias','4','4 dias'].includes(normalizarTexto(r.abono||''))}
function cicloRegistroFerias(c,r){
 const adm=c?.data_admissao||r?.data_admissao;
 if(r?.periodo_aquisitivo_inicio){for(let i=0;i<80;i++){const cx=cicloFeriasPorIndice(adm,i);if(cx?.inicio===r.periodo_aquisitivo_inicio)return cx}}
 const i=indiceCicloFeriasDaData(adm,r?.inicio);return i===null?null:cicloFeriasPorIndice(adm,i);
}
async function carregarDireitosFerias(){
 if(!db||!estaOnline()){direitosFeriasOnline=false;return}
 try{const {data,error}=await db.from('xcmg_ferias_direitos').select('*');if(error)throw error;
 direitosFerias=Object.fromEntries((data||[]).map(r=>[String(r.colaborador_id)+'|'+r.periodo_inicio,r]));gravarLocal(FERIAS_DIREITOS_KEY,direitosFerias);direitosFeriasOnline=true;
 }catch(e){direitosFeriasOnline=false;console.warn('Execute a migração v6.12.94 para editar direitos de férias.',e)}
}
function resumoSaldoFerias(c,ciclo,ignorarId='',faltasOverride=null){
 const faltas=faltasOverride===null?faltasCicloFerias(c,ciclo):faltasOverride,direito=direitoPorFaltasFerias(faltas);
 const parcelas=consolidarProgramacaoFeriasCanonica((programacaoFerias||[]).filter(r=>(c?.id&&String(r.colaborador_id)===String(c.id))||(c?.matricula&&String(r.matricula).trim()===String(c.matricula).trim())||(!r.colaborador_id&&!r.matricula&&normalizarTexto(r.nome_completo||r.nome)===normalizarTexto(c?.nome_completo)))).filter(r=>{
 const mesmo=(c?.id&&String(r.colaborador_id)===String(c.id))||(c?.matricula&&String(r.matricula).trim()===String(c.matricula).trim());
 return mesmo&&String(r.id)!==String(ignorarId||'')&&!['CANCELADO','NÃO APROVADO','REPROGRAMAR'].includes(statusFeriasControle(r))&&cicloRegistroFerias(c,r)?.inicio===ciclo?.inicio;
 });
 const tamanhos=parcelas.map(r=>diasInclusivosISO(r.inicio,r.fim)||Number(r.dias)||0);
 const gozados=tamanhos.reduce((n,d)=>n+d,0),abonos=parcelas.filter(temAbonoFerias).length,abono=abonos?direito/3:0;
 return {faltas,direito,gozados,abono,abonos,saldo:direito-gozados-abono,parcelas:parcelas.length,tamanhos};
}
function validarParcelasFerias(tamanhos,direito,abono){
 const saldo=direito-abono-tamanhos.reduce((n,d)=>n+d,0);
 if(saldo<0)return 'Quantidade superior ao direito efetivo de férias.';
 if(tamanhos.length>3)return 'São permitidas no máximo três parcelas.';
 if(tamanhos.length===1&&saldo===0)return ''; // férias integrais, inclusive direito reduzido ou abono
 if(tamanhos.some(d=>!Number.isInteger(d)||d<5))return 'Cada parcela fracionada deve ter pelo menos 5 dias.';
 if(tamanhos.length===3&&saldo>0)return 'A terceira parcela deve encerrar o saldo.';
 const maior=tamanhos.some(d=>d>=14);
 if(!maior&&saldo<14)return 'Uma das parcelas deve ter pelo menos 14 dias.';
 if(saldo>0&&saldo<5)return 'O saldo restante deve permitir uma parcela de pelo menos 5 dias.';
 return '';
}
function cicloFormularioFerias(){
 const c=colaboradorFeriasSelecionado();if(!c)return null;
 const ini=$('feriasInicio')?.value;
 if(cicloProgramacaoSelecionado)return cicloProgramacaoSelecionado;
 const idx=indiceCicloFeriasDaData(c.data_admissao,ini);
 return idx===null?cicloPendenteFerias(c,dataReferenciaPainel()):cicloFeriasPorIndice(c.data_admissao,idx);
}
function preencherPeriodosFormularioFerias(c,ciclo){
 const el=$('feriasPeriodo');if(!el)return;
 const opcoes=[];if(c?.data_admissao){for(let i=0;i<80;i++){const x=cicloFeriasPorIndice(c.data_admissao,i);if(!x)break;opcoes.push(`<option value="${i}">${dataBR(x.inicio)} a ${dataBR(x.fim)}</option>`);if(x.inicioConcessao>hoje()&&i>=(ciclo?.indice||0))break}}
 el.innerHTML=opcoes.length?opcoes.join(''):'<option value="">Selecione o colaborador</option>';el.value=ciclo?String(ciclo.indice):'';el.disabled=!!editandoFeriasId;
}
function carregarFaltasFormularioFerias(autoDias=false){
 const c=colaboradorFeriasSelecionado(),ciclo=cicloFormularioFerias(),k=chaveDireitoFerias(c,ciclo);
 preencherPeriodosFormularioFerias(c,ciclo);if(k!==chaveFormFerias){chaveFormFerias=k;$('feriasFaltas').value=String(faltasCicloFerias(c,ciclo));autoDias=autoDias||!editandoFeriasId}
 if(autoDias&&ciclo&&!$('feriasDias').disabled){const f=Number($('feriasFaltas').value);if(!Number.isInteger(f)||f<0||f>366||$('feriasFaltas').value===''){atualizarSaldoFeriasFormulario();return}const r=resumoSaldoFerias(c,ciclo,editandoFeriasId,f);
 $('feriasDias').value=String(Math.max(0,r.saldo-($('feriasAbono').value==='SIM'&&!r.abonos?r.direito/3:0)));}
 atualizarSaldoFeriasFormulario();
}
async function gravarDireitoFeriasSomente(){
 if(!exigirPermissao(editandoFeriasId?'ferias_editar':'ferias_cadastrar'))return;
 const c=colaboradorFeriasSelecionado(),ciclo=cicloFormularioFerias(),f=Number($('feriasFaltas').value);
 if(!c||!ciclo||$('feriasFaltas').value===''||!Number.isInteger(f)||f<0||f>366){alert('Informe colaborador, período e quantidade válida de faltas.');return}
 if(!db||!estaOnline()||!direitosFeriasOnline){alert('Conexão e migração v6.12.94 são necessárias.');return}
 if(ciclo.inicioConcessao>hoje()){alert('O período aquisitivo ainda não terminou. Confirme o total de faltas após o encerramento.');return}
 const r=resumoSaldoFerias(c,ciclo,'',f);if(r.saldo<0){alert('As férias existentes ultrapassam o novo direito. Corrija a programação futura ou consulte o RH.');return}
 const motivo=prompt('Informe o motivo do ajuste de faltas, conforme conferência do RH:');if(!motivo?.trim())return;
 const btn=$('btnSalvarFaltasFerias');btn.disabled=true;let error;try{({error}=await db.rpc('xcmg_ferias_salvar_v94',{p_colaborador:c.id,p_periodo:ciclo.inicio,p_faltas:f,p_programacao:null,p_id:null,p_usuario:usuarioAtual?.nome||usuarioAtual?.login||'Usuário',p_motivo:motivo.trim()}))}catch(e){error=e}finally{btn.disabled=false}
 if(error){alert('Não foi possível salvar faltas: '+error.message);return}
 await carregarProgramacaoFeriasNuvem();atualizarSaldoFeriasFormulario();renderizarPendenciasFerias();alert('Faltas do período aquisitivo atualizadas.');
}

// Correção factual do abono já concedido, sem reprogramação ou mudança de aprovação.
async function corrigirAbonoFerias(){
 if(!exigirPermissao('ferias_editar'))return;
 const atual=programacaoFerias.find(r=>String(r.id)===String(editandoFeriasId)),c=colaboradorFeriasSelecionado(),ciclo=cicloFormularioFerias();
 if(!atual||!c||!ciclo||!programacaoPertenceEfetivoAtivo(atual)||!['EM FÉRIAS','REALIZADO'].includes(statusFeriasControle(atual,hoje())))return alert('Registro não elegível para ajuste de abono.');
 if(!db||!estaOnline()||!direitosFeriasOnline)return alert('Sincronize o sistema antes de corrigir.');
 const f=faltasCicloFerias(c,ciclo),novo=$('feriasAbono').value==='SIM';
 if(String(f)!==$('feriasFaltas').value)return alert('Salve primeiro a correção de faltas ou restaure o valor anterior.');
 if(temAbonoFerias(atual)===novo)return alert('O abono não foi alterado.');
 const r=resumoSaldoFerias(c,ciclo,atual.id),dias=diasInclusivosISO(atual.inicio,atual.fim);
 if(novo&&(r.abonos||!r.direito))return alert('Abono duplicado ou sem direito neste período.');
 const saldo=r.saldo-dias-(novo?r.direito/3:0),erro=validarParcelasFerias([...r.tamanhos,dias],r.direito,r.abono+(novo?r.direito/3:0));
 if(erro)return alert(erro);
 const motivo=prompt('Informe o motivo da correção do abono, conforme documentação do RH:');if(!motivo?.trim())return;
 if(!confirm('Corrigir o abono para '+(novo?'SIM ('+r.direito/3+' dias)':'NÃO')+'? Saldo do período: '+saldo+' dias. As datas e a aprovação serão preservadas.'))return;
 const btn=$('btnCorrigirAbonoFerias');btn.disabled=true;
 try{
  const {error}=await db.rpc('xcmg_ferias_corrigir_abono_v132',{p_id:atual.id,p_colaborador:c.id,p_periodo:ciclo.inicio,p_abono:novo,p_abono_anterior:temAbonoFerias(atual),p_usuario:usuarioAtual?.nome||usuarioAtual?.login||'Usuário',p_motivo:motivo.trim()});
  if(error)throw error;
  vpSugestoes=vpSugestoes.filter(s=>String(s.colaborador_id)!==String(c.id)||s.periodo!==ciclo.inicio);
  vpSemVaga=vpSemVaga.filter(s=>String(s.colaborador_id)!==String(c.id)||s.periodo!==ciclo.inicio);
  limparFormFerias();await carregarProgramacaoFeriasNuvem();renderizarProgramacaoFerias();atualizarDashboard();vpRender();
  alert('Abono corrigido. Datas e situação preservadas. Gere novamente o planejamento para atualizar os saldos.');
 }catch(e){alert('Não foi possível atualizar o abono. Confira a migração v6.13.2 e a conexão: '+e.message)}finally{btn.disabled=false}
}

// v6.6: alerta concessivo por saldo, sem impedir aquisição de novos períodos.
function alertaLegalSaldoFerias(c,ciclo,ref=hoje()){
 if(!c||!ciclo)return null;
 const resumo=resumoSaldoFerias(c,ciclo);
 const diasRestantes=diferencaDiasISO(dataISOFlex(ref)||hoje(),ciclo.limite);
 const pendente=resumo.saldo>0;
 return { ...resumo, diasRestantes, pendente, criticidade:!pendente?'QUITADO':diasRestantes<0?'VENCIDO':diasRestantes<resumo.saldo?'CRITICO':diasRestantes<=60?'ATENCAO':'REGULAR' };
}
function alertaPeriodosAnterioresFerias(c,ciclo){
 if(!c||!ciclo)return[];
 const anteriores=[];
 for(let i=0;i<ciclo.indice;i++){
  const anterior=cicloFeriasPorIndice(c.data_admissao,i);
  if(!anterior)continue;
  const saldo=alertaLegalSaldoFerias(c,anterior);
  if(saldo?.pendente)anteriores.push({ciclo:anterior,...saldo});
 }
 return anteriores;
}
function atualizarSaldoFeriasFormulario(){
 const el=$('resumoSaldoFeriasCadastro');if(!el)return;
 const c=colaboradorFeriasSelecionado(),ciclo=cicloFormularioFerias();
 if(!c||!ciclo){$('feriasDireito').value='';el.textContent='Selecione um colaborador para consultar o saldo.';return}
 const f=Number($('feriasFaltas').value);
 if($('feriasFaltas').value===''||!Number.isInteger(f)||f<0||f>366){el.textContent='Informe uma quantidade válida de faltas.';return}
 const r=resumoSaldoFerias(c,ciclo,editandoFeriasId,f),dias=Number($('feriasDias').value)||0,abonoNovo=$('feriasAbono').value==='SIM'&&!r.abonos?r.direito/3:0,restante=r.saldo-dias-abonoNovo;
 $('feriasDireito').value=r.direito+' dias';
 $('feriasAbono').options[1].textContent='SIM — '+r.direito/3+' dias'; // valor fixo SIM no HTML
 const erro=validarParcelasFerias([...r.tamanhos,dias],r.direito,r.abono+abonoNovo);
 el.innerHTML=`<strong>Resumo do período aquisitivo</strong><div>Fim do concessivo: <b>${dataBR(ciclo.limite)}</b></div><div style="display:flex;flex-wrap:wrap;gap:5px 16px;margin-top:4px"><span>Direito efetivo: <b>${r.direito} dias</b></span><span>Redução: <b>${30-r.direito} dias</b></span><span>Já programados (outras parcelas): <b>${r.gozados} dias</b></span><span>Abono total: <b>${r.abono+abonoNovo} dias</b></span><span>Saldo após programação: <b style="color:${restante<0?'#f87171':'#4ade80'}">${restante} dias</b></span></div>${erro&&dias>0?'<div style="color:#fbbf24">'+escapar(erro)+'</div>':''}${!r.direito?'<div>Sem direito a férias neste período. Utilize Salvar somente faltas.</div>':''}`;
}

async function salvarFeriasManual(){
 if(!exigirPermissao(editandoFeriasId?'ferias_editar':'ferias_cadastrar'))return;
 const c=colaboradorFeriasSelecionado(),ciclo=cicloFormularioFerias(),inicio=$('feriasInicio').value,dias=Number($('feriasDias').value),fim=$('feriasFim').value,retorno=$('feriasRetorno').value,f=Number($('feriasFaltas').value);
 if(!c||!ciclo||!inicio||!fim||!Number.isInteger(dias)||dias<1||$('feriasFaltas').value===''||!Number.isInteger(f)||f<0||f>366){alert('Informe colaborador, período, início, dias e faltas válidos.');return}
 if(!db||!estaOnline()||!direitosFeriasOnline){alert('Execute a migração v6.12.94 no Supabase e conecte-se antes de salvar.');return}
 const atual=editandoFeriasId?programacaoFerias.find(r=>String(r.id)===String(editandoFeriasId)):null;
 if(editandoFeriasId&&(!atual||['REALIZADO','EM FÉRIAS'].includes(statusFeriasControle(atual,hoje())))){alert('Para férias realizadas ou em andamento, utilize Salvar somente faltas ou Salvar correção de abono.');return}
 if(inicio<=hoje()){alert('Informe uma data futura para a pré-programação.');return}
 if(inicio<ciclo.inicioConcessao||fim>ciclo.limite){alert('O gozo integral deve estar dentro do período concessivo selecionado.');return}
 const escala=validarInicioFeriasNaEscala(c,inicio);if(!escala.valido){alert(escala.mensagem);return}
 const r=resumoSaldoFerias(c,ciclo,editandoFeriasId,f),abono=$('feriasAbono').value==='SIM';
 if(abono&&(r.abonos||!r.direito)){alert('Abono já registrado ou sem direito neste período.');return}
 const erro=validarParcelasFerias([...r.tamanhos,dias],r.direito,r.abono+(abono?r.direito/3:0));if(erro){alert(erro);return}
 if(r.parcelas||dias+(abono?r.direito/3:0)<r.direito){if(!$('feriasConcordancia').checked){alert('Confirme a concordância do colaborador com o fracionamento.');return}}
 const avisos=vpAvisosManual(c,inicio,fim,editandoFeriasId);const ante=diasAntecedenciaFerias(inicio);if(ante>=0&&ante<60)avisos.push('Antecedência abaixo de 60 dias');
 const antigos=alertaPeriodosAnterioresFerias(c,ciclo).filter(x=>x.ciclo.indice>=qtdFeriasForaSistema(c));if(antigos.length)avisos.push('Período anterior com saldo pendente');
 if(f!==faltasCicloFerias(c,ciclo))avisos.push('Alteração de faltas injustificadas');
 let motivo='';if(avisos.length){motivo=prompt(avisos.join(' • ')+'\nInforme a justificativa:')?.trim()||'';if(!motivo)return}
 const payload=payloadProgramacaoFerias({colaborador_id:c.id,nome_completo:c.nome_completo,matricula:c.matricula,funcao:c.funcao,area:c.area,data_admissao:c.data_admissao,inicio,fim,retorno,dias,abono:$('feriasAbono').value,decimo_terceiro:$('feriasDecimo').value,status_aprovacao:'PRÉ-PROGRAMADO',observacao:$('feriasObservacao').value.trim(),justificativa_conflito:motivo,origem:'aplicativo'});
 payload.concordancia_fracionamento=$('feriasConcordancia').checked;
 const btn=$('btnSalvarFerias');btn.disabled=true;
 try{const {error}=await db.rpc('xcmg_ferias_salvar_v94',{p_colaborador:c.id,p_periodo:ciclo.inicio,p_faltas:f,p_programacao:payload,p_id:editandoFeriasId||null,p_usuario:usuarioAtual?.nome||usuarioAtual?.login||'Usuário',p_motivo:motivo});
 if(error)throw error;
 if(r.saldo-dias-(abono?r.direito/3:0)===0)vpSemVaga=vpSemVaga.filter(s=>String(s.colaborador_id)!==String(c.id)||s.periodo!==ciclo.inicio);
 $('statusCadastroFerias').textContent='Pré-programação salva. Confirme em Planejamento após aprovação do RH.';limparFormFerias();await carregarProgramacaoFeriasNuvem();if(vpTab!=='planejamento'){if(!vpSugestoes.length)$('vpAno').value=inicio.slice(0,4);vpSelecionarTab('planejamento')}renderizarProgramacaoFerias();atualizarDashboard();
 }catch(e){alert('Não foi possível salvar as férias: '+e.message)}finally{btn.disabled=false}
}
// v6.12.97 — confirmação de férias futuras ou já iniciadas, sem alterar as datas.
function tipoConfirmacaoFerias(r,ref=hoje()){
  const ini=dataISOFlex(r?.inicio),fim=dataISOFlex(r?.fim),data=dataISOFlex(ref);
  if(!ini||!fim||!data||fim<ini||aprovacaoRHConfirmada(r))return '';
  const st=statusFeriasControle(r,data);
  if(!['PRÉ-PROGRAMADO','A PROGRAMAR','ALERTA PARA ENVIAR AO RH','AGUARDANDO APROVAÇÃO RH','APROVAÇÃO RH PENDENTE'].includes(st))return '';
  return ini>data?'futura':fim>=data?'em_andamento':'encerrada';
}
async function alterarStatusFerias(id,novo){
  if(novo==='PROGRAMADO')novo='APROVADO';
  const parcial=novo==='AGUARDANDO APROVAÇÃO RH';
  const permissao=parcial||['APROVADO','PROGRAMADO','NÃO APROVADO'].includes(novo)?'ferias_aprovar':'ferias_editar';
  if(!exigirPermissao(permissao,'Usuário sem permissão para esta ação.'))return;
  const atual=programacaoFerias.find(r=>String(r.id)===String(id));if(!atual)return;
  if(!programacaoPertenceEfetivoAtivo(atual)){alert('Colaborador fora do efetivo ativo.');return}
  let avisosConfirmacao='';
  const situacao=statusFeriasControle(atual,hoje()),ante=diasAntecedenciaFerias(atual.inicio,hoje()),tipoConfirmacao=tipoConfirmacaoFerias(atual);
  if(['REALIZADO','EM FÉRIAS'].includes(situacao)){alert('Férias em andamento ou realizadas não podem ter o status alterado.');return}
  if(novo==='APROVADO'||parcial){
    if(parcial&&String(atual.status_aprovacao||'').trim().toUpperCase()==='AGUARDANDO APROVAÇÃO RH'){alert('Esta programação já aguarda a aprovação do RH.');return}
    if(parcial&&tipoConfirmacao!=='futura'){alert('A análise interna é destinada às férias futuras ainda não confirmadas pelo RH.');return}
    if(!['futura','em_andamento'].includes(tipoConfirmacao)){alert('Registro não elegível para esta confirmação. Para férias encerradas, utilize Confirmar férias realizadas, se houver comprovação.');return}
    if(!db||!estaOnline()){alert('Conecte-se ao Supabase para confirmar as férias.');return}
    const colaborador=colaboradorDaProgramacaoFerias(atual);
    if(!colaborador){alert('Vincule o colaborador ao Efetivo antes de confirmar.');return}
    if(colaborador){
      const v=vpValidarSalva({...atual,pessoa:vpPessoa(colaborador),grupo:VP.grupo(colaborador.funcao),funcao:colaborador.funcao,funcao_colaborador:colaborador.funcao,turma:colaborador.turma},vpExistentes());
      if(v.erros.length){alert('Corrija antes de confirmar: '+v.erros.join(' • '));return}
      if(v.avisos.length)avisosConfirmacao='\n\nAlertas do planejamento: '+v.avisos.join(' • ');
      const escala=validarInicioFeriasNaEscala(colaborador,atual.inicio);if(!escala.valido){alert(escala.mensagem);return}
      if(vpFeriadoProximo(atual.inicio)){alert('A data de início antecede um feriado cadastrado em até dois dias. Edite a pré-programação antes de confirmar.');return}
      const cx=cicloRegistroFerias(colaborador,atual);if(cx?.limite&&(atual.fim>cx.limite||atual.inicio<cx.inicioConcessao)){alert('O gozo integral deve estar dentro do período concessivo.');return}if(cx){const r=resumoSaldoFerias(colaborador,cx);const erro=validarParcelasFerias(r.tamanhos,r.direito,r.abono);if(erro||r.abonos>1){alert(erro||'Abono duplicado.');return}}
      const ini=dataISOFlex(atual.inicio),adm=dataISOFlex(colaborador.data_admissao);
      let cicloDaData=null;
      // v6.10.40: a aprovação é validada pelo ciclo em que a DATA DAS FÉRIAS realmente se encaixa.
      // Não bloqueia uma programação válida só porque existe ciclo anterior sem histórico no aplicativo.
      if(ini&&adm){
        for(let i=0;i<80;i++){
          const ciclo=cicloFeriasPorIndice(adm,i);if(!ciclo)break;
          if(ini>=ciclo.inicioConcessao&&ini<=ciclo.limite){cicloDaData=ciclo;break}
          if(ini<ciclo.inicioConcessao)break;
        }
      }
      if(!cicloDaData){
        const primeiro=cicloFeriasPorIndice(adm,0);
        if(primeiro&&ini<primeiro.inicioConcessao){
          alert(`Não é possível aprovar: as férias começam antes da abertura do primeiro período válido. Para este colaborador, podem iniciar a partir de ${dataBR(primeiro.inicioConcessao)}.`);return
        }
        alert('Não foi possível identificar um período aquisitivo/concessivo válido para esta data de férias. Verifique a data de admissão e o início das férias.');return
      }
      // Se houver ciclos anteriores sem registro, apenas orienta; não impede a aprovação da data válida.
      const consumidos=ciclosConsumidosFerias(colaborador,dataReferenciaPainel());
      const anterioresAbertos=[];
      for(let i=0;i<cicloDaData.indice;i++)if(!consumidos.has(i))anterioresAbertos.push(i);
      if(anterioresAbertos.length){
        const cicloAnt=cicloFeriasPorIndice(adm,anterioresAbertos[0]);
        if(!confirm(`A data ${dataBR(ini)} está válida para o período ${dataBR(cicloDaData.inicio)} a ${dataBR(cicloDaData.fim)}.\n\nExiste período anterior sem férias registradas no sistema (${dataBR(cicloAnt.inicio)} a ${dataBR(cicloAnt.fim)}). Isso pode indicar férias realizadas em outra turma.\n\nDeseja confirmar mesmo assim?`))return;
      }
    }
  }
  const statusPersistir=novo==='PROGRAMADO'?'APROVADO':novo;
  let observacao='';
  if(statusPersistir==='APROVADO'){
    if(!colaboradorDaProgramacaoFerias(atual)){alert('Vincule o colaborador ao Efetivo antes de confirmar.');return}
    if(tipoConfirmacao==='em_andamento'){
      if(!confirm(`As férias de ${atual.nome_completo||'este colaborador'} já iniciaram (${dataBR(atual.inicio)} a ${dataBR(atual.fim)}). Confirme somente se o RH já autorizou esse período e houver comprovação de que o colaborador está usufruindo as férias. As datas serão mantidas. Deseja confirmar?${avisosConfirmacao}`))return;
      const motivo=(prompt('Informe a referência da autorização do RH ou o motivo do registro tardio da confirmação:')||'').trim();if(!motivo)return;
      observacao=`Confirmação manual registrada após o início das férias (registro em ${dataBR(hoje())}). Comprovação/justificativa: ${motivo}`;
    }else{
      if(!confirm(`Confirmar que o RH APROVOU as férias de ${atual.nome_completo||'este colaborador'}, inclusive a conferência do direito, feriados e repouso semanal remunerado?${avisosConfirmacao}`))return;
      observacao=`RH aprovado manualmente com ${ante} dia(s) de antecedência.`;
    }
  }else if(parcial){
    if(!confirm(`Confirmar que a data de férias de ${atual.nome_completo||'este colaborador'} foi analisada e aprovada internamente?\n\nA programação ficará AGUARDANDO APROVAÇÃO RH. Nenhuma data ou quantidade de dias será alterada.${avisosConfirmacao}`))return;
    observacao='Programação parcial confirmada: data analisada e aprovada internamente, aguardando aprovação do RH.';
  }else if(['NÃO APROVADO','CANCELADO'].includes(statusPersistir)){
    observacao=(prompt(`Informe o motivo para ${statusPersistir==='CANCELADO'?'cancelar':'não aprovar'}:`)||'').trim();if(!observacao)return
  }
  const anterior=atual.status_aprovacao||'A PROGRAMAR';
  if(statusPersistir==='CANCELADO'){
    if(!confirm(`Cancelar esta programação de férias de ${atual.nome_completo||'este colaborador'}?

A programação será retirada da lista ativa e o colaborador voltará para A PROGRAMAR. O cancelamento ficará somente no histórico.`))return;
    // Não excluímos fisicamente porque o histórico possui vínculo com a programação.
    // Em vez disso, marcamos CANCELADO e trocamos nome_chave para liberar a chave única.
    const dadosCancelamento={status_aprovacao:'CANCELADO',nome_chave:chaveCancelamentoFerias(atual),atualizado_em:new Date().toISOString(),observacao:[atual.observacao||'',`Cancelamento: ${observacao}`].filter(Boolean).join(' | ')};
    const {error}=await db.from(FERIAS_TABLE).update(dadosCancelamento).eq('id',id);
    if(error){alert(`Não foi possível cancelar as férias. ${error.message||''}`);return}
    await registrarHistoricoFerias(id,'CANCELADO',anterior,'CANCELADO',observacao);
    vpCanceladas=[...vpCanceladas.filter(r=>String(r.id)!==String(id)),{...atual,...dadosCancelamento}];gravarLocal(VP_CANCEL_KEY,vpCanceladas);
    programacaoFerias=programacaoFerias.filter(r=>String(r.id)!==String(id));
    gravarLocal(FERIAS_KEY,programacaoFerias);
    await carregarProgramacaoFeriasNuvem();renderizarProgramacaoFerias();renderizarPendenciasFerias();atualizarDashboard();
    alert('Férias canceladas. O colaborador voltou para A PROGRAMAR e está liberado para uma nova programação.');
    return;
  }
  const dados={status_aprovacao:statusPersistir,atualizado_em:new Date().toISOString(),justificativa_conflito:[atual.justificativa_conflito,observacao].filter(Boolean).join(' | '),aprovado_por:statusPersistir==='APROVADO'?(usuarioAtual?.nome||usuarioAtual?.login||'Usuário'):'',aprovado_em:statusPersistir==='APROVADO'?new Date().toISOString():null};
  const {data:gravado,error}=await db.from(FERIAS_TABLE).update(dados).eq('id',id).eq('status_aprovacao',anterior).select('id,status_aprovacao').maybeSingle();if(error||!gravado){alert('Não foi possível alterar o status. '+(error?.message||'Registro alterado por outro usuário; atualize a tela.'));return}
  programacaoFerias=programacaoFerias.map(r=>String(r.id)===String(id)?{...r,...dados}:r);gravarLocal(FERIAS_KEY,programacaoFerias);
  const historicoOk=await registrarHistoricoFerias(id,statusPersistir==='APROVADO'?'APROVAÇÃO RH CONFIRMADA':parcial?'PROGRAMAÇÃO PARCIAL CONFIRMADA':statusPersistir,anterior,statusPersistir,observacao);
  await carregarProgramacaoFeriasNuvem();renderizarProgramacaoFerias();atualizarDashboard();
  if(parcial)alert('Programação parcial confirmada. Aguardando aprovação do RH.'+(historicoOk?'':' Atenção: o status foi gravado, mas o histórico separado não pôde ser registrado.'));
  if(statusPersistir==='APROVADO')alert((tipoConfirmacao==='em_andamento'?'Férias confirmadas. A situação agora é EM FÉRIAS.':'Férias confirmadas pelo RH. A situação agora é PROGRAMADO.')+(historicoOk?'':' Atenção: a confirmação foi gravada, mas o histórico separado não pôde ser registrado.'));
}
function somarDiasCalendarioISO(data,dias){
  const iso=dataISOFlex(data),qtd=Number.parseInt(dias,10);if(!iso||!Number.isInteger(qtd))return'';
  const d=new Date(`${iso}T12:00:00`);if(Number.isNaN(d.getTime()))return'';
  d.setDate(d.getDate()+qtd);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function fimPeriodoAquisitivoISO(inicio){const prox=adicionarAnosISO(inicio,1);return prox?somarDiasCalendarioISO(prox,-1):''}
function cicloFeriasPorIndice(dataAdmissao,indice=0){
  const adm=dataISOFlex(dataAdmissao);if(!adm)return null;
  const inicio=adicionarAnosISO(adm,indice),fim=fimPeriodoAquisitivoISO(inicio),inicioConcessao=somarDiasCalendarioISO(fim,1),limite=fimPeriodoAquisitivoISO(inicioConcessao);
  return{indice,inicio,fim,inicioConcessao,limite};
}
// v6.12.07.17 — identifica de forma determinística o período aquisitivo pela data real das férias.
function indiceCicloFeriasDaData(dataAdmissao,dataFerias){
  const adm=dataISOFlex(dataAdmissao),ini=dataISOFlex(dataFerias);if(!adm||!ini)return null;
  for(let i=0;i<80;i++){const ciclo=cicloFeriasPorIndice(adm,i);if(!ciclo)break;if(ini>=ciclo.inicioConcessao&&ini<=ciclo.limite)return i;if(ini<ciclo.inicioConcessao)break}
  return null;
}
function colaboradorDaProgramacaoFerias(r){return resolverColaboradorFerias(r)}
function chaveCicloProgramacaoFerias(r){
  const c=colaboradorDaProgramacaoFerias(r),adm=dataISOFlex(c?.data_admissao||r?.data_admissao),idx=indiceCicloFeriasDaData(adm,r?.inicio);
  if(idx===null)return'';const pessoa=String(c?.matricula||r?.matricula||r?.colaborador_id||r?.nome_chave||'').trim();return pessoa?`${pessoa}|${idx}`:'';
}
// v6.10.24 — férias válidas consomem os períodos aquisitivos em ordem cronológica.
// Ex.: 1ª férias realizada consome o 1º período; a próxima programação consome o 2º período.
function programacoesValidasDoColaborador(c,refPainel){
  const matricula=String(c?.matricula||'').trim(),id=String(c?.id||'');
  return programacaoFerias.map(r=>({r,d:dadosEfetivoFerias(r)||r,status:statusFeriasControle(r,refPainel)})).filter(x=>{
    if(['CANCELADO','NÃO APROVADO','REPROGRAMAR'].includes(x.status))return false;
    const mesmo=(id&&String(x.d?.colaborador_id||'')===id)||(matricula&&String(x.d?.matricula||'').trim()===matricula);
    return mesmo&&!!dataISOFlex(x.d?.inicio);
  }).sort((a,b)=>String(dataISOFlex(a.d?.inicio)||'').localeCompare(String(dataISOFlex(b.d?.inicio)||'')));
}
function ciclosConsumidosFerias(c,refPainel){
 const consumidos=new Set();for(let i=0;i<qtdFeriasForaSistema(c);i++)consumidos.add(i);
 const atribuicoes=atribuicoesCiclosFerias(c,refPainel);for(let i=0;i<80;i++){const ciclo=cicloFeriasPorIndice(c?.data_admissao,i);if(!ciclo||ciclo.inicioConcessao>(dataISOFlex(refPainel)||hoje())&&!atribuicoes.some(a=>a.indice===i))break;
 const r=resumoSaldoFerias(c,ciclo);if(r.saldo===0)consumidos.add(i)}
 return consumidos;
}

function programacaoCobreCicloFerias(c,ciclo,refPainel){
  if(!ciclo)return false;
  return ciclosConsumidosFerias(c,refPainel).has(Number(ciclo.indice));
}
// v6.10.42 — vincula cada programação válida ao ciclo que ela consome,
// seguindo exatamente a mesma ordem usada no cálculo dos períodos pendentes.
function atribuicoesCiclosFerias(c,refPainel){
 return programacoesValidasDoColaborador(c,refPainel).map(item=>{const ciclo=cicloRegistroFerias(c,item.d);return ciclo?{indice:ciclo.indice,ciclo,item}:null}).filter(Boolean);
}

function programacaoDoCicloFerias(c,ciclo,refPainel,idIgnorar=''){
  if(!ciclo)return null;
  const achou=atribuicoesCiclosFerias(c,refPainel).find(a=>Number(a.indice)===Number(ciclo.indice)&&String(a.item?.r?.id||a.item?.d?.id||'')!==String(idIgnorar||''));
  return achou?.item||null;
}
function proximaProgramacaoFuturaFerias(c,refPainel){
  const ref=dataISOFlex(refPainel)||hoje();
  return programacoesValidasDoColaborador(c,ref).find(x=>{
    const ini=dataISOFlex(x.d?.inicio),st=statusFeriasControle(x.r||x.d,ref);
    return !!ini&&ini>=ref&&!['REALIZADO','CANCELADO','NÃO APROVADO','REPROGRAMAR'].includes(st);
  })||null;
}
function indiceMinimoManualFerias(c){
  const id=String(c?.id||'');if(!id)return null;
  const valor=ajustesCiclosFerias?.[id]?.indice;
  const n=Number(valor);return Number.isInteger(n)&&n>=0?n:null;
}
function temPrimeiroCicloRealizadoNoApp(c,refPainel){
  const adm=dataISOFlex(c?.data_admissao);if(!adm)return false;
  const ciclo0=cicloFeriasPorIndice(adm,0);if(!ciclo0)return false;
  const matricula=String(c?.matricula||'').trim(),id=String(c?.id||''),ref=dataISOFlex(refPainel)||(dataReferenciaPainel());
  return programacaoFerias.some(r=>{
    const d=dadosEfetivoFerias(r)||r;
    const mesmo=(id&&String(d?.colaborador_id||'')===id)||(matricula&&String(d?.matricula||'').trim()===matricula);
    if(!mesmo)return false;
    const ini=dataISOFlex(d?.inicio);if(!ini||ini<ciclo0.inicioConcessao)return false;
    return statusFeriasControle(r,ref)==='REALIZADO';
  });
}
function qtdFeriasForaSistema(c){
  const id=String(c?.id||'');if(!id)return 0;
  const a=ajustesCiclosFerias?.[id];
  // Ajuste manual sempre tem prioridade, inclusive quando o valor informado é zero.
  if(a&&Object.prototype.hasOwnProperty.call(a,'ferias_fora_sistema')){
    const manual=Number(a.ferias_fora_sistema);return Number.isInteger(manual)&&manual>=0?manual:0;
  }
  if(a&&Object.prototype.hasOwnProperty.call(a,'indice')){
    const legado=Number(a.indice);return Number.isInteger(legado)&&legado>=0?legado:0;
  }
  // v6.10.43: regularização inicial do efetivo admitido em 2024.
  // Considera 1 férias anterior fora do sistema somente quando o XCMG CONNECT
  // ainda não possui uma férias REALIZADA capaz de representar o primeiro ciclo.
  const adm=dataISOFlex(c?.data_admissao);
  if(adm&&adm.startsWith('2024-')&&!temPrimeiroCicloRealizadoNoApp(c))return 1;
  return 0;
}
function cicloPendenteFeriasAutomatico(c,refPainel){
  const adm=dataISOFlex(c?.data_admissao);if(!adm)return null;
  const ref=dataISOFlex(refPainel)||hoje(),consumidos=ciclosConsumidosFerias(c,ref);
  for(let i=0;i<80;i++){
    const ciclo=cicloFeriasPorIndice(adm,i);if(!ciclo)return null;
    if(!consumidos.has(i))return ciclo;
  }
  return null;
}
function cicloPendenteFerias(c,refPainel){
  const adm=dataISOFlex(c?.data_admissao);if(!adm)return null;
  const ref=dataISOFlex(refPainel)||hoje(),consumidos=ciclosConsumidosFerias(c,ref);
  // v6.10.35: ciclos externos + férias válidas do aplicativo formam uma única sequência automática.
  for(let i=0;i<80;i++){
    const ciclo=cicloFeriasPorIndice(adm,i);if(!ciclo)return null;
    if(!consumidos.has(i))return ciclo;
  }
  return null;
}
async function carregarAjustesCiclosFerias(){
  const cache=lerLocal(FERIAS_CICLOS_KEY,{});ajustesCiclosFerias=cache&&typeof cache==='object'?cache:{};
  if(!db||!estaOnline())return ajustesCiclosFerias;
  try{
    const {data,error}=await db.from('xcmg_efetivo_historico').select('colaborador_id,valor_novo,motivo,created_at').eq('campo','ferias_ciclo_minimo').order('created_at',{ascending:true});
    if(error)throw error;
    const mapa={...ajustesCiclosFerias};
    for(const h of data||[]){
      const id=String(h.colaborador_id||'');if(!id)continue;
      if(String(h.valor_novo||'').toUpperCase()==='AUTO')delete mapa[id];
      else{const indice=Number(h.valor_novo);if(Number.isInteger(indice)&&indice>=0)mapa[id]={indice,ferias_fora_sistema:indice,motivo:h.motivo||'',atualizado_em:h.created_at||''}}
    }
    ajustesCiclosFerias=mapa;gravarLocal(FERIAS_CICLOS_KEY,mapa);
  }catch(e){console.warn('Ajustes manuais dos períodos aquisitivos carregados apenas do cache local.',e)}
  return ajustesCiclosFerias;
}
async function ajustarPeriodoAquisitivo(id){
  const c=colaboradores.find(x=>String(x.id)===String(id));if(!c)return;
  if(!exigirPermissao('ferias_cadastrar','Usuário sem permissão para ajustar o período aquisitivo.'))return;
  const atual=qtdFeriasForaSistema(c),adm=dataISOFlex(c.data_admissao);if(!adm){alert('Não foi possível calcular o período aquisitivo. Verifique a data de admissão.');return}
  const resposta=prompt(`Ajustar controle de férias de ${c.nome_completo}.\n\nInforme QUANTAS FÉRIAS ANTERIORES esta pessoa já realizou FORA DO SISTEMA (ex.: em outra turma).\n\nQuantidade atual: ${atual}\n\nUse 0 quando não houver férias anteriores fora do sistema.`);
  if(resposta===null)return;
  const qtd=Number(String(resposta).trim());if(!Number.isInteger(qtd)||qtd<0||qtd>50){alert('Informe uma quantidade válida entre 0 e 50.');return}
  if(qtd===atual){alert('A quantidade informada já está aplicada.');return}
  const motivo=qtd>0?(prompt('Informe o motivo do ajuste (ex.: férias anteriores realizadas em outra turma):')?.trim()||''):'';
  if(qtd>0&&!motivo){alert('Informe o motivo para registrar o ajuste.');return}
  const anterior=String(atual),novo=String(qtd),idc=String(c.id);
  // Em admitidos em 2024, zero precisa ficar registrado para permitir uma exceção manual
  // à regularização automática de 1 férias anterior fora do sistema.
  const adm2024=String(adm).startsWith('2024-');
  if(qtd===0&&!adm2024)delete ajustesCiclosFerias[idc];
  else ajustesCiclosFerias[idc]={indice:qtd,ferias_fora_sistema:qtd,motivo,atualizado_em:new Date().toISOString()};
  gravarLocal(FERIAS_CICLOS_KEY,ajustesCiclosFerias);
  const proximo=cicloPendenteFerias(c,dataReferenciaPainel());
  const descricao=qtd===0?'Férias anteriores fora do sistema zeradas. O controle voltou a considerar somente o histórico do XCMG CONNECT.':`${qtd} férias anterior(es) fora do sistema registrada(s). Próximo período calculado automaticamente: ${proximo?dataBR(proximo.inicio)+' a '+dataBR(proximo.fim):'—'}.`;
  if(db&&estaOnline()){
    const {error}=await db.from('xcmg_efetivo_historico').insert({colaborador_id:c.id,tipo:'Ajuste período aquisitivo',campo:'ferias_ciclo_minimo',valor_anterior:anterior,valor_novo:novo,motivo,descricao});
    if(error)console.warn('O ajuste foi salvo neste aparelho, mas não foi possível registrar no histórico da nuvem.',error);
  }
  renderizarPendenciasFerias();renderizarProgramacaoFerias();
  alert(descricao);
}
function acompanhamentoCicloFerias(c,refPainel){
  const ref=dataISOFlex(refPainel)||hoje();
  // Enquanto uma programação vinculada ao ciclo ainda não terminou, o painel acompanha esse ciclo.
  const ativa=atribuicoesCiclosFerias(c,ref).find(a=>{
    const st=statusFeriasControle(a.item?.r||a.item?.d,ref);
    return !['REALIZADO','CANCELADO','NÃO APROVADO','REPROGRAMAR'].includes(st);
  });
  const pendente=cicloPendenteFerias(c,ref);
  // Planejar anos distantes nunca deve encobrir um ciclo anterior ainda sem saldo reservado.
  if(pendente&&ativa&&pendente.indice<ativa.ciclo.indice)return{ciclo:pendente,programacao:null,status:''};
  if(ativa)return{ciclo:ativa.ciclo,programacao:ativa.item?.r||ativa.item?.d,status:statusFeriasControle(ativa.item?.r||ativa.item?.d,ref)};
  return{ciclo:pendente,programacao:null,status:''};
}
// v6.13.17 — Períodos: uma linha por colaborador ativo, inclusive com saldo já reservado.
function linhaPeriodoFerias(c,refPainel){
  const acompanhamento=acompanhamentoCicloFerias(c,refPainel),ciclo=acompanhamento.ciclo;
  if(!ciclo)return {...c,ciclo:null,programacao:null,saldoLegal:null,tipo:'REVISAR',prioridade:1,ordem:0,alerta:'REVISAR CADASTRO • PERÍODO NÃO CALCULADO'};
  const diasLimite=diferencaDiasISO(refPainel,ciclo.limite),diasAbertura=diferencaDiasISO(refPainel,ciclo.inicioConcessao);
  const programacao=acompanhamento.programacao,st=acompanhamento.status;
  let alerta='PENDENTE DE PROGRAMAÇÃO',tipo='PENDENTE',prioridade=2,ordem=diasLimite??99999;
  if(programacao){
    const ini=dataBR(programacao.inicio),fim=dataBR(programacao.fim);
    if(st==='EM FÉRIAS'){tipo='EMFERIAS';prioridade=4;ordem=0}
    else if(['PROGRAMADO','APROVADO'].includes(st)){tipo='PROGRAMADO';prioridade=5;ordem=diferencaDiasISO(refPainel,programacao.inicio)??99999}
    else if(['ALERTA PARA ENVIAR AO RH','AGUARDANDO APROVAÇÃO RH','APROVAÇÃO RH PENDENTE'].includes(st)){tipo='RH';prioridade=3;ordem=diferencaDiasISO(refPainel,programacao.inicio)??99999}
    else{tipo='PREPROGRAMADO';prioridade=4;ordem=diferencaDiasISO(refPainel,programacao.inicio)??99999}
    const rotulo=tipo==='PROGRAMADO'?'PROGRAMADO':tipo==='EMFERIAS'?'EM FÉRIAS':tipo==='RH'?st:'PRÉ-PROGRAMADO';
    alerta=rotulo+' • '+ini+(fim?' A '+fim:'');
  }else if(ciclo.inicioConcessao>refPainel){tipo='AGUARDANDO';prioridade=6;ordem=diasAbertura??99999;alerta='AGUARDANDO ABERTURA • '+diasAbertura+' DIA(S)'}
  else if(diasLimite!==null){
    if(diasLimite<0){tipo='VENCIDA';prioridade=1;ordem=diasLimite;alerta='FÉRIAS VENCIDAS • '+Math.abs(diasLimite)+' DIA(S)'}
    else if(diasLimite<=60)alerta='PROGRAMAÇÃO URGENTE • '+diasLimite+' DIA(S) PARA O FIM DO CONCESSIVO';
    else if(diasLimite<=90)alerta='PROGRAMAÇÃO PENDENTE • '+diasLimite+' DIA(S)';
  }
  const saldoLegal=alertaLegalSaldoFerias(c,ciclo,refPainel);
  // Saldo zero significa que os dias estão reservados/contabilizados, não que o período deve sumir.
  if(programacao&&saldoLegal?.saldo>0){tipo='PENDENTE';prioridade=2;ordem=diasLimite??99999;alerta='SALDO A PROGRAMAR • '+alerta}
  if(saldoLegal){
    alerta+=' • DIREITO '+saldoLegal.direito+' DIAS';
    if(saldoLegal.saldo<0){tipo='REVISAR';prioridade=1;alerta+=' • REVISAR EXCESSO DE '+Math.abs(saldoLegal.saldo)+' DIAS'}
    if(saldoLegal.pendente){
      alerta+=' • SALDO '+saldoLegal.saldo+' DIA(S)';
      if(saldoLegal.criticidade==='VENCIDO'||saldoLegal.criticidade==='CRITICO'){tipo='VENCIDA';prioridade=1;ordem=diasLimite??99999}
    }
  }
  return {...c,ciclo,programacao,saldoLegal,alerta,tipo,prioridade,ordem};
}
function renderizarPendenciasFerias(){
  const el=$('listaPendenciasFerias'),total=$('totalPendenciasFerias');if(!el)return;
  const refPainel=dataReferenciaPainel(),termo=normalizarTexto($('pesquisaPendenciasFerias')?.value||''),filtro=$('filtroPendenciasFerias')?.value||'TODOS';
  const base=colaboradores.filter(feriasColaboradorAtivo).map(c=>linhaPeriodoFerias(c,refPainel)).sort((a,b)=>a.prioridade-b.prioridade||a.ordem-b.ordem||String(a.nome_completo||'').localeCompare(String(b.nome_completo||''),'pt-BR'));
  const set=(id,v)=>{const n=$(id);if(n)n.textContent=String(v)};
  set('kpiPendVencidas',base.filter(x=>x.tipo==='VENCIDA').length);set('kpiPendProgramacao',base.filter(x=>x.tipo==='PENDENTE').length);set('kpiPendAguardando',base.filter(x=>x.tipo==='AGUARDANDO').length);
  const lista=base.filter(c=>(filtro==='TODOS'||c.tipo===filtro)&&(!termo||normalizarTexto([c.matricula,c.nome_completo,c.funcao].join(' ')).includes(termo)));
  if(total)total.textContent=lista.length+' de '+base.length+' colaborador(es)';
  if(!lista.length){el.innerHTML='<div class="empty">Nenhum colaborador encontrado para este filtro.</div>';return}
  el.innerHTML='<div class="vacation-control-table vacation-pending-table"><table><thead><tr><th>Matrícula</th><th>Colaborador</th><th>Período aquisitivo</th><th>Fim do concessivo</th><th>Situação</th><th>Ações</th></tr></thead><tbody>'+lista.map(c=>{
    const classe=({VENCIDA:'danger',AGUARDANDO:'waiting',EMFERIAS:'inprogress',PROGRAMADO:'programmed',PREPROGRAMADO:'preprogrammed',RH:'preprogrammed',REVISAR:'danger'})[c.tipo]||'pending';
    const saldo=c.saldoLegal?.saldo, podeCadastrar=temPermissao('ferias_cadastrar'),podeEditar=temPermissao('ferias_editar');
    const prog=(texto)=>'<button class="primary small-button" data-start-vacation="'+escapar(String(c.id))+'" data-cycle-index="'+c.ciclo.indice+'">'+texto+'</button>';
    const acaoPrincipal=c.programacao&&podeEditar?'<button class="secondary small-button" data-edit-vacation="'+escapar(String(c.programacao.id))+'">Ver programação</button>':(!c.programacao&&c.ciclo&&saldo>0&&podeCadastrar?prog('Programar'):'');
    const acaoExtra=c.programacao&&c.ciclo&&saldo>0&&podeCadastrar?prog('Programar saldo'):'';
    const acaoAjuste=c.ciclo&&podeCadastrar?'<button class="secondary small-button" data-adjust-cycle="'+escapar(String(c.id))+'">Ajustar período</button>':'';
    const acoes=acaoPrincipal+acaoExtra+acaoAjuste;
    const periodo=c.ciclo?dataBR(c.ciclo.inicio)+' – '+dataBR(c.ciclo.fim):'—';
    return '<tr><td>'+escapar(c.matricula||'—')+'</td><td><strong>'+escapar(String(c.nome_completo||'').toUpperCase())+'</strong><button type="button" class="vacation-pending-expand" aria-label="Expandir período" aria-expanded="false">⌄</button><small>'+escapar([c.area,c.funcao].filter(Boolean).join(' • ').toUpperCase())+'</small></td><td><strong>'+escapar(periodo)+'</strong></td><td>'+escapar(c.ciclo?dataBR(c.ciclo.limite)||'—':'—')+'</td><td><span class="vacation-pending-status '+classe+'">'+escapar(c.alerta)+'</span></td><td>'+(acoes?'<details class="vacation-actions-menu"><summary>Ações</summary><div class="vacation-actions-popover">'+acoes+'</div></details>':'—')+'</td></tr>';
  }).join('')+'</tbody></table></div>';
}
const funcoesSelecionadasFerias=new Set();
function atualizarFiltroFuncoesFerias(){
 const alvo=$('opcoesFuncaoFerias');if(!alvo)return;
 const funcoes=[...new Set([...(Array.isArray(colaboradores)?colaboradores:[]).filter(c=>vpHistoricoCompleto()||feriasColaboradorAtivo(c)).map(c=>String(c.funcao||'').trim()),...(vpConsultaHistorica()?vpFonteConsulta(dataReferenciaPainel()).map(r=>String(r.funcao_colaborador||r.funcao||'').trim()):[])].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
 const chaves=new Set(funcoes.map(normalizarTexto));for(const f of [...funcoesSelecionadasFerias])if(!chaves.has(f))funcoesSelecionadasFerias.delete(f);
 const atual=funcoes.map(f=>({f,chave:normalizarTexto(f)}));
 const assinatura=atual.map(x=>x.chave).join('|');if(alvo.dataset.assinatura!==assinatura){alvo.dataset.assinatura=assinatura;alvo.replaceChildren();atual.forEach(({f,chave})=>{const label=document.createElement('label');const check=document.createElement('input');check.type='checkbox';check.value=chave;check.checked=funcoesSelecionadasFerias.has(chave);check.addEventListener('change',()=>{if(check.checked)funcoesSelecionadasFerias.add(chave);else funcoesSelecionadasFerias.delete(chave);renderizarProgramacaoFerias()});label.append(check,document.createTextNode(' '+f));alvo.append(label)})}
 else alvo.querySelectorAll('input').forEach(check=>check.checked=funcoesSelecionadasFerias.has(check.value));
 const contador=$('contadorFuncaoFerias');if(contador)contador.textContent=funcoesSelecionadasFerias.size?`${funcoesSelecionadasFerias.size} selecionada(s)`:'Todas';
}
function correspondeFiltroFuncaoFerias(r){if(!funcoesSelecionadasFerias.size)return true;const c=colaboradores.find(c=>String(c.matricula||'')===String(r.matricula||''));return funcoesSelecionadasFerias.has(normalizarTexto(c?.funcao||r.funcao_colaborador||r.funcao||''))}
// v6.12.98 — cada status pertence a uma única vista da consulta operacional.
function vpCategoriaConsulta(st){
 return st==='REALIZADO'?'historico':['CANCELADO','NÃO APROVADO'].includes(st)?'outros':['PROGRAMADO','EM FÉRIAS'].includes(st)?'programacoes':'planejamento';
}
function vpConsultaHistorica(){return ['historico','outros'].includes(vpTab)}
function vpFonteConsulta(ref,tab=vpTab){
 const categoria=['historico','outros','planejamento'].includes(tab)?tab:'programacoes';
 const base=vpHistoricoCompleto()?consolidarProgramacaoFeriasCanonica(programacaoFerias):programacoesFeriasEfetivoAtivo();
 let fonte=base;
 if(categoria==='outros'){
   // Canceladas são registros históricos separados; não misturar com os ciclos ativos.
   const map=new Map();for(const r of [...base,...(Array.isArray(vpCanceladas)?vpCanceladas:[])]){
     if(!vpHistoricoCompleto()&&!programacaoPertenceEfetivoAtivo(r))continue;
     map.set(String(r.id??chaveProgramacaoFeriasCanonica(r)),r);
   }fonte=[...map.values()];
 }
 return fonte.filter(r=>vpCategoriaConsulta(statusFeriasControle(r,ref))===categoria);
}
function vpFiltrarConsulta(fonte,ref,q,filtro,ano='',mes=''){
 return fonte.filter(r=>{
   const st=statusFeriasControle(r,ref),fim=dataISOFlex(r.fim);
   return correspondeFiltroFuncaoFerias(r)&&(!q||normalizarTexto(`${r.nome_completo} ${r.matricula} ${r.funcao_colaborador||r.funcao}`).includes(q))&&(filtro==='Todos'||st===filtro)&&(!ano||fim.slice(0,4)===ano)&&(!mes||fim.slice(5,7)===mes);
 });
}
function vpPeriodoConsulta(){return vpTab==='historico'?[$('vpRealizadasAno')?.value||'',$('vpRealizadasMes')?.value||'']:['','']}
function vpAtualizarAnosRealizadas(ref){
 const el=$('vpRealizadasAno');if(!el)return;const antigo=el.value;
 const anos=[...new Set(vpFonteConsulta(ref,'historico').map(r=>dataISOFlex(r.fim).slice(0,4)).filter(a=>/^\d{4}$/.test(a)))].sort((a,b)=>b.localeCompare(a));
 if(antigo&&!anos.includes(antigo))anos.push(antigo);
 const html='<option value="">Todos os anos</option>'+anos.map(a=>`<option value="${a}">${a}</option>`).join('');
 if(el.dataset.anos!==html){el.innerHTML=html;el.dataset.anos=html;el.value=antigo}
}
function renderizarProgramacaoFerias(){
  const el=$('listaProgramacaoFerias'),total=$('totalProgramacaoFerias');if(!el)return;
  if(!programacaoFerias.length&&!feriasNuvemDisponivel)reconstruirProgramacaoFeriasDosRegistros();
  const refPainel=dataReferenciaPainel();
  atualizarFiltroFuncoesFerias();
  const base=programacoesFeriasEfetivoAtivo();
  const situacoes=base.map(r=>statusFeriasControle(r,refPainel));
  // KPIs usam a MESMA base exibida no total. Nenhum cálculo auxiliar pode impedir estes números.
  const setKpi=(id,valor)=>{const n=$(id);if(n)n.textContent=String(valor)};
  // O indicador geral não acumula previsões/planejamentos de outros anos.
  const refOperacional=hoje(),anoOperacional=VP.proximoAno(refOperacional);
  const rotuloPre=$('rotuloKpiFeriasAProgramar');if(rotuloPre)rotuloPre.textContent='Pré-programados '+anoOperacional;
  setKpi('kpiFeriasAProgramar',VP.contarPreProgramadosProximoAno(base,base.map(r=>statusFeriasControle(r,refOperacional)),refOperacional));
  setKpi('kpiFeriasAguardandoRH',situacoes.filter(x=>['ALERTA PARA ENVIAR AO RH','AGUARDANDO APROVAÇÃO RH','APROVAÇÃO RH PENDENTE'].includes(x)).length);
  setKpi('kpiFeriasAprovadas',situacoes.filter(x=>['APROVADO','PROGRAMADO'].includes(x)).length);
  setKpi('kpiFeriasEmFerias',situacoes.filter(x=>x==='EM FÉRIAS').length);
  setKpi('kpiFeriasRealizadas',situacoes.filter(x=>x==='REALIZADO').length);
  if($('resumoFeriasModulo'))$('resumoFeriasModulo').textContent=`${situacoes.filter(st=>vpCategoriaConsulta(st)==='programacoes').length} programações`;
  // Programação urgente: conta somente ciclos pendentes, já abertos, sem programação e a 60 dias ou menos do fim do concessivo.
  let programacaoUrgente=0;
  try{for(const c of (Array.isArray(colaboradores)?colaboradores:[]).filter(feriasColaboradorAtivo)){const acompanhamento=acompanhamentoCicloFerias(c,refPainel);if(acompanhamento.programacao)continue;const ciclo=acompanhamento.ciclo;if(!ciclo||ciclo.inicioConcessao>refPainel)continue;const dias=diferencaDiasISO(refPainel,ciclo.limite);if(dias!==null&&dias>=0&&dias<=60)programacaoUrgente++}}catch(e){console.warn('Indicador de programação urgente ignorado:',e)}
  setKpi('kpiFeriasProgramacaoUrgente',programacaoUrgente);
  const q=normalizarTexto($('pesquisaProgramacaoFerias')?.value||''),filtro=vpConsultaHistorica()?'Todos':$('filtroStatusFerias')?.value||'Todos';
  const prioridade={'EM FÉRIAS':0,'PROGRAMADO':1,'APROVADO':2,'APROVAÇÃO RH PENDENTE':3,'AGUARDANDO APROVAÇÃO RH':4,'ALERTA PARA ENVIAR AO RH':5,'PRÉ-PROGRAMADO':6,'A PROGRAMAR':6,'REPROGRAMAR':7,'NÃO APROVADO':8,'CANCELADO':9,'REALIZADO':99};
  if(vpTab==='historico')vpAtualizarAnosRealizadas(refPainel);
  const [ano,mes]=vpPeriodoConsulta(),lista=vpFiltrarConsulta(vpFonteConsulta(refPainel,vpTab==='planejamento'?'programacoes':vpTab),refPainel,q,filtro,ano,mes).sort((a,b)=>{const sa=statusFeriasControle(a,refPainel),sb=statusFeriasControle(b,refPainel),pa=prioridade[sa]??50,pb=prioridade[sb]??50;if(pa!==pb)return pa-pb;if(sa==='REALIZADO'&&sb==='REALIZADO')return String(b.fim||b.inicio||'').localeCompare(String(a.fim||a.inicio||''));return String(a.inicio||'').localeCompare(String(b.inicio||''))||String(a.nome_completo||'').localeCompare(String(b.nome_completo||''),'pt-BR')});
  if(total)total.textContent=`${lista.length} ${vpTab==='historico'?'realizada(s)':vpTab==='outros'?'registro(s)':'programação(ões)'}`;
  vpRender();
  if(!lista.length){el.innerHTML=`<div class="empty">${vpTab==='historico'?'Nenhuma programação de férias realizada neste filtro.':vpTab==='outros'?'Nenhum registro encontrado.':'Nenhuma programação encontrada para este filtro.'}</div>`;try{renderizarPendenciasFerias()}catch(e){console.warn(e)}return}
  el.innerHTML=`<div class="vacation-control-table vacation-management-table"><table><thead><tr><th>Área</th><th>Matrícula</th><th>Colaborador</th><th>Função</th><th>Status</th><th>Início</th><th>Fim</th><th>Alertas</th><th>Ações</th></tr></thead><tbody>${lista.map(r=>{const st=statusFeriasControle(r,refPainel),ante=diasAntecedenciaFerias(r.inicio,refPainel),futuro=r.inicio>hoje(),aprovado=aprovacaoRHConfirmada(r);let conf=[];try{conf=conflitoFerias(r,r.id)}catch{}const chips=[!aprovado&&r.inicio<=hoje()&&!['REALIZADO','EM FÉRIAS','CANCELADO','NÃO APROVADO','REPROGRAMAR'].includes(st)?'<span class="vacation-alert-chip conflict">Aguardando confirmação RH</span>':'',conf.length?'<span class="vacation-alert-chip conflict" title="'+escapar(conf.map(x=>(x.nome||x.nome_completo||'Colaborador')+' — '+x.funcao+' ('+dataBR(x.inicio)+' a '+dataBR(x.fim)+')').join(' • '))+'">⚠ Mesma função</span>':'',st==='ALERTA PARA ENVIAR AO RH'?'<span class="vacation-alert-chip rh">Enviar RH</span>':st==='AGUARDANDO APROVAÇÃO RH'?'<span class="vacation-alert-chip rh">Aprovação RH</span>':st==='APROVAÇÃO RH PENDENTE'?'<span class="vacation-alert-chip conflict">RH pendente</span>':st==='APROVADO'?'<span class="vacation-alert-chip ok">RH aprovado</span>':st==='PROGRAMADO'?'<span class="vacation-alert-chip ok">Programado</span>':'',ante!==null&&ante>=0&&st!=='REALIZADO'?`<span class="vacation-alert-chip days">${ante} dia${ante===1?'':'s'}</span>`:''].filter(Boolean).join('')||'<span class="vacation-muted">—</span>';const temDataInicio=!!String(r.inicio||'').trim();const encerrado=['REALIZADO','CANCELADO','EM FÉRIAS'].includes(st);const tipoConfirmacao=tipoConfirmacaoFerias(r);const podeAprovar=['futura','em_andamento'].includes(tipoConfirmacao);const podeRejeitar=temDataInicio&&futuro&&!aprovado&&!encerrado&&!['PROGRAMADO','APROVADO'].includes(st);const acoes=encerrado?`<button class="secondary small-button" data-edit-vacation="${r.id}">Ajustar faltas / abono</button>`:`<button class="secondary small-button" data-edit-vacation="${r.id}">Editar</button>${podeAprovar?`<button class="success small-button vacation-approve-compact" data-approve-vacation="${r.id}" title="Confirmar manualmente após aprovação do RH e, se já iniciadas, comprovação do gozo">✓ Confirmar férias</button>`:''}${podeRejeitar?`<button class="danger small-button" data-reject-vacation="${r.id}" title="Não aprovado pelo RH">Não</button>`:''}<button class="danger small-button" data-cancel-vacation="${r.id}">Cancelar</button>`;const excluir=usuarioAtual?.administrador&&!encerrado?`<button class="danger small-button" type="button" data-delete-vacation="${r.id}">🗑 Excluir</button>`:'';const rever=tipoConfirmacao==='encerrada'&&temPermissao('ferias_aprovar')?`<button type="button" class="secondary small-button" data-vp-realizado="${r.id}">Confirmar férias realizadas</button>`:'';const menuAcoes=st!=='CANCELADO'&&programacaoPertenceEfetivoAtivo(r)?(acoes==='—'?excluir:acoes+rever+excluir):'';const dias=r.dias||diasInclusivosISO(r.inicio,r.fim)||'—';return`<tr class="vacation-main-row"><td>${escapar(r.area||r.local||'—')}</td><td>${escapar(r.matricula||'—')}</td><td><strong>${escapar(r.nome_completo||r.nome||'—')}</strong><button class="vacation-mobile-expand" type="button" aria-expanded="false" aria-label="Expandir cartão de férias">⌄</button><button class="vacation-details-toggle" type="button" data-vacation-details="${r.id}">Detalhes</button></td><td>${escapar(r.funcao_colaborador||r.funcao||'—')}</td><td><span class="vacation-program-status ${normalizarTexto(st).replace(/\s+/g,'-')}">${st}</span></td><td>${dataBR(r.inicio)||'—'}</td><td>${dataBR(r.fim)||'—'}</td><td><div class="vacation-alert-chips">${chips}</div></td><td>${menuAcoes?`<details class="vacation-actions-menu"><summary>Ações</summary><div class="vacation-actions-popover">${menuAcoes}</div></details>`:'<span class="vacation-muted">—</span>'}</td></tr><tr class="vacation-detail-row hidden" data-vacation-detail-row="${r.id}"><td colspan="9"><div class="vacation-detail-grid"><span><b>Admissão</b>${dataBR(r.data_admissao)||'—'}</span><span><b>Retorno</b>${dataBR(r.retorno)||'—'}</span><span><b>Dias</b>${dias}</span><span><b>Abono</b>${temAbonoFerias(r)?direitoPorFaltasFerias(faltasCicloFerias(colaboradorDaProgramacaoFerias(r),cicloRegistroFerias(colaboradorDaProgramacaoFerias(r),r)))/3+' dias':'NÃO'}</span><span><b>Faltas injustificadas</b>${faltasCicloFerias(colaboradorDaProgramacaoFerias(r),cicloRegistroFerias(colaboradorDaProgramacaoFerias(r),r))}</span><span><b>Direito efetivo</b>${direitoPorFaltasFerias(faltasCicloFerias(colaboradorDaProgramacaoFerias(r),cicloRegistroFerias(colaboradorDaProgramacaoFerias(r),r)))} dias</span><span><b>1ª parcela 13º</b>${escapar(r.decimo_terceiro||'NÃO')}</span><span><b>Situação</b>${escapar(st)}</span>${['CANCELADO','NÃO APROVADO'].includes(st)?`<span><b>Motivo / observação</b>${escapar((st==='CANCELADO'?r.observacao:r.justificativa_conflito)||r.observacao||'—')}</span>`:''}</div></td></tr>`}).join('')}</tbody></table></div>`;
  try{renderizarPendenciasFerias()}catch(e){console.warn('Pendências de férias não renderizadas:',e)}
}


// Exportação corporativa única para Registros, Homem x Frota e as duas abas de Férias.
async function exportarPlanilhaCorporativa(livro,nomeArquivo){
  if(!window.ExcelJS){alert('A biblioteca ExcelJS não carregou. Verifique a conexão e tente novamente.');return;}
  try{
    const novo=new ExcelJS.Workbook();novo.creator='XCMG CONNECT';
    livro.SheetNames.forEach(nome=>{
      const origem=livro.Sheets[nome];
      const linhas=XLSX.utils.sheet_to_json(origem,{header:1,defval:'',raw:false});
      const cabecalho=nome==='PENDÊNCIAS E PRÓXIMOS'?4:0;
      const qtd=Math.max(1,...linhas.map(l=>l.length));
      const aba=novo.addWorksheet(nome,{views:[{state:'frozen',ySplit:cabecalho+1}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.2,right:0.2,top:0.4,bottom:0.4,header:0.15,footer:0.15}}});
      const larguras=origem['!cols']||[];
      aba.columns=Array.from({length:qtd},(_,i)=>({width:Math.min(48,Math.max(13,larguras[i]?.wch||Math.max(15,...linhas.slice(0,50).map(r=>String(r[i]??'').length+2))))}));
      linhas.forEach((valores,i)=>{
        const row=aba.addRow(valores.map(v=>v==null?'':String(v)));row.height=i===cabecalho?30:24;
        row.eachCell({includeEmpty:true},(c,j)=>{
          c.numFmt='@';c.font={name:'Aptos',size:10,color:{argb:'FF172B40'},bold:i===cabecalho};
          c.alignment={vertical:'middle',wrapText:true};
          c.fill={type:'pattern',pattern:'solid',fgColor:{argb:i===cabecalho?'FF28C65B':i%2===0?'FFEAF2F8':'FFFFFFFF'}};
          if(i===cabecalho){c.font={name:'Aptos',size:10,bold:true,color:{argb:'FF071E13'}};c.alignment={vertical:'middle',horizontal:'center',wrapText:true};}
          else if(/^(ativo|disponível|programado|realizado)$/i.test(String(c.value))){c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFD9FBE5'}};c.font={name:'Aptos',size:10,bold:true,color:{argb:'FF166534'}};}
          else if(/^(inativo|ausente|vencida|férias vencidas)$/i.test(String(c.value))){c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFEE2E2'}};c.font={name:'Aptos',size:10,bold:true,color:{argb:'FF991B1B'}};}
        });
      });
      if(linhas.length>cabecalho+1)aba.autoFilter={from:{row:cabecalho+1,column:1},to:{row:linhas.length,column:qtd}};
      aba.printTitlesRow=`${cabecalho+1}:${cabecalho+1}`;
      aba.pageSetup.printArea=`A1:${aba.getColumn(qtd).letter}${Math.max(1,linhas.length)}`;
      aba.headerFooter.oddFooter='&LXCMG CONNECT&CPágina &P de &N';
    });
    const buffer=await novo.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const link=document.createElement('a');link.href=url;link.download=nomeArquivo;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(error){console.error('Erro na exportação corporativa:',error);alert('Não foi possível gerar o Excel. '+(error.message||''));}
}
// v6.12.95 — planejamento anual, prévia sem mutações, gravação explícita.
async function vpRegistrarGozoHistorico(id){
 if(!exigirPermissao('ferias_aprovar'))return;
 const r=programacaoFerias.find(x=>String(x.id)===String(id));if(!r||!programacaoPertenceEfetivoAtivo(r)||tipoConfirmacaoFerias(r)!=='encerrada'){alert('Registro não elegível para correção histórica.');return}
 if(!db||!estaOnline()||!vpConfigOnline){alert('Atualize a migração e conecte-se.');return}
 if(!confirm('Confirme somente se o RH e os registros de frequência comprovarem que '+r.nome_completo+' efetivamente usufruiu as férias de '+dataBR(r.inicio)+' a '+dataBR(r.fim)+'. As datas serão mantidas.'))return;
 const motivo=prompt('Informe a justificativa/documento de conferência do gozo efetivo:');if(!motivo?.trim())return;
 const {error}=await db.rpc('xcmg_ferias_realizado_v95',{p_id:r.id,p_usuario:usuarioAtual?.nome||usuarioAtual?.login||'Usuário',p_motivo:motivo.trim()});
 if(error){alert('Não foi possível registrar a realização: '+error.message);return}
 await carregarProgramacaoFeriasNuvem();atualizarDashboard();alert('Realização registrada manualmente no histórico.');
}
function vpPessoa(c){return String(c?.id||c?.colaborador_id||c?.matricula||c?.nome_completo||c?.nome||'')}
function vpExistentes(){return programacoesFeriasEfetivoAtivo().filter(r=>!['CANCELADO','NÃO APROVADO','REPROGRAMAR'].includes(statusFeriasControle(r,hoje()))).map(r=>{const c=colaboradorDaProgramacaoFerias(r);return {...r,pessoa:vpPessoa(c||{colaborador_id:r.colaborador_id,matricula:r.matricula,nome_completo:r.nome_completo}),grupo:VP.grupo(c?.funcao||r.funcao_colaborador||r.funcao),nome:r.nome_completo||r.nome,funcao:c?.funcao||r.funcao_colaborador||r.funcao,funcao_colaborador:c?.funcao||r.funcao_colaborador||r.funcao,turma:c?.turma||'',status:statusFeriasControle(r,hoje())}})}
function vpTurma(t){return String(t||'').trim().toUpperCase().replace(/^TURMA\s+/,'')}
function vpPos(d,t){return escalaPosicaoTrabalhoDaTurma(d,vpTurma(t))}
function vpFeriadoProximo(d){return d?(asoHoliday(VP.add(d,1))||asoHoliday(VP.add(d,2))):''}
function vpPosAutomatico(d,t){return asoHoliday(d)||vpFeriadoProximo(d)?0:vpPos(d,t)}
function vpAno(){const a=Number($('vpAno')?.value);return Number.isInteger(a)&&a>=2000&&a<=2100?a:null}
function vpData(d){return dataBR(d)||'—'}
function vpRegrasForm(){
 $('vpDiaInicio').value=vpConfig.inicio;$('vpDiaFim').value=vpConfig.fim;$('vpPrimeiro').checked=vpConfig.primeiro;$('vpGuindasteExcecao').value=vpConfig.excecaoGuindaste;
 $('vpLimites').innerHTML=Object.entries(VP.grupos).map(([k,g])=>`<label>${escapar(g)}<input type="number" min="0" max="100" step="1" data-vp-limite="${k}" value="${vpConfig.limites[k]}"></label>`).join('');
 $('vpConfigStatus').textContent=vpConfigOnline?'Regras sincronizadas com o Supabase.':'Regras locais para consulta. A migração v6.12.95 é necessária para salvar.';
}
function vpCarregarRegras(cfg){vpConfigOnline=!!cfg&&Object.prototype.hasOwnProperty.call(cfg,'ferias_planejamento_regras');if(vpConfigOnline){const nova=VP.regras(cfg.ferias_planejamento_regras||{});if(JSON.stringify(vpConfig)!==JSON.stringify(nova)&&!vpPreviaEditada){vpAnoPrevia=null;vpSugestoes=[];vpSemVaga=[]}vpConfig=nova;gravarLocal(VP_CFG_KEY,vpConfig);if(vpTab!=='planejamento'||vpModoJanela!=='configuracoes')vpRegrasForm()}}
async function vpSalvarRegras(){
 if(!exigirPermissao('ferias_cadastrar'))return;
 if(!db||!estaOnline()||!vpConfigOnline){alert('Execute a migração v6.12.95 no Supabase.');return}
 const inicio=Number($('vpDiaInicio').value),fim=Number($('vpDiaFim').value),excecao=Number($('vpGuindasteExcecao').value),limites={};
 for(const e of document.querySelectorAll('[data-vp-limite]')){if(!e.value||!Number.isInteger(Number(e.value))||Number(e.value)<0||Number(e.value)>100){alert('Informe limites de 0 a 100.');return}limites[e.dataset.vpLimite]=Number(e.value)}
 if(!Number.isInteger(inicio)||!Number.isInteger(fim)||inicio<1||fim>31||fim<inicio||!Number.isInteger(excecao)||excecao<limites.guindaste||excecao>100){alert('Confira a janela de início e a exceção de guindaste.');return}
 const nova=VP.regras({inicio,fim,primeiro:$('vpPrimeiro').checked,excecaoGuindaste:excecao,limites});
 if(vpPreviaEditada&&vpSugestoes.length&&!confirm('As novas regras substituirão as alterações não salvas nas sugestões. Continuar?'))return;
 const {data,error}=await db.from('xcmg_config').update({ferias_planejamento_regras:nova}).eq('id',1).select('id').single();
 if(error||!data){alert('Não foi possível salvar as regras: '+(error?.message||'Configuração não encontrada'));return}
 vpConfig=nova;gravarLocal(VP_CFG_KEY,vpConfig);vpAnoPrevia=null;vpSugestoes=[];vpSemVaga=[];vpPreviaEditada=false;vpDetalheAberto=null;vpRegrasForm();vpModoPlanejamento('planejamento');alert('Regras salvas. Planejamento atualizado automaticamente.');
}
function vpHistoricoCompleto(){return vpConsultaHistorica()&&!!$('vpHistoricoInativos')?.checked}
// v6.13.1 — planejamento integrado às abas de férias.
function vpModoPlanejamento(modo){
 vpModoJanela=modo;
 $('vpAnoControle')?.classList.toggle('hidden',modo!=='planejamento');
 if($('vpJanelaTitulo'))$('vpJanelaTitulo').textContent=modo==='configuracoes'?'Regras do planejamento':'Planejamento anual';
 $('vpPlanejamento').classList.toggle('hidden',modo!=='planejamento');
 $('vpConfiguracoes').classList.toggle('hidden',modo!=='configuracoes');
 $('vpAbrirRegras').textContent=modo==='configuracoes'?'← Planejamento':'⚙ Regras';
 $('vpAbrirRegras').setAttribute('aria-label',modo==='configuracoes'?'Voltar ao planejamento':'Regras do planejamento');
 $('vpJanelaRodape').classList.toggle('hidden',modo!=='planejamento'||vpAnoPrevia!==vpAno());
 if(modo==='configuracoes')vpRegrasForm();else vpRender();
 $('vpJanelaCorpo').scrollTop=0;
}
function vpSelecionarTab(tab){
 if(vpGravando&&tab!==vpTab)return;
 if(tab==='planejamento'&&vpTab!==tab&&!vpPreviaEditada&&!vpGravando)vpAnoPrevia=null;
 vpTab=tab;
 $('ferias')?.setAttribute?.('data-ferias-view',tab);
 if($('btnExportarFeriasExcel'))$('btnExportarFeriasExcel').textContent=tab==='planejamento'?'Exportar ano':'Exportar Excel';
 funcoesSelecionadasFerias.clear();for(const b of document.querySelectorAll('[data-vp-tab]')){b.classList.toggle('active',b.dataset.vpTab===tab);b.setAttribute('aria-selected',String(b.dataset.vpTab===tab))}
 $('vpJanela').classList.toggle('hidden',tab!=='planejamento');
 $('vpPendencias').classList.toggle('hidden',tab!=='pendencias');$('vpProgramacoes').classList.toggle('hidden',!['programacoes','historico','outros'].includes(tab));
 $('vpHistoricoFiltro').classList.toggle('hidden',!vpConsultaHistorica());if(!vpConsultaHistorica())$('vpHistoricoInativos').checked=false;
 $('vpRealizadasFiltros').classList.toggle('hidden',tab!=='historico');$('vpRealizadasAno').value='';$('vpRealizadasMes').value='';
 $('vpTabelaTitulo').textContent=tab==='historico'?'Férias realizadas':tab==='outros'?'Canceladas e não aprovadas':'Programações de férias';
 $('vpOutros').textContent=tab==='outros'?'Voltar às realizadas':'Canceladas / não aprovadas';
 $('filtroStatusFerias').value='Todos';$('filtroStatusFerias').disabled=vpConsultaHistorica();document.querySelector('#vpProgramacoes .vacation-status-dropdown')?.classList.toggle('hidden',vpConsultaHistorica());$('pesquisaProgramacaoFerias').value='';$('filtroStatusFerias').dispatchEvent(new Event('change'));

 renderizarProgramacaoFerias();if(tab==='planejamento')vpModoPlanejamento('planejamento');
}
// Planejamento independente da ordem em que os anos são consultados.
// Usar o ano de início e o ciclo correspondente de uma programação existente como referência,
// inclusive quando o ano selecionado fica vários anos depois (ou antes).
function vpCandidatos(ano){
 const resultado=[],ignorar=[],ref=hoje(),anoStr=String(ano),anoNum=Number(ano),inicioAno=anoStr+'-01-01',fimAno=anoStr+'-12-31',base=vpExistentes();
 const inicioBusca=[inicioAno,VP.add(ref,1)].sort().at(-1);
 for(const c of colaboradores.filter(feriasColaboradorAtivo)){
  const turma=vpTurma(c.turma),pessoa=vpPessoa(c),ident={pessoa,colaborador_id:c.id,matricula:c.matricula,nome:c.nome_completo,funcao:c.funcao,area:c.area,turma:['A','B','C','D'].includes(turma)?turma:'',grupo:VP.grupo(c.funcao)};
  if(VP.programadaNoAno(base,ident,anoStr))continue;
  if(!dataISOFlex(c.data_admissao)){ignorar.push({...ident,tipoRevisao:'revisao',motivo:'Sem data de admissão válida.'});continue}
  const minimoIndice=qtdFeriasForaSistema(c);
  const historico=base.filter(r=>VP.pessoa(r)===pessoa).map(r=>{
   const ciclo=cicloRegistroFerias(c,r),anoRegistro=Number(String(r.inicio||'').slice(0,4));
   return ciclo&&Number.isInteger(anoRegistro)&&anoRegistro!==anoNum?{ciclo,anoRegistro}:null;
  }).filter(Boolean).sort((a,b)=>Math.abs(a.anoRegistro-anoNum)-Math.abs(b.anoRegistro-anoNum)||a.anoRegistro-b.anoRegistro||b.ciclo.indice-a.ciclo.indice);
  const ancora=historico[0],alvo=ancora?ancora.ciclo.indice+(anoNum-ancora.anoRegistro):null;
  const janelas=[];
  for(let i=minimoIndice;i<80;i++){
   const ciclo=cicloFeriasPorIndice(c.data_admissao,i);if(!ciclo||ciclo.inicioConcessao>fimAno)break;
   // Ciclo de um ano anterior continua pendente em Períodos, mas não trava o planejamento dos anos futuros.
   if(ciclo.limite<inicioBusca)continue;
   const r=resumoSaldoFerias(c,ciclo),periodo={...ident,chave:pessoa+'|'+ciclo.inicio,periodo:ciclo.inicio,ciclo,limite:ciclo.limite,saldo:r.saldo,direito:r.direito,faltas:r.faltas,tamanhos:r.tamanhos,abonoExistente:r.abono,abonos:r.abonos,fracionado:r.parcelas>0};
   const minimo=[ciclo.inicioConcessao,inicioBusca].sort().at(-1);
   const erro=r.saldo<0?'Saldo negativo: revisar histórico.':r.abonos>1?'Abono duplicado.':r.saldo>0?validarParcelasFerias([...r.tamanhos,r.saldo],r.direito,r.abono):'';
   const cabe=r.saldo>0&&minimo<=fimAno&&VP.add(minimo,r.saldo-1)<=ciclo.limite;
   janelas.push({periodo,indice:ciclo.indice,r,minimo,erro,cabe});
  }
  // Se o ciclo projetado está aberto dentro do ano, não trocar por outro já ocupado ou sem direito.
  // Quando não há histórico, utilizar a primeira janela efetivamente disponível.
  janelas.sort((a,b)=>alvo===null?a.indice-b.indice:Math.abs(a.indice-alvo)-Math.abs(b.indice-alvo)||a.indice-b.indice);
  const exato=alvo===null?null:janelas.find(x=>x.indice===alvo);
  const escolhido=exato&&(exato.r.parcelas>0||exato.erro||exato.r.saldo===0||exato.cabe)?exato:janelas.find(x=>!x.erro&&x.r.parcelas===0&&x.cabe);
  if(escolhido){
   const {periodo,r,indice,minimo,erro,cabe}=escolhido;
   if(erro){ignorar.push({...periodo,tipoRevisao:'revisao',motivo:erro});continue}
   if(r.parcelas>0){
    ignorar.push({...periodo,tipoRevisao:'revisao',motivo:r.saldo>0?'Período correspondente já possui férias reservadas em outro ano. Saldo de '+r.saldo+' dia(s): acompanhe em Períodos.':'Período correspondente já está integralmente reservado em outro ano.'});continue;
   }
   if(r.saldo===0){ignorar.push({...periodo,tipoRevisao:'revisao',motivo:'Sem saldo de férias disponível no período correspondente.'});continue}
   if(cabe){resultado.push({...periodo,indice,minimo,dias:r.saldo,abono:'NÃO',concordancia:false,selecionado:true,observacao:''});continue}
  }
  // Caso realmente não exista janela válida, mostrar o motivo em vez de deixar a pessoa desaparecer.
  const revisao=janelas[0]?.periodo||ident;
  ignorar.push({...revisao,tipoRevisao:'revisao',motivo:janelas[0]?.erro||'Sem período com saldo e data de início disponíveis para '+anoStr+'. Consulte a aba Períodos.'});
 }
 return{resultado,ignorar};
}
// Próximo ano: gravação automática; demais anos: somente previsão até salvamento explícito.
function vpGerar(ano){
 if(!ano||vpGravando||vpAnoPrevia===ano||!temPermissao('ferias_cadastrar'))return;
 if(!feriasNuvemDisponivel||!direitosFeriasOnline||!vpConfigOnline||!estaOnline())return;

 const {resultado,ignorar}=vpCandidatos(ano),reprogramar=vpSalvasPlanejamento(ano).filter(r=>r.status==='REPROGRAMAR'),g=VP.gerar({ano:String(ano),candidatos:resultado.filter(c=>!reprogramar.some(r=>r.pessoa===c.pessoa)),existentes:vpExistentes(),config:vpConfig,work:vpPosAutomatico,hoje:hoje()});
 vpDetalheAberto=null;vpSugestoes=g.sugestoes;vpSemVaga=[...g.semVaga,...ignorar.filter(c=>!reprogramar.some(r=>r.pessoa===c.pessoa))];vpAnoPrevia=ano;vpPreviaEditada=false;
 if(g.sugestoes.length&&VP.automaticoNoAno(ano,hoje())&&typeof vpSalvarPrevia==='function')Promise.resolve().then(()=>{if(VP.automaticoNoAno(ano,hoje())&&vpAnoPrevia===ano&&!vpPreviaEditada&&!vpGravando) return vpSalvarPrevia(true)}).catch(e=>alert(e.message));
}
function vpAvaliar(s,base,selecionadas){
 const abono=s.abono==='SIM'?s.direito/3:0,val=VP.avaliar(s,[...base,...selecionadas],vpConfig,vpPos),errors=[...val.errors],alerts=[...val.alerts];
 if(s.abono==='SIM'&&s.abonos)errors.push('Abono já registrado.');
 if(s.dias+abono>s.saldo)errors.push('Dias e abono acima do saldo.');
 const legal=validarParcelasFerias([...s.tamanhos,Number(s.dias)],s.direito,s.abonoExistente+abono);if(legal)errors.push(legal);
 if((s.fracionado||s.dias+abono<s.saldo)&&!s.concordancia)errors.push('Confirme a concordância do colaborador com o fracionamento.');
 if(s.inicio&&s.inicio.slice(0,4)!==String(vpAnoPrevia))errors.push('Início fora do ano da prévia.');
 if(s.inicio&&s.inicio<=hoje())errors.push('A data precisa ser futura.');
 if(s.inicio&&vpPos(s.inicio,s.turma)>1)alerts.push('Verifique o repouso semanal remunerado com o RH.');
 if(s.inicio&&diasAntecedenciaFerias(s.inicio,hoje())<60)alerts.push('Antecedência abaixo de 60 dias.');
 return {...val,errors:[...new Set(errors)],alerts:[...new Set(alerts)]};
}
// v6.13.0 — calendário de início com a mesma escala oficial da programação.
// Nenhum cálculo paralelo de escala; usamos vpPos/escalaPosicaoTrabalhoDaTurma.
let vpCalAlvo=null,vpCalAno=0,vpCalMesNumero=0;
function vpCalLimites(minimo,limite,dias,ano){
 const min=[VP.add(hoje(),1),minimo||'',ano?ano+'-01-01':''].sort().at(-1);
 const n=Number(dias),maxFinal=limite&&Number.isInteger(n)&&n>=1?VP.add(limite,1-n):limite||'';
 const max=[maxFinal,ano?ano+'-12-31':''].filter(Boolean).sort()[0]||'';
 return {min,max};
}
function vpCalDia(data,c){
 const pos=vpPos(data,c.turma),feriado=asoHoliday(data),proximo=vpFeriadoProximo(data);
 const fora=data<c.min||(!!c.max&&data>c.max),permitido=pos>0&&!fora;
 const situacao=pos===1?'1º dia de trabalho':pos>1?pos+'º dia de trabalho':'Folga';
 const conflitos=permitido&&c.item&&Number.isInteger(c.item.dias)&&c.item.dias>=1&&c.item.dias<=30?VP.alertasProgramados({...c.item,inicio:data,fim:VP.add(data,c.item.dias-1)},c.rows||[]):[];
 const motivo=[situacao,...conflitos,feriado?'Feriado: '+feriado:'',proximo?'Antes de feriado: '+proximo:'',fora?'Fora das datas permitidas para este período':''].filter(Boolean).join(' • ');
 return {data,pos,feriado,proximo,fora,permitido,motivo,conflitos,selecionado:data===c.valor};
}
function vpCalModelo(ano,mes,c){
 const primeiro=new Date(Date.UTC(ano,mes,1)),ultimo=new Date(Date.UTC(ano,mes+1,0)).getUTCDate(),dias=[];
 for(let i=0;i<primeiro.getUTCDay();i++)dias.push(null);
 for(let d=1;d<=ultimo;d++)dias.push(vpCalDia(escalaISODate(new Date(Date.UTC(ano,mes,d))),c));
 while(dias.length%7)dias.push(null);
 return dias;
}
function vpCalContexto(){
 if(!vpCalAlvo)return null;
 if(vpCalAlvo.tipo==='previa'){
   const s=vpSugestoes.find(x=>x.chave===vpCalAlvo.chave);
   if(vpGravando||!s||!vpSugestaoAtiva(s))return null;
   const c=colaboradores.find(x=>String(x.id)===String(s.colaborador_id));
   const turma=vpTurma(c?.turma);if(turma!==vpTurma(s.turma))return null;
   return {nome:s.nome,turma,valor:s.inicio,item:{...s,funcao:c?.funcao||s.funcao},rows:vpExistentes(),...vpCalLimites(s.minimo,s.limite,s.dias,vpAnoPrevia)};
 }
 const c=colaboradorFeriasSelecionado(),ciclo=cicloFormularioFerias(),campo=$('feriasInicio');
 if(!c||!ciclo||campo.disabled)return null;
 return {nome:c.nome_completo,turma:vpTurma(c.turma),valor:campo.value,item:{pessoa:vpPessoa(c),id:editandoFeriasId,funcao:c.funcao,dias:Number($('feriasDias').value)},rows:vpExistentes(),...vpCalLimites(ciclo.inicioConcessao,ciclo.limite,$('feriasDias').value,null)};
}
function vpCalSincronizarManual(){
 const btn=$('vpCalManual'),campo=$('feriasInicio');if(!btn||!campo)return;
 $('vpCalManualValor').textContent=campo.value?dataBR(campo.value):'Selecionar data';
 btn.disabled=campo.disabled||!colaboradorFeriasSelecionado();
}
function vpCalRender(){
 const c=vpCalContexto();if(!c){vpCalFechar();alert('O colaborador, a escala ou o período mudou. Atualize o cadastro ou troque o ano ou restaure as sugestões.');return}
 $('vpCalPessoa').textContent=c.nome+' • Turma '+c.turma;
 $('vpCalMes').textContent=escalaNomeMes(vpCalAno,vpCalMesNumero);
 const atual=escalaISODate(new Date(Date.UTC(vpCalAno,vpCalMesNumero,1))).slice(0,7);
 $('vpCalAnterior').disabled=atual<=c.min.slice(0,7);$('vpCalProximo').disabled=!!c.max&&atual>=c.max.slice(0,7);
 const dias=vpCalModelo(vpCalAno,vpCalMesNumero,c),validos=dias.filter(d=>d?.permitido).length;
 $('vpCalDias').innerHTML=dias.map(d=>{if(!d)return '<span class="vp-cal-blank" aria-hidden="true"></span>';const cls=d.pos===1?'vp-cal-first':d.pos?'vp-cal-work':'vp-cal-off',flag=d.feriado||d.proximo;
 return `<button type="button" class="vp-cal-day ${cls}${d.fora?' vp-cal-fora':''}${d.selecionado?' vp-cal-selected':''}${d.conflitos.length?' vp-cal-conflict':''}" data-vp-cal-dia="${d.data}" ${d.permitido?'':'disabled'} aria-label="${escapar(dataBR(d.data)+' • '+d.motivo)}" title="${escapar(d.motivo)}" aria-pressed="${d.selecionado}"><b>${Number(d.data.slice(8))}</b><small>${d.pos?d.pos+'º':'F'}</small>${flag?'<span class="vp-cal-flag" aria-hidden="true"></span>':''}${d.conflitos.length?'<span class="vp-cal-conflict-mark" aria-hidden="true">!</span>':''}</button>`}).join('');
 $('vpCalNota').textContent=c.max&&c.max<c.min?'Não há início disponível para a quantidade de dias informada neste período. Ajuste os dias ou o período.':!validos?'Nenhuma data disponível neste mês.': 'Selecione um dia de trabalho. ! indica férias já programadas na mesma função durante o período escolhido. O ponto indica feriado ou proximidade.';
}
function vpCalAbrir(tipo,indice){
 if(tipo==='previa'){
   const s=vpSugestoes[indice];if(!s||vpGravando)return;
   vpCalAlvo={tipo,chave:s.chave};
 }else vpCalAlvo={tipo:'manual'};
 const c=vpCalContexto();
 if(!c||!['A','B','C','D'].includes(c.turma)){alert('Selecione um colaborador e período válidos, com turma A, B, C ou D atualizada no Efetivo. Se a turma mudou, troque o ano ou restaure as sugestões.');vpCalAlvo=null;return}
 const base=c.valor||c.min,dt=escalaDataUTC(base);vpCalAno=dt.getUTCFullYear();vpCalMesNumero=dt.getUTCMonth();
 if(!$('vpCalendario').open)$('vpCalendario').showModal();
 vpCalRender();
}
function vpCalFechar(){
 if($('vpCalendario')?.open)$('vpCalendario').close();
 vpCalAlvo=null;
}
function vpCalNavegar(passo){
 const c=vpCalContexto();if(!c)return;
 const atual=escalaISODate(new Date(Date.UTC(vpCalAno,vpCalMesNumero,1))).slice(0,7);
 if(passo<0&&atual<=c.min.slice(0,7)||passo>0&&c.max&&atual>=c.max.slice(0,7))return;
 const d=new Date(Date.UTC(vpCalAno,vpCalMesNumero+passo,1));vpCalAno=d.getUTCFullYear();vpCalMesNumero=d.getUTCMonth();vpCalRender();
}
function vpCalEscolher(data){
 const c=vpCalContexto();if(!c||!/^\d{4}-\d{2}-\d{2}$/.test(data)||escalaISODate(escalaDataUTC(data))!==data||!vpCalDia(data,c).permitido)return false;
 const conflitos=vpCalDia(data,c).conflitos;
 if(conflitos.length&&!confirm(conflitos.join('\n\n')+'\n\nDeseja selecionar esta data mesmo assim?'))return false;
 const alvo=vpCalAlvo;
 if(alvo.tipo==='previa'){
   const i=vpSugestoes.findIndex(s=>s.chave===alvo.chave);if(i<0)return false;
   if(vpSugestoes[i].inicio!==data)vpPreviaEditada=true;vpSugestoes[i].inicio=data;vpCalFechar();vpRender();
   $('vpPreview').querySelector('[data-vp-cal-index="'+i+'"]')?.focus({preventScroll:true});
 }else{
   const campo=$('feriasInicio');campo.value=data;vpCalFechar();campo.dispatchEvent(new Event('change',{bubbles:true}));vpCalSincronizarManual();$('vpCalManual').focus({preventScroll:true});
 }
 return true;
}
function vpCalInicializar(){
 $('vpCalManual').addEventListener('click',()=>vpCalAbrir('manual'));
 $('vpCalFechar').addEventListener('click',vpCalFechar);
 $('vpCalAnterior').addEventListener('click',()=>vpCalNavegar(-1));
 $('vpCalProximo').addEventListener('click',()=>vpCalNavegar(1));
 $('vpCalDias').addEventListener('click',e=>{const b=e.target.closest('[data-vp-cal-dia]');if(b&&!b.disabled)vpCalEscolher(b.dataset.vpCalDia)});
 $('vpCalendario').addEventListener('close',()=>{if(!$('vpCalendario').open)vpCalAlvo=null});
 vpCalSincronizarManual();
}
function vpSugestaoAtiva(s){return colaboradores.some(c=>feriasColaboradorAtivo(c)&&String(c.id??'')===String(s.colaborador_id??'')&&c.id!=null)}
function vpAtualizarSugestoes(){
 vpSemVaga=vpSemVaga.filter(vpSugestaoAtiva);
 const base=vpExistentes();
 vpSemVaga=vpSemVaga.filter(s=>!VP.programadaNoAno(base,s,vpAnoPrevia));
 // Sincronização pode trazer programação cadastrada em outro aparelho após gerar a prévia.
 vpSugestoes=vpSugestoes.filter(s=>{
  if(!vpSugestaoAtiva(s))return false;
  if(!VP.programadaNoAno(base,s,vpAnoPrevia))return true;
  // A programação salva agora aparece na própria tabela; não criar uma linha duplicada de revisão.
  return false;
 });
 const selected=vpSugestoes.filter(s=>s.selecionado&&s.inicio&&Number.isInteger(s.dias)&&s.dias>0&&s.dias<=30).map(s=>({...s,fim:VP.add(s.inicio,s.dias-1)}));for(const s of vpSugestoes){const a=vpAvaliar(s,base,selected);s.fim=a.fim||'';s.retorno=a.retorno||'';s.errors=a.errors;s.alerts=a.alerts}}
// O índice original é preservado ao filtrar, para editar, marcar e abrir o calendário na linha correta.
function vpFiltrarSugestoes(){
 const busca=normalizarTexto($('vpBusca')?.value||''),mes=$('vpMes').value,grupo=$('vpGrupo').value,ano=vpAno();
 if(vpAnoPrevia!==ano)return [];
 return vpSugestoes.map((s,i)=>({s,i})).filter(({s})=>(!busca||normalizarTexto([s.nome,s.matricula,s.funcao].join(' ')).includes(busca))&&(!grupo||s.grupo===grupo)&&(!mes||String(s.inicio||'').slice(0,7)===String(ano)+'-'+mes));
}
function vpMarcarExibidas(marcar){
 if(vpGravando)return;
 for(const {s} of vpFiltrarSugestoes())if(s.selecionado!==marcar){s.selecionado=marcar;vpPreviaEditada=true;}
 vpRender();
}
function vpSalvasPlanejamento(ano){
 // O ano de início define a lista. Os demais anos continuam disponíveis ao trocar o seletor.
 return vpFonteConsulta(hoje(),'planejamento').filter(r=>String(r.inicio||'').slice(0,4)===String(ano)).map(r=>{
  const c=colaboradorDaProgramacaoFerias(r);
  return {...r,nome:r.nome_completo||r.nome,funcao:c?.funcao||r.funcao_colaborador||r.funcao,turma:c?.turma||'',grupo:VP.grupo(c?.funcao||r.funcao_colaborador||r.funcao),pessoa:vpPessoa(c||r),status:statusFeriasControle(r,hoje())};
 }).sort((a,b)=>String(a.inicio||'').localeCompare(String(b.inicio||'')));
}
function vpValidarSalva(r,base){
 const c=colaboradorDaProgramacaoFerias(r),ciclo=c?cicloRegistroFerias(c,r):null,dias=diasInclusivosISO(r.inicio,r.fim)||Number(r.dias)||0;
 const erros=[],avisos=[];
 if(!c||!ciclo)erros.push('Confira o colaborador e o período aquisitivo.');
 const saldo=c&&ciclo?resumoSaldoFerias(c,ciclo):null;
 if(saldo){
  const legal=validarParcelasFerias(saldo.tamanhos,saldo.direito,saldo.abono);
  if(legal||saldo.abonos>1)erros.push(legal||'Abono duplicado.');
  if(saldo.saldo>0)avisos.push('Saldo pendente: '+saldo.saldo+' dia(s).');
  if(diferencaDiasISO(hoje(),ciclo.limite)<=60)avisos.push('Prazo concessivo urgente: '+vpData(ciclo.limite));
 }
 if(c&&ciclo){
  const a=VP.avaliar({...r,funcao:c.funcao||r.funcao,funcao_colaborador:c.funcao||r.funcao_colaborador||r.funcao,dias,turma:vpTurma(c.turma),minimo:ciclo.inicioConcessao,limite:ciclo.limite,saldo:saldo?.direito??30},base.filter(x=>String(x.id)!==String(r.id)),vpConfig,vpPos);
  erros.push(...a.errors);avisos.push(...a.alerts);
  if(vpPos(r.inicio,c.turma)>1)avisos.push('Confira o repouso semanal remunerado com o RH.');
 }
 if(r.inicio&&diasAntecedenciaFerias(r.inicio,hoje())<60)avisos.push('Antecedência abaixo de 60 dias.');
 if(r.inicio&&r.inicio<=hoje())avisos.push('Data de início atingida: confirmar somente com comprovação.');
 return {erros:[...new Set(erros)],avisos:[...new Set(avisos)],saldo,ciclo,dias};
}
function vpLinhaSalva(r,base){
 const id=escapar(String(r.id)),chave='salva|'+r.id,aberto=vpDetalheAberto===chave,a=vpValidarSalva(r,base),tipo=tipoConfirmacaoFerias(r),pode=temPermissao('ferias_aprovar'),editar=temPermissao('ferias_editar');
 const parcialConfirmada=String(r.status_aprovacao||'').trim().toUpperCase()==='AGUARDANDO APROVAÇÃO RH';
 const alertas=[...a.erros,...a.avisos],rotulo=r.status==='REPROGRAMAR'?'Reprogramar':parcialConfirmada?'Prog. parcial':'Pré-programado';
 const parcial=pode&&tipo==='futura'&&!parcialConfirmada?'<button type="button" class="vp-partial-button small-button" data-vp-parcial="'+id+'" '+(vpGravando?'disabled':'')+'>Prog. parcial</button>':'';
 const chips=alertas.map(x=>'<span class="vp-status-pill '+(a.erros.includes(x)?'vp-error':'vp-warning')+'">'+escapar(x)+'</span>').join('');
 const confirmar=pode&&['futura','em_andamento'].includes(tipo)?'<button type="button" class="success small-button" data-vp-confirmar="'+id+'" '+(vpGravando?'disabled':'')+'>Programado</button>':pode&&tipo==='encerrada'?'<button type="button" class="secondary small-button" data-vp-gozo="'+id+'">Confirmar realizada</button>':'';
 return `<tr class="vp-compact-row vp-saved-row"><td><span class="vp-muted" title="Já gravada no banco">—</span></td><td class="vp-name"><b>${escapar(r.nome)}</b><small>${escapar([r.funcao,r.turma?'Turma '+r.turma:''].filter(Boolean).join(' • '))}</small></td><td>${vpData(r.inicio)}</td><td>${a.dias||'—'}</td><td><div class="vp-saved-status"><span class="vp-status-pill ${parcialConfirmada?'vp-partial-status':'vp-muted'}">${rotulo}</span>${r.status!== 'PRÉ-PROGRAMADO'&&r.status!=='REPROGRAMAR'?'<small>'+escapar(r.status)+'</small>':''}${chips||'<span class="vp-status-pill vp-valid">Válido</span>'}</div></td><td><div class="vp-saved-actions">${parcial}${confirmar}${editar?'<button type="button" class="secondary small-button" data-vp-editar="'+id+'">Editar</button>':''}<button type="button" class="secondary small-button" data-vp-salva-detalhe="${id}" aria-expanded="${aberto}">${aberto?'Fechar':'Detalhes'}</button></div></td></tr><tr class="vp-expanded ${aberto?'':'hidden'}"><td colspan="6"><div class="vp-person-detail"><div class="vp-detail-facts"><div><span>Aquisitivo</span><strong>${vpData(a.ciclo?.inicio)} a ${vpData(a.ciclo?.fim)}</strong></div><div><span>Limite concessivo</span><strong>${vpData(a.ciclo?.limite)}</strong></div><div><span>Faltas injustificadas</span><strong>${a.saldo?.faltas??'—'}</strong></div><div><span>Direito / saldo</span><strong>${a.saldo?.direito??'—'} / ${a.saldo?.saldo??'—'} dias</strong></div><div><span>Fim / retorno</span><strong>${vpData(r.fim)} / ${vpData(r.retorno||(r.fim?VP.add(r.fim,1):''))}</strong></div><div><span>Abono</span><strong>${temAbonoFerias(r)?'Sim':'Não'}</strong></div></div>${editar?'<button type="button" class="danger small-button" data-vp-cancelar="'+id+'">Cancelar pré-programação</button>':''}${pode&&tipo==='futura'?'<button type="button" class="secondary small-button" data-vp-rejeitar="'+id+'">Não aprovado</button>':''}${usuarioAtual?.administrador?'<button type="button" class="danger small-button" data-vp-excluir="'+id+'">Excluir</button>':''}</div></td></tr>`;
}
function vpRender(){
 if(!$('vpMatriz')||!$('vpAno')||vpModoJanela!=='planejamento'||vpTab!=='planejamento'||!$('ferias').classList.contains('active'))return;
 const ano=vpAno();if(!ano){$('vpResumo').textContent='Informe um ano válido.';$('vpJanelaRodape').classList.add('hidden');$('vpPreview').innerHTML='';$('vpPreviewCount').textContent='';$('vpMatriz').innerHTML='';$('vpNotaDireito').innerHTML='';return}
 let erroPrevia=false;try{vpGerar(ano)}catch(e){erroPrevia=true;console.warn('Não foi possível preparar o planejamento anual.',e)}vpAtualizarSugestoes();const base=vpExistentes(),preview=vpAnoPrevia===ano?vpSugestoes.filter(s=>s.selecionado&&!s.errors?.length):[],rows=[...base,...preview],anoStr=String(ano);
 // A consulta lista apenas inícios do ano; rows permanece integral para ocupação e conflitos.
 const modoAutomatico=VP.automaticoNoAno(ano,hoje()),temPrevia=vpAnoPrevia===ano,salvas=vpSalvasPlanejamento(ano),existentesAno=base.filter(r=>String(r.inicio||'').slice(0,4)===anoStr&&['PROGRAMADO','EM FÉRIAS','REALIZADO'].includes(r.status)).length;
 const situacoesAno=programacoesFeriasEfetivoAtivo().filter(r=>String(r.inicio||'').slice(0,4)===anoStr).map(r=>statusFeriasControle(r,hoje()));
 const indicadoresAno=[['Pré-programados',situacoesAno.filter(st=>st==='PRÉ-PROGRAMADO').length,'pre'],['Fluxo RH',situacoesAno.filter(st=>['ALERTA PARA ENVIAR AO RH','AGUARDANDO APROVAÇÃO RH','APROVAÇÃO RH PENDENTE'].includes(st)).length,'rh'],['Programados',situacoesAno.filter(st=>['APROVADO','PROGRAMADO'].includes(st)).length,'programado'],['Em férias',situacoesAno.filter(st=>st==='EM FÉRIAS').length,'em-ferias'],['Realizados',situacoesAno.filter(st=>st==='REALIZADO').length,'realizado']];
 $('vpResumo').innerHTML=indicadoresAno.map(([label,n,tom])=>`<div class="vp-stat" data-vp-tone="${tom}"><span>${label}</span><strong>${n}</strong></div>`).join('');
 const meses=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'],mes=$('vpMes').value,grupo=$('vpGrupo').value;
 $('vpMatriz').innerHTML=`<table class="vp-table vp-matrix"><thead><tr><th>Função / limite</th>${meses.map((m,i)=>`<th><button type="button" class="vp-cell vp-ok" data-vp-mes="${String(i+1).padStart(2,'0')}">${m}</button></th>`).join('')}</tr></thead><tbody>${Object.entries(VP.grupos).map(([g,rotulo])=>`<tr><td>${rotulo} <small>(${vpConfig.limites[g]||'livre'})</small></td>${meses.map((_,i)=>{const m=String(i+1).padStart(2,'0'),ini=anoStr+'-'+m+'-01',end=VP.add((i===11?(ano+1)+'-01':anoStr+'-'+String(i+2).padStart(2,'0'))+'-01',-1),n=VP.contagem(rows,g,anoStr+'-'+m),p=VP.pico(rows,g,ini,end),l=vpConfig.limites[g],cls=l&&n>l?'vp-exception':n?'vp-ok':'vp-empty';return `<td><button type="button" class="vp-cell ${cls} ${m===mes&&g===grupo?'selected':''}" data-vp-mes="${m}" data-vp-grupo="${g}" title="${n} início(s) no mês • pico simultâneo ${p}">${n||'—'}</button></td>`}).join('')}</tr>`).join('')}</tbody></table>`;
 const filtradas=vpFiltrarSugestoes(),selecionadas=vpSugestoes.filter(s=>s.selecionado).length,fora=selecionadas-filtradas.filter(({s})=>s.selecionado).length;
 // As linhas sem data não pertencem a um mês: permanecem visíveis no recorte mensal, respeitando pesquisa e função.
 const busca=normalizarTexto($('vpBusca')?.value||''),revisoes=temPrevia?vpSemVaga.map((s,i)=>({s,i})).filter(({s})=>(!busca||normalizarTexto([s.nome,s.matricula,s.funcao].join(' ')).includes(busca))&&(!grupo||(s.grupo||VP.grupo(s.funcao))===grupo)):[];
 const salvasVisiveis=salvas.filter(r=>(!busca||normalizarTexto([r.nome,r.matricula,r.funcao].join(' ')).includes(busca))&&(!grupo||r.grupo===grupo)&&(!mes||String(r.inicio||'').slice(0,7)===anoStr+'-'+mes));
 $('vpPreviewCount').textContent=(salvasVisiveis.length+filtradas.length+revisoes.length)+' de '+(salvas.length+(temPrevia?vpSugestoes.length+vpSemVaga.length:0));
 $('vpLimpar').classList.toggle('hidden',!temPrevia||!vpPreviaEditada);$('vpJanelaRodape').classList.toggle('hidden',!temPrevia||!vpSugestoes.length);
 $('vpSelecaoResumo').textContent=selecionadas+' selecionada(s) • '+preview.length+' válida(s)'+(fora>0?' • '+fora+' fora do filtro':'');
 $('vpSalvar').textContent=modoAutomatico?'Salvar pré-programação':'Salvar planejamento';
 for(const id of ['vpLimpar','vpAno','vpAbrirRegras','vpBusca','vpMes','vpGrupo','vpFiltrosLimpar'])$(id).disabled=vpGravando;

 const notaPrevia=erroPrevia?'Não foi possível carregar as sugestões. Confira os dados e reabra o planejamento.':!temPrevia?(temPermissao('ferias_cadastrar')?'Sincronize o efetivo, as férias e as regras para carregar as sugestões automaticamente.':'Consulta de pré-programações salvas. Sem permissão para criar sugestões.'):'';
 if(!temPrevia&&!salvas.length){$('vpPreview').innerHTML='<div class="empty">'+escapar(notaPrevia)+'</div>';$('vpNotaDireito').innerHTML='';return}
 $('vpPreview').innerHTML=(salvasVisiveis.length||filtradas.length||revisoes.length)?`<table class="vp-table vp-compact-table"><thead><tr><th>Salvar</th><th>Colaborador</th><th>Início</th><th>Dias</th><th>Situação</th><th>Ações</th></tr></thead><tbody>${salvasVisiveis.map(r=>vpLinhaSalva(r,rows)).join('')}${filtradas.map(({s,i})=>{
 const aberto=vpDetalheAberto===s.chave,erros=s.errors||[],avisos=s.alerts||[],rotulo=erros.length?'Corrigir':modoAutomatico?'Pré-programado (prévia)':'Previsão não salva',cor=erros.length?'vp-error':avisos.length?'vp-warning':'vp-valid';
 return `<tr class="vp-compact-row"><td><input type="checkbox" aria-label="Selecionar ${escapar(s.nome)}" data-vp-index="${i}" data-vp-field="selecionado" ${s.selecionado?'checked':''}></td><td class="vp-name"><b>${escapar(s.nome)}</b><small>${escapar(s.funcao)} • Turma ${escapar(s.turma)}</small></td><td><input aria-label="Início de ${escapar(s.nome)}" type="date" hidden data-vp-index="${i}" data-vp-field="inicio" value="${escapar(s.inicio)}" min="${s.minimo}" max="${s.limite}"><button type="button" class="secondary vp-cal-trigger" data-vp-cal-index="${i}" aria-haspopup="dialog" aria-controls="vpCalendario" aria-label="Selecionar início de ${escapar(s.nome)}" ${vpGravando?'disabled':''}><span>${vpData(s.inicio)}</span><span class="vp-cal-icon" aria-hidden="true"></span></button></td><td><input aria-label="Dias de ${escapar(s.nome)}" type="number" min="1" max="${s.saldo}" data-vp-index="${i}" data-vp-field="dias" value="${s.dias}"></td><td><span class="vp-status-pill ${cor}">${rotulo}${erros.length+avisos.length?' · '+(erros.length+avisos.length):''}</span>${[...erros,...avisos].map(x=>'<small class="vp-inline-alert">'+escapar(x)+'</small>').join('')}</td><td><button class="secondary vp-detail-button" type="button" data-vp-detalhe="${i}" aria-controls="vpLinhaDetalhe${i}" aria-expanded="${aberto}" aria-label="Detalhes de ${escapar(s.nome)}">${aberto?'Fechar':'Detalhes'}</button></td></tr>
 <tr id="vpLinhaDetalhe${i}" class="vp-expanded ${aberto?'':'hidden'}"><td colspan="6"><div class="vp-person-detail"><div class="vp-detail-facts"><div><span>Aquisitivo</span><strong>${vpData(s.ciclo.inicio)} a ${vpData(s.ciclo.fim)}</strong></div><div><span>Limite concessivo</span><strong>${vpData(s.limite)}</strong></div><div><span>Faltas injustificadas</span><strong>${s.faltas??0}</strong></div><div><span>Direito / saldo</span><strong>${s.direito} / ${s.saldo} dias</strong></div><div><span>Fim / retorno</span><strong>${vpData(s.fim)} / ${vpData(s.retorno)}</strong></div></div>
 <div class="vp-detail-controls"><label>Abono <select aria-label="Abono de ${escapar(s.nome)}" data-vp-index="${i}" data-vp-field="abono"><option value="NÃO" ${s.abono==='NÃO'?'selected':''}>Não</option><option value="SIM" ${s.abono==='SIM'?'selected':''}>Sim (${s.direito/3}d)</option></select></label><label class="vp-check-line"><input type="checkbox" aria-label="Concordância de ${escapar(s.nome)}" data-vp-index="${i}" data-vp-field="concordancia" ${s.concordancia?'checked':''}> Concordância com o fracionamento</label></div>
 ${erros.length||avisos.length?`<ul class="vp-message-list">${erros.map(x=>`<li class="vp-error">${escapar(x)}</li>`).join('')}${avisos.map(x=>`<li class="vp-warning">${escapar(x)}</li>`).join('')}</ul>`:'<p class="vp-valid">Sem pendências de validação.</p>'}</div></td></tr>`;
 }).join('')}${revisoes.map(({s,i})=>{
 const chave='revisao|'+String(s.colaborador_id||i)+'|'+String(s.periodo||'')+'|'+i,aberto=vpDetalheAberto===chave,semVaga=s.tipoRevisao==='sem-vaga'||String(s.motivo||'').startsWith('Sem vaga válida'),manual=!!s.colaborador_id&&Number.isInteger(s.indice)&&temPermissao('ferias_cadastrar');
 const dias=Number.isInteger(s.saldo)&&s.saldo>0?s.saldo:'—',rotulo=semVaga?'Sem vaga':s.tipoRevisao==='programado'?'Revisar saldo':'Revisar',motivo=s.motivo||'Revise o cadastro de férias.';
 return `<tr class="vp-compact-row vp-review-row"><td><input type="checkbox" disabled aria-label="Sem data: não selecionável para salvar"></td><td class="vp-name"><b>${escapar(s.nome)}</b><small>${escapar([s.funcao,s.turma?'Turma '+s.turma:''].filter(Boolean).join(' • '))}</small></td><td>${manual?`<button type="button" class="secondary vp-cal-trigger" data-vp-manual="${escapar(String(s.colaborador_id))}" data-vp-ciclo="${s.indice}" ${vpGravando?'disabled':''} title="Programar manualmente"><span>Definir data</span><span class="vp-cal-icon" aria-hidden="true"></span></button>`:'<span class="vp-muted">Sem data</span>'}</td><td>${dias}</td><td><span class="vp-status-pill vp-warning" title="${escapar(motivo)}">${rotulo}</span><small class="vp-inline-alert">${escapar(motivo)}</small></td><td><button type="button" class="secondary vp-detail-button" data-vp-revisao="${i}" aria-controls="vpLinhaRevisao${i}" aria-expanded="${aberto}">${aberto?'Fechar':'Detalhes'}</button></td></tr><tr id="vpLinhaRevisao${i}" class="vp-expanded ${aberto?'':'hidden'}"><td colspan="6"><div class="vp-person-detail"><strong>${escapar(motivo)}</strong><div class="vp-detail-facts">${s.ciclo?.inicio?`<div><span>Aquisitivo</span><strong>${vpData(s.ciclo.inicio)} a ${vpData(s.ciclo.fim)}</strong></div>`:''}${s.limite?`<div><span>Limite concessivo</span><strong>${vpData(s.limite)}</strong></div>`:''}${dias!=='—'?`<div><span>Saldo do período</span><strong>${dias} dia(s)</strong></div>`:''}</div></div></td></tr>`;
 }).join('')}</tbody></table>`:((vpSugestoes.length||vpSemVaga.length)?'<div class="empty">Nenhuma sugestão ou revisão neste filtro.</div>':(existentesAno?'<div class="empty">As férias confirmadas deste ano estão em Programações ou Realizadas.</div>':'<div class="empty">Nenhum período elegível para este ano. Consulte Períodos para verificar o cadastro e o saldo.</div>'));
 $('vpNotaDireito').innerHTML=(notaPrevia?'<p class="vp-note">'+escapar(notaPrevia)+'</p>':'')+(!modoAutomatico&&salvas.length?'<p class="vp-note">'+salvas.length+' registro(s) já gravado(s) neste ano foram preservados.</p>':'')+(!modoAutomatico&&temPrevia&&vpSugestoes.length?'<p class="vp-note">Previsão de '+anoStr+': nenhuma nova sugestão deste ano é gravada automaticamente. Use Salvar planejamento se desejar gravar.</p>':'')+(vpSugestoes.some(s=>s.ciclo?.fim>=hoje())?'<p class="vp-note">Períodos em aquisição têm direito estimado; confira as faltas antes da aprovação.</p>':'');
 document.querySelectorAll('#vpPreview input[data-vp-field],#vpPreview select[data-vp-field]').forEach(e=>e.disabled=vpGravando);
 $('vpSalvar').disabled=vpGravando||!vpSugestoes.some(s=>s.selecionado)||!temPermissao('ferias_cadastrar');
}
function vpAvisosManual(c,inicio,fim,id){
 const item={pessoa:vpPessoa(c),grupo:VP.grupo(c.funcao),funcao:c.funcao,inicio,fim,dias:diasInclusivosISO(inicio,fim),turma:vpTurma(c.turma),minimo:inicio,limite:fim,saldo:30};
 const a=VP.avaliar(item,vpExistentes().filter(r=>String(r.id)!==String(id||'')),vpConfig,vpPos);if(vpPos(inicio,c.turma)>1)a.alerts.push('Verifique o repouso semanal remunerado com o RH.');return a.alerts;
}
async function vpSalvarPrevia(automatico=false){
 if(automatico&&(!VP.automaticoNoAno(vpAnoPrevia,hoje())||!VP.automaticoNoAno(vpAno(),hoje())))return;
 if(vpGravando||!exigirPermissao('ferias_cadastrar'))return;
 if(vpAnoPrevia!==vpAno()||!db||!estaOnline()||!vpConfigOnline||!direitosFeriasOnline){alert('Sincronize o sistema antes de salvar.');return}
 vpAtualizarSugestoes();const lista=vpSugestoes.filter(s=>s.selecionado&&(!automatico||!s.errors.length));if(!lista.length){if(automatico)return;vpRender();alert('Nenhuma nova pré-programação selecionada ou disponível. Confira a prévia atualizada.');return}
 if(lista.some(s=>s.errors.length)){alert('Corrija ou desmarque as linhas inválidas. Nenhuma programação foi gravada.');return}
 let motivo=automatico?'Pré-programação automática; alertas operacionais sujeitos à revisão manual':'Pré-programação anual revisada';const alertas=lista.filter(s=>s.alerts.length);if(alertas.length&&!automatico){const conflitos=alertas.flatMap(s=>s.alerts.filter(a=>a.includes('Férias já programadas na mesma função:')).map(a=>s.nome+': '+a));const m=prompt(alertas.length+' linha(s) com alertas operacionais.'+(conflitos.length?'\n\n'+conflitos.join('\n'):'')+'\n\nInforme a justificativa para salvar:');if(!m?.trim())return;motivo+=' • '+m.trim()}
 const fora=lista.length-vpFiltrarSugestoes().filter(({s})=>s.selecionado).length;
 if(!automatico&&!confirm('Salvar '+lista.length+' novas PRÉ-PROGRAMAÇÕES do ano '+vpAnoPrevia+'?'+(fora>0?' Inclui '+fora+' selecionada(s) fora do filtro.':'')+' Nenhuma será aprovada ou confirmada; férias existentes permanecem intactas.'))return;
 const dados=lista.map(s=>{const c=colaboradores.find(x=>String(x.id)===String(s.colaborador_id));if(!feriasColaboradorAtivo(c))throw Error('Colaborador não está ativo. Troque o ano ou restaure as sugestões.');
 const payload=payloadProgramacaoFerias({colaborador_id:c.id,nome_completo:c.nome_completo,matricula:c.matricula,funcao:c.funcao,area:c.area,data_admissao:c.data_admissao,inicio:s.inicio,fim:s.fim,retorno:s.retorno,dias:s.dias,abono:s.abono,decimo_terceiro:'NÃO',status_aprovacao:'PRÉ-PROGRAMADO',observacao:'Planejamento anual '+vpAnoPrevia,justificativa_conflito:motivo,origem:'aplicativo'});
 payload.concordancia_fracionamento=!!s.concordancia;return{colaborador:c.id,periodo:s.periodo,faltas:s.faltas,programacao:payload}});
 vpGravando=true;vpRender();
 try{const {data,error}=await db.rpc('xcmg_ferias_gerar_v135',{p_itens:dados,p_usuario:usuarioAtual?.nome||usuarioAtual?.login||'Usuário',p_motivo:motivo});if(error)throw error;
 vpSugestoes=vpSugestoes.filter(s=>!lista.includes(s));if(!vpSugestoes.length)vpPreviaEditada=false;await carregarProgramacaoFeriasNuvem();renderizarProgramacaoFerias();atualizarDashboard();if(!automatico)alert(String(data??lista.length)+' pré-programações salvas. Confirme cada uma manualmente após aprovação do RH.');
 }catch(e){alert('Nenhuma pré-programação do lote foi confirmada como gravada (confira a migração v6.13.5): '+e.message+'\nRecarregue antes de tentar novamente.')}finally{vpGravando=false;vpRender()}
}
function vpExportarAno(){
 if(!exigirPermissao('ferias_exportar'))return;
 if(!window.XLSX){alert('Biblioteca Excel indisponível.');return}
 const ano=vpAno();if(!ano){alert('Informe um ano válido.');return}
 vpAtualizarSugestoes();const salvas=vpSalvasPlanejamento(ano),anoStr=String(ano),linhas=[...vpExistentes(),...(vpAnoPrevia===ano?vpSugestoes.filter(s=>s.selecionado&&!s.errors.length):[])],wb=XLSX.utils.book_new();
 const meses=Array.from({length:12},(_,i)=>anoStr+'-'+String(i+1).padStart(2,'0'));
 const matriz=[['Função','Limite preferencial',...meses],...Object.entries(VP.grupos).map(([g,v])=>[v,vpConfig.limites[g]||'Livre',...meses.map(m=>VP.contagem(linhas,g,m))])];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(matriz),'INÍCIOS POR MÊS');
 const IDs=new Set(linhas.map(r=>String(r.id??'')));const detalhe=[...linhas,...salvas.filter(r=>!IDs.has(String(r.id)))].filter(r=>String(r.inicio||'').slice(0,4)===anoStr).sort((a,b)=>a.inicio.localeCompare(b.inicio)).map(r=>({'Colaborador':r.nome||r.nome_completo||'','Matrícula':r.matricula||'','Função':r.funcao||'','Turma':r.turma||'','Início':vpData(r.inicio),'Fim':vpData(r.fim),'Retorno':vpData(r.retorno||(r.fim?VP.add(r.fim,1):'')),'Dias':diasInclusivosISO(r.inicio,r.fim),'Situação':r.chave?'SUGESTÃO NÃO GRAVADA':r.status,'Alertas':(r.alerts||(salvas.some(s=>String(s.id)===String(r.id))?(()=>{const a=vpValidarSalva(r,linhas);return [...a.erros,...a.avisos]})():[])).join(' • ')}));
 XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(detalhe.length?detalhe:[{'Informação':'Nenhuma programação no ano.'}]),'PLANEJAMENTO');

 if(vpAnoPrevia===ano&&vpSemVaga.length)XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(vpSemVaga.map(r=>({'Colaborador':r.nome,'Função':r.funcao||'','Motivo':r.motivo}))),'SEM VAGA');
 exportarPlanilhaCorporativa(wb,'XCMG_Planejamento_Ferias_'+ano+'.xlsx');
}
function vpInicializar(){
 if(!$('vpAno'))return;
 $('vpAno').value=String(VP.proximoAno(hoje()));
 $('vpMes').innerHTML+=[ 'Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'].map((m,i)=>`<option value="${String(i+1).padStart(2,'0')}">${m}</option>`).join('');
 $('vpGrupo').innerHTML+=Object.entries(VP.grupos).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
 $('vpAbrirRegras').addEventListener('click',()=>vpModoPlanejamento(vpModoJanela==='configuracoes'?'planejamento':'configuracoes'));
 document.querySelectorAll('[data-vp-tab]').forEach(b=>b.addEventListener('click',()=>vpSelecionarTab(b.dataset.vpTab)));
 let vpAnoTimer=null;
 const aplicarAno=()=>{if(vpAnoTimer!==null){clearTimeout(vpAnoTimer);vpAnoTimer=null}if(!vpAno())return;if(vpAnoPrevia&&vpAnoPrevia!==vpAno()&&vpPreviaEditada&&vpSugestoes.length&&!confirm('Descartar as alterações não salvas ao trocar de ano?')){$('vpAno').value=vpAnoPrevia;return}if(vpGravando){$('vpAno').value=vpAnoPrevia;return}if(vpAnoPrevia!==vpAno()){vpSugestoes=[];vpSemVaga=[];vpAnoPrevia=null;vpPreviaEditada=false;vpDetalheAberto=null;$('vpMes').value='';$('vpGrupo').value='';$('vpBusca').value=''}vpRender()};
 $('vpAno').addEventListener('change',aplicarAno);
 $('vpAno').addEventListener('input',()=>{if(vpAnoTimer!==null)clearTimeout(vpAnoTimer);vpAnoTimer=null;if(vpAno()&&/^\d{4}$/.test(String($('vpAno').value)))vpAnoTimer=setTimeout(aplicarAno,600)});
 $('vpAno').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();aplicarAno()}});
 for(const id of ['vpMes','vpGrupo'])$(id).addEventListener('change',vpRender);$('vpBusca').addEventListener('input',vpRender);$('vpHistoricoInativos').addEventListener('change',renderizarProgramacaoFerias);for(const id of ['vpRealizadasAno','vpRealizadasMes'])$(id).addEventListener('change',renderizarProgramacaoFerias);$('vpOutros').addEventListener('click',()=>vpSelecionarTab(vpTab==='outros'?'historico':'outros'));
 $('vpSalvar').addEventListener('click',()=>vpSalvarPrevia().catch(e=>alert(e.message)));$('vpSalvarRegras').addEventListener('click',()=>vpSalvarRegras().catch(e=>alert(e.message)));
 $('vpRestaurar').addEventListener('click',()=>{const anterior=vpConfig;vpConfig=VP.regras();vpRegrasForm();vpConfig=anterior;$('vpConfigStatus').textContent='Padrão preenchido. Clique em Salvar regras para aplicar.'});
 $('vpLimpar').addEventListener('click',()=>{if(!vpGravando&&confirm('Restaurar as sugestões automáticas e descartar somente as alterações não salvas?')){vpSugestoes=[];vpSemVaga=[];vpAnoPrevia=null;vpPreviaEditada=false;vpDetalheAberto=null;vpRender()}});

 $('vpFiltrosLimpar').addEventListener('click',()=>{$('vpBusca').value='';$('vpMes').value='';$('vpGrupo').value='';vpRender()});
 $('vpMatriz').addEventListener('click',e=>{const b=e.target.closest('[data-vp-mes]');if(!b||vpGravando)return;$('vpMes').value=b.dataset.vpMes;$('vpGrupo').value=b.dataset.vpGrupo||'';vpRender();$('vpPreviewBox').scrollIntoView({block:'start',behavior:'smooth'})});
 $('listaProgramacaoFerias').addEventListener('click',e=>{const b=e.target.closest('[data-vp-realizado]');if(b)vpRegistrarGozoHistorico(b.dataset.vpRealizado).catch(e=>alert(e.message))});
 $('vpPreview').addEventListener('click',e=>{
  const executar=(fn)=>Promise.resolve().then(fn).catch(err=>alert(err?.message||String(err)));
  for(const [atributo,fn] of [['confirmar',id=>alterarStatusFerias(id,'APROVADO')],['gozo',vpRegistrarGozoHistorico],['editar',id=>editarProgramacaoFerias(id)],['parcial',id=>alterarStatusFerias(id,'AGUARDANDO APROVAÇÃO RH')],['cancelar',id=>alterarStatusFerias(id,'CANCELADO')],['rejeitar',id=>alterarStatusFerias(id,'NÃO APROVADO')],['excluir',id=>excluirProgramacaoFerias(id)]]){
   const b=e.target.closest('[data-vp-'+atributo+']');if(b){if(!vpGravando)executar(()=>fn(b.dataset['vp'+atributo[0].toUpperCase()+atributo.slice(1)]));return}
  }
  const salva=e.target.closest('[data-vp-salva-detalhe]');if(salva){const chave='salva|'+salva.dataset.vpSalvaDetalhe;vpDetalheAberto=vpDetalheAberto===chave?null:chave;vpRender();return}
  const manual=e.target.closest('[data-vp-manual]');if(manual){if(!vpGravando)iniciarProgramacaoColaborador(manual.dataset.vpManual,manual.dataset.vpCiclo);return}
  const revisar=e.target.closest('[data-vp-revisao]');if(revisar){const i=Number(revisar.dataset.vpRevisao),s=vpSemVaga[i];if(!s)return;const chave='revisao|'+String(s.colaborador_id||i)+'|'+String(s.periodo||'')+'|'+i;vpDetalheAberto=vpDetalheAberto===chave?null:chave;vpRender();$('vpPreview').querySelector('[data-vp-revisao="'+i+'"]')?.focus({preventScroll:true});return}
  const calendario=e.target.closest('[data-vp-cal-index]');if(calendario){vpCalAbrir('previa',Number(calendario.dataset.vpCalIndex));return}const b=e.target.closest('[data-vp-detalhe]');if(!b)return;const s=vpSugestoes[Number(b.dataset.vpDetalhe)];if(!s)return;vpDetalheAberto=vpDetalheAberto===s.chave?null:s.chave;vpRender();$('vpPreview').querySelector('[data-vp-detalhe="'+b.dataset.vpDetalhe+'"]')?.focus({preventScroll:true})});
 $('vpPreview').addEventListener('change',e=>{const t=e.target,s=vpSugestoes[Number(t.dataset.vpIndex)],k=t.dataset.vpField;if(vpGravando||!s||!['selecionado','inicio','dias','abono','concordancia'].includes(k))return;const valor=t.type==='checkbox'?t.checked:k==='dias'?Number(t.value):t.value;if(s[k]!==valor)vpPreviaEditada=true;s[k]=valor;if(k==='abono')s.dias=Math.max(0,s.saldo-(s.abono==='SIM'?s.direito/3:0));vpRender()});
 vpRegrasForm();vpRender();
}

function exportarFeriasExcel(){if(vpTab==='planejamento')return vpExportarAno();if(!exigirPermissao('ferias_exportar'))return;
  if(!window.XLSX){alert('A biblioteca de planilha não foi carregada. Verifique a conexão com a internet.');return}
  const refPainel=dataReferenciaPainel();
  const q=normalizarTexto($('pesquisaProgramacaoFerias')?.value||''),filtro=vpConsultaHistorica()?'Todos':$('filtroStatusFerias')?.value||'Todos';
  const [ano,mes]=vpPeriodoConsulta(),lista=vpFiltrarConsulta(vpFonteConsulta(refPainel),refPainel,q,filtro,ano,mes).sort((a,b)=>vpTab==='historico'?String(b.fim||'').localeCompare(String(a.fim||'')):String(a.inicio||'').localeCompare(String(b.inicio||'')));
  const dados=lista.map(r=>{
    const st=statusFeriasControle(r,refPainel),c=colaboradores.find(x=>(r.matricula&&String(x.matricula)===String(r.matricula))||normalizarTexto(x.nome_completo||x.nome_exibicao)===normalizarTexto(r.nome_completo||r.nome));
    let periodo='—';
    const ciclo=cicloRegistroFerias(c||r,r),saldo=resumoSaldoFerias(c||r,ciclo);if(ciclo)periodo=`${dataBR(ciclo.inicio)} a ${dataBR(ciclo.fim)}`;
    return {'Área':r.area||c?.area||'','Matrícula':r.matricula||c?.matricula||'','Colaborador':r.nome_completo||r.nome||c?.nome_completo||'','Função':r.funcao_colaborador||r.funcao||c?.funcao||'','Data admissão':dataBR(r.data_admissao||c?.data_admissao)||'','Período aquisitivo':periodo,'Status':st,'Início férias':dataBR(r.inicio)||'','Fim':dataBR(r.fim)||'','Retorno':dataBR(r.retorno)||'','Dias':r.dias||diasInclusivosISO(r.inicio,r.fim)||'','Abono':temAbonoFerias(r)?saldo.direito/3:0,'Faltas injustificadas':saldo.faltas,'Direito efetivo':saldo.direito,'Saldo do período':saldo.saldo,'1ª parcela 13º':r.decimo_terceiro||'NÃO','Observação':r.observacao||''};
  });

  if(vpConsultaHistorica()){
    if(!dados.length){alert('Não há registros para exportar neste filtro.');return}
    const wb=XLSX.utils.book_new(),ws=XLSX.utils.json_to_sheet(dados),nome=vpTab==='historico'?'FÉRIAS REALIZADAS':'CANCELADAS E NÃO APROVADAS';
    XLSX.utils.book_append_sheet(wb,ws,nome);
    exportarPlanilhaCorporativa(wb,`XCMG_Ferias_${vpTab==='historico'?'REALIZADAS':'OUTROS'}_${ano||'TODOS'}${mes?'_'+mes:''}_${refPainel}.xlsx`);return;
  }

  // Segunda aba: planejamento dos colaboradores ativos que ainda possuem ciclo a controlar.
  const pendencias=colaboradores.filter(feriasColaboradorAtivo).map(c=>{
    const ciclo=cicloPendenteFerias(c,refPainel);if(!ciclo)return null;
    const diasLimite=diferencaDiasISO(refPainel,ciclo.limite),diasAbertura=diferencaDiasISO(refPainel,ciclo.inicioConcessao);
    let tipo='PENDENTE',situacao='PENDENTE DE PROGRAMAÇÃO',dias='';
    if(ciclo.inicioConcessao>refPainel){tipo='AGUARDANDO';situacao='AGUARDANDO ABERTURA DO PERÍODO';dias=diasAbertura===null?'':diasAbertura}
    else if(diasLimite!==null&&diasLimite<0){tipo='VENCIDA';situacao='FÉRIAS VENCIDAS';dias=Math.abs(diasLimite)}
    else if(diasLimite!==null&&diasLimite<=60){situacao='PROGRAMAÇÃO URGENTE';dias=diasLimite}
    else{dias=diasLimite===null?'':diasLimite}
    return{c,ciclo,tipo,situacao,dias,manual:indiceMinimoManualFerias(c)!==null};
  }).filter(Boolean).sort((a,b)=>(({VENCIDA:1,PENDENTE:2,AGUARDANDO:3}[a.tipo]||9)-({VENCIDA:1,PENDENTE:2,AGUARDANDO:3}[b.tipo]||9))||String(a.c.nome_completo||'').localeCompare(String(b.c.nome_completo||''),'pt-BR'));

  if(!dados.length&&!pendencias.length){alert('Não há informações de férias para exportar.');return}
  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.json_to_sheet(dados.length?dados:[{'Informação':'Nenhuma programação encontrada no filtro atual.'}]);
  ws['!cols']=[{wch:12},{wch:12},{wch:34},{wch:32},{wch:15},{wch:25},{wch:24},{wch:15},{wch:15},{wch:15},{wch:8},{wch:10},{wch:15},{wch:38}];
  XLSX.utils.book_append_sheet(wb,ws,'PROGRAMAÇÕES DE FÉRIAS');

  const vencidas=pendencias.filter(x=>x.tipo==='VENCIDA').length,pendentes=pendencias.filter(x=>x.tipo==='PENDENTE').length,aguardando=pendencias.filter(x=>x.tipo==='AGUARDANDO').length;
  const linhasPend=[
    ['PENDÊNCIAS E PRÓXIMOS PERÍODOS'],
    ['Data de referência',dataBR(refPainel)],
    ['Férias vencidas',vencidas,'Pendentes de programação',pendentes,'Aguardando abertura',aguardando],
    [],
    ['Área','Matrícula','Colaborador','Função','Admissão','Período aquisitivo','Fim do concessivo','Situação','Dias para abertura/fim do concessivo','Origem do período','Faltas injustificadas','Direito efetivo','Saldo do período']
  ];
  pendencias.forEach(x=>linhasPend.push([x.c.area||'',x.c.matricula||'',x.c.nome_completo||'',x.c.funcao||'',dataBR(x.c.data_admissao)||'',`${dataBR(x.ciclo.inicio)} a ${dataBR(x.ciclo.fim)}`,dataBR(x.ciclo.limite)||'',x.situacao,x.dias,x.manual?'AJUSTE MANUAL':'AUTOMÁTICO',faltasCicloFerias(x.c,x.ciclo),resumoSaldoFerias(x.c,x.ciclo).direito,resumoSaldoFerias(x.c,x.ciclo).saldo]));
  const wsPend=XLSX.utils.aoa_to_sheet(linhasPend);wsPend['!cols']=[{wch:14},{wch:12},{wch:34},{wch:32},{wch:15},{wch:26},{wch:18},{wch:32},{wch:23},{wch:18}];wsPend['!freeze']={xSplit:0,ySplit:5};
  XLSX.utils.book_append_sheet(wb,wsPend,'PENDÊNCIAS E PRÓXIMOS');

  const sufixo=filtro==='Todos'?'TODAS':normalizarTexto(filtro).replace(/[^A-Z0-9]+/g,'_').replace(/^_|_$/g,'');
  exportarPlanilhaCorporativa(wb,`XCMG_Ferias_${sufixo}_${refPainel}.xlsx`);
}

function detalheRegistro(r){return [r.motivo,r.descricao,r.cid?`CID: ${r.cid}`:'',r.observacao].filter(Boolean).join(' • ')}
function linhaRegistro(r,acoes){const data=(r.inicio||'').split('-').reverse().join('/');const retornoRaw=r.retorno||r.fim||'';const retorno=retornoRaw?dataBR(retornoRaw):'—';const dataCurta=data&&data!=='—'?(data.slice(0,6)+data.slice(-2)):'—';const retornoCurto=retorno&&retorno!=='—'?(retorno.slice(0,6)+retorno.slice(-2)):'—';const funcao=r.funcao_colaborador||r.funcao||'';const badgeAuto=r.origem_homem_frota?'Homem × Frota':(r.origem_programacao?(programacoesAtivasNaData(dataReferenciaPainel()).some(p=>chavePessoaPeriodo(p)===chavePessoaPeriodo(r))?'Automático':'Histórico'):'Histórico');const temAnexo=!!r.foto_url;return `<div class="record-row ${classeTipo(r.tipo)}${temAnexo?' has-mobile-attachment':''}" data-record-id="${r.id}"><div class="record-cell cell-type"><span class="tag${['Falta não justificada','Falta Não Justificada'].includes(r.tipo)?' tag-falta-farol':''}">${escapar(r.tipo)}</span></div><div class="record-cell cell-person"><strong>${escapar(nomeCompletoRegistro(r))}</strong><small>${[r.matricula,funcao].filter(Boolean).map(escapar).join(' • ')}</small></div><div class="record-cell cell-local">${escapar(r.local||'—')}</div><div class="record-cell cell-date" data-short-date="${escapar(dataCurta)}">${escapar(data||'—')}</div><div class="record-mobile-period"><b>${escapar(dataCurta)}</b><span>→</span><b>${escapar(retornoCurto)}</b></div><div class="record-mobile-return"><span>Retorno</span><b>${escapar(retorno)}</b></div>${temAnexo?`<a class="record-mobile-attachment" href="${escapar(r.foto_url)}" target="_blank" rel="noopener">📎 Anexo</a>`:''}<div class="record-cell cell-detail" title="${escapar(detalheRegistro(r))}">${escapar(detalheRegistro(r)||'—')}</div><div class="record-cell cell-attachment">${temAnexo?`<a class="record-attachment" href="${escapar(r.foto_url)}" target="_blank" rel="noopener">📎 Anexo</a>`:'—'}</div>${acoes?`<div class="record-cell cell-actions"><button class="secondary" data-edit="${r.id}">Editar</button><button class="danger" data-delete="${r.id}">Excluir</button></div><details class="record-mobile-menu"><summary aria-label="Ações do registro">⋮</summary><div><button class="secondary" data-edit="${r.id}">Editar</button><button class="danger" data-delete="${r.id}">Excluir</button></div></details>`:`<div class="record-cell cell-actions"><span class="history-only-badge">${badgeAuto}</span></div><span class="record-mobile-auto">${badgeAuto}</span>`}</div>`}
function tabelaRegistros(lista){return `<div class="records-table"><div class="records-table-head"><div>Tipo</div><div>Colaborador</div><div>Local</div><div>Data</div><div>Motivo / detalhe</div><div>Anexo</div><div>Ações</div></div><div class="records-table-body">${lista.map(r=>linhaRegistro(r,!r.origem_programacao&&!r.origem_homem_frota)).join('')}</div></div>`}
function registrosFiltrados(){
  const q=$('pesquisa').value.toLowerCase().trim(),t=$('filtroTipo').value,l=$('filtroLocal').value,p=$('filtroPeriodo')?.value||'',mostrarTodos=$('mostrarTodosRegistros').checked,data=dataReferenciaPainel();
  // Ativos: usa exatamente a mesma fonte consolidada do Dashboard, incluindo férias automáticas ativas.
  // Todos: histórico até a Data do painel + férias automáticas que ainda estão ativas. Férias futuras ficam apenas em Próximas férias/Programação.
  const baseOriginal=mostrarTodos?registrosConsultaAteData(data):ativosNaData(data);const base=deduplicarRegistros([...baseOriginal,...hfRegistrosPendentes(data)]);
  return base.filter(r=>(!t||r.tipo===t)&&(!l||r.local===l)&&(!p||periodoFechamento(r.inicio)===p)&&(!q||[r.nome,r.nome_completo,r.matricula,r.funcao_colaborador,r.funcao,r.local,r.tipo,r.motivo,r.observacao,r.descricao,r.cid,periodoFechamento(r.inicio)].join(' ').toLowerCase().includes(q))).sort((a,b)=>(b.inicio||'').localeCompare(a.inicio||'')||(b.created_at||'').localeCompare(a.created_at||''));
}
function atualizarFiltroPeriodos(){const el=$('filtroPeriodo');if(!el)return;const atual=el.value;const base=registrosConsultaAteData(dataReferenciaPainel());const periodos=[...new Set(base.map(r=>periodoFechamento(r.inicio)).filter(Boolean))].sort((a,b)=>{const pa=a.slice(0,10).split('/').reverse().join('-'),pb=b.slice(0,10).split('/').reverse().join('-');return pb.localeCompare(pa)});el.innerHTML='<option value="">Todos os períodos</option>'+periodos.map(p=>`<option value="${escapar(p)}">${escapar(p)}</option>`).join('');if(periodos.includes(atual))el.value=atual}
function renderizarRegistros(){if(!temPermissao('registros_ver')){$('listaRegistros').textContent='';$('totalRegistrosExibidos').textContent='';return}atualizarFiltroPeriodos();const lista=registrosFiltrados();$('totalRegistrosExibidos').textContent=`${lista.length} registro(s)`;$('listaRegistros').innerHTML=lista.length?tabelaRegistros(lista):'<div class="empty">Nenhum registro encontrado.</div>'}
function mostrarFoto(url=''){const box=$('fotoPreview'),img=$('fotoPreviewImg');if(url){img.src=url;box.classList.remove('hidden')}else{img.removeAttribute('src');box.classList.add('hidden')}}

function categoriasPadrao(){return Object.entries(MOTIVOS_POR_CATEGORIA).map(([nome,motivos],ordem)=>({id:`padrao-${ordem}`,nome,icone:ICONES_CATEGORIA[nome]||'📁',motivos:[...motivos]}))}
function carregarCategoriasLocais(){let salvo=null;try{salvo=JSON.parse(localStorage.getItem(CATEGORIAS_KEY)||'null')}catch{}categoriasRH=Array.isArray(salvo)&&salvo.length?salvo:categoriasPadrao();normalizarCategoriasRH()}
function normalizarCategoriasRH(){const usados=new Set();categoriasRH=categoriasRH.map((c,i)=>{let id=String(c.id||`cat-${Date.now()}-${i}`);if(usados.has(id))id=`cat-${Date.now()}-${i}-${Math.random().toString(36).slice(2,7)}`;usados.add(id);return{id,nome:String(c.nome||'').trim(),icone:String(c.icone||'📁').trim()||'📁',motivos:[...new Set((Array.isArray(c.motivos)?c.motivos:[]).map(x=>String(x||'').trim()).filter(Boolean))]}}).filter(c=>c.nome&&normalizarTexto(c.nome)!=='outros'&&normalizarTexto(c.nome)!=='eventos');if(!categoriasRH.some(c=>normalizarTexto(c.nome)==='afastamentos')){const padrao=categoriasPadrao().find(c=>c.nome==='Afastamentos');if(padrao){if(usados.has(padrao.id))padrao.id=`cat-${Date.now()}-afastamentos`;usados.add(padrao.id);categoriasRH.splice(Math.min(3,categoriasRH.length),0,padrao)}}if(!categoriasRH.some(c=>normalizarTexto(c.nome)==='falta de mao de obra')){const padrao=categoriasPadrao().find(c=>c.nome==='Falta de mão de obra');if(padrao){if(usados.has(padrao.id))padrao.id=`cat-${Date.now()}-mao-obra`;categoriasRH.push(padrao)}}}
function salvarCategoriasLocais(){normalizarCategoriasRH();localStorage.setItem(CATEGORIAS_KEY,JSON.stringify(categoriasRH));atualizarSelectCategorias();renderizarGestaoCategorias();atualizarTudo();if(usuarioAtual?.administrador){if(!estaOnline()){adicionarFilaOffline({entidade:'categorias',operacao:'update',dados:categoriasRH});$('statusCategorias').textContent='Alteração salva offline. Será sincronizada automaticamente.'}else db.from('xcmg_config').update({categorias_rh:categoriasRH}).eq('id',1).then(({error})=>{if(error){console.error(error);adicionarFilaOffline({entidade:'categorias',operacao:'update',dados:categoriasRH});$('statusCategorias').textContent='Alteração salva neste aparelho e ficou pendente de sincronização.'}else{$('statusCategorias').textContent='Categorias sincronizadas para todos os dispositivos.'}})}}
function atualizarSelectCategorias(){const select=$('categoriaMotivo');if(!select)return;const atual=select.value;select.innerHTML='<option value="">Selecione a categoria</option>'+categoriasRH.map(c=>`<option value="${escapar(c.nome)}">${escapar(c.icone)} ${escapar(c.nome)}</option>`).join('');if(atual&&categoriasRH.some(c=>c.nome===atual))select.value=atual;atualizarListaMotivos()}
function categoriaObj(nome){return categoriasRH.find(c=>c.nome===nome)||null}
function renderizarGestaoCategorias(){const box=$('listaCategoriasAdmin');if(!box)return;if(!usuarioAtual?.administrador){box.innerHTML='';return}const ativo=document.activeElement;if(ativo&&box.contains(ativo)&&ativo.matches('[data-new-motive]'))return;box.innerHTML=categoriasRH.map(c=>`<div class="category-admin-card" data-cat-id="${escapar(c.id)}"><div class="category-admin-head"><div><strong>${escapar(c.icone)} ${escapar(c.nome)}</strong><small>${c.motivos.length} motivo(s)</small></div><div class="category-admin-actions"><button type="button" class="secondary small-button" data-rename-cat>Renomear</button><button type="button" class="danger small-button" data-delete-cat>Excluir</button></div></div><div class="category-motive-chips">${c.motivos.map((m,i)=>`<span>${escapar(m)}<button type="button" title="Editar" data-edit-motive="${i}">✎</button><button type="button" title="Excluir" data-delete-motive="${i}">×</button></span>`).join('')}</div><div class="category-add-motive"><input type="text" data-new-motive placeholder="Novo motivo nesta categoria"><button type="button" class="secondary" data-add-motive>Adicionar motivo</button></div></div>`).join('')}
function exigirAdministrador(){if(usuarioAtual?.administrador)return true;alert('Somente o administrador pode gerenciar categorias e motivos.');return false}
function adicionarCategoria(){if(!exigirAdministrador())return;const nome=$('novaCategoriaNome').value.trim(),icone=$('novaCategoriaIcone').value.trim()||'📁';if(!nome){alert('Informe o nome da categoria.');return}if(categoriasRH.some(c=>normalizarTexto(c.nome)===normalizarTexto(nome))){alert('Essa categoria já existe.');return}categoriasRH.push({id:`cat-${Date.now()}`,nome,icone,motivos:[]});$('novaCategoriaNome').value='';$('novaCategoriaIcone').value='';salvarCategoriasLocais();$('statusCategorias').textContent='Categoria adicionada.'}
function acaoCategoriaAdmin(e){const botao=e.target.closest('button');if(!botao)return;e.preventDefault();e.stopPropagation();if(!exigirAdministrador())return;const card=botao.closest('.category-admin-card'),id=card?.dataset.catId,c=categoriasRH.find(x=>String(x.id)===String(id));if(!c)return;if(botao.hasAttribute('data-rename-cat')){const novo=prompt('Novo nome da categoria:',c.nome);if(!novo||!novo.trim())return;if(categoriasRH.some(x=>x.id!==c.id&&normalizarTexto(x.nome)===normalizarTexto(novo))){alert('Já existe uma categoria com esse nome.');return}c.nome=novo.trim();salvarCategoriasLocais();return}if(botao.hasAttribute('data-delete-cat')){if(!confirm(`Excluir a categoria “${c.nome}” e seus motivos? Os registros antigos serão mantidos.`))return;categoriasRH=categoriasRH.filter(x=>x.id!==c.id);salvarCategoriasLocais();return}if(botao.hasAttribute('data-add-motive')){const input=card.querySelector('[data-new-motive]'),valor=input?.value.trim();if(!valor)return;if(c.motivos.some(m=>normalizarTexto(m)===normalizarTexto(valor))){alert('Esse motivo já existe nesta categoria.');return}c.motivos.push(valor);input.value='';salvarCategoriasLocais();return}if(botao.hasAttribute('data-edit-motive')){const i=Number(botao.dataset.editMotive);if(!Number.isInteger(i)||i<0||i>=c.motivos.length)return;const antigo=c.motivos[i],novo=prompt('Editar motivo:',antigo);if(!novo||!novo.trim())return;c.motivos[i]=novo.trim();salvarCategoriasLocais();return}if(botao.hasAttribute('data-delete-motive')){const i=Number(botao.dataset.deleteMotive);if(!Number.isInteger(i)||i<0||i>=c.motivos.length)return;const motivo=c.motivos[i];if(!confirm(`Excluir o motivo “${motivo}”?`))return;c.motivos.splice(i,1);salvarCategoriasLocais();return}}
function categoriaPorTipo(tipo){
  const t=normalizarTexto(tipo);
  if(t==='ferias'||t==='folga compensada')return 'Férias';
  if(t==='atestado'||t==='atestado medico'||t==='exame periodico')return 'Saúde';
  if(t==='falta nao justificada'||t==='falta justificada')return 'Ausências';
  return 'Outros';
}
function categoriaDoRegistro(r){
  if(r.categoria&&String(r.categoria).trim())return r.categoria;
  const peloMotivo=categoriaPorMotivo(r.motivo,true);
  if(peloMotivo)return peloMotivo;
  return categoriaPorTipo(r.tipo);
}
function atualizarResumoCategorias(ativos){const box=$('resumoCategorias');if(!box)return;const mapa=new Map(categoriasRH.map(c=>[c.nome,{icone:c.icone,total:0}]));ativos.forEach(r=>{const nome=categoriaDoRegistro(r);if(!mapa.has(nome))mapa.set(nome,{icone:'📁',total:0});mapa.get(nome).total++});box.innerHTML=[...mapa.entries()].map(([nome,d])=>`<div class="category-summary-row"><span>${escapar(d.icone)}</span><span>${escapar(nome)}</span><strong>${d.total}</strong></div>`).join('')||'<div class="empty">Nenhuma categoria cadastrada.</div>'}
function categoriaPorMotivo(motivo,semPadrao=false){
  const alvo=normalizarTexto(motivo);
  if(alvo){for(const c of categoriasRH){if(c.motivos.some(m=>normalizarTexto(m)===alvo))return c.nome}}
  return semPadrao?'':'Outros'
}
function tipoPorMotivo(motivo,categoria){const mapa={'Férias':'Férias','Atestado Médico':'Atestado','Exame Periódico':'Atestado','Falta Não Justificada':'Falta não justificada','Desligamento':'Desligamento','Folga compensada':'Folga compensada','Casamento':'Outras justificativas','Falta justificada':'Outras justificativas','Nascimento':'Outras justificativas','Óbito de familiar':'Outras justificativas','Outras justificativas':'Outras justificativas'};if(mapa[motivo])return mapa[motivo];if(categoria==='Férias')return 'Férias';if(categoria==='Saúde')return 'Atestado';if(categoria==='Ausências')return 'Outras justificativas';if(categoria==='Afastamentos')return 'Outras justificativas';return 'Outras justificativas'}
function motivosRH(categoria){const c=categoriaObj(categoria);return c?[...c.motivos].sort((a,b)=>a.localeCompare(b,'pt-BR')):categoriasRH.flatMap(x=>x.motivos)}
function atualizarListaMotivos(){const lista=$('listaMotivosRH'),campo=$('motivo'),categoria=$('categoriaMotivo')?.value||'';if(!lista)return;lista.innerHTML=motivosRH(categoria).map(m=>`<option value="${escapar(m)}"></option>`).join('');if(campo)campo.placeholder=categoria?'Selecione ou digite um motivo':'Primeiro selecione a categoria'}
function salvarMotivoPersonalizado(motivo){motivo=String(motivo||'').trim();const categoria=$('categoriaMotivo')?.value||'';if(!motivo||!categoria)return;const c=categoriaObj(categoria);if(!c||c.motivos.some(x=>normalizarTexto(x)===normalizarTexto(motivo)))return;if(!usuarioAtual?.administrador){alert('Motivo não cadastrado. Somente o administrador pode criar novos motivos.');$('motivo').value='';return}c.motivos.push(motivo);salvarCategoriasLocais();atualizarListaMotivos()}
function ehFaltaMaoObraRegistro(r){return normalizarTexto(r?.categoria)==='falta de mao de obra'||['falta de operador','falta de sinaleiro'].includes(normalizarTexto(r?.motivo))}
function ehFaltaMaoObraForm(){return normalizarTexto($('categoriaMotivo')?.value)==='falta de mao de obra'}
function mostrarOcorrenciaSalvaNoDia(data){const ref=dataISOFlex(data)||hoje();if($('dataPainel'))$('dataPainel').value=podeAlterarDataPainel()?ref:asoToday();visualizacaoOcorrenciasDashboard='dia';abrirPagina('dashboard');atualizarTudo();setTimeout(()=>{$('ocorrenciasAtuais')?.scrollIntoView({behavior:'smooth',block:'center'})},120)}
function atualizarFormularioOcorrenciaEspecial(){const especial=ehFaltaMaoObraForm();document.querySelector('#ocorrencias .form-panel')?.classList.toggle('occurrence-workforce-mode',especial);if(especial){$('fim').value='';$('dias').value='';$('cid').value='';$('atestadoFisico').value='N/A';$('enviadoGrupo').value='N/A';$('foto').value='';mostrarFoto('')}}
function dataHoraRegistro(r){if(!r?.created_at)return'';const d=new Date(r.created_at);return Number.isNaN(d.getTime())?'':d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}
function sincronizarTipoComMotivo(){if($('tipo')&&$('motivo'))$('tipo').value=tipoPorMotivo($('motivo').value,$('categoriaMotivo')?.value)}
function limparForm(){editando=null;fotoAtual={url:'',path:''};removerFotoAtual=false;['nome','matricula','funcaoColaborador','area','funcao','inicio','dias','fim','cid','descricao','observacao'].forEach(id=>$(id).value='');$('foto').value='';$('categoriaMotivo').value='';$('motivo').value='';$('tipo').value='Outras justificativas';atualizarListaMotivos();$('local').value='';$('atestadoFisico').value='N/A';$('enviadoGrupo').value='N/A';mostrarFoto('');$('btnSalvar').textContent='Adicionar registro';$('btnCancelar').classList.add('hidden');$('formTitle').textContent='Adicionar ocorrência';atualizarFormularioOcorrenciaEspecial()}

async function carregarNuvem(silencioso=false){if(carregando)return;if(!estaOnline()){carregarCacheOffline();return}carregando=true;if(!silencioso)statusNuvem('Sincronizando...');try{const cacheRegs=lerLocal(REG_KEY,[]);const [{data:regs,error:er},{data:cfg,error:ec},{data:cols,error:ecl}]=await Promise.all([db.from('xcmg_registros').select('*').order('created_at',{ascending:true}),db.from('xcmg_config').select('*').eq('id',1).maybeSingle(),db.from('xcmg_colaboradores').select('*').order('nome_exibicao',{ascending:true})]);if(er)throw er;if(ec)throw ec;if(ecl)throw ecl;vpCarregarRegras(cfg);const regsNuvem=(regs||[]).map(r=>({id:r.id,tipo:r.tipo,categoria:r.categoria||'',motivo:r.motivo||'',nome:r.nome,nome_completo:r.nome_completo||'',matricula:r.matricula||'',funcao_colaborador:r.funcao_colaborador||'',area:r.area||'',funcao:r.funcao||'',local:r.local||'',inicio:r.inicio||'',fim:r.fim||'',cid:r.cid||'',descricao:r.descricao||'',atestado_fisico:r.atestado_fisico||'N/A',enviado_grupo:r.enviado_grupo||'N/A',observacao:r.observacao||'',foto_url:r.foto_url||'',foto_path:r.foto_path||'',created_at:r.created_at||''}));registros=regsNuvem.length?regsNuvem:(Array.isArray(cacheRegs)?cacheRegs:[]);const colsNuvem=Array.isArray(cols)?cols:[];colaboradores=colsNuvem;config=cfg?{turma:cfg.turma,efetivoTotal:cfg.efetivo_total,nomeSistema:cfg.nome_sistema,desenvolvedor:cfg.desenvolvedor,estiloSimbolos:cfg.estilo_simbolos,periodosFechamento:Array.isArray(cfg.periodos_fechamento)?cfg.periodos_fechamento:lerLocal(CFG_KEY,{})?.periodosFechamento||[]}:{...PADRAO,...lerLocal(CFG_KEY,{})};normalizarPeriodosFechamento();if(Array.isArray(cfg?.categorias_rh)&&cfg.categorias_rh.length){categoriasRH=cfg.categorias_rh;normalizarCategoriasRH();localStorage.setItem(CATEGORIAS_KEY,JSON.stringify(categoriasRH));atualizarSelectCategorias();renderizarGestaoCategorias()}if(colaboradores.length)gravarLocal(COL_KEY,colaboradores);if(registros.length)gravarLocal(REG_KEY,registros);await carregarAjustesCiclosFerias();const feriasOk=await carregarProgramacaoFeriasNuvem();if(!feriasOk&&!programacaoFerias.length)reconstruirProgramacaoFeriasDosRegistros();if(typeof migrarDadosLocaisSeNecessario==='function')await migrarDadosLocaisSeNecessario();carregarConfig();salvarCacheLocal();atualizarTudo();statusNuvem(feriasOk?'Sincronizado':'Férias: sincronização indisponível',!feriasOk)}catch(e){console.error(e);carregarCacheOffline();if(!silencioso&&estaOnline())console.warn('A nuvem não respondeu. Dados locais carregados.')}finally{carregando=false}}
function iniciarRealtime(){if(!estaOnline())return;if(canalRealtime)db.removeChannel(canalRealtime);canalRealtime=db.channel('xcmg-publico').on('postgres_changes',{event:'*',schema:'public',table:'xcmg_registros'},()=>carregarNuvem(true)).on('postgres_changes',{event:'*',schema:'public',table:'xcmg_config'},()=>carregarNuvem(true)).on('postgres_changes',{event:'*',schema:'public',table:'xcmg_colaboradores'},()=>{if(!importandoColaboradores)carregarColaboradores().catch(console.error)}).on('postgres_changes',{event:'*',schema:'public',table:'xcmg_ferias_direitos'},()=>carregarDireitosFerias().then(()=>atualizarTudo()).catch(console.error)).on('postgres_changes',{event:'*',schema:'public',table:FERIAS_TABLE},()=>carregarProgramacaoFeriasNuvem().then(()=>atualizarTudo()).catch(console.error)).subscribe()}

async function enviarFoto(file){if(!file)return fotoAtual;if(!file.type.startsWith('image/'))throw new Error('Selecione um arquivo de imagem.');if(file.size>5*1024*1024)throw new Error('A foto deve ter no máximo 5 MB.');const ext=(file.name.split('.').pop()||'jpg').replace(/[^a-zA-Z0-9]/g,'').toLowerCase();const path=`ocorrencias/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;const {error}=await db.storage.from('xcmg-ocorrencias').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});if(error)throw error;const {data}=db.storage.from('xcmg-ocorrencias').getPublicUrl(path);return{url:data.publicUrl,path}}
async function salvarRegistro(){if(editando){if(!exigirPermissao('registros_editar'))return}else if(!exigirPermissao('ocorrencias_cadastrar'))return;const especial=ehFaltaMaoObraForm();const nome=$('nome').value.trim();if(!especial&&!nome){alert('Selecione o colaborador.');$('nome').focus();return}if(especial&&!$('funcao').value.trim()){alert('Informe o equipamento.');$('funcao').focus();return}const inicio=$('inicio').value,fim=especial?'':$('fim').value;if(especial&&!inicio){alert('Informe a data da ocorrência.');$('inicio').focus();return}if(inicio&&fim&&fim<inicio){alert('A data final não pode ser anterior à data inicial.');return}const estavaEditando=Boolean(editando),arquivo=$('foto').files[0];$('btnSalvar').disabled=true;statusNuvem(arquivo?'Enviando foto...':'Salvando...');try{if(!estaOnline()&&arquivo){alert('A ocorrência será salva offline sem a foto. Anexe a foto depois que a internet voltar.')}let foto=removerFotoAtual?{url:'',path:''}:fotoAtual;if(arquivo&&estaOnline())foto=await enviarFoto(arquivo);const colaborador=colaboradorSelecionado();const categoriaInformada=$('categoriaMotivo').value;if(!categoriaInformada){alert('Selecione a categoria do motivo.');$('categoriaMotivo').focus();return}const motivoInformado=$('motivo').value.trim();if(!motivoInformado){alert('Informe o motivo da ocorrência.');$('motivo').focus();return}salvarMotivoPersonalizado(motivoInformado);sincronizarTipoComMotivo();const nomeCompleto=especial?motivoInformado:organizarNome(colaborador?.nome_completo||registros.find(r=>String(r.id)===String(editando))?.nome_completo||nome);const dados={tipo:$('tipo').value,categoria:categoriaInformada,motivo:motivoInformado,nome:nomeCompleto,nome_completo:nomeCompleto,matricula:$('matricula').value.trim(),funcao_colaborador:$('funcaoColaborador').value.trim(),area:$('area').value.trim(),funcao:especial?$('funcao').value.trim():(registros.find(r=>String(r.id)===String(editando))?.funcao||''),local:$('area').value.trim()||$('local').value||registros.find(r=>String(r.id)===String(editando))?.local||'',inicio:inicio||null,fim:fim||null,cid:$('cid').value.trim(),descricao:$('descricao').value.trim(),atestado_fisico:$('atestadoFisico').value,enviado_grupo:$('enviadoGrupo').value,observacao:$('observacao').value.trim(),foto_url:foto.url||'',foto_path:foto.path||''};if(!estaOnline()){if(editando){const i=registros.findIndex(r=>String(r.id)===String(editando));if(i>=0)registros[i]={...registros[i],...dados};if(!String(editando).startsWith('local-'))adicionarFilaOffline({entidade:'registro',operacao:'update',id:editando,dados})}else{const idLocal=`local-reg-${Date.now()}`;registros.push({...dados,id:idLocal,created_at:new Date().toISOString()});adicionarFilaOffline({entidade:'registro',operacao:'insert',dados:{...dados,id_local:idLocal}})}salvarCacheLocal();$('statusForm').textContent=estavaEditando?'Registro atualizado offline.':'Registro salvo offline. Será sincronizado quando a internet voltar.';const dataRegistroSalvo=inicio||hoje();limparForm();mostrarOcorrenciaSalvaNoDia(dataRegistroSalvo);return}let erro;if(editando){({error:erro}=await db.from('xcmg_registros').update(dados).eq('id',editando))}else{({error:erro}=await db.from('xcmg_registros').insert(dados))}if(erro)throw erro;if((arquivo||removerFotoAtual)&&fotoAtual.path&&fotoAtual.path!==foto.path)await db.storage.from('xcmg-ocorrencias').remove([fotoAtual.path]);if(inicio)$('dataPainel').value=inicio;else if(!$('dataPainel').value)$('dataPainel').value=hoje();$('statusForm').textContent=estavaEditando?'Registro atualizado e sincronizado.':'Registro adicionado e sincronizado.';const dataRegistroSalvo=inicio||hoje();limparForm();await carregarNuvem(true);mostrarOcorrenciaSalvaNoDia(dataRegistroSalvo);setTimeout(()=>$('statusForm').textContent='',3000)}catch(e){console.error(e);alert(e.message||'Não foi possível salvar o registro.')}finally{$('btnSalvar').disabled=false;if(estaOnline())statusNuvem('Sincronizado')}}
function editar(id){const r=registros.find(x=>String(x.id)===String(id));if(!r)return;editando=r.id;fotoAtual={url:r.foto_url||'',path:r.foto_path||''};removerFotoAtual=false;$('categoriaMotivo').value=r.categoria||categoriaPorMotivo(r.motivo||'');atualizarListaMotivos();$('motivo').value=r.motivo||'';$('tipo').value=r.tipo||tipoPorMotivo(r.motivo||'',$('categoriaMotivo').value);$('nome').value=nomeCompletoRegistro(r)||r.nome||'';$('matricula').value=r.matricula||'';$('funcaoColaborador').value=r.funcao_colaborador||'';$('area').value=r.area||'';$('funcao').value=r.funcao||'';$('local').value=r.local||'';$('inicio').value=r.inicio||'';$('fim').value=r.fim||'';atualizarDiasPorPeriodo();$('cid').value=r.cid||'';$('descricao').value=r.descricao||'';$('atestadoFisico').value=r.atestado_fisico||'N/A';$('enviadoGrupo').value=r.enviado_grupo||'N/A';$('observacao').value=r.observacao||'';$('foto').value='';mostrarFoto(fotoAtual.url);$('btnSalvar').textContent='Salvar alteração';$('btnCancelar').classList.remove('hidden');$('formTitle').textContent='Editar ocorrência';atualizarFormularioOcorrenciaEspecial();abrirPagina('ocorrencias')}
async function excluir(id){if(!confirm('Deseja excluir este registro?'))return;const r=registros.find(x=>String(x.id)===String(id));if(!estaOnline()||String(id).startsWith('local-')){registros=registros.filter(x=>String(x.id)!==String(id));if(!String(id).startsWith('local-'))adicionarFilaOffline({entidade:'registro',operacao:'delete',id});salvarCacheLocal();atualizarTudo();return}const {error}=await db.from('xcmg_registros').delete().eq('id',id);if(error){alert('Não foi possível excluir o registro.');return}if(r&&r.foto_path)await db.storage.from('xcmg-ocorrencias').remove([r.foto_path]);await carregarNuvem(true)}
function configurarFiltrosWhatsApp(){
 const lista=$('waMotivosLista');if(!lista)return;
 lista.innerHTML=CATS.map((cat,i)=>`<label><input type="checkbox" class="wa-motivo-check" value="${cat}" checked> ${cat==='Atestado'?'Atestado médico':cat}</label>`).join('');
 const atualizar=()=>{limparCompartilhamentoAtestados();if(!pdfAtestadosEmGeracao)$('statusPdfAtestados').textContent='';const n=lista.querySelectorAll('input:checked').length;$('waMotivosResumo').textContent=n===CATS.length?'Motivos: todos selecionados':`Motivos: ${n} selecionado(s)`;atualizarResumoPdfAtestados()};
 lista.addEventListener('change',atualizar);
 $('waMarcarTodos').addEventListener('click',()=>{lista.querySelectorAll('input').forEach(x=>x.checked=true);atualizar()});
 $('waLimparMotivos').addEventListener('click',()=>{lista.querySelectorAll('input').forEach(x=>x.checked=false);atualizar()});
 const ref=dataReferenciaPainel();$('waDataInicio').value=ref;$('waDataFim').value=ref;
 $('waDataInicio').addEventListener('change',atualizar);
 $('waDataFim').addEventListener('change',atualizar);
 atualizar();
}
function ehAtestadoMedicoWhatsApp(r){
 const motivo=normalizarTexto(r?.motivo),tipo=normalizarTexto(r?.tipo);
 return motivo==='atestado medico'||motivo==='atestado'||(!motivo&&['atestado','atestado medico'].includes(tipo));
}
// v6.13.20 — férias do WhatsApp seguem a Relação de Férias do Efetivo ATIVO.
function feriasWhatsAppNoPeriodo(inicio,fim){
 const lista=[];
 for(const r of programacoesFeriasEfetivoAtivo()){
  const de=dataISOFlex(r.inicio),ate=dataISOFlex(r.fim)||somarDiasInclusivosISO(de,r.dias||30);
  if(!de||!ate||ate<de||de>fim||ate<inicio)continue;
  if([r.status,r.status_aprovacao].some(s=>['cancelado','excluido'].includes(normalizarTexto(s))))continue;
  // Avalia o dia de interseção, não o dia atual: intervalos passados/confirmados também funcionam.
  const referencia=de>inicio?de:inicio;
  if(statusFeriasControle(r,referencia)!=='EM FÉRIAS')continue;
  const item=programacaoComoRegistro({...r,inicio:de,fim:ate});
  if(item)lista.push(item);
 }
 return lista;
}
function dadosWhatsApp(){
 if(!temPermissao('whatsapp_gerar'))return {erro:'Você não possui permissão para gerar relatórios.'};
 const inicio=$('waDataInicio')?.value||dataReferenciaPainel();
 const fim=$('waDataFim')?.value||inicio;
 const escolhidos=[...document.querySelectorAll('.wa-motivo-check:checked')].map(x=>x.value);
 if(!inicio||!fim||fim<inicio)return {erro:'Informe um período válido.'};
 if(!escolhidos.length)return {erro:'Selecione pelo menos um motivo.'};
 // Não misturar ocorrências manuais/espelhos antigos de férias com a programação oficial.
 const manuais=registrosManuais().filter(r=>normalizarTexto(r.tipo)!=='ferias');
 const ferias=escolhidos.includes('Férias')?feriasWhatsAppNoPeriodo(inicio,fim):[];
 const todas=[...manuais,...ferias]
  .map(r=>ehAtestadoMedicoWhatsApp(r)?{...r,tipo:'Atestado'}:r);
 const candidatos=todas.filter(r=>escolhidos.includes(r.tipo)&&((dataISOFlex(r.inicio)||dataISOFlex(r.data)||'9999-12-31')<=fim)&&((dataISOFlex(r.fim)||dataISOFlex(r.inicio)||dataISOFlex(r.data)||'0000-01-01')>=inicio));
 const unicos=deduplicarRegistros(candidatos);
 const grupos=escolhidos.map(cat=>({cat,itens:unicos.filter(r=>r.tipo===cat).sort((a,b)=>(dataISOFlex(b.inicio)||'').localeCompare(dataISOFlex(a.inicio)||''))}));
 return {inicio,fim,escolhidos,candidatos,unicos,grupos};
}
// v6.12.86 — padrão corporativo do módulo WhatsApp.
function campoMensagemWhatsApp(valor){
 return String(valor??'').replace(/\s+/g,' ').trim();
}
function turmaMensagemWhatsApp(turma=config.turma){
 const sufixo=campoMensagemWhatsApp(turma).replace(/^(?:turma(?:\s*[-–—:]\s*|\s+|$))+/i,'').trim();
 return 'TURMA '+(sufixo||'D').toLocaleUpperCase('pt-BR');
}
function colaboradorMensagemWhatsApp(r){
 // Prioriza vínculo inequívoco por matrícula. Se há homônimos, não escolhe um cargo arbitrário.
 const lista=Array.isArray(colaboradores)?colaboradores:[];
 const mat=campoMensagemWhatsApp(r?.matricula);
 const nome=normalizarTexto(campoMensagemWhatsApp(r?.nome_completo||r?.nome));
 if(mat){
  const porMatricula=lista.filter(c=>campoMensagemWhatsApp(c.matricula)===mat);
  if(porMatricula.length===1)return porMatricula[0];
  if(porMatricula.length>1){
   const exatos=porMatricula.filter(c=>normalizarTexto(campoMensagemWhatsApp(c.nome_completo))===nome);
   return exatos.length===1?exatos[0]:null;
  }
 }
 if(!nome)return null;
 // Um cadastro com outra matrícula nunca substitui a identificação expressa do registro.
 const admissiveis=lista.filter(c=>!mat||!campoMensagemWhatsApp(c.matricula)||campoMensagemWhatsApp(c.matricula)===mat);
 const completos=admissiveis.filter(c=>normalizarTexto(campoMensagemWhatsApp(c.nome_completo))===nome);
 if(completos.length)return completos.length===1?completos[0]:null;
 const exibicao=admissiveis.filter(c=>normalizarTexto(campoMensagemWhatsApp(c.nome_exibicao))===nome);
 return exibicao.length===1?exibicao[0]:null;
}
function abreviarFuncaoWhatsApp(valor){
 const limpa=campoMensagemWhatsApp(valor);
 if(!limpa||['-','--','n/a','nao informado','nao informada','funcao nao informada'].includes(normalizarTexto(limpa)))return 'Função não informada';
 // Conserva a especialidade e a graduação (I/II/III, capacidade, siglas) da função cadastrada.
 const prefixos={
  'operador':'Op.','operadora':'Op.','operador(a)':'Op.','op':'Op.',
  'motorista':'Mot.','mot':'Mot.',
  'tecnico':'Téc.','tecnica':'Téc.','tecnico(a)':'Téc.','tec':'Téc.',
  'supervisor':'Sup.','supervisora':'Sup.','supervisor(a)':'Sup.','sup':'Sup.',
  'coordenador':'Coord.','coordenadora':'Coord.','coordenador(a)':'Coord.','coord':'Coord.',
  'auxiliar':'Aux.','aux':'Aux.',
  'assistente':'Assist.','assist':'Assist.',
  'encarregado':'Enc.','encarregada':'Enc.','encarregado(a)':'Enc.','enc':'Enc.',
  'mecanico':'Mec.','mecanica':'Mec.','mecanico(a)':'Mec.','mec':'Mec.',
  'eletricista':'Eletr.','eletr':'Eletr.',
  'inspetor':'Insp.','inspetora':'Insp.','inspetor(a)':'Insp.','insp':'Insp.'
 };
 const preposicoes=new Set(['de','da','das','do','dos','e','em','com','para']);
 const siglas=new Set(['SSMA','SSO','SESMT','RH','DP','PCM','PCP','TST','SST','HSE','EPI','EPC','DSS','RAC','TI','CIPA','CFTV','CRM','NR','CNH','ASO','PGR','S11D','XCMG','RIP','CMM','P&H']);
 const partes=limpa.split(' ');
 const pref=prefixos[normalizarTexto(partes[0]).replace(/\.$/,'')];
 if(pref){
  partes.shift();
  if(partes.length&&preposicoes.has(normalizarTexto(partes[0])))partes.shift();
 }
 function formatarPalavra(p,i){
  const chave=normalizarTexto(p);
  const maiuscula=p.toLocaleUpperCase('pt-BR');
  if(siglas.has(maiuscula)||/^(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)$/.test(maiuscula)||/\d/.test(p))return maiuscula;
  if(i>0&&preposicoes.has(chave))return p.toLocaleLowerCase('pt-BR');
  return p.charAt(0).toLocaleUpperCase('pt-BR')+p.slice(1).toLocaleLowerCase('pt-BR');
 }
 const complemento=partes.map(formatarPalavra).join(' ');
 return pref?[pref,complemento].filter(Boolean).join(' '):complemento;
}
function detalhesProfissionaisMensagemWhatsApp(r){
 if(ehFaltaMaoObraRegistro(r)||r?.origem_homem_frota){
  // Falta de mão de obra representa uma posição/equipamento, não um colaborador.
  const dados=[];
  const funcao=campoMensagemWhatsApp(r?.funcao_colaborador);
  const tag=campoMensagemWhatsApp(r?.funcao||r?.equipamento);
  if(funcao)dados.push(abreviarFuncaoWhatsApp(funcao));
  if(tag)dados.push('Equip.: '+tag.toLocaleUpperCase('pt-BR'));
  const area=campoMensagemWhatsApp(r?.local||r?.area).toLocaleUpperCase('pt-BR');
  if(area)dados.push(area);
  return dados.join(' | ');
 }
 const c=colaboradorMensagemWhatsApp(r);
 const fontes=[c?.funcao,r?.funcao_colaborador,r?.funcao];
 const informada=fontes.find(f=>abreviarFuncaoWhatsApp(f)!=='Função não informada');
 const funcao=abreviarFuncaoWhatsApp(informada);
 // A área da ocorrência tem prioridade histórica; o efetivo só completa o que não foi registrado.
 const area=campoMensagemWhatsApp(r?.local||r?.area||c?.area).toLocaleUpperCase('pt-BR');
 return [funcao,area].filter(Boolean).join(' | ');
}
function formatarMensagemWhatsApp(dados){
 const {inicio,fim,unicos,grupos}=dados;
 const formatarCurta=d=>{const iso=dataISOFlex(d);return iso?dataBR(iso).slice(0,5):''};
 let txt=`*CONTROLE DE REGISTROS | ${turmaMensagemWhatsApp()}*\nPeríodo: ${dataBR(inicio)} a ${dataBR(fim)}`;
 grupos.forEach(({cat,itens})=>{
  if(!itens.length)return;
  txt+=`\n\n*${cat==='Atestado'?'ATESTADOS MÉDICOS':cat.toLocaleUpperCase('pt-BR')} (${itens.length})*`;
  itens.forEach((r,i)=>{
   const nome=campoMensagemWhatsApp(nomeCompletoRegistro(r))||'Colaborador não informado';
   const de=dataISOFlex(r.inicio)||dataISOFlex(r.data),ate=dataISOFlex(r.fim)||de;
   const datas=de===ate?formatarCurta(de):`${formatarCurta(de)} a ${formatarCurta(ate)}`;
   const dias=de&&ate?diasInclusivosISO(de,ate):null;
   const profissional=detalhesProfissionaisMensagemWhatsApp(r);
   const periodo=[datas,dias?dias+' '+(dias===1?'dia':'dias'):''].filter(Boolean).join(' | ');
   txt+=`\n\n*${i+1}. ${nome}*`;
   if(profissional)txt+=`\n${profissional}`;
   if(periodo)txt+=`\n${periodo}`;
  });
 });
 if(!unicos.length)txt+='\n\nNenhum registro encontrado para os filtros selecionados.';
 return txt+'\n\n─────────────────\n_Gerado por XCMG CONNECT_';
}
function gerarMensagem(){
 const dados=dadosWhatsApp();
 if(dados.erro){$('statusMensagem').textContent=dados.erro;$('mensagemGerada').textContent='';atualizarResumoPdfAtestados(dados);return ''}
 $('statusMensagem').textContent='';
 const txt=formatarMensagemWhatsApp(dados);
 $('mensagemGerada').textContent=txt;atualizarResumoPdfAtestados(dados);return txt;
}

// v6.12.82 — Exportação de atestados, usando a mesma seleção e ordem do WhatsApp.
let pdfAtestadosEmGeracao=false;
function podeGerarPdfAtestados(usuario=usuarioAtual){return Boolean(usuario&&String(usuario.token||'').trim()&&(usuario.administrador||['whatsapp_gerar','registros_ver','ocorrencias_fotos'].every(p=>permissoesEfetivas(usuario).includes(p))))}
function chaveAnexoAtestado(r){return String(r.foto_path||r.foto_url||'').trim()}
function selecionarAtestadosPdf(dados){
 if(dados.erro||!dados.escolhidos.includes('Atestado'))return {registros:[],anexos:[],semAnexo:[]};
 const porChave=new Map();
 for(const r of dados.candidatos.filter(ehAtestadoMedicoWhatsApp)){
  const chave=chavePessoaPeriodo(r);
  if(!porChave.has(chave))porChave.set(chave,[]);
  porChave.get(chave).push(r);
 }
 const itens=dados.grupos.find(g=>g.cat==='Atestado')?.itens||[];
 const registros=[],anexos=[],semAnexo=[],vistos=new Set();
 for(const r of itens){
  const medicos=porChave.get(chavePessoaPeriodo(r));
  if(!medicos?.length)continue; // Exame periódico e outros motivos não entram no PDF.
  registros.push(medicos[0]);
  const comAnexo=medicos.filter(x=>chaveAnexoAtestado(x));
  if(!comAnexo.length){semAnexo.push(medicos[0]);continue}
  for(const a of comAnexo){
   const chave=chaveAnexoAtestado(a);
   if(vistos.has(chave))continue;
   vistos.add(chave);anexos.push(a);
  }
 }
 return {registros,anexos,semAnexo};
}
function atualizarResumoPdfAtestados(dados){
 const b=$('btnPdfAtestados'),info=$('waAtestadosInfo'),status=$('statusPdfAtestados');
 if(!b||!info||!status)return;
 const permitido=podeGerarPdfAtestados();
 [b,info,status].forEach(el=>el.classList.toggle('hidden',!permitido));
 if(!permitido){info.textContent='';status.textContent='';limparCompartilhamentoAtestados();return}
 atualizarBotaoCompartilhamentoAtestados();
 if(pdfAtestadosEmGeracao)return;
 // Eventos de change também chamam esta função: só reutilizar um objeto com a seleção.
 if(!dados||(!dados.erro&&!dados.escolhidos))dados=dadosWhatsApp();
 if(atestadosParaCompartilhar&&!compartilhamentoAtestadosValido(atestadosParaCompartilhar,dados)){
  limparCompartilhamentoAtestados();if(!compartilhamentoAtestadosEmCurso)status.textContent='A seleção mudou. Prepare os atestados novamente.';
 }
 b.disabled=compartilhamentoAtestadosEmCurso;
 if(dados.erro){info.textContent=dados.erro;return}
 if(!dados.escolhidos.includes('Atestado')){info.textContent='Marque Atestado médico nos motivos para exportar.';return}
 const {anexos,semAnexo,registros}=selecionarAtestadosPdf(dados);
 info.textContent=!registros.length?'Nenhum atestado médico no período selecionado.':`${anexos.length} ${anexos.length===1?'atestado anexado disponível':'atestados anexados disponíveis'}${semAnexo.length?' • '+semAnexo.length+' ocorrência(s) sem anexo':''}.`;
}
function caminhoAtestadoOriginal(r){
 const base=new URL(SUPABASE_URL).origin;
 const prefixo='/storage/v1/object/public/xcmg-ocorrencias/';
 const validar=caminho=>{
  const partes=String(caminho||'').split('/');
  if(partes.some(p=>!p||p==='.'||p==='..'||p.includes('\\')||p.includes('\0')))throw new Error('Caminho inválido.');
  return partes.join('/');
 };
 const informado=String(r.foto_path||'').trim();
 if(informado)return validar(informado);
 const url=new URL(String(r.foto_url||''));
 if(url.origin!==base||url.protocol!=='https:'||!url.pathname.startsWith(prefixo))throw new Error('Anexo fora do armazenamento de ocorrências.');
 return validar(url.pathname.slice(prefixo.length).split('/').map(decodeURIComponent).join('/'));
}
function urlAtestadoOriginal(r){
 // Mesmo link de armazenamento já empregado no cadastro e na consulta de ocorrências.
 const base=new URL(SUPABASE_URL).origin;
 const prefixo='/storage/v1/object/public/xcmg-ocorrencias/';
 return base+prefixo+caminhoAtestadoOriginal(r).split('/').map(encodeURIComponent).join('/');
}
async function baixarAtestadoOriginal(r,sessaoValida){
 const url=urlAtestadoOriginal(r);
 const caminho=caminhoAtestadoOriginal(r);
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),20000);
 let falha;
 try{
  const resposta=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
  if(!resposta.ok){const erro=new Error('Anexo indisponível.');erro.status=resposta.status;throw erro}
  const blob=await resposta.blob();
  if(!blob.size)throw new Error('Anexo vazio.');
  return blob;
 }catch(erro){falha=erro}
 finally{clearTimeout(timer)}
 // Se a recuperação pelo link não funcionar, tenta o mesmo arquivo pelo cliente Storage já utilizado pelo aplicativo.
 // Não consulta uma nova sessão RPC e não altera as regras de acesso do bucket.
 if(!sessaoValida()||!db?.storage?.from)throw falha;
 let prazo;
 try{
  const pedido=db.storage.from('xcmg-ocorrencias').download(caminho);
  const {data,error}=await Promise.race([pedido,new Promise((_,reject)=>{prazo=setTimeout(()=>reject(new Error('Tempo de download excedido.')),20000)})]);
  if(error||!data?.size){
   if(error){const e=new Error('O armazenamento não disponibilizou o anexo.');e.status=Number(error.statusCode||error.status)||undefined;throw e}
   throw falha;
  }
  return data;
 }finally{clearTimeout(prazo)}
}
// v6.12.91 — compartilha a mensagem visível e o PDF original em uma operação, sem download.
const NOME_PDF_ATESTADOS='ATESTADOS MÉDICOS.pdf';
let atestadosParaCompartilhar=null,temporizadorCompartilhamento=null,compartilhamentoAtestadosEmCurso=false;
function chaveCompartilhamentoAtestados(dados){
 if(dados.erro||!dados.escolhidos.includes('Atestado'))return '';
 const selecao=selecionarAtestadosPdf(dados);
 const campos=r=>[r.id??'',nomeCompletoRegistro(r),r.inicio||r.data||'',r.fim||'',r.local||r.area||'',r.tipo||'',r.motivo||'',r.foto_path||'',r.foto_url||'',r.updated_at||''];
 return JSON.stringify([dados.inicio,dados.fim,dados.escolhidos,formatarMensagemWhatsApp(dados),dados.grupos.map(g=>[g.cat,g.itens.map(campos)]),selecao.anexos.map(campos),selecao.semAnexo.map(campos)]);
}
function compartilhamentoAtestadosValido(pronto=atestadosParaCompartilhar,dados=null){
 return Boolean(pronto&&usuarioAtual===pronto.sessao&&usuarioAtual?.token===pronto.token&&podeGerarPdfAtestados()&&Date.now()<pronto.expira&&pronto.chave===chaveCompartilhamentoAtestados(dados||dadosWhatsApp()));
}
function atualizarBotaoCompartilhamentoAtestados(){
 const b=$('btnCompartilharAtestados');if(!b)return;
 const permitido=podeGerarPdfAtestados();
 b.classList.toggle('hidden',!permitido);
 $('waLegendaAviso')?.classList.toggle('hidden',!permitido);
 b.disabled=!permitido||pdfAtestadosEmGeracao||compartilhamentoAtestadosEmCurso;
 if(pdfAtestadosEmGeracao){b.textContent='Preparando PDF...';return}
 if(compartilhamentoAtestadosEmCurso){b.textContent='Compartilhando...';return}
 b.textContent=atestadosParaCompartilhar?'Compartilhar agora':'Compartilhar mensagem + PDF';
}
function limparCompartilhamentoAtestados(){
 atestadosParaCompartilhar=null;
 if(temporizadorCompartilhamento)clearTimeout(temporizadorCompartilhamento);
 temporizadorCompartilhamento=null;
 atualizarBotaoCompartilhamentoAtestados();
}
function baixarArquivoAtestados(blob){
 const url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=NOME_PDF_ATESTADOS;document.body.appendChild(a);
 try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
}
function suporteCompartilhamentoAtestados(){
 return typeof File==='function'&&typeof navigator.share==='function'&&typeof navigator.canShare==='function';
}
function informarCompartilhamentoPronto(pronto){
 $('statusPdfAtestados').textContent=pronto.resumo+' Mensagem e PDF prontos. Clique em Compartilhar agora, escolha WhatsApp e confira o texto e o arquivo antes de enviar.';
}
function dadosCompartilhamentoAtestados(pronto){
 return {text:pronto.mensagem,files:[pronto.arquivo]};
}
function podeCompartilharPdfAtestados(pronto){
 try{return suporteCompartilhamentoAtestados()&&navigator.canShare(dadosCompartilhamentoAtestados(pronto))===true}catch(_){return false}
}
async function executarCompartilhamentoAtestados(pronto){
 if(compartilhamentoAtestadosEmCurso)return;
 if(!compartilhamentoAtestadosValido(pronto)){
  limparCompartilhamentoAtestados();
  $('statusPdfAtestados').textContent='A seleção ou sessão mudou. Prepare os atestados novamente.';return;
 }
 const status=$('statusPdfAtestados'),b=$('btnPdfAtestados');
 const mesmaSessao=()=>usuarioAtual===pronto.sessao&&usuarioAtual?.token===pronto.token&&podeGerarPdfAtestados();
 if(!podeCompartilharPdfAtestados(pronto)){
  limparCompartilhamentoAtestados();
  status.textContent='Este navegador não aceita compartilhar mensagem e PDF diretamente. Nenhum download foi iniciado. Use Copiar texto e Baixar PDF de atestados para anexar na conversa.';return;
 }
 compartilhamentoAtestadosEmCurso=true;if(b)b.disabled=true;atualizarBotaoCompartilhamentoAtestados();
 try{
  // O WhatsApp recebe texto e arquivo no mesmo seletor. O destinatário decide a apresentação,
  // que pode ser em dois blocos consecutivos. Não é possível forçar o campo de legenda.
  if(atestadosParaCompartilhar!==pronto||!compartilhamentoAtestadosValido(pronto))return;
  if(navigator.userActivation?.isActive===false){informarCompartilhamentoPronto(pronto);return}
  status.textContent='Escolha WhatsApp no seletor, confira a mensagem e o PDF e confirme uma única vez. O WhatsApp pode apresentar o texto e o arquivo em dois blocos. Nenhum download foi iniciado.';
  await navigator.share(dadosCompartilhamentoAtestados(pronto));
  if(mesmaSessao()&&atestadosParaCompartilhar===pronto){
   status.textContent=pronto.resumo+' Mensagem e PDF oferecidos ao compartilhamento, sem download. Confira o texto, o arquivo e o destinatário antes de enviar.'+(pronto.parcial?' Atenção: o PDF é parcial.':'');
   limparCompartilhamentoAtestados();
  }
 }catch(erro){
  if(mesmaSessao()&&atestadosParaCompartilhar===pronto){
   // Nunca iniciar download nem abrir WhatsApp Web como efeito de uma falha.
   status.textContent=erro?.name==='AbortError'
    ?'Compartilhamento cancelado ou não disponível. Nenhum download iniciado. Se o WhatsApp não aparecer entre os aplicativos, use Baixar PDF de atestados.'
    :erro?.name==='NotAllowedError'
    ?'O navegador não autorizou o compartilhamento. Clique em Compartilhar agora para tentar novamente. Nenhum download iniciado.'
    :'Não foi possível compartilhar diretamente. Nenhum download iniciado. Tente novamente ou use Baixar PDF de atestados.';
  }
 }
 finally{
  compartilhamentoAtestadosEmCurso=false;if(b)b.disabled=pdfAtestadosEmGeracao||!podeGerarPdfAtestados();atualizarBotaoCompartilhamentoAtestados();
 }
}
async function compartilharPdfMensagem(){
 if(pdfAtestadosEmGeracao||compartilhamentoAtestadosEmCurso)return;
 if(!podeGerarPdfAtestados()){alert('Você não possui permissão para exportar os atestados médicos.');return}
 if(!suporteCompartilhamentoAtestados()){
  $('statusPdfAtestados').textContent='O navegador não oferece compartilhamento direto de arquivos. Nenhum download foi iniciado. Se desejar, use Baixar PDF de atestados.';return;
 }
 if(atestadosParaCompartilhar){
  if(compartilhamentoAtestadosValido())return executarCompartilhamentoAtestados(atestadosParaCompartilhar);
  limparCompartilhamentoAtestados();
 }
 const pronto=await gerarPdfAtestados('compartilhar');
 if(!pronto)return;
 if(!compartilhamentoAtestadosValido(pronto)){
  if(podeGerarPdfAtestados())$('statusPdfAtestados').textContent='A seleção mudou durante a geração. Prepare os atestados novamente.';return;
 }
 // Nome ASCII no seletor nativo para evitar a corrupção de acentos observada no destinatário.
 try{
  const turma=turmaMensagemWhatsApp().normalize('NFD').replace(/\p{Mark}/gu,'').replace(/[^A-Z0-9 -]/gi,'').trim().slice(0,60)||'TURMA D';
  pronto.arquivo=new File([pronto.blob],'ATESTADOS MEDICOS - '+turma+'.pdf',{type:'application/pdf'});
 }catch(_){}
 if(!pronto.arquivo||!podeCompartilharPdfAtestados(pronto)){
  $('statusPdfAtestados').textContent='O navegador ou sistema não aceita compartilhar a mensagem e o PDF diretamente. Nenhum download foi iniciado. Use Copiar texto e Baixar PDF de atestados para anexar na conversa.';return;
 }
 atestadosParaCompartilhar=pronto;
 temporizadorCompartilhamento=setTimeout(()=>{
  if(atestadosParaCompartilhar!==pronto)return;
  limparCompartilhamentoAtestados();if(podeGerarPdfAtestados())$('statusPdfAtestados').textContent='O PDF preparado expirou. Clique em Compartilhar mensagem + PDF para gerar novamente.';
 },180000);
 atualizarBotaoCompartilhamentoAtestados();
 // Se o preparo assíncrono consumiu a ativação, é necessário um clique adicional.
 if(navigator.userActivation?.isActive===true)return executarCompartilhamentoAtestados(pronto);
 informarCompartilhamentoPronto(pronto);
}

async function gerarPdfAtestados(modo){
 if(pdfAtestadosEmGeracao||compartilhamentoAtestadosEmCurso)return;
 if(!podeGerarPdfAtestados()){alert('Você não possui permissão para exportar os atestados médicos.');return}
 const status=$('statusPdfAtestados'),botao=$('btnPdfAtestados');
 limparCompartilhamentoAtestados();
 const preparar=modo==='compartilhar';
 status.textContent='';
 const dados=dadosWhatsApp();
 if(dados.erro){status.textContent=dados.erro;return}
 if(!dados.escolhidos.includes('Atestado')){status.textContent='Marque Atestado médico nos motivos.';return}
 // A prévia e o PDF passam a usar os mesmos filtros no momento da exportação.
 const mensagem=gerarMensagem();
 const chave=preparar?chaveCompartilhamentoAtestados(dados):'';
 const {registros,anexos,semAnexo}=selecionarAtestadosPdf(dados);
 if(!registros.length||!anexos.length){status.textContent=registros.length?'Nenhum dos atestados selecionados possui anexo.':'Nenhum atestado médico no período selecionado.';return}
 if(!estaOnline()){status.textContent='Conecte-se à internet para baixar os atestados anexados.';return}
 if(!window.PDFLib?.PDFDocument||!window.XcmgAtestadosPDF){status.textContent='Não foi possível carregar o gerador de PDF. Atualize a página e tente novamente.';return}
 if(semAnexo.length&&!confirm(`${semAnexo.length} ocorrência(s) sem anexo. Deseja gerar o PDF apenas com os atestados disponíveis?`)){status.textContent='Exportação cancelada.';return}
 const sessao=usuarioAtual,token=sessao.token;
 const sessaoValida=()=>usuarioAtual===sessao&&usuarioAtual?.token===token&&podeGerarPdfAtestados();
 pdfAtestadosEmGeracao=true;botao.disabled=true;botao.textContent='Gerando PDF...';atualizarBotaoCompartilhamentoAtestados();
 const filtros=[...document.querySelectorAll('#mensagem .wa-filtros input, #mensagem .wa-filtros button')];
 const estados=filtros.map(el=>el.disabled);filtros.forEach(el=>el.disabled=true);
 const erros=[],vistos=new Set();let adicionados=0,duplicados=0;
 try{
  // O PDF é uma exportação local de registros já disponíveis ao usuário autenticado.
  // Reutiliza a mesma sessão e matriz de permissões das outras exportações do sistema.
  if(!sessaoValida())return;
  status.textContent='Preparando os atestados selecionados...';
  const pdf=await window.PDFLib.PDFDocument.create();
  pdf.setTitle('ATESTADOS MÉDICOS');
  for(let i=0;i<anexos.length;i++){
   if(!sessaoValida())return;
   status.textContent=`Processando atestado ${i+1} de ${anexos.length}...`;
   const r=anexos[i];
   try{
    const blob=await baixarAtestadoOriginal(r,sessaoValida);
    if(!sessaoValida())return;
    // Mesmo documento com URLs diferentes: deduplica por conteúdo nos navegadores atuais.
    let hash='';
    if(window.crypto?.subtle){const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')}
    if(hash&&vistos.has(hash)){duplicados++;continue}
    await window.XcmgAtestadosPDF.adicionarDocumento(pdf,blob);
    if(hash)vistos.add(hash);
    adicionados++;
   }catch(erro){erros.push({registro:r,status:Number(erro?.status)||0})}
  }
  if(!sessaoValida())return;
  if(!adicionados){
   const negados=erros.filter(e=>e.status===401||e.status===403).length;
   const ausentes=erros.filter(e=>e.status===404).length;
   status.textContent=negados?'O armazenamento recusou o download dos atestados. Confira se os anexos abrem no menu Registros.':ausentes?'Os arquivos dos atestados não foram encontrados no armazenamento. Confira os anexos no menu Registros.':'Não foi possível baixar ou converter os atestados. Confira se os anexos abrem no menu Registros e se a conexão está disponível.';
   return;
  }
  if(erros.length&&!confirm(`${erros.length} anexo(s) não puderam ser processados. Deseja gerar um PDF parcial com os ${adicionados} documento(s) disponíveis?`)){status.textContent='Exportação cancelada. Verifique os anexos indisponíveis.';return}
  const bytes=await pdf.save();
  if(!sessaoValida())return;
  const blob=new Blob([bytes],{type:'application/pdf'});
  const resumo=`PDF gerado: ${adicionados} documento(s), ${pdf.getPageCount()} página(s).${semAnexo.length?' '+semAnexo.length+' ocorrência(s) sem anexo.':''}${erros.length?' '+erros.length+' anexo(s) indisponível(is).':''}${duplicados?' '+duplicados+' duplicado(s) ignorado(s).':''}`;
  if(preparar)return {blob,mensagem,chave,sessao,token,resumo,parcial:!!(semAnexo.length||erros.length),expira:Date.now()+180000};
  baixarArquivoAtestados(blob);
  status.textContent=resumo;
 }catch(_){if(sessaoValida())status.textContent='Não foi possível gerar o PDF. Tente novamente.'}
 finally{
  pdfAtestadosEmGeracao=false;botao.disabled=false;botao.textContent='📄 Baixar PDF de atestados';
  filtros.forEach((el,i)=>el.disabled=estados[i]);atualizarResumoPdfAtestados();
 }
}

// v6.12.92 — exportação exclusiva dos atestados no menu Registros.
const MESES_PDF_REGISTROS=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
let trabalhoPdfRegistros=null;
function podeExportarAtestadosRegistros(usuario=usuarioAtual){
 return Boolean(usuario&&String(usuario.token||'').trim()&&(usuario.administrador||['registros_ver','registros_exportar','ocorrencias_fotos'].every(p=>permissoesEfetivas(usuario).includes(p))));
}
function dataAtestadoRegistros(r){
 return dataValidaPdfRegistros(dataISOFlex(r.inicio)||dataISOFlex(r.data));
}
function dataValidaPdfRegistros(valor){
 const s=String(valor||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';
 const d=new Date(s+'T00:00:00Z');
 return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s?s:'';
}
function nomeChavePdfRegistros(r){
 return normalizarTexto(r.nome_completo||r.nome||'').replace(/\s+/g,' ').trim();
}
function baseAtestadosRegistros(regs=registrosManuais()){
 // Usa todo o histórico carregado em Registros, sem depender da data do painel,
 // do estado Ativos/Todos, dos filtros da tabela ou do menu WhatsApp.
 const linhas=regs.filter(r=>!r.origem_programacao&&!r.origem_homem_frota&&ehAtestadoMedicoWhatsApp(r));
 const matriculasPorNome=new Map();
 for(const r of linhas){
  const nome=nomeChavePdfRegistros(r),mat=String(r.matricula||'').trim();
  if(nome&&mat){
   if(!matriculasPorNome.has(nome))matriculasPorNome.set(nome,new Set());
   matriculasPorNome.get(nome).add(mat);
  }
 }
 const pessoas=new Map(),registros=[];
 for(const r of linhas){
  const nome=nomeChavePdfRegistros(r);
  const vinculadas=matriculasPorNome.get(nome);
  // Registros antigos sem matrícula só se juntam a um cadastro quando a
  // associação pelo nome completo é inequívoca; homônimos permanecem separados.
  const mat=String(r.matricula||'').trim()||(vinculadas?.size===1?[...vinculadas][0]:'');
  const chave=mat?'m:'+mat:nome?'n:'+nome:'';
  if(chave&&!pessoas.has(chave)){
   pessoas.set(chave,{chave,nome:organizarNome(r.nome_completo||r.nome||'Colaborador não informado'),mat});
  }else if(chave&&pessoas.get(chave).nome==='Colaborador não informado'&&nome){
   pessoas.get(chave).nome=organizarNome(r.nome_completo||r.nome);
  }
  registros.push({r,chave,data:dataAtestadoRegistros(r)});
 }
 const listaPessoas=[...pessoas.values()].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')||a.mat.localeCompare(b.mat,'pt-BR',{numeric:true}));
 return {registros,pessoas:listaPessoas};
}
function selecionarPdfRegistros(filtros,base=baseAtestadosRegistros()){
 const {pessoa,modo,ano,mes,inicio,fim}=filtros;
 if(!['todos','anual','mensal','personalizado'].includes(modo))return {erro:'Escolha um período.'};
 const individuo=pessoa==='todos'?null:base.pessoas.find(p=>p.chave===pessoa);
 if(pessoa!=='todos'&&!individuo)return {erro:'Selecione o colaborador pelo nome ou matrícula.'};
 let de='',ate='',sufixo='';
 if(modo==='anual'||modo==='mensal'){
  const a=Number(ano);
  if(!Number.isInteger(a)||a<1900||a>2200)return {erro:'Informe um ano válido.'};
  if(modo==='anual'){de=a+'-01-01';ate=a+'-12-31';sufixo=String(a)}
  else{
   const m=Number(mes);
   if(!Number.isInteger(m)||m<1||m>12)return {erro:'Selecione o mês.'};
   const prefixo=a+'-'+String(m).padStart(2,'0');
   de=prefixo+'-01';ate=prefixo+'-'+String(new Date(Date.UTC(a,m,0)).getUTCDate()).padStart(2,'0');
   sufixo=MESES_PDF_REGISTROS[m-1]+' '+a;
  }
 }else if(modo==='personalizado'){
  de=dataValidaPdfRegistros(inicio);ate=dataValidaPdfRegistros(fim);
  if(!de||!ate||ate<de)return {erro:'Informe as datas inicial e final corretamente.'};
  sufixo=dataBR(de).replace(/\//g,'.')+' a '+dataBR(ate).replace(/\//g,'.');
 }
 const linhas=base.registros.filter(x=>(!individuo||x.chave===individuo.chave)&&(!de||(x.data&&x.data>=de&&x.data<=ate)))
  .sort((a,b)=>(a.data||'9999-99-99').localeCompare(b.data||'9999-99-99')||nomeChavePdfRegistros(a.r).localeCompare(nomeChavePdfRegistros(b.r),'pt-BR')||String(a.r.matricula||'').localeCompare(String(b.r.matricula||''),'pt-BR')||String(a.r.id||'').localeCompare(String(b.r.id||'')));
 const anexos=[],vistos=new Set();let semAnexo=0,duplicados=0;
 for(const linha of linhas){
  const r=linha.r,bruto=chaveAnexoAtestado(r);
  if(!bruto){semAnexo++;continue}
  let caminho=bruto;
  try{caminho=caminhoAtestadoOriginal(r)}catch(_){/* erro será informado na geração */}
  if(vistos.has(caminho)){duplicados++;continue}
  vistos.add(caminho);anexos.push(r);
 }
 let nomePessoa=individuo?.nome||'';
 if(individuo&&base.pessoas.filter(p=>normalizarTexto(p.nome)===normalizarTexto(nomePessoa)).length>1)nomePessoa+=' - '+(individuo.mat?'Mat '+individuo.mat:'Sem matricula');
 const parte=[nomePessoa,sufixo].filter(Boolean).join(' - ')||'Geral';
 const arquivo=('Atestados - '+parte).replace(/[<>:"/\\|?*\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,170).replace(/[. ]+$/,'')+'.pdf';
 return {linhas,anexos,semAnexo,duplicados,arquivo,de,ate};
}
function lerFiltrosPdfRegistros(){
 return {pessoa:$('regPdfPessoaModo').value==='todos'?'todos':$('regPdfPessoa').value,modo:$('regPdfPeriodo').value,ano:$('regPdfAno').value,mes:$('regPdfMes').value,inicio:$('regPdfInicio').value,fim:$('regPdfFim').value};
}
// v6.12.93 — busca direta, sem precisar abrir um segundo seletor.
function buscarPessoasPdfRegistros(pessoas,consulta){
 const termos=normalizarTexto(consulta).split(/\s+/).filter(Boolean);
 return pessoas.filter(p=>{
  const texto=normalizarTexto(p.nome+' '+p.mat);
  return termos.every(termo=>texto.includes(termo));
 });
}
function atualizarSelecaoPessoaPdfRegistros(lista){
 const chave=$('regPdfPessoa').value,pessoa=lista.find(p=>p.chave===chave);
 const resultados=$('regPdfResultados');
 resultados.querySelectorAll('button[data-chave-pessoa]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.chavePessoa===chave)));
 $('regPdfBuscaStatus').textContent=pessoa?'Selecionado: '+pessoa.nome+(pessoa.mat?' • Mat. '+pessoa.mat:' • Sem matrícula'):lista.length?lista.length+' colaborador(es) encontrado(s). Selecione um nome abaixo.':'Nenhum colaborador com registro de atestado encontrado.';
}
function atualizarPessoasPdfRegistros(base=baseAtestadosRegistros(),novaPesquisa=false){
 const campo=$('regPdfPessoa'),consulta=$('regPdfBusca').value,anterior=novaPesquisa?'':campo.value;
 const lista=buscarPessoasPdfRegistros(base.pessoas,consulta);
 const resultados=$('regPdfResultados');
 // Ao digitar uma nova consulta, descarta a seleção anterior. Uma correspondência
 // única é selecionada automaticamente; homônimos continuam exigindo escolha.
 campo.value=lista.some(p=>p.chave===anterior)?anterior:(normalizarTexto(consulta)&&lista.length===1?lista[0].chave:'');
 resultados.replaceChildren();
 for(const p of lista){
  const b=document.createElement('button');b.type='button';b.className='reg-pdf-person reg-pdf-input';
  b.dataset.chavePessoa=p.chave;b.setAttribute('aria-pressed',String(p.chave===campo.value));
  const nome=document.createElement('strong');nome.textContent=p.nome;
  const mat=document.createElement('small');mat.textContent=p.mat?'Matrícula '+p.mat:'Sem matrícula';
  b.append(nome,mat);
  b.addEventListener('click',()=>{
   if(trabalhoPdfRegistros||!podeExportarAtestadosRegistros()||!$('regPdfDialog')?.open)return;
   campo.value=p.chave;atualizarSelecaoPessoaPdfRegistros(lista);atualizarResumoPdfRegistros();
  });
  resultados.appendChild(b);
 }
 resultados.classList.toggle('hidden',!lista.length);
 atualizarSelecaoPessoaPdfRegistros(lista);
}
function atualizarResumoPdfRegistros(limparStatus=true){
 const dlg=$('regPdfDialog');if(!dlg?.open||!podeExportarAtestadosRegistros())return;
 const pessoaTodos=$('regPdfPessoaModo').value==='todos',modo=$('regPdfPeriodo').value;
 $('regPdfPessoaCampos').classList.toggle('hidden',pessoaTodos);
 $('regPdfAnoCampo').classList.toggle('hidden',!['anual','mensal'].includes(modo));
 $('regPdfMesCampo').classList.toggle('hidden',modo!=='mensal');
 $('regPdfDatas').classList.toggle('hidden',modo!=='personalizado');
 const r=selecionarPdfRegistros(lerFiltrosPdfRegistros());
 $('regPdfResumo').textContent=r.erro||`${r.linhas.length} registro(s) de atestado • ${r.anexos.length} anexo(s) disponível(is)${r.semAnexo?' • '+r.semAnexo+' registro(s) sem anexo':''}${r.duplicados?' • '+r.duplicados+' anexo(s) repetido(s)':''}.`;
 $('regPdfNomeArquivo').textContent=r.erro||!r.anexos?.length?'':r.arquivo;
 $('regPdfGerar').disabled=Boolean(trabalhoPdfRegistros||r.erro||!r.anexos?.length);
 if(limparStatus&&!trabalhoPdfRegistros)$('regPdfStatus').textContent='';
}
function abrirPdfRegistros(){
 if(!podeExportarAtestadosRegistros()){alert('Você não possui permissão para exportar atestados no menu Registros.');return}
 const dlg=$('regPdfDialog');if(!dlg||dlg.open)return;
 const base=baseAtestadosRegistros(),ref=dataValidaPdfRegistros(dataISOFlex(dataReferenciaPainel()))||hoje();
 const anos=[...new Set([ref.slice(0,4),...base.registros.map(x=>x.data.slice(0,4)).filter(y=>/^\d{4}$/.test(y))])].sort((a,b)=>b.localeCompare(a));
 const ano=$('regPdfAno');ano.replaceChildren();
 for(const a of anos){const op=document.createElement('option');op.value=a;op.textContent=a;ano.appendChild(op)}
 $('regPdfPessoaModo').value='todos';$('regPdfBusca').value='';$('regPdfPessoa').value='';
 $('regPdfPeriodo').value='mensal';ano.value=ref.slice(0,4);$('regPdfMes').value=String(Number(ref.slice(5,7)));
 $('regPdfInicio').value=ref.slice(0,7)+'-01';$('regPdfFim').value=ref;
 $('regPdfStatus').textContent='';atualizarPessoasPdfRegistros(base);
 dlg.showModal();atualizarResumoPdfRegistros();
}
function fecharPdfRegistros(){
 const dlg=$('regPdfDialog');
 // Invalida a tarefa, inclusive quando um download de anexo ainda está em curso.
 trabalhoPdfRegistros=null;
 if(dlg?.open)dlg.close();
 if($('regPdfPessoa'))$('regPdfPessoa').value='';
 if($('regPdfResultados'))$('regPdfResultados').replaceChildren();
 if($('regPdfBuscaStatus'))$('regPdfBuscaStatus').textContent='';
 if($('regPdfBusca'))$('regPdfBusca').value='';
 if($('regPdfResumo'))$('regPdfResumo').textContent='';
 if($('regPdfNomeArquivo'))$('regPdfNomeArquivo').textContent='';
 if($('regPdfStatus'))$('regPdfStatus').textContent='';
 document.querySelectorAll('#regPdfDialog .reg-pdf-input').forEach(el=>el.disabled=false);
 if($('regPdfGerar'))$('regPdfGerar').textContent='Gerar PDF';
 if($('regPdfCancelar'))$('regPdfCancelar').textContent='Fechar';
}
function atualizarPermissaoPdfRegistros(){
 const permitido=podeExportarAtestadosRegistros();
 $('btnExportarAtestadosRegistros')?.classList.toggle('hidden',!permitido);
 if(!permitido&&$('regPdfDialog')?.open)fecharPdfRegistros();
 if(permitido&&$('regPdfDialog')?.open&&!trabalhoPdfRegistros){
  atualizarPessoasPdfRegistros();atualizarResumoPdfRegistros(false);
 }
}
async function gerarPdfRegistros(){
 if(trabalhoPdfRegistros)return;
 if(!podeExportarAtestadosRegistros()){alert('Você não possui permissão para exportar atestados no menu Registros.');return}
 if(!$('regPdfDialog')?.open)return;
 const status=$('regPdfStatus'),selecao=selecionarPdfRegistros(lerFiltrosPdfRegistros());
 if(selecao.erro||!selecao.anexos?.length){status.textContent=selecao.erro||'Nenhum atestado com anexo no filtro selecionado.';return}
 if(!estaOnline()){status.textContent='Conecte-se à internet para recuperar os atestados anexados.';return}
 if(!window.PDFLib?.PDFDocument||!window.XcmgAtestadosPDF){status.textContent='Gerador de PDF indisponível. Atualize a página e tente novamente.';return}
 if(selecao.semAnexo&&!confirm(`Há ${selecao.semAnexo} registro(s) sem anexo. Gerar o PDF somente com os documentos disponíveis?`)){status.textContent='Exportação cancelada.';return}
 const job={sessao:usuarioAtual,token:usuarioAtual.token};
 const valido=()=>trabalhoPdfRegistros===job&&usuarioAtual===job.sessao&&usuarioAtual?.token===job.token&&podeExportarAtestadosRegistros()&&$('regPdfDialog')?.open;
 trabalhoPdfRegistros=job;
 document.querySelectorAll('#regPdfDialog .reg-pdf-input').forEach(el=>el.disabled=true);
 $('regPdfGerar').disabled=true;$('regPdfGerar').textContent='Gerando PDF...';$('regPdfCancelar').textContent='Cancelar';
 const erros=[],hashes=new Set();let incluidos=0,duplicados=selecao.duplicados;
 try{
  const pdf=await window.PDFLib.PDFDocument.create();pdf.setTitle(selecao.arquivo.replace(/\.pdf$/i,''));
  for(const [i,r] of selecao.anexos.entries()){
   if(!valido())return;
   status.textContent=`Processando atestado ${i+1} de ${selecao.anexos.length}...`;
   try{
    const blob=await baixarAtestadoOriginal(r,valido);
    if(!valido())return;
    let hash='';
    if(window.crypto?.subtle){
     const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
     hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
    }
    if(!valido())return;
    if(hash&&hashes.has(hash)){duplicados++;continue}
    await window.XcmgAtestadosPDF.adicionarDocumento(pdf,blob);
    if(hash)hashes.add(hash);
    incluidos++;
   }catch(e){erros.push(Number(e?.status)||0)}
  }
  if(!valido())return;
  if(!incluidos){
   status.textContent=erros.some(e=>e===401||e===403)?'O armazenamento recusou o acesso aos atestados. Verifique as permissões.':'Não foi possível recuperar nenhum atestado. Verifique os anexos e a conexão.';
   return;
  }
  if(erros.length&&!confirm(`${erros.length} anexo(s) indisponível(is). Deseja gerar o PDF parcial com ${incluidos} documento(s)?`)){status.textContent='Exportação cancelada. Verifique os anexos indisponíveis.';return}
  const bytes=await pdf.save();if(!valido())return;
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  const a=document.createElement('a');a.href=url;a.download=selecao.arquivo;document.body.appendChild(a);
  try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
  status.textContent=`PDF gerado: ${incluidos} documento(s), ${pdf.getPageCount()} página(s).${selecao.semAnexo?' '+selecao.semAnexo+' registro(s) sem anexo.':''}${erros.length?' '+erros.length+' anexo(s) indisponível(is).':''}${duplicados?' '+duplicados+' duplicado(s) ignorado(s).':''}`;
 }catch(_){if(valido())status.textContent='Não foi possível gerar o PDF. Tente novamente.'}
 finally{
  if(trabalhoPdfRegistros===job){
   trabalhoPdfRegistros=null;
   document.querySelectorAll('#regPdfDialog .reg-pdf-input').forEach(el=>el.disabled=false);
   $('regPdfGerar').textContent='Gerar PDF';$('regPdfCancelar').textContent='Fechar';atualizarResumoPdfRegistros(false);
  }
 }
}
function configurarPdfRegistros(){
 const dlg=$('regPdfDialog');if(!dlg)return;
 $('btnExportarAtestadosRegistros').addEventListener('click',abrirPdfRegistros);
 $('regPdfCancelar').addEventListener('click',fecharPdfRegistros);
 $('regPdfFechar').addEventListener('click',fecharPdfRegistros);
 dlg.addEventListener('cancel',e=>{e.preventDefault();fecharPdfRegistros()});
 dlg.addEventListener('close',()=>{if(!dlg.open)fecharPdfRegistros()});
 $('regPdfBusca').addEventListener('input',()=>{if(trabalhoPdfRegistros)return;atualizarPessoasPdfRegistros(baseAtestadosRegistros(),true);atualizarResumoPdfRegistros()});
 for(const id of ['regPdfPessoaModo','regPdfPessoa','regPdfPeriodo','regPdfAno','regPdfMes','regPdfInicio','regPdfFim'])$(id).addEventListener('change',()=>atualizarResumoPdfRegistros());
 $('regPdfGerar').addEventListener('click',gerarPdfRegistros);
}

function diasPeriodo(inicio,fim){if(!inicio)return'';const a=new Date(`${inicio}T00:00:00`),b=new Date(`${(fim||inicio)}T00:00:00`);return Math.max(1,Math.round((b-a)/86400000)+1)}
function gerarPlanilhaExcel(){if(!exigirPermissao('registros_ver')||!exigirPermissao('registros_exportar'))return;
  if(!window.XLSX){alert('A biblioteca de planilha não foi carregada. Verifique a internet.');return}
  const nomeCompletoRegistro=r=>{if(r.nome_completo)return r.nome_completo;const c=colaboradores.find(x=>(r.matricula&&x.matricula===r.matricula)||x.nome_exibicao===r.nome);return c?.nome_completo||r.nome||''};
  const funcaoRegistro=r=>{if(r.funcao_colaborador)return r.funcao_colaborador;const c=colaboradores.find(x=>(r.matricula&&x.matricula===r.matricula)||x.nome_exibicao===r.nome);return c?.funcao||''};
  const matriculaRegistro=r=>{if(r.matricula)return r.matricula;const c=colaboradores.find(x=>x.nome_exibicao===r.nome);return c?.matricula||''};
  const areaRegistro=r=>{if(r.area)return r.area;const c=colaboradores.find(x=>(r.matricula&&x.matricula===r.matricula)||x.nome_exibicao===r.nome);return c?.area||r.local||''};
  const lista=registrosFiltrados();
  if(!lista.length){alert('Não há registros no filtro atual para exportar.');return}
  const dados=lista.map(r=>({
    Tipo:r.tipo||'',
    Área:areaRegistro(r),
    Local:r.local||'',
    Matrícula:matriculaRegistro(r),
    'Nome completo':nomeCompletoRegistro(r),
    Função:funcaoRegistro(r),
    Equipamento:r.funcao||'',
    'Data início':dataBR(r.inicio),
    Dias:diasPeriodo(r.inicio,r.fim),
    'Data final':dataBR(r.fim||r.inicio),
    Período:periodoFechamento(r.inicio),
    Motivo:r.motivo||r.tipo||'',
    CID:r.cid||'N/A',
    Descrição:r.descricao||r.observacao||'',
    'Atestado físico?':r.atestado_fisico||'N/A',
    'Enviado no grupo?':r.enviado_grupo||'N/A',
    Anexo:r.foto_url||''
  }));
  const ws=XLSX.utils.json_to_sheet(dados);
  ws['!cols']=[{wch:22},{wch:12},{wch:14},{wch:14},{wch:32},{wch:30},{wch:18},{wch:13},{wch:8},{wch:13},{wch:23},{wch:28},{wch:12},{wch:40},{wch:18},{wch:18},{wch:28}];
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,'REGISTROS');
  const dataPainel=dataReferenciaPainel();
  exportarPlanilhaCorporativa(wb,`XCMG_Registros_${dataPainel}.xlsx`)
}
function nomeSistemaAtual(nome){const valor=String(nome??'').trim();return !valor||/^xcmg\s+control$/i.test(valor)?PADRAO.nomeSistema:valor}
function carregarConfig(){config.nomeSistema=nomeSistemaAtual(config.nomeSistema);$('turma').value=config.turma||'Turma D';$('efetivoTotal').value=efetivoAtual();$('nomeSistema').value=config.nomeSistema||'XCMG CONNECT';$('desenvolvedor').value=config.desenvolvedor||'Edson de Oliveira Alves';$('estiloSimbolos').value=config.estiloSimbolos||'completo'}
async function salvarConfig(){if(!exigirPermissao('configuracoes_alterar'))return;const nova={turma:$('turma').value.trim()||'Turma D',efetivoTotal:efetivoAtual(),nomeSistema:nomeSistemaAtual($('nomeSistema').value),desenvolvedor:$('desenvolvedor').value.trim()||'Edson de Oliveira Alves',estiloSimbolos:$('estiloSimbolos').value||'completo',periodosFechamento:normalizarPeriodosFechamento()};const payload={id:1,turma:nova.turma,efetivo_total:nova.efetivoTotal,nome_sistema:nova.nomeSistema,desenvolvedor:nova.desenvolvedor,estilo_simbolos:nova.estiloSimbolos,periodos_fechamento:nova.periodosFechamento};if(!estaOnline()){config=nova;gravarLocal(CFG_KEY,config);adicionarFilaOffline({entidade:'config',operacao:'upsert',dados:payload});$('statusConfig').textContent='Configurações salvas offline.';atualizarTudo();return}const {error}=await db.from('xcmg_config').upsert(payload);if(error){config=nova;gravarLocal(CFG_KEY,config);adicionarFilaOffline({entidade:'config',operacao:'upsert',dados:payload});$('statusConfig').textContent='Salvo neste aparelho; sincronização pendente.';atualizarTudo();return}config=nova;gravarLocal(CFG_KEY,config);$('statusConfig').textContent='Configurações salvas e sincronizadas.';atualizarTudo();setTimeout(()=>$('statusConfig').textContent='',2500)}
function exportar(){if(!exigirPermissao('backup_gerenciar'))return;const blob=new Blob([JSON.stringify({versao:'4.1',exportadoEm:new Date().toISOString(),configuracoes:config,registros},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`xcmg-connect-backup-${hoje()}.json`;a.click();URL.revokeObjectURL(a.href)}
async function importar(file){if(!exigirPermissao('backup_gerenciar'))return;const fr=new FileReader();fr.onload=async()=>{try{const d=JSON.parse(fr.result);if(!Array.isArray(d.registros))throw new Error();if(!confirm('A importação substituirá todos os registros compartilhados. Continuar?'))return;await db.from('xcmg_registros').delete().neq('id',0);if(d.registros.length){const payload=d.registros.map(r=>({tipo:r.tipo,nome:r.nome,funcao:r.funcao||'',local:r.local||'',inicio:r.inicio||null,fim:r.fim||null,observacao:r.observacao||'',foto_url:r.foto_url||'',foto_path:r.foto_path||''}));const {error}=await db.from('xcmg_registros').insert(payload);if(error)throw error}if(d.configuracoes){const c=d.configuracoes;const {error}=await db.from('xcmg_config').upsert({id:1,turma:c.turma||PADRAO.turma,efetivo_total:Number(c.efetivoTotal||0),nome_sistema:nomeSistemaAtual(c.nomeSistema),desenvolvedor:c.desenvolvedor||PADRAO.desenvolvedor,estilo_simbolos:c.estiloSimbolos||PADRAO.estiloSimbolos,periodos_fechamento:Array.isArray(c.periodosFechamento)?c.periodosFechamento:[]});if(error)throw error}await carregarNuvem(true);$('statusConfig').textContent='Backup importado e sincronizado.'}catch(e){console.error(e);alert('Arquivo de backup inválido ou falha na importação.')}};fr.readAsText(file)}

function abrirGestaoPeriodos(){if(!exigirPermissao('configuracoes_alterar'))return;editandoPeriodoId=null;$('periodoInicio').value='';$('periodoFim').value='';$('btnSalvarPeriodo').textContent='Adicionar período';$('statusPeriodos').textContent='';renderizarGestaoPeriodos();$('modalPeriodos').classList.remove('hidden');$('modalPeriodos').setAttribute('aria-hidden','false')}
function fecharGestaoPeriodos(){$('modalPeriodos').classList.add('hidden');$('modalPeriodos').setAttribute('aria-hidden','true');editandoPeriodoId=null}
function renderizarGestaoPeriodos(){const lista=normalizarPeriodosFechamento();const box=$('listaPeriodos');if(!box)return;box.innerHTML=lista.length?lista.slice().sort((a,b)=>b.inicio.localeCompare(a.inicio)).map(p=>{const qtd=registros.filter(r=>r.inicio>=p.inicio&&r.inicio<=p.fim).length;return`<div class="period-admin-row"><div><strong>🗓️ ${dataBR(p.inicio)} a ${dataBR(p.fim)}</strong><small>${qtd} registro(s) com data de início neste período.</small></div><div class="period-admin-actions"><button class="secondary" type="button" data-edit-periodo="${escapar(p.id)}">Editar</button><button class="danger" type="button" data-delete-periodo="${escapar(p.id)}">Excluir</button></div></div>`}).join(''):'<div class="empty">Nenhum período excepcional cadastrado. O sistema está usando automaticamente o padrão do dia 10 ao dia 09.</div>'}
async function persistirPeriodosFechamento(mensagem='Períodos atualizados.'){normalizarPeriodosFechamento();gravarLocal(CFG_KEY,config);salvarCacheLocal();const payload={id:1,periodos_fechamento:config.periodosFechamento};if(!estaOnline()){adicionarFilaOffline({entidade:'config',operacao:'upsert',dados:payload});$('statusPeriodos').textContent=`${mensagem} Salvo offline e pendente de sincronização.`;atualizarTudo();renderizarGestaoPeriodos();return}const {error}=await db.from('xcmg_config').update({periodos_fechamento:config.periodosFechamento}).eq('id',1);if(error){console.error(error);$('statusPeriodos').textContent=`${mensagem} Salvo neste aparelho. Para sincronizar entre dispositivos, execute a migração v6.0.13 no Supabase.`;adicionarFilaOffline({entidade:'config',operacao:'upsert',dados:payload})}else{$('statusPeriodos').textContent=`${mensagem} Sincronizado para todos os dispositivos.`}atualizarTudo();renderizarGestaoPeriodos()}
async function salvarPeriodoFechamento(){if(!exigirPermissao('configuracoes_alterar'))return;const inicio=$('periodoInicio').value,fim=$('periodoFim').value;if(!inicio||!fim){$('statusPeriodos').textContent='Informe a data inicial e a data final.';return}if(fim<inicio){$('statusPeriodos').textContent='A data final não pode ser anterior à data inicial.';return}const lista=normalizarPeriodosFechamento();const conflito=lista.find(p=>p.id!==editandoPeriodoId&&inicio<=p.fim&&fim>=p.inicio);if(conflito){$('statusPeriodos').textContent=`Período sobreposto com ${dataBR(conflito.inicio)} a ${dataBR(conflito.fim)}. Ajuste as datas antes de salvar.`;return}const item={id:editandoPeriodoId||`periodo-${Date.now()}`,inicio,fim};if(editandoPeriodoId){const idx=lista.findIndex(p=>p.id===editandoPeriodoId);if(idx>=0)lista[idx]=item}else lista.push(item);config.periodosFechamento=lista;editandoPeriodoId=null;$('periodoInicio').value='';$('periodoFim').value='';$('btnSalvarPeriodo').textContent='Adicionar período';const padrao=periodoPadrao(inicio);let extra='Período salvo.';if(padrao&&fim<padrao.fim){const d=new Date(`${fim}T12:00:00`);d.setDate(d.getDate()+1);const prox=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;extra=`Período salvo. Fechamento antecipado: o próximo período pode iniciar em ${dataBR(prox)}.`}await persistirPeriodosFechamento(extra)}
function editarPeriodoFechamento(id){if(!exigirPermissao('configuracoes_alterar'))return;const p=normalizarPeriodosFechamento().find(x=>x.id===id);if(!p)return;editandoPeriodoId=id;$('periodoInicio').value=p.inicio;$('periodoFim').value=p.fim;$('btnSalvarPeriodo').textContent='Salvar alteração';$('statusPeriodos').textContent='Editando período selecionado.';$('periodoInicio').focus()}
async function excluirPeriodoFechamento(id){if(!exigirPermissao('configuracoes_alterar'))return;const p=normalizarPeriodosFechamento().find(x=>x.id===id);if(!p)return;const qtd=registros.filter(r=>r.inicio>=p.inicio&&r.inicio<=p.fim).length;if(!confirm(`Excluir o período ${dataBR(p.inicio)} a ${dataBR(p.fim)}?\n\nNenhum registro será apagado. ${qtd?`${qtd} registro(s) voltarão a usar o período automático padrão.`:'Os registros não serão alterados.'}`))return;config.periodosFechamento=config.periodosFechamento.filter(x=>x.id!==id);await persistirPeriodosFechamento('Período excluído. Nenhum registro foi apagado.')}
function cancelarEdicaoPeriodo(){editandoPeriodoId=null;$('periodoInicio').value='';$('periodoFim').value='';$('btnSalvarPeriodo').textContent='Adicionar período';$('statusPeriodos').textContent='Edição cancelada.'}



// v6.10.61 — Calendário automático de escala 3×3 compacto
const ESCALA_BASE_ISO='2026-09-02';
let escalaMesAtual=null;
let escalaDataSelecionada='';
function escalaDataUTC(iso){const [a,m,d]=String(iso||'').split('-').map(Number);return new Date(Date.UTC(a,m-1,d))}
function escalaISODate(d){return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`}
function escalaDiffDias(iso){return Math.round((escalaDataUTC(iso)-escalaDataUTC(ESCALA_BASE_ISO))/86400000)}
function escalaGrupoDoDia(iso){const mod=((escalaDiffDias(iso)%6)+6)%6;return mod<3?'AB':'CD'}
function escalaInfoDoDia(iso){const grupo=escalaGrupoDoDia(iso);return grupo==='AB'?{servico:'A / B',folga:'C / D',classe:'schedule-ab',rotulo:'A / B'}:{servico:'C / D',folga:'A / B',classe:'schedule-cd',rotulo:'C / D'}}
function escalaTurmaTrabalha(iso,turma){const g=escalaGrupoDoDia(iso);return g==='AB'?['A','B'].includes(turma):['C','D'].includes(turma)}
// v6.10.64 — Férias integradas à escala 3×3.
// v6.12.95: início manual em dia de trabalho; automático prioriza primeiro dia.
function escalaPosicaoTrabalhoDaTurma(iso,turma){
  const t=String(turma||'').trim().toUpperCase();if(!['A','B','C','D'].includes(t))return 0;
  const mod=((escalaDiffDias(iso)%6)+6)%6;
  if(['A','B'].includes(t))return mod<=2?mod+1:0;
  return mod>=3?mod-2:0;
}
function proximosIniciosFeriasPermitidos(turma,apartir,quantidade=2){
  const t=String(turma||'').trim().toUpperCase(),base=dataISOFlex(apartir);if(!base||!['A','B','C','D'].includes(t))return[];
  const d=escalaDataUTC(base),out=[];
  for(let i=0;i<18&&out.length<quantidade;i++){
    const x=new Date(d.getTime()+i*86400000),iso=escalaISODate(x),pos=escalaPosicaoTrabalhoDaTurma(iso,t);
    if(pos>0)out.push(iso);
  }
  return out;
}
function validarInicioFeriasNaEscala(colaborador,inicio){
  const iso=dataISOFlex(inicio),turma=vpTurma(colaborador?.turma);
  if(!iso)return{valido:false,mensagem:'Informe uma data de início válida para as férias.'};
  if(!['A','B','C','D'].includes(turma))return{valido:false,mensagem:`Não foi possível validar a escala: a turma do colaborador não está cadastrada como A, B, C ou D no Efetivo. Atualize a turma antes de programar as férias.`};
  const pos=escalaPosicaoTrabalhoDaTurma(iso,turma),horario=['A','C'].includes(turma)?'06:00 às 18:00':'18:00 às 06:00';
  if(pos>0)return{valido:true,turma,posicao:pos,horario,mensagem:`Data válida: ${pos}º dia de trabalho da Turma ${turma}.`};
  const proximas=proximosIniciosFeriasPermitidos(turma,iso,2),sug=proximas.length?` Próximas datas permitidas: ${proximas.map(dataBR).join(' ou ')}.`:'';
  const motivo=pos===3?'o 3º dia de trabalho':'um dia de folga';
  return{valido:false,turma,posicao:pos,horario,mensagem:`Data de início não permitida para a Turma ${turma}: ${dataBR(iso)} cai em ${motivo}. As férias só podem iniciar em dia de trabalho da escala 3×3.${sug}`};
}
function escalaDataPainelOuHoje(){return dataReferenciaPainel()}
function escalaHojeISO(){const n=new Date();return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`}
function escalaNomeMes(ano,mes){return new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(ano,mes,1))).replace(/^./,c=>c.toUpperCase())}
function atualizarResumoEscala(iso){if(!iso)return;escalaDataSelecionada=iso;const aviso=$('escalaFeriadoSelecionado'),feriado=asoHoliday(iso);if(aviso){aviso.hidden=!feriado;aviso.textContent=feriado?dataBR(iso)+' — '+feriado:'';}const info=escalaInfoDoDia(iso),rotuloData=dataBR(iso).slice(0,5);if($('escalaServicoLabel'))$('escalaServicoLabel').textContent=`Em serviço • ${rotuloData}`;if($('escalaFolgaLabel'))$('escalaFolgaLabel').textContent=`Em folga • ${rotuloData}`;if($('escalaTurmasServico'))$('escalaTurmasServico').textContent=info.servico;if($('escalaTurmasFolga'))$('escalaTurmasFolga').textContent=info.folga;document.querySelectorAll('.schedule-day').forEach(el=>el.classList.toggle('selected',el.dataset.date===iso))}
function renderizarEscala(){
  const cal=$('escalaCalendario');if(!cal)return;
  if(!escalaMesAtual){const base=escalaDataPainelOuHoje();const d=escalaDataUTC(base);escalaMesAtual={ano:d.getUTCFullYear(),mes:d.getUTCMonth()};escalaDataSelecionada=base}
  const {ano,mes}=escalaMesAtual;const filtro=$('filtroTurmaEscala')?.value||'TODAS';
  if($('escalaMesTitulo'))$('escalaMesTitulo').textContent=escalaNomeMes(ano,mes);
  const primeiro=new Date(Date.UTC(ano,mes,1));const ultimo=new Date(Date.UTC(ano,mes+1,0));const inicioGrade=new Date(primeiro);inicioGrade.setUTCDate(1-primeiro.getUTCDay());
  const fimGrade=new Date(ultimo);fimGrade.setUTCDate(ultimo.getUTCDate()+(6-ultimo.getUTCDay()));
  const hoje=escalaHojeISO();let html='';
  for(let d=new Date(inicioGrade);d<=fimGrade;d.setUTCDate(d.getUTCDate()+1)){
    const iso=escalaISODate(d),fora=d.getUTCMonth()!==mes,info=escalaInfoDoDia(iso),trabalha=filtro==='TODAS'?null:escalaTurmaTrabalha(iso,filtro);
    const principal=filtro==='TODAS'?info.rotulo:(trabalha?'TRABALHO':'FOLGA');
    const feriado=asoHoliday(iso);
    html+=`<button type="button" class="schedule-day ${feriado?'schedule-holiday ':''}${fora?'outside-month ':''}${info.classe} ${iso===hoje?'today ':''}${iso===escalaDataSelecionada?'selected ':''}" data-date="${iso}" role="gridcell" aria-label="${dataBR(iso)} - ${principal}${feriado?' - Feriado: '+escapar(feriado):''}" title="${feriado?escapar(feriado):''}"><span class="schedule-day-number">${d.getUTCDate()}</span><span class="schedule-day-shift">${principal}</span>${feriado?`<span class="schedule-holiday-name">${escapar(feriado)}</span>`:''}</button>`;
  }
  cal.innerHTML=html;atualizarResumoEscala(escalaDataSelecionada||escalaDataPainelOuHoje());
}
function moverMesEscala(delta){if(!escalaMesAtual)renderizarEscala();const d=new Date(Date.UTC(escalaMesAtual.ano,escalaMesAtual.mes+delta,1));escalaMesAtual={ano:d.getUTCFullYear(),mes:d.getUTCMonth()};renderizarEscala()}
function irHojeEscala(){const iso=escalaHojeISO(),d=escalaDataUTC(iso);escalaMesAtual={ano:d.getUTCFullYear(),mes:d.getUTCMonth()};escalaDataSelecionada=iso;renderizarEscala()}


// Exportação de escala: mesma fonte do calendário operacional.
function escalaPDFHTML(ano,mes=null){
 const anual=mes===null, meses=anual?Array.from({length:12},(_,i)=>i):[mes];
 const feriados=[];
 const cards=meses.map(m=>{
  const first=new Date(Date.UTC(ano,m,1)),n=new Date(Date.UTC(ano,m+1,0)).getUTCDate(),offset=first.getUTCDay();
  const cells=Array.from({length:42},(_,i)=>{const d=i-offset+1;if(d<1||d>n)return '<td class="empty"></td>';const iso=escalaISODate(new Date(Date.UTC(ano,m,d))),info=escalaInfoDoDia(iso),feriado=asoHoliday(iso);if(feriado)feriados.push(`${String(d).padStart(2,'0')}/${String(m+1).padStart(2,'0')} ${escapar(feriado)}`);return `<td class="${info.classe}${feriado?' holiday':''}"><b>${d}${feriado?'*':''}</b><span>${info.rotulo}</span>${!anual&&feriado?`<small>${escapar(feriado)}</small>`:''}</td>`});
  const rows=Array.from({length:6},(_,i)=>'<tr>'+cells.slice(i*7,i*7+7).join('')+'</tr>').join('');
  return `<section><h2>${(anual?escalaNomeMes(ano,m).split(' de ')[0]:escalaNomeMes(ano,m)).toUpperCase()}</h2><table><thead><tr>${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></section>`;
 }).join('');
 return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Escala ${anual?ano:escalaNomeMes(ano,mes)} - XCMG CONNECT</title><style>
 @page{size:A4 landscape;margin:6mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;color:#17354b;background:white;-webkit-print-color-adjust:exact;print-color-adjust:exact}.sheet{width:285mm;margin:auto}header{background:#10354f;color:white;padding:2mm 4mm;display:flex;justify-content:space-between;align-items:center;height:14mm;border-bottom:1mm solid transparent;border-image:linear-gradient(90deg,#168bda 50%,#f4b400 50%) 1}header b{font-size:16pt}header strong{font-size:18pt}header small{display:block;font-size:8pt;margin-top:.5mm}.months{display:grid;grid-template-columns:repeat(${anual?4:1},minmax(0,1fr));gap:1.8mm;margin-top:2mm}section{border:.25mm solid #b6c8d5;break-inside:avoid}h2{margin:0;background:#214d6b;color:white;text-align:center;font-size:${anual?9:14}pt;padding:${anual?.65:1.2}mm}table{border-collapse:collapse;width:100%;table-layout:fixed}th{font-size:${anual?7:10}pt;background:#e7eef4;padding:.5mm}td{border:.15mm solid #c5d5e0;height:${anual?6.25:23}mm;text-align:center;vertical-align:middle;font-size:${anual?8.5:16}pt;line-height:1.05}td b,td span,td small{display:block}td b{font-weight:700}td span{font-size:${anual?7:12}pt;margin-top:.15mm}td small{font-size:8pt;color:#a51e28;margin-top:1mm}.schedule-ab{background:#b9def8}.schedule-cd{background:#ffdc78}.holiday b{color:#b91c1c;text-decoration:underline}.empty{background:#f7f9fa}footer{font-size:8pt;margin-top:2mm;display:flex;gap:3mm;flex-wrap:wrap;align-items:center;background:#eef3f7;padding:1mm 2mm}footer span{padding:.6mm 1.5mm;border-radius:2px}.holiday-list{margin-top:1.2mm;font-size:6.5pt;line-height:1.25;color:#344b5d;columns:4;column-gap:3mm}.holiday-list div{break-inside:avoid}.holiday-list b{color:#b91c1c}.actions{padding:10px;text-align:center}.actions button{padding:10px 20px;font-size:16px}@media print{.actions{display:none}.sheet{margin:0}}@media screen{body{overflow:auto}.sheet{margin:10px auto}}
 </style></head><body><div class="actions"><button onclick="window.print()">Imprimir / Salvar PDF</button></div><main class="sheet"><header><div><b>XCMG CONNECT</b><small>Gestão operacional • Regime 3×3</small></div><strong>${anual?'ESCALA ANUAL '+ano:escalaNomeMes(ano,mes).toUpperCase()}</strong></header><div class="months">${cards}</div><footer><span class="schedule-ab">A: 06h–18h | B: 18h–06h</span><span class="schedule-cd">C: 06h–18h | D: 18h–06h</span><span style="color:#b91c1c">* Feriado cadastrado</span><span>Fonte: Escala • XCMG CONNECT</span></footer>${anual&&feriados.length?`<aside class="holiday-list">${feriados.map(f=>`<div><b>${f.slice(0,5)}</b> ${f.slice(6)}</div>`).join('')}</aside>`:''}</main></body></html>`;
}
// PDF vetorial local, sem janela de impressão ou dependência externa.
function escalaPDFBytes(ano,mes=null){
 const anual=mes===null,W=841.89,H=595.28,ops=[],feriados=[];
 const rgb=h=>[0,2,4].map(i=>(parseInt(h.slice(i,i+2),16)/255).toFixed(4)).join(' ');
 const num=n=>Number(n.toFixed(2));
 const rect=(x,y,w,h,c,b)=>{ops.push(`${rgb(c)} rg ${num(x)} ${num(H-y-h)} ${num(w)} ${num(h)} re f`);if(b)ops.push(`${rgb(b)} RG 0.35 w ${num(x)} ${num(H-y-h)} ${num(w)} ${num(h)} re S`)};
 const hex=s=>Array.from(String(s).replace(/×/g,'x').replace(/[–—]/g,'-').replace(/•/g,'·'),c=>(c.charCodeAt(0)<=255?c.charCodeAt(0):63).toString(16).padStart(2,'0')).join('');
 const text=(s,x,y,size=10,c='17354b',bold=false,align='left')=>{s=String(s);const width=Array.from(s).reduce((a,k)=>a+(/[ilI1.,: ]/.test(k)?.28:/[MW]/.test(k)?.85:.55),0)*size;if(align==='center')x-=width/2;if(align==='right')x-=width*1.25;ops.push(`BT /${bold?'F2':'F1'} ${size} Tf ${rgb(c)} rg 1 0 0 1 ${num(x)} ${num(H-y)} Tm <${hex(s)}> Tj ET`)};
 rect(14,12,W-28,44,'10354f');rect(14,56,(W-28)/2,3,'168bda');rect(W/2,56,(W-28)/2,3,'f4b400');
 text('XCMG CONNECT',25,33,19,'ffffff',true);text('Gestão operacional · Regime 3x3',25,48,9,'ffffff');text(anual?'ESCALA ANUAL '+ano:escalaNomeMes(ano,mes).toUpperCase(),W-25,38,19,'ffffff',true,'right');
 const months=anual?Array.from({length:12},(_,i)=>i):[mes],gap=6,mw=anual?(W-28-gap*3)/4:W-28,mh=anual?150:455,head=anual?17:27,week=anual?13:23,cw=mw/7,ch=(mh-head-week)/6;
 months.forEach((m,i)=>{const x=14+(anual?i%4:0)*(mw+gap),y=66+(anual?Math.floor(i/4):0)*(mh+gap);rect(x,y,mw,head,'214d6b');text((anual?escalaNomeMes(ano,m).split(' de ')[0]:escalaNomeMes(ano,m)).toUpperCase(),x+mw/2,y+head*.72,anual?10:16,'ffffff',true,'center');
 ['DOM','SEG','TER','QUA','QUI','SEX','SÁB'].forEach((s,j)=>{rect(x+j*cw,y+head,cw,week,'e7eef4','c5d5e0');text(s,x+(j+.5)*cw,y+head+week*.72,anual?7:11,'17354b',true,'center')});
 const offset=new Date(Date.UTC(ano,m,1)).getUTCDay(),n=new Date(Date.UTC(ano,m+1,0)).getUTCDate();for(let j=0;j<42;j++){const d=j-offset+1,xx=x+j%7*cw,yy=y+head+week+Math.floor(j/7)*ch;if(d<1||d>n){rect(xx,yy,cw,ch,'f7f9fa','c5d5e0');continue}const iso=escalaISODate(new Date(Date.UTC(ano,m,d))),info=escalaInfoDoDia(iso),f=asoHoliday(iso);rect(xx,yy,cw,ch,info.classe==='schedule-ab'?'b9def8':'ffdc78','c5d5e0');text(d+(f?'*':''),xx+cw/2,yy+(anual?8.5:19),anual?8.5:17,f?'b91c1c':'17354b',true,'center');text(info.rotulo,xx+cw/2,yy+(anual?17:36),anual?7:12,'17354b',false,'center');if(f){feriados.push(`${String(d).padStart(2,'0')}/${String(m+1).padStart(2,'0')} ${f}`);if(!anual)text(f,xx+cw/2,yy+49,7.5,'b91c1c',true,'center')}}});
 const fy=anual?529:530;rect(14,fy,W-28,19,'eef3f7');rect(20,fy+3,166,13,'b9def8');rect(194,fy+3,166,13,'ffdc78');text('A: 06h-18h | B: 18h-06h',25,fy+12,9);text('C: 06h-18h | D: 18h-06h',199,fy+12,9);text('* Feriado cadastrado',375,fy+12,9,'b91c1c');text('Fonte: Escala · XCMG CONNECT',W-24,fy+12,9,'17354b',false,'right');
 if(anual)feriados.forEach((f,i)=>text(f,16+Math.floor(i/4)*((W-28)/4),fy+28+(i%4)*8,7,'344b5d'));
 const stream=ops.join('\n')+'\n',objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',`<< /Length ${stream.length} >>\nstream\n${stream}endstream`];let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=`${i+1} 0 obj\n${o}\nendobj\n`});const start=pdf.length;pdf+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n`+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;return new Uint8Array(Array.from(pdf,c=>c.charCodeAt(0)));
}

function podeExportarEscalaPDF(){return temPermissao('escala_ver')&&temPermissao('escala_exportar_pdf')}
function autorizarEscalaPDF(){if(podeExportarEscalaPDF())return true;alert('Você não possui permissão para exportar a Escala em PDF.');return false}
function aplicarPermissaoEscalaPDF(){
 const permitido=podeExportarEscalaPDF(),btn=$('btnEscalaPDF'),dlg=$('escalaPdfDialog');
 if(btn)btn.classList.toggle('hidden',!permitido);
 if(!permitido&&dlg?.open)dlg.close();
}
function abrirEscalaPDF(){
 if(!autorizarEscalaPDF())return;
 if($('escalaPdfDialog')?.open)return;
 if(!escalaMesAtual)renderizarEscala();
 const dlg=document.createElement('dialog');dlg.id='escalaPdfDialog';dlg.style.cssText='max-width: min(92vw,420px);width:100%;padding:20px;border:1px solid #54748a;border-radius:12px;background:#102839;color:white';
 dlg.innerHTML=`<form method="dialog" style="display:grid;gap:12px"><h2>Exportar Escala PDF</h2><label>Formato<select id="epTipo"><option value="anual">Anual</option><option value="mensal">Mensal</option></select></label><label>Ano<input id="epAno" type="number" min="1900" max="2200" required value="${escalaMesAtual.ano}"></label><label id="epMesLabel" hidden>Mês<select id="epMes">${Array.from({length:12},(_,i)=>`<option value="${i}" ${i===escalaMesAtual.mes?'selected':''}>${escalaNomeMes(escalaMesAtual.ano,i).split(' de ')[0]}</option>`).join('')}</select></label><p>A4 paisagem • uma página</p><button type="submit">Gerar PDF</button><div id="epResultado" style="display:grid;gap:8px"></div><button type="button" id="epCancelar" class="secondary">Cancelar</button></form>`;
 document.body.append(dlg);const q=id=>dlg.querySelector('#'+id);q('epTipo').onchange=()=>{q('epMesLabel').hidden=q('epTipo').value==='anual'};q('epCancelar').onclick=()=>dlg.close();dlg.addEventListener('close',()=>dlg.remove());dlg.querySelector('form').onsubmit=e=>{e.preventDefault();if(!autorizarEscalaPDF()){dlg.close();return}const ano=Number(q('epAno').value),mes=q('epTipo').value==='anual'?null:Number(q('epMes').value);if(!Number.isInteger(ano)||ano<1900||ano>2200)return;try{const bytes=escalaPDFBytes(ano,mes),nome=`Escala-${ano}${mes===null?'':'-'+String(mes+1).padStart(2,'0')}.pdf`,blob=new Blob([bytes],{type:'application/pdf'}),url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=nome;a.textContent='Baixar / abrir PDF';a.onclick=e=>{if(!autorizarEscalaPDF()){e.preventDefault();dlg.close()}};a.style.cssText='display:block;padding:12px;color:white;background:#17649b;border-radius:8px;text-align:center';const result=dlg.querySelector('#epResultado');result.replaceChildren(a);if(typeof File==='function'&&navigator.share){const file=new File([blob],nome,{type:'application/pdf'});if(navigator.canShare?.({files:[file]})){const b=document.createElement('button');b.type='button';b.textContent='Compartilhar PDF';b.onclick=()=>{if(!autorizarEscalaPDF()){dlg.close();return}navigator.share({files:[file]}).catch(err=>{if(err.name!=='AbortError')alert('Use Baixar / abrir PDF.')})};result.append(b)}}a.click();setTimeout(()=>URL.revokeObjectURL(url),600000);}catch(err){console.error(err);alert('Não foi possível gerar o PDF. Tente novamente.');}};dlg.showModal();
}

// v6.10.85 — Homem × Frota
function hfChave(p){return `${normalizarTexto(p?.area||'')}|${normalizarTexto(p?.funcao||'')}|${normalizarTexto(p?.equipamento||'')}`}
function hfNormalizar(p={}){return {id:p.id??`local-hf-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,area:String(p.area||'').trim(),matricula:String(p.matricula||'').trim(),nome_completo:String(p.nome_completo||p.nome||'').trim(),funcao:String(p.funcao||'').trim(),equipamento:String(p.equipamento||'').trim().toUpperCase(),observacao:String(p.observacao||'').trim(),created_at:p.created_at||new Date().toISOString(),updated_at:p.updated_at||new Date().toISOString()}}
function hfColaborador(p){const m=String(p?.matricula||'').trim();const n=normalizarTexto(p?.nome_completo||'');return colaboradores.find(c=>(m&&String(c?.matricula||'').trim()===m)||(n&&normalizarTexto(c?.nome_completo||c?.nome_exibicao||'')===n))||null}
function hfNomeAtual(p){const c=hfColaborador(p);return String(c?.nome_completo||c?.nome_exibicao||p?.nome_completo||'').trim()}
function hfAusencia(p,data){
  const c=hfColaborador(p),mat=String(p?.matricula||c?.matricula||'').trim(),nome=normalizarTexto(hfNomeAtual(p));
  if(!mat&&!nome)return {status:'PENDENTE',motivo:'Sem profissional vinculado'};
  if(c&&statusEfetivo(c)!=='Ativo')return {status:'AUSENTE',motivo:statusEfetivo(c)};
  const fer=programacaoFerias.find(f=>mesmaPessoa({matricula:mat,nome_completo:hfNomeAtual(p)},f)&&dataISOFlex(f.inicio)<=data&&data<=dataISOFlex(f.fim)&&!['CANCELADO','NÃO APROVADO','NAO APROVADO'].includes(String(f.status||'').toUpperCase()));
  if(fer)return {status:'AUSENTE',motivo:'Férias'};
  const reg=registros.find(r=>!ehEspelhoProgramacaoFerias(r)&&mesmaPessoa({matricula:mat,nome_completo:hfNomeAtual(p)},r)&&dataISOFlex(r.inicio)<=data&&(!dataISOFlex(r.fim)||data<=dataISOFlex(r.fim))&&normalizarTexto(r.tipo)!=='folga compensada');
  if(reg)return {status:'AUSENTE',motivo:reg.tipo||reg.motivo||'Ocorrência ativa'};
  return {status:'DISPONIVEL',motivo:'Disponível'};
}
function hfPreencherDatalist(){const dl=$('hfMatriculasEfetivo');if(!dl)return;dl.innerHTML=colaboradores.filter(colaboradorAtivo).sort((a,b)=>String(a.nome_completo||'').localeCompare(String(b.nome_completo||''),'pt-BR')).map(c=>`<option value="${escapar(c.matricula||'')}" label="${escapar(c.nome_completo||c.nome_exibicao||'')}"></option>`).join('')}
function hfFiltros(){const el=$('hfFiltroArea');if(!el)return;const atual=el.value;const areas=[...new Set(homemFrota.map(x=>x.area).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));el.innerHTML='<option value="">Todas as áreas</option>'+areas.map(a=>`<option>${escapar(a)}</option>`).join('');el.value=atual}
function hfListaFiltrada(){const q=normalizarTexto($('hfPesquisa')?.value||''),area=$('hfFiltroArea')?.value||'',st=$('hfFiltroStatus')?.value||'',data=dataReferenciaPainel();return homemFrota.filter(p=>{const a=hfAusencia(p,data);const txt=normalizarTexto(`${p.area} ${p.matricula} ${hfNomeAtual(p)} ${p.funcao} ${p.equipamento} ${a.motivo}`);return(!q||txt.includes(q))&&(!area||p.area===area)&&(!st||a.status===st)}).sort((a,b)=>String(a.area).localeCompare(String(b.area),'pt-BR')||String(a.funcao).localeCompare(String(b.funcao),'pt-BR')||String(a.equipamento).localeCompare(String(b.equipamento),'pt-BR'))}
function renderizarHomemFrota(){
  if(!$('hfLista'))return;hfPreencherDatalist();hfFiltros();const data=dataReferenciaPainel(),lista=hfListaFiltrada();
  const estados=homemFrota.map(p=>hfAusencia(p,data)),disp=estados.filter(x=>x.status==='DISPONIVEL').length,pend=estados.filter(x=>x.status==='PENDENTE').length,total=homemFrota.length,cob=total?Math.round(disp/total*100):0;
  $('hfKpiTotal').textContent=total;$('hfKpiDisponiveis').textContent=disp;$('hfKpiPendentes').textContent=pend;if($('kpiFaltaMaoObra'))$('kpiFaltaMaoObra').textContent=podeVerDashboardItem('dashboard_falta_mao_obra')?pend:'';$('hfKpiCobertura').textContent=`${cob}%`;$('hfTotalExibido').textContent=`${lista.length} ${lista.length===1?'posição':'posições'}`;
  const porFuncao={};homemFrota.forEach(p=>{const f=p.funcao||'Não informado',a=hfAusencia(p,data);porFuncao[f]??={total:0,disponiveis:0,pendentes:0};porFuncao[f].total++;if(a.status==='DISPONIVEL')porFuncao[f].disponiveis++;if(a.status==='PENDENTE')porFuncao[f].pendentes++});
  const deficits=Object.entries(porFuncao).filter(([,v])=>v.pendentes>0).sort((a,b)=>b[1].pendentes-a[1].pendentes||a[0].localeCompare(b[0],'pt-BR'));
  $('hfDeficitFuncoes').innerHTML=deficits.length?`<div class="hf-deficit-head"><span>Função</span><span>Cobertura</span><span>Déficit</span></div>`+deficits.map(([f,v])=>`<button type="button" class="hf-deficit-row" data-hf-deficit="${escapar(f)}" title="Mostrar posições sem cobertura desta função"><strong>${escapar(f)}</strong><small>${v.disponiveis}/${v.total}</small><span>🔴 ${v.pendentes}</span></button>`).join(''):'<div class="hf-empty-ok">✓ Todas as funções estão cobertas na data do painel.</div>';
  const mobile=$('hfListaMobile');
  if(mobile) mobile.innerHTML=lista.length?lista.map(p=>{const a=hfAusencia(p,data),nome=hfNomeAtual(p)||'SEM PROFISSIONAL';const cls=a.status==='DISPONIVEL'?'hf-status-ok':a.status==='AUSENTE'?'hf-status-warn':'hf-status-danger';const sit=a.status==='DISPONIVEL'?'Disponível':a.status==='AUSENTE'?`Ausente • ${a.motivo}`:'Pendente • Sem profissional';return `<details class="hf-mobile-card"><summary><span class="hf-mobile-head"><strong>${escapar(p.equipamento)}</strong><span class="hf-mobile-person">${escapar(nome)}</span><small>${escapar(p.area)} · Mat. ${escapar(p.matricula||'—')}</small></span><span class="hf-mobile-side"><span class="hf-status ${cls}">${escapar(sit)}</span><span class="hf-mobile-chevron">⌄</span></span></summary><div class="hf-mobile-details"><div><small>Função</small><span>${escapar(p.funcao)}</span></div><div><small>Área</small><span>${escapar(p.area)}</span></div><div><small>Matrícula</small><span>${escapar(p.matricula||'—')}</span></div><div class="hf-mobile-actions"><strong>Ações</strong>${p.matricula?`<button type="button" data-unlink-hf="${escapar(String(p.id))}">Desvincular profissional</button>`:`<button type="button" data-link-hf="${escapar(String(p.id))}">Vincular profissional</button>`}<button type="button" data-edit-hf="${escapar(String(p.id))}">Editar frota</button><button type="button" class="danger-text" data-delete-hf="${escapar(String(p.id))}">Excluir frota</button></div></div></details>`}).join(''):'<div class="empty-state">Nenhuma posição encontrada.</div>';
  $('hfLista').innerHTML=lista.length?`<table class="hf-table"><thead><tr><th>Área</th><th>Matrícula</th><th>Nome completo</th><th>Função</th><th>Equipamento</th><th>Situação</th><th></th></tr></thead><tbody>${lista.map(p=>{const a=hfAusencia(p,data),nome=hfNomeAtual(p);const cls=a.status==='DISPONIVEL'?'hf-status-ok':a.status==='AUSENTE'?'hf-status-warn':'hf-status-danger';const sit=a.status==='DISPONIVEL'?'Disponível':a.status==='AUSENTE'?`Ausente • ${a.motivo}`:'Pendente • Sem profissional';return `<tr><td>${escapar(p.area)}</td><td>${escapar(p.matricula||'—')}</td><td class="hf-name">${escapar(nome||'PENDENTE')}</td><td>${escapar(p.funcao)}</td><td><strong>${escapar(p.equipamento)}</strong></td><td><span class="hf-status ${cls}">${escapar(sit)}</span></td><td><details class="row-menu"><summary>⋮</summary><div class="row-menu-pop">${p.matricula?`<button type="button" data-unlink-hf="${escapar(String(p.id))}">Desvincular profissional</button>`:`<button type="button" data-link-hf="${escapar(String(p.id))}">Vincular profissional</button>`}<button type="button" data-edit-hf="${escapar(String(p.id))}">Editar frota</button><button type="button" class="danger-text" data-delete-hf="${escapar(String(p.id))}">Excluir frota</button></div></details></td></tr>`}).join('')}</tbody></table>`:'<div class="empty-state">Nenhuma posição encontrada.</div>';
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-hf-deficit]');if(!b)return;const q=$('hfPesquisa'),st=$('hfFiltroStatus');if(q)q.value=b.dataset.hfDeficit||'';if(st)st.value='';renderizarHomemFrota();$('hfLista')?.scrollIntoView({behavior:'smooth',block:'start'})})
function hfAbrirEditor(id=null){const permissao=id?'homem_frota_editar':'homem_frota_adicionar';if(!exigirPermissao(permissao))return;editandoHFId=id;const p=id?homemFrota.find(x=>String(x.id)===String(id)):null;$('hfEditorTitulo').textContent=p?'Editar frota':'Adicionar frota';$('hfArea').value=p?.area||'';$('hfFuncao').value=p?.funcao||'';$('hfEquipamento').value=p?.equipamento||'';$('hfMatricula').value=p?.matricula||'';$('hfNome').value=hfNomeAtual(p||{})||'';$('hfObservacao').value=p?.observacao||'';$('hfEditorBox').classList.remove('hidden');$('hfImportBox').classList.add('hidden');$('hfStatusEditor').textContent='';$('hfArea').focus()}
function hfFecharEditor(){editandoHFId=null;$('hfEditorBox')?.classList.add('hidden');['hfArea','hfFuncao','hfEquipamento','hfMatricula','hfNome','hfObservacao'].forEach(id=>{if($(id))$(id).value=''})}
function hfAbrirVinculo(id){if(!exigirPermissao('homem_frota_vincular'))return;const p=homemFrota.find(x=>String(x.id)===String(id));if(!p||p.matricula)return;hfVinculoId=id;const sel=$('hfVinculoProfissional');if(!sel)return;const ativos=colaboradores.filter(colaboradorAtivo).sort((a,b)=>{const am=normalizarTexto(a.funcao||'')===normalizarTexto(p.funcao||'')?0:1,bm=normalizarTexto(b.funcao||'')===normalizarTexto(p.funcao||'')?0:1;return am-bm||String(a.nome_completo||a.nome_exibicao||'').localeCompare(String(b.nome_completo||b.nome_exibicao||''),'pt-BR')});sel.innerHTML='<option value="">Selecione pelo nome ou matrícula</option>'+ativos.map(c=>`<option value="${escapar(String(c.matricula||''))}">${escapar(String(c.matricula||''))} — ${escapar(c.nome_completo||c.nome_exibicao||'')} — ${escapar(c.funcao||'Sem função')}</option>`).join('');$('hfVinculoPosicao').textContent=`${p.equipamento} • ${p.area} • ${p.funcao}`;$('hfVinculoDetalhes').textContent='';$('hfVinculoBox').classList.remove('hidden');$('hfEditorBox').classList.add('hidden');$('hfImportBox').classList.add('hidden');sel.value='';setTimeout(()=>sel.focus(),50)}
function hfFecharVinculo(){hfVinculoId=null;$('hfVinculoBox')?.classList.add('hidden');if($('hfVinculoProfissional'))$('hfVinculoProfissional').value='';if($('hfVinculoDetalhes'))$('hfVinculoDetalhes').textContent=''}
function hfAtualizarDetalhesVinculo(){const p=homemFrota.find(x=>String(x.id)===String(hfVinculoId)),m=String($('hfVinculoProfissional')?.value||'').trim(),c=colaboradores.find(x=>String(x.matricula||'').trim()===m),st=$('hfVinculoDetalhes');if(!st)return;if(!c){st.textContent='';return}const comp=normalizarTexto(c.funcao||'')===normalizarTexto(p?.funcao||'');st.textContent=`${c.nome_completo||c.nome_exibicao||''} • ${c.funcao||'Função não informada'}${comp?' • Função compatível':' • Atenção: função diferente da posição'}`}
async function hfSalvarVinculo(){if(!exigirPermissao('homem_frota_vincular'))return;const p=homemFrota.find(x=>String(x.id)===String(hfVinculoId)),m=String($('hfVinculoProfissional')?.value||'').trim(),c=colaboradores.find(x=>String(x.matricula||'').trim()===m);if(!p){hfFecharVinculo();return}if(!c){$('hfVinculoDetalhes').textContent='Selecione um profissional do Efetivo.';return}const outra=homemFrota.find(x=>String(x.matricula||'').trim()===m&&String(x.id)!==String(p.id));if(outra&&!confirm(`${c.nome_completo||c.nome_exibicao||m} já está vinculado à posição ${outra.equipamento}.

Deseja vincular também nesta posição?`))return;const comp=normalizarTexto(c.funcao||'')===normalizarTexto(p.funcao||'');if(!comp&&!confirm(`A função do profissional no Efetivo é "${c.funcao||'não informada'}", diferente da posição "${p.funcao}".

Deseja vincular mesmo assim?`))return;p.matricula=String(c.matricula||'').trim();p.nome_completo=String(c.nome_completo||c.nome_exibicao||'').trim();p.updated_at=new Date().toISOString();gravarLocal(HF_KEY,homemFrota);renderizarHomemFrota();hfFecharVinculo();await hfPersistirItem(p,p.id)}
function hfSincronizarNomePorMatricula(){const m=String($('hfMatricula')?.value||'').trim();const c=colaboradores.find(x=>String(x.matricula||'').trim()===m);if(c){if($('hfNome'))$('hfNome').value=c.nome_completo||c.nome_exibicao||'';if($('hfFuncao'))$('hfFuncao').value=String(c.funcao||'').trim().toUpperCase()}else if(m&&$('hfNome'))$('hfNome').value=''}
async function hfPersistirItem(item,originalId=null){gravarLocal(HF_KEY,homemFrota);if(!estaOnline()||!db)return;try{let error;if(originalId&&!String(originalId).startsWith('local-hf-'))({error}=await db.from(HF_TABLE).update({area:item.area,matricula:item.matricula||null,nome_completo:item.nome_completo||null,funcao:item.funcao,equipamento:item.equipamento,observacao:item.observacao||null,updated_at:new Date().toISOString()}).eq('id',originalId));else({error}=await db.from(HF_TABLE).upsert({area:item.area,matricula:item.matricula||null,nome_completo:item.nome_completo||null,funcao:item.funcao,equipamento:item.equipamento,observacao:item.observacao||null,updated_at:new Date().toISOString()},{onConflict:'area,funcao,equipamento'}));if(error)throw error;hfNuvemDisponivel=true;await carregarHomemFrotaNuvem()}catch(e){hfNuvemDisponivel=false;console.warn('Homem × Frota salvo apenas neste aparelho. Execute a migração v6.10.82 para sincronizar.',e)}}
async function hfSalvar(){const permissao=editandoHFId?'homem_frota_editar':'homem_frota_adicionar';if(!exigirPermissao(permissao))return;const matricula=String($('hfMatricula').value||'').trim(),col=matricula?colaboradores.find(x=>String(x.matricula||'').trim()===matricula):null;if(matricula&&!col){$('hfStatusEditor').textContent='Matrícula não encontrada no Efetivo. Cadastre ou corrija o colaborador no Efetivo primeiro.';return}const novo=hfNormalizar({area:$('hfArea').value,funcao:$('hfFuncao').value,equipamento:$('hfEquipamento').value,matricula,nome_completo:col?(col.nome_completo||col.nome_exibicao||''):'',observacao:$('hfObservacao').value});if(!novo.area||!novo.funcao||!novo.equipamento){$('hfStatusEditor').textContent='Preencha Área, Função e Equipamento.';return}const duplicado=homemFrota.find(x=>hfChave(x)===hfChave(novo)&&String(x.id)!==String(editandoHFId));if(duplicado){$('hfStatusEditor').textContent='Já existe uma posição com a mesma Área, Função e Equipamento.';return}const originalId=editandoHFId;if(originalId){const i=homemFrota.findIndex(x=>String(x.id)===String(originalId));if(i>=0)novo.id=homemFrota[i].id,homemFrota[i]=novo}else homemFrota.push(novo);gravarLocal(HF_KEY,homemFrota);renderizarHomemFrota();hfFecharEditor();await hfPersistirItem(novo,originalId)}
async function hfDesvincular(id){if(!exigirPermissao('homem_frota_desvincular'))return;const p=homemFrota.find(x=>String(x.id)===String(id));if(!p||!p.matricula)return;if(!confirm(`Desvincular ${hfNomeAtual(p)||p.matricula} da posição ${p.equipamento}?\n\nA Área, Função e o Equipamento serão mantidos e a posição ficará PENDENTE.`))return;p.matricula='';p.nome_completo='';p.updated_at=new Date().toISOString();gravarLocal(HF_KEY,homemFrota);renderizarHomemFrota();await hfPersistirItem(p,p.id)}
async function hfExcluir(id){if(!exigirPermissao('homem_frota_excluir'))return;const p=homemFrota.find(x=>String(x.id)===String(id));if(!p)return;if(p.matricula){alert(`Esta frota possui um profissional vinculado (${hfNomeAtual(p)||p.matricula}).\n\nDesvincule o profissional antes de excluir a frota.`);return}if(!confirm(`Excluir definitivamente a frota/posição ${p.equipamento} • ${p.funcao}?\n\nÁrea, Função e Equipamento serão removidos do Homem × Frota. Nenhum colaborador será excluído do Efetivo.`))return;homemFrota=homemFrota.filter(x=>String(x.id)!==String(id));gravarLocal(HF_KEY,homemFrota);renderizarHomemFrota();if(estaOnline()&&db&&!String(id).startsWith('local-hf-')){try{const {error}=await db.from(HF_TABLE).delete().eq('id',id);if(error)throw error}catch(e){console.warn('Não foi possível excluir Homem × Frota na nuvem.',e)}}}
async function carregarHomemFrotaNuvem(){if(!db||!estaOnline()){homemFrota=lerLocal(HF_KEY,[]);renderizarHomemFrota();return false}try{const {data,error}=await db.from(HF_TABLE).select('*').order('area',{ascending:true});if(error)throw error;hfNuvemDisponivel=true;const nuvem=(data||[]).map(hfNormalizar);const locais=lerLocal(HF_KEY,[]);homemFrota=nuvem.length?nuvem:(Array.isArray(locais)?locais:[]);gravarLocal(HF_KEY,homemFrota);renderizarHomemFrota();return true}catch(e){hfNuvemDisponivel=false;homemFrota=lerLocal(HF_KEY,[]);renderizarHomemFrota();console.warn('Tabela Homem × Frota ainda não disponível na nuvem.',e);return false}}
function hfLerPlanilha(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=e=>{try{const wb=XLSX.read(e.target.result,{type:'array'}),ws=wb.Sheets[wb.SheetNames[0]],rows=XLSX.utils.sheet_to_json(ws,{defval:''});resolve(rows)}catch(err){reject(err)}};reader.onerror=reject;reader.readAsArrayBuffer(file)})}
function hfCampo(row,nomes){const entradas=Object.entries(row||{});for(const nome of nomes){const alvo=normalizarTexto(nome).replace(/[^a-z0-9]/g,'');const achou=entradas.find(([k])=>normalizarTexto(k).replace(/[^a-z0-9]/g,'')===alvo);if(achou)return achou[1]}return''}
async function hfImportar(){if(!exigirPermissao('homem_frota_importar','Você não possui permissão para importar o Homem × Frota.'))return;const file=$('planilhaHF')?.files?.[0],st=$('hfStatusImportacao');if(!file){st.textContent='Selecione uma planilha.';return}try{st.textContent='Lendo planilha...';const rows=await hfLerPlanilha(file);let novos=0,atualizados=0,ignorados=0;for(const row of rows){const p=hfNormalizar({area:hfCampo(row,['Área','Area']),matricula:hfCampo(row,['Matrícula','Matricula']),nome_completo:hfCampo(row,['Nome completo','Nome','Colaborador']),funcao:hfCampo(row,['Função','Funcao']),equipamento:hfCampo(row,['Equipamento','TAG','Tag'])});if(!p.area||!p.funcao||!p.equipamento){ignorados++;continue}if(p.matricula){const col=colaboradores.find(x=>String(x.matricula||'').trim()===String(p.matricula).trim());if(!col){ignorados++;continue}p.nome_completo=col.nome_completo||col.nome_exibicao||''}else p.nome_completo='';const i=homemFrota.findIndex(x=>hfChave(x)===hfChave(p));if(i>=0){p.id=homemFrota[i].id;p.observacao=homemFrota[i].observacao||'';homemFrota[i]=p;atualizados++}else{homemFrota.push(p);novos++}}
    gravarLocal(HF_KEY,homemFrota);renderizarHomemFrota();
    if(estaOnline()&&db){try{const payload=homemFrota.map(p=>({area:p.area,matricula:p.matricula||null,nome_completo:p.nome_completo||null,funcao:p.funcao,equipamento:p.equipamento,observacao:p.observacao||null,updated_at:new Date().toISOString()}));const {error}=await db.from(HF_TABLE).upsert(payload,{onConflict:'area,funcao,equipamento'});if(error)throw error;hfNuvemDisponivel=true;await carregarHomemFrotaNuvem()}catch(e){hfNuvemDisponivel=false;console.warn(e)}}
    st.textContent=`Importação concluída: ${novos} nova(s), ${atualizados} atualizada(s)${ignorados?` e ${ignorados} ignorada(s) por falta de Área/Função/Equipamento`:''}.`;
  }catch(e){console.error(e);st.textContent='Não foi possível importar a planilha.'}}
function hfExportar(){if(!exigirPermissao('homem_frota_exportar'))return;const data=dataReferenciaPainel();const rows=homemFrota.map(p=>{const a=hfAusencia(p,data);return {'Área':p.area,'Matrícula':p.matricula||'','Nome completo':hfNomeAtual(p)||'','Função':p.funcao,'Equipamento':p.equipamento,'Situação':a.status==='DISPONIVEL'?'Disponível':a.status==='AUSENTE'?`Ausente - ${a.motivo}`:'Pendente - Sem profissional','Observação':p.observacao||''}});const ws=XLSX.utils.json_to_sheet(rows),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Homem x Frota');exportarPlanilhaCorporativa(wb,`Homem_x_Frota_${data}.xlsx`)}


// ===== MÓDULO ATIVOS v6.12.00 =====
const ATIVOS_KEY='xcmg_ativos_v1';
const ATIVOS_INICIAIS=[{"area":"USINA / MINA","regime":"ADM","tag":"1JA350","placa":"UAI6I72","modelo":"M.BENZ / ACTROS 2651S","tipo":"CARRETA PRANCHA","mobilizacao":"2024-08-01","desmobilizacao":""},{"area":"MINA","regime":"ADM","tag":"1JA259","placa":"UAI6I64","modelo":"M.BENZ / ACTROS 2651S","tipo":"CARRETA PRANCHA","mobilizacao":"2024-07-12","desmobilizacao":""},{"area":"USINA / MINA","regime":"TURNO","tag":"1JA261","placa":"UAI6I62","modelo":"M.BENZ / ACTROS 2651S","tipo":"CARRETA PRANCHA","mobilizacao":"2024-08-01","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA268","placa":"UAI6I78","modelo":"M.BENZ / ACTROS 2651S","tipo":"CARRETA PRANCHA","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA269","placa":"UAI6I76","modelo":"M.BENZ / ACTROS 2651S","tipo":"CARRETA PRANCHA","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA273","placa":"UAI6I70","modelo":"M.BENZ / ACTROS 2651S","tipo":"CARRETA PRANCHA","mobilizacao":"2024-07-13","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA277","placa":"UAI6I69","modelo":"M.BENZ / ACTROS 2651S","tipo":"CARRETA PRANCHA","mobilizacao":"2024-07-13","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA368","placa":"NF 3857","modelo":"XCF1612K - XUG1612KTRAD00054","tipo":"EMPILHADEIRA","mobilizacao":"2024-10-01","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA369","placa":"NF 3858","modelo":"XCF1612K - XUG1612KCRAD00058","tipo":"EMPILHADEIRA","mobilizacao":"2024-08-21","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA371","placa":"NF 3859","modelo":"XCF1612K - XUG1612KKRAD00056","tipo":"EMPILHADEIRA","mobilizacao":"2024-10-02","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA372","placa":"NF 3860","modelo":"XCF1612K - XUG1612KPRAD00055","tipo":"EMPILHADEIRA","mobilizacao":"2024-08-21","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA373","placa":"NF 3861","modelo":"XCF1612K - XUG1612KJRAD00057","tipo":"EMPILHADEIRA","mobilizacao":"2024-08-21","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA374","placa":"NF 3862","modelo":"XCF706K - XUG0706KLRAD00059","tipo":"EMPILHADEIRA","mobilizacao":"2024-09-21","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA375","placa":"NF 3863","modelo":"XCF1006K - XUG1006KTRAD00061","tipo":"EMPILHADEIRA","mobilizacao":"2024-09-21","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA376","placa":"NF 3864","modelo":"XCF106K - XUG0706KTRAD00062","tipo":"EMPILHADEIRA","mobilizacao":"2024-09-21","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA415","placa":"NF 4043","modelo":"XCF706K - XUG0706KARAD00108","tipo":"EMPILHADEIRA","mobilizacao":"2024-09-21","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA221","placa":"RVK8F05","modelo":"I/MO XCMG CR XCT110-BRII","tipo":"GUINDASTE","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"USINA / MINA","regime":"ADM","tag":"1JA501","placa":"TDD4G46","modelo":"I/MO XCMG CR XCA500-BR","tipo":"GUINDASTE","mobilizacao":"2024-12-17","desmobilizacao":""},{"area":"USINA","regime":"ADM","tag":"1JA228","placa":"RVK8F17","modelo":"I/MO XCMG CR XCT110-BRII","tipo":"GUINDASTE","mobilizacao":"2024-07-19","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA226","placa":"RVK8F15","modelo":"I/MO XCMG CR XCT110-BRII","tipo":"GUINDASTE","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA229","placa":"RVK8F11","modelo":"I/MO XCMG CR XCT110-BRII","tipo":"GUINDASTE","mobilizacao":"2024-07-08","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA218","placa":"RVK8F38","modelo":"I/MO XCMG CR XCA250-BRII","tipo":"GUINDASTE","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA231","placa":"RVK8F42","modelo":"I/MO XCMG CR XCA250-BRII","tipo":"GUINDASTE","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA230","placa":"RVK8F41","modelo":"I/MO XCMG CR XCT70-BRII","tipo":"GUINDASTE","mobilizacao":"2024-07-10","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA219","placa":"RVK8F37","modelo":"I/MO XCMG CR XCT70-BRII","tipo":"GUINDASTE","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA327","placa":"RVK8F19","modelo":"I/MO XCMG CR XCT110-BRII","tipo":"GUINDASTE","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA241","placa":"SYJ7J18","modelo":"I/MO XCMG CR XCA250BRI","tipo":"GUINDASTE","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA242","placa":"RVK8F43","modelo":"I/MO XCMG CR XCA250-BRII","tipo":"GUINDASTE","mobilizacao":"2024-07-10","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA337","placa":"SYYPE88","modelo":"I/MO XCMG GUIND XCT35-BR","tipo":"GUINDASTE","mobilizacao":"2024-07-22","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA338","placa":"SYY9E90","modelo":"I/MO XCMG GUIND XCT35-BR","tipo":"GUINDASTE","mobilizacao":"2024-07-22","desmobilizacao":""},{"area":"USINA / MINA","regime":"RESERVA","tag":"1JA365","placa":"TCC4D14","modelo":"I/MO XCMG CR XCA250-BRII","tipo":"GUINDASTE","mobilizacao":"2024-08-24","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA349","placa":"SYY8J42","modelo":"M.BENZ / ATEGO 2730CE","tipo":"GUINDAUTO","mobilizacao":"2024-07-22","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA348","placa":"SYY8J49","modelo":"M.BENZ / ATEGO 2730CE","tipo":"GUINDAUTO","mobilizacao":"2024-07-22","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA347","placa":"SYY8J46","modelo":"M.BENZ / ATEGO 2730CE","tipo":"GUINDAUTO","mobilizacao":"2024-07-22","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA343","placa":"SYY8J51","modelo":"M.BENZ / ATEGO 2730CE","tipo":"GUINDAUTO","mobilizacao":"2024-07-22","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA342","placa":"SYY8J40","modelo":"M.BENZ / ATEGO 2730CE","tipo":"GUINDAUTO","mobilizacao":"2024-07-23","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA341","placa":"SYY8J52","modelo":"M.BENZ / ATEGO 2730CE","tipo":"GUINDAUTO","mobilizacao":"2024-07-23","desmobilizacao":""},{"area":"USINA / MINA","regime":"RESERVA","tag":"1JA340","placa":"SYY8J55","modelo":"M.BENZ / ATEGO 2730CE","tipo":"GUINDAUTO","mobilizacao":"2024-07-23","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA339","placa":"SYY8J45","modelo":"M.BENZ / ATEGO 2730CE","tipo":"GUINDAUTO","mobilizacao":"2024-07-22","desmobilizacao":""},{"area":"USINA / MINA","regime":"RESERVA","tag":"1JA366","placa":"TCA9I32","modelo":"M. BENZ / ATEGO 3330","tipo":"GUINDAUTO","mobilizacao":"2024-08-08","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA377","placa":"SRV4I62","modelo":"VW / 27.260 CRM 6X4","tipo":"GUINDAUTO","mobilizacao":"2024-08-08","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA378","placa":"SRT7H77","modelo":"VW / 27.260 CRM 6X4","tipo":"GUINDAUTO","mobilizacao":"2024-08-08","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA379","placa":"SRT6D13","modelo":"VW / 27.260 CRM 6X4","tipo":"GUINDAUTO","mobilizacao":"2024-08-08","desmobilizacao":""},{"area":"USINA","regime":"ADM","tag":"1JA403","placa":"SRV4I60","modelo":"VW / 27.260 CRM 6X4","tipo":"GUINDAUTO","mobilizacao":"2024-12-16","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA537","placa":"","modelo":"","tipo":"GUINDAUTO","mobilizacao":"","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA536","placa":"","modelo":"","tipo":"GUINDAUTO","mobilizacao":"","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA562","placa":"","modelo":"","tipo":"GUINDAUTO","mobilizacao":"","desmobilizacao":""},{"area":"MINA","regime":"ADM","tag":"1JA405","placa":"SRT7B51","modelo":"VW / 27.260 CRM 6X4","tipo":"GUINDAUTO","mobilizacao":"2024-12-16","desmobilizacao":""},{"area":"MINA","regime":"ADM","tag":"1JA406","placa":"SRT7B50","modelo":"VW / 27.260 CRM 6X4","tipo":"GUINDAUTO","mobilizacao":"2024-12-16","desmobilizacao":""},{"area":"USINA","regime":"ADM","tag":"1JA407","placa":"SRT7B47","modelo":"VW / 27.260 CRM 6X4","tipo":"GUINDAUTO","mobilizacao":"2024-12-16","desmobilizacao":""},{"area":"USINA","regime":"ADM","tag":"1JA408","placa":"SRV7I71","modelo":"VW / 27.260 CRM 6X4","tipo":"GUINDAUTO","mobilizacao":"2025-01-01","desmobilizacao":""},{"area":"USINA","regime":"ADM","tag":"1JA409","placa":"SRV4I65","modelo":"VW / 27.260 CRM 6X4","tipo":"GUINDAUTO","mobilizacao":"2024-12-16","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA410","placa":"SRT7B45","modelo":"VW / 27.260 CRM 6X4","tipo":"GUINDAUTO","mobilizacao":"2024-12-16","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA360","placa":"SYY8J57","modelo":"M.BENZ / ATEGO 2730CE","tipo":"GUINDAUTO ADAPTADO","mobilizacao":"2024-08-01","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA416","placa":"RIC7A71","modelo":"VW / 262.280 CRM 4X6","tipo":"GUINDAUTO SKY MUNCK","mobilizacao":"2024-01-08","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA283","placa":"RTC1G80","modelo":"RODOMOURA PR0 4E","tipo":"IMPLEMENTO","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA284","placa":"RNX5J18","modelo":"RODOMOURA PR0 4E","tipo":"IMPLEMENTO","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"USINA / MINA","regime":"ADM","tag":"1JA303","placa":"RTC3C67","modelo":"RODOMOURA PR0 4E","tipo":"IMPLEMENTO","mobilizacao":"2024-07-29","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA282","placa":"RNX4J19","modelo":"RODOMOURA PR0 4E","tipo":"IMPLEMENTO","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"USINA","regime":"TURNO","tag":"1JA285","placa":"RNF2D02","modelo":"RODOMOURA PR0 4E","tipo":"IMPLEMENTO","mobilizacao":"2024-07-07","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA361","placa":"TCC1J53","modelo":"SR / RODOMOURA","tipo":"IMPLEMENTO","mobilizacao":"2024-08-14","desmobilizacao":""},{"area":"MINA","regime":"TURNO","tag":"1JA362","placa":"TCC0G38","modelo":"SR / RODOMOURA","tipo":"IMPLEMENTO","mobilizacao":"2024-08-14","desmobilizacao":""}];
let ativos=lerLocal(ATIVOS_KEY,[]),editandoAtivoTag=null;
if(!Array.isArray(ativos)||!ativos.length){ativos=ATIVOS_INICIAIS.map(x=>({...x,status:x.desmobilizacao?'Desmobilizado':'Ativo'}));gravarLocal(ATIVOS_KEY,ativos)}
function ativoFmtData(v){if(!v)return '—';const p=String(v).slice(0,10).split('-');return p.length===3?`${p[2]}/${p[1]}/${p[0]}`:v}
function ativoNormalizar(x){return {area:String(x.area||'').trim().toUpperCase(),regime:String(x.regime||'').trim().toUpperCase(),tag:String(x.tag||'').trim().toUpperCase(),placa:String(x.placa||'').trim().toUpperCase(),modelo:String(x.modelo||'').trim().toUpperCase(),tipo:String(x.tipo||'').trim().toUpperCase(),mobilizacao:String(x.mobilizacao||'').slice(0,10),desmobilizacao:String(x.desmobilizacao||'').slice(0,10),status:x.desmobilizacao?'Desmobilizado':(x.status||'Ativo')}}
function renderizarAtivos(){const q=normalizarTexto($('ativosPesquisa')?.value||''),fa=$('ativosFiltroArea')?.value||'',fr=$('ativosFiltroRegime')?.value||'',fs=$('ativosFiltroStatus')?.value||'';ativos=ativos.map(ativoNormalizar);const areas=[...new Set(ativos.map(a=>a.area).filter(Boolean))].sort(),regimes=[...new Set(ativos.map(a=>a.regime).filter(Boolean))].sort();if($('ativosFiltroArea')){const atual=$('ativosFiltroArea').value;$('ativosFiltroArea').innerHTML='<option value="">Todas as áreas</option>'+areas.map(a=>`<option>${escapar(a)}</option>`).join('');$('ativosFiltroArea').value=atual}if($('ativosFiltroRegime')){const atual=$('ativosFiltroRegime').value;$('ativosFiltroRegime').innerHTML='<option value="">Todos os regimes</option>'+regimes.map(r=>`<option>${escapar(r)}</option>`).join('');$('ativosFiltroRegime').value=atual}const lista=ativos.filter(a=>(!q||normalizarTexto([a.tag,a.placa,a.modelo,a.tipo,a.area,a.regime].join(' ')).includes(q))&&(!fa||a.area===fa)&&(!fr||a.regime===fr)&&(!fs||a.status===fs));$('ativosKpiTotal').textContent=ativos.length;$('ativosKpiAtivos').textContent=ativos.filter(a=>a.status==='Ativo').length;$('ativosKpiMina').textContent=ativos.filter(a=>a.area==='MINA').length;$('ativosKpiUsina').textContent=ativos.filter(a=>a.area==='USINA').length;if($('ativosKpiUsinaMina'))$('ativosKpiUsinaMina').textContent=ativos.filter(a=>{const area=a.area.replace(/\s+/g,' ');return area==='USINA / MINA'||area==='MINA / USINA'||area==='USINA/MINA'||area==='MINA/USINA'}).length;$('ativosTotalExibido').textContent=`${lista.length} ativos`;$('ativosLista').innerHTML=`<table class="hf-table ativos-table"><thead><tr><th>Área</th><th>Regime</th><th>TAG</th><th>Placa</th><th>Modelo</th><th>Tipo</th><th>Status</th><th>Ações</th></tr></thead><tbody>${lista.map(a=>`<tr><td>${escapar(a.area)}</td><td>${escapar(a.regime)}</td><td><strong>${escapar(a.tag)}</strong></td><td>${escapar(a.placa||'—')}</td><td>${escapar(a.modelo||'—')}</td><td>${escapar(a.tipo)}</td><td><span class="ativo-badge ${a.status==='Ativo'?'ok':a.status==='Desmobilizado'?'off':'warn'}">${escapar(a.status)}</span></td><td><button class="secondary small" data-edit-ativo="${escapar(a.tag)}">Editar</button></td></tr>`).join('')}</tbody></table>`}
function abrirEditorAtivo(tag=null){if(!temPermissao('ativos_ver')||!exigirPermissao(tag?'ativos_editar':'ativos_cadastrar'))return;editandoAtivoTag=tag;const a=tag?ativos.find(x=>x.tag===tag):null;$('ativoEditorTitulo').textContent=a?'Editar Ativo':'Cadastro de Ativo';['Area','Regime','Tag','Placa','Modelo','Tipo','Mobilizacao','Desmobilizacao','Status'].forEach(k=>{const el=$('ativo'+k);if(el)el.value=a?.[k.toLowerCase()]||(k==='Status'?'Ativo':'')});$('ativoEditorBox').classList.remove('hidden');$('ativoImportBox').classList.add('hidden');$('ativoTag').focus()}
function fecharEditorAtivo(){$('ativoEditorBox').classList.add('hidden');editandoAtivoTag=null}
function salvarAtivo(){if(!temPermissao('ativos_ver')||!exigirPermissao(editandoAtivoTag?'ativos_editar':'ativos_cadastrar'))return;const a=ativoNormalizar({area:$('ativoArea').value,regime:$('ativoRegime').value,tag:$('ativoTag').value,placa:$('ativoPlaca').value,modelo:$('ativoModelo').value,tipo:$('ativoTipo').value,mobilizacao:$('ativoMobilizacao').value,desmobilizacao:$('ativoDesmobilizacao').value,status:$('ativoStatus').value});if(!a.area||!a.regime||!a.tag||!a.tipo){$('ativoStatusEditor').textContent='Preencha Área, Regime, TAG e Tipo.';return}const dup=ativos.find(x=>x.tag===a.tag&&x.tag!==editandoAtivoTag);if(dup){$('ativoStatusEditor').textContent='Já existe um ativo com esta TAG.';return}if(editandoAtivoTag)ativos=ativos.map(x=>x.tag===editandoAtivoTag?a:x);else ativos.push(a);gravarLocal(ATIVOS_KEY,ativos);fecharEditorAtivo();renderizarAtivos()}
function excelData(v){if(v===undefined||v===null||v==='')return '';if(typeof v==='number'){const d=new Date(Date.UTC(1899,11,30)+v*86400000);return d.toISOString().slice(0,10)}const s=String(v).trim();const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return m?`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:s.slice(0,10)}
async function importarAtivos(){if(!temPermissao('ativos_ver')||!exigirPermissao('ativos_importar'))return;const f=$('planilhaAtivos')?.files?.[0],st=$('ativoStatusImportacao');if(!f){st.textContent='Selecione uma planilha.';return}try{const buf=await f.arrayBuffer(),wb=XLSX.read(buf,{type:'array',cellDates:false}),rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''});let n=0,u=0;for(const r of rows){const get=(...ks)=>{for(const k of Object.keys(r))if(ks.some(x=>normalizarTexto(k)===normalizarTexto(x)))return r[k];return ''};const a=ativoNormalizar({area:get('ÁREA','AREA'),regime:get('REGIME'),tag:get('TAG'),placa:get('PLACA'),modelo:get('MODELO'),tipo:get('TIPO'),mobilizacao:excelData(get('DATA DE MOB.','DATA DE MOB','DATA DE MOBILIZAÇÃO')),desmobilizacao:excelData(get('DATA DE DESM.','DATA DE DESM','DATA DE DESMOBILIZAÇÃO'))});if(!a.tag)continue;const i=ativos.findIndex(x=>x.tag===a.tag);if(i>=0){ativos[i]={...ativos[i],...a};u++}else{ativos.push(a);n++}}gravarLocal(ATIVOS_KEY,ativos);renderizarAtivos();st.textContent=`Importação concluída: ${n} novos e ${u} atualizados.`}catch(e){console.error(e);st.textContent='Não foi possível ler a planilha.'}}
async function exportarAtivos(){if(!temPermissao('ativos_ver')||!exigirPermissao('ativos_exportar'))return;
  const q=normalizarTexto($('ativosPesquisa')?.value||''),fa=$('ativosFiltroArea')?.value||'',fr=$('ativosFiltroRegime')?.value||'',fs=$('ativosFiltroStatus')?.value||'';
  const base=ativos.map(ativoNormalizar).filter(a=>(!q||normalizarTexto([a.tag,a.placa,a.modelo,a.tipo,a.area,a.regime].join(' ')).includes(q))&&(!fa||a.area===fa)&&(!fr||a.regime===fr)&&(!fs||a.status===fs));
  if(!base.length){alert('Não há ativos para os filtros selecionados.');return;}
  if(!window.ExcelJS){alert('A biblioteca ExcelJS não carregou. Verifique a conexão.');return;}
  try{
    const wb=new ExcelJS.Workbook();wb.creator='XCMG CONNECT';wb.subject='Relação de ativos';
    const ws=wb.addWorksheet('ATIVOS',{views:[{state:'frozen',ySplit:1}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.2,right:0.2,top:0.4,bottom:0.4,header:0.15,footer:0.2}}});
    const headers=['ÁREA','REGIME','TAG','PLACA','MODELO','TIPO','STATUS'];
    ws.columns=[{width:19},{width:15},{width:16},{width:17},{width:40},{width:31},{width:16}];
    const head=ws.getRow(1);head.values=headers;head.height=31;
    head.eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF28C65B'}};c.font={name:'Aptos',size:10,bold:true,color:{argb:'FF071E13'}};c.alignment={vertical:'middle',horizontal:'center',wrapText:true};c.border={bottom:{style:'medium',color:{argb:'FF167C38'}}};});
    base.forEach((a,i)=>{
      const row=ws.addRow([a.area||'',a.regime||'',String(a.tag||''),String(a.placa||''),a.modelo||'',a.tipo||'',a.status||'']);row.height=24;
      row.eachCell((c,j)=>{c.numFmt='@';c.font={name:'Aptos',size:10,bold:j===3,color:{argb:'FF172B40'}};c.alignment={vertical:'middle',horizontal:[2,3,4,7].includes(j)?'center':'left',wrapText:j===5||j===6};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+(i%2?'EAF2F8':'FFFFFF')}};c.border={bottom:{style:'hair',color:{argb:'FFD8E3ED'}}};});
      const st=row.getCell(7),active=normalizarTexto(a.status)==='ativo';st.font={name:'Aptos',size:10,bold:true,color:{argb:'FF'+(active?'166534':'991B1B')}};st.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+(active?'DCFCE7':'FEE2E2')}};st.alignment={vertical:'middle',horizontal:'center'};
    });
    ws.autoFilter={from:{row:1,column:1},to:{row:base.length+1,column:7}};ws.printTitlesRow='1:1';ws.pageSetup.printArea=`A1:G${base.length+1}`;
    ws.headerFooter.oddFooter='&LXCMG CONNECT  -  ATIVOS&CPágina &P de &N';
    const buffer=await wb.xlsx.writeBuffer(),blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`XCMG_Ativos_${hoje()}.xlsx`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(error){console.error('Erro ao exportar ativos:',error);alert('Não foi possível gerar o Excel de ativos. '+(error.message||''));}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-edit-ativo]');if(b)abrirEditorAtivo(b.dataset.editAtivo)});

function atualizarTudo(){sincronizarDataPainel();if($('aso')?.classList.contains('active')){try{asoRender()}catch(e){console.error('ASO:',e);$('asoMsg').textContent='Erro ao exibir exames periódicos: '+e.message}}atualizarDashboard();renderizarRegistros();preencherSelectColaboradores();preencherSelectFerias();renderizarColaboradores();renderizarProgramacaoFerias();renderizarEscala();renderizarHomemFrota();renderizarAtivos();gerarMensagem();if(usuarioAtual)aplicarPermissoes();iaRenderSeguro()}


const PERMISSOES_MATRIZ_V2='matriz_permissoes_v2';
const DASHBOARD_PERMISSOES_V1='dashboard_permissoes_v1';
const DASHBOARD_ITENS=['dashboard_efetivo', 'dashboard_disponiveis', 'dashboard_ferias', 'dashboard_atestados', 'dashboard_afastamentos', 'dashboard_faltas', 'dashboard_falta_mao_obra', 'dashboard_ocorrencias_dia', 'dashboard_ocorrencias_atuais', 'dashboard_aniversariantes', 'dashboard_proximas_ferias', 'dashboard_proximos_exames', 'dashboard_disponibilidade', 'dashboard_distribuicao_local', 'dashboard_distribuicao_categoria', 'dashboard_recados', 'dashboard_alterar_data'];
function permissoesEfetivas(usuario=usuarioAtual){
  if(!usuario)return[];
  const base=new Set(Array.isArray(usuario.permissoes)?usuario.permissoes:[]);
  // Compatibilidade com usuários gravados antes da matriz completa de permissões.
  if(!base.has(PERMISSOES_MATRIZ_V2)){
    if(base.has('ocorrencias_editar'))base.add('registros_editar');
    if(base.has('ocorrencias_excluir'))base.add('registros_excluir');
    if(base.has('colaboradores_cadastrar'))base.add('colaboradores_editar');
    if(base.has('colaboradores_ver'))base.add('colaboradores_exportar');
    if(base.has('homem_frota_adicionar')&&base.has('homem_frota_editar'))base.add('homem_frota_importar');
    if(base.has('homem_frota_ver'))base.add('homem_frota_exportar');
    if(base.has('ferias_cadastrar'))base.add('ferias_editar');
    if(base.has('registros_exportar'))base.add('ferias_exportar');
  }
  if(base.has('dashboard_ver')&&!base.has(DASHBOARD_PERMISSOES_V1)){for(const item of DASHBOARD_ITENS)if(!['dashboard_proximos_exames','dashboard_alterar_data'].includes(item))base.add(item)}
  return Array.from(base);
}
function temPermissao(codigo){return Boolean(usuarioAtual&&(usuarioAtual.administrador||permissoesEfetivas().includes(codigo)))}
function podeVerDashboardItem(item){return temPermissao('dashboard_ver')&&temPermissao(item)}
// v6.13.29 — permissão individual da Data do painel, em todos os consumidores.
// A data de referência de quem não tem autorização independe do valor do input.
function podeAlterarDataPainel(){return podeVerDashboardItem('dashboard_alterar_data')}
function dataReferenciaPainel(){
  const atual=asoToday();
  if(!podeAlterarDataPainel())return atual;
  const valor=$('dataPainel')?.value;
  return /^\d{4}-\d{2}-\d{2}$/.test(valor||'')?valor:atual;
}
function sincronizarDataPainel(){
  const campo=$('dataPainel');if(!campo)return false;
  const autorizado=podeAlterarDataPainel(),data=dataReferenciaPainel(),alterou=campo.value!==data;
  campo.disabled=!autorizado;
  campo.title=autorizado?'Selecionar data do painel':'Data atual — alteração não autorizada';
  campo.setAttribute('aria-label',autorizado?'Data do painel':'Data do painel bloqueada na data atual');
  const controle=$('controleDataPainel'),rotulo=$('rotuloDataPainel');
  if(controle)controle.classList.toggle('date-control-locked',!autorizado);
  if(rotulo)rotulo.textContent=autorizado?'Data do painel':'Data do painel · bloqueada';
  if(alterou)campo.value=data;
  return alterou;
}
function atualizarDataPainelBloqueada(){
  if(usuarioAtual&&!podeAlterarDataPainel()&&sincronizarDataPainel())atualizarTudo();
}

function primeiroNomeSaudacao(nome){
  const primeiro=String(nome??'').trim().split(/\s+/u)[0]||'';
  if(!primeiro)return '';
  // Nomes do efetivo costumam vir em maiúsculas. Preserva a grafia mista já informada.
  return primeiro===primeiro.toLocaleUpperCase('pt-BR')||primeiro===primeiro.toLocaleLowerCase('pt-BR')
    ? primeiro.toLocaleLowerCase('pt-BR').replace(/(^|[-’'])(\p{L})/gu,(_,inicio,letra)=>inicio+letra.toLocaleUpperCase('pt-BR'))
    : primeiro;
}
function atualizarSaudacaoDashboard(){
  const painel=$('dashboardSaudacao'),titulo=$('dashboardSaudacaoNome');
  if(!painel||!titulo)return;
  const exibir=!!usuarioAtual&&!usuarioAtual.administrador&&acessoColaboradorIndividual(usuarioAtual)&&temPermissao('dashboard_ver');
  const primeiro=exibir?primeiroNomeSaudacao(usuarioAtual.nome):'';
  const mensagem=exibir?(primeiro?'Olá, '+primeiro+'!':'Olá!'):'';
  if(titulo.textContent!==mensagem)titulo.textContent=mensagem;
  painel.hidden=!exibir;
}
function aplicarPermissoesDashboard(){
  atualizarSaudacaoDashboard();
  sincronizarDataPainel();
  const raiz=$('dashboard');if(!raiz)return;
  const permitido=podeVerDashboardItem,grupo=n=>raiz.querySelector('[data-dash-group="'+n+'"]');
  const mostrar=(el,visivel)=>{if(el)el.toggleAttribute('data-dashboard-hidden',!visivel)};
  raiz.querySelectorAll('[data-dash-perm]').forEach(el=>mostrar(el,permitido(el.dataset.dashPerm)&&(el.dataset.dashPerm!=='dashboard_recados'||podeAcessarRecados())));
  const metricas=grupo('metrics'),n=metricas.querySelectorAll('[data-dash-perm]:not([data-dashboard-hidden])').length;
  mostrar(metricas,n>0);for(const limite of [7,4,3,2])metricas.style.setProperty('--dash-kpis-'+limite,String(Math.min(n||1,limite)));metricas.classList.toggle('dashboard-kpis-parciais',n<7);
  const ocorrencias=permitido('dashboard_ocorrencias_dia')||permitido('dashboard_ocorrencias_atuais');
  const aniversario=permitido('dashboard_aniversariantes'),ferias=permitido('dashboard_proximas_ferias'),exames=permitido('dashboard_proximos_exames'),direita=ferias||exames||(temPermissao('dashboard_ver')&&temPermissao('treinamentos_ver')),esquerda=ocorrencias||aniversario;
  mostrar(grupo('ocorrencias'),ocorrencias);mostrar(grupo('left'),esquerda);mostrar(grupo('right'),direita);mostrar(grupo('main'),esquerda||direita);
  grupo('main').classList.toggle('dashboard-uma-coluna',!(esquerda&&direita));
  const disponibilidade=permitido('dashboard_disponibilidade'),local=permitido('dashboard_distribuicao_local'),categoria=permitido('dashboard_distribuicao_categoria'),distribuicao=local||categoria;
  mostrar(grupo('distribution'),distribuicao);mostrar(grupo('summary'),disponibilidade||distribuicao);
  grupo('summary').classList.toggle('dashboard-uma-coluna',!(disponibilidade&&distribuicao));
  grupo('distribution').classList.toggle('dashboard-uma-coluna',!(local&&categoria));
  mostrar($('dashboardSemDados'),temPermissao('dashboard_ver')&&!n&&!esquerda&&!direita&&!disponibilidade&&!distribuicao);
  const modoOcorrencias=modoOcorrenciasDashboard();
  atualizarRotulosOcorrenciasDashboard(modoOcorrencias);
  // Se o perfil/aba permitido mudou, nunca reaproveitar linhas de outro escopo.
  if(modoOcorrencias&&$('ocorrenciasAtuais').dataset.escopo!==modoOcorrencias)renderizarOcorrenciasPainel(null,dataReferenciaPainel());
  const falta=$('cardFaltaMaoObra');if(falta){const acao=permitido('dashboard_falta_mao_obra')&&temPermissao('homem_frota_ver');falta.tabIndex=acao?0:-1;falta.setAttribute('role',acao?'button':'article');falta.title=acao?'Abrir posições sem profissional no Homem × Frota':''}
  const limpar=(id)=>{const el=$(id);if(el&&el.textContent)el.textContent=''};
  const ids=['kpiEfetivo','kpiDisponiveis','kpiFerias','kpiAtestados','kpiAfastamentos','kpiFaltas','kpiFaltaMaoObra'];
  ids.forEach((id,i)=>{if(!permitido(DASHBOARD_ITENS[i]))limpar(id)});
  if(!ocorrencias){limpar('ocorrenciasAtuais');limpar('totalOcorrenciasAtuais');delete $('ocorrenciasAtuais').dataset.escopo}
  if(!aniversario){limpar('listaAniversariantes');limpar('totalAniversariantes')}
  if(!ferias){limpar('listaProximasFerias');limpar('totalProximasFerias')}
  renderizarExamesDashboard();
  if(!disponibilidade){limpar('kpiDisponibilidadePct');limpar('kpiDisponibilidadeTexto');if($('kpiDisponibilidadeBar'))$('kpiDisponibilidadeBar').style.width='0%'}else if(!permitido('dashboard_efetivo')||!permitido('dashboard_disponiveis')){if($('kpiDisponibilidadeTexto'))$('kpiDisponibilidadeTexto').textContent='Percentual de disponibilidade'}
  if(!local)limpar('resumoLocais');if(!categoria)limpar('resumoCategorias');
  agendarStickyMobileDashboard();agendarMobileDashboardSummary();
}
function sincronizarEditorDashboard(){
  const master=$('permDashboardMaster'),admin=$('novoUsuarioAdmin')?.checked,ativo=!!master?.checked&&!admin;
  document.querySelectorAll('[data-dashboard-item]').forEach(x=>{x.disabled=!ativo});
  for(const id of ['permDashboardTodos','permDashboardNenhum'])if($(id))$(id).disabled=!ativo;
}
function marcarItensDashboard(estado){if(!$('permDashboardMaster')?.checked||$('novoUsuarioAdmin')?.checked)return;document.querySelectorAll('[data-dashboard-item]').forEach(x=>x.checked=estado)}
function podeAcessarEpi(){return ['epi_solicitar','epi_receber','epi_configurar'].some(temPermissao)}
function podeAcessarRecados(){return temPermissao('recados_ver')&&(!recadosBloqueadoToken||recadosBloqueadoToken!==usuarioAtual?.token)}
function aplicarAcessoRecados(){
  const permitido=podeAcessarRecados();
  document.querySelector('.nav-item[data-page="recados"]')?.classList.toggle('hidden',!permitido);
  const mobile=document.querySelector('[data-mobile-go="recados"]');if(mobile)mobile.hidden=!permitido;
  $('recHeader')?.classList.toggle('hidden',!permitido);
  window.recadosAplicarPermissao?.();
  if(!permitido&&$('recados')?.classList.contains('active')){
    const primeira=document.querySelector('.nav-item:not(.hidden)');
    if(primeira)abrirPagina(primeira.dataset.page);
    else{document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));document.querySelectorAll('.nav-item').forEach(b=>b.classList.remove('active'));$('pageTitle').textContent='XCMG CONNECT';$('pageSubtitle').textContent='';}
  }
}
function exigirPermissao(codigo,mensagem='Você não possui permissão para esta ação.'){if(temPermissao(codigo))return true;alert(mensagem);return false}
function permissoesSelecionadas(){const marcadas=Array.from(document.querySelectorAll('#permissoesUsuario input:checked')).map(x=>x.value);const lista=marcadas.filter(x=>!DASHBOARD_ITENS.includes(x)||marcadas.includes('dashboard_ver'));if(!lista.includes(PERMISSOES_MATRIZ_V2))lista.push(PERMISSOES_MATRIZ_V2);lista.push(DASHBOARD_PERMISSOES_V1);return lista}
const PERFIS_USUARIO={
  colaborador:['escala_ver','ferias_ver','epi_solicitar'],
  lideranca:['dashboard_ver',...DASHBOARD_ITENS.filter(x=>!['dashboard_proximos_exames','dashboard_alterar_data'].includes(x)),'escala_ver','homem_frota_ver','homem_frota_exportar','ocorrencias_cadastrar','ocorrencias_editar','ocorrencias_fotos','registros_ver','registros_editar','whatsapp_gerar','colaboradores_ver','colaboradores_exportar','ferias_ver'],
  rh:['dashboard_ver',...DASHBOARD_ITENS.filter(x=>!['dashboard_proximos_exames','dashboard_alterar_data'].includes(x)),'escala_ver','homem_frota_ver','homem_frota_exportar','ocorrencias_cadastrar','ocorrencias_editar','ocorrencias_fotos','registros_ver','registros_editar','registros_exportar','whatsapp_gerar','colaboradores_ver','colaboradores_cadastrar','colaboradores_editar','colaboradores_importar','colaboradores_exportar','ferias_ver','ferias_cadastrar','ferias_editar','ferias_importar','ferias_aprovar','ferias_exportar']
};
function modoNovoColaborador(){return !editandoUsuarioId&&$('perfilAcessoUsuario')?.value==='colaborador'}
function atualizarModoEditorUsuario(){
  const novoCol=modoNovoColaborador(),perfil=$('perfilAcessoUsuario'),opcao=perfil?.querySelector('option[value="colaborador"]');
  const editado=editandoUsuarioId&&(window.__xcmgUsuarios||[]).find(u=>String(u.id)===String(editandoUsuarioId));
  if(opcao)opcao.disabled=editandoUsuarioId?!acessoColaboradorIndividual(editado):!usuarioAtual?.administrador;
  for(const id of ['usuarioCamposManuais','usuarioPermissoesTitulo','permissoesUsuario'])if($(id))$(id).hidden=novoCol;
  if($('usuarioNovoColaboradorInfo'))$('usuarioNovoColaboradorInfo').hidden=!novoCol;
  if($('usuarioPerfilAjuda'))$('usuarioPerfilAjuda').textContent=novoCol?'O acesso individual será vinculado ao cadastro do efetivo.':'O perfil apenas pré-seleciona permissões. Você pode ajustar antes de salvar.';
  if($('btnCriarUsuario'))$('btnCriarUsuario').textContent=novoCol?'Selecionar colaborador':editandoUsuarioId?'Salvar alterações':'Criar usuário';
}
function abrirEditorUsuario(modo='novo'){
  const editor=$('usuarioEditor'),backdrop=$('usuarioEditorBackdrop');if(!editor)return;
  editor.classList.add('open');editor.setAttribute('aria-hidden','false');backdrop?.classList.add('open');backdrop?.setAttribute('aria-hidden','false');document.body.classList.add('user-editor-open');
  $('usuarioEditorTitulo').textContent=modo==='editar'?'Editar usuário':'Novo usuário';$('usuarioEditorSubtitulo').textContent=modo==='editar'?'Revise o perfil e as permissões deste acesso.':'Defina um perfil ou personalize o acesso.';
  atualizarModoEditorUsuario();setTimeout(()=>(modoNovoColaborador()?$('perfilAcessoUsuario'):$('novoUsuarioNome'))?.focus({preventScroll:true}),80)
}
function fecharEditorUsuario(){const editor=$('usuarioEditor'),backdrop=$('usuarioEditorBackdrop');editor?.classList.remove('open');editor?.setAttribute('aria-hidden','true');backdrop?.classList.remove('open');backdrop?.setAttribute('aria-hidden','true');document.body.classList.remove('user-editor-open')}
function limparFormularioUsuario(fechar=false){editandoUsuarioId=null;['novoUsuarioNome','novoUsuarioLogin','novoUsuarioSenha'].forEach(id=>$(id).value='');$('novoUsuarioAdmin').checked=false;document.querySelectorAll('#permissoesUsuario input').forEach(x=>{x.checked=false;x.disabled=false});$('perfilAcessoUsuario').value='personalizado';$('btnCriarUsuario').textContent='Criar usuário';sincronizarEditorDashboard();atualizarModoEditorUsuario();if(fechar)fecharEditorUsuario()}
function aplicarPerfilUsuario(perfil){
  if(perfil==='colaborador'&&!editandoUsuarioId&&!usuarioAtual?.administrador){$('perfilAcessoUsuario').value='personalizado';atualizarModoEditorUsuario();return}
  if(modoNovoColaborador()){atualizarModoEditorUsuario();return}
  const admin=perfil==='administrador';$('novoUsuarioAdmin').checked=admin;
  const selecionadas=new Set(PERFIS_USUARIO[perfil]||[]);document.querySelectorAll('#permissoesUsuario input').forEach(x=>{if(perfil!=='personalizado')x.checked=selecionadas.has(x.value);x.disabled=admin&&x.value!=='epi_receber'});sincronizarEditorDashboard();atualizarModoEditorUsuario();
}
function inferirPerfilUsuario(u){if(u.administrador)return'Administrador';if(liderancaVinculada(u))return'Liderança';if(acessoColaboradorIndividual(u))return'Colaborador';const p=new Set(permissoesEfetivas(u).filter(x=>x!==PERMISSOES_MATRIZ_V2&&x!==DASHBOARD_PERMISSOES_V1));const igual=a=>p.size===a.length&&a.every(x=>p.has(x));if(igual(PERFIS_USUARIO.rh))return'RH';if(igual(PERFIS_USUARIO.lideranca))return'Liderança';return'Personalizado'}
function siglaUsuario(nome=''){return nome.trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'U'}
function aplicarPermissoes(){
  window.XCMGMonitor?.permissions();window.XCMGPerfil?.permissions();
  window.XCMGAcessos?.permissions();
  const mapaPaginas={treinamentos:'treinamentos_ver',ativos:'ativos_ver',aso:'aso_ver',dashboard:'dashboard_ver',ocorrencias:'ocorrencias_cadastrar',colaboradores:'colaboradores_ver',homemfrota:'homem_frota_ver',escala:'escala_ver',ferias:'ferias_ver',registros:'registros_ver',mensagem:'whatsapp_gerar',configuracoes:'configuracoes_ver',usuarios:'usuarios_gerenciar'};
  document.querySelectorAll('.nav-item').forEach(b=>{const p=mapaPaginas[b.dataset.page];if(b.dataset.page==='epi'){b.classList.toggle('hidden',!podeAcessarEpi());return}if(b.dataset.page==='indicadoresAtestados'){b.classList.toggle('hidden',!usuarioAtual?.administrador);return}b.classList.toggle('hidden',b.dataset.page==='recados'?!podeAcessarRecados():!!p&&!temPermissao(p))});
  window.XCMGTreinamentos?.permissions();
  aplicarAcessoRecados();
  window.epiAplicarPermissoes?.();
  aplicarPermissoesDashboard();
  aplicarPermissaoEscalaPDF();
  if(!temPermissao('dashboard_ver')&&$('dashboard')?.classList.contains('active')){
    const primeira=document.querySelector('.nav-item:not(.hidden)');if(primeira)abrirPagina(primeira.dataset.page);
    else{document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));document.querySelectorAll('.nav-item').forEach(b=>b.classList.remove('active'));$('pageTitle').textContent='XCMG CONNECT';$('pageSubtitle').textContent='';}
  }
  const mapa={btnCadastrarAtivo:'ativos_cadastrar',btnAbrirImportacaoAtivos:'ativos_importar',btnImportarAtivos:'ativos_importar',btnExportarAtivos:'ativos_exportar',btnSalvar:'ocorrencias_cadastrar',foto:'ocorrencias_fotos',btnRemoverFoto:'ocorrencias_fotos',btnNovoColaboradorEfetivo:'colaboradores_cadastrar',btnAdicionarColaborador:'colaboradores_cadastrar',btnAbrirImportacaoEfetivo:'colaboradores_importar',btnImportarColaboradores:'colaboradores_importar',planilhaColaboradores:'colaboradores_importar',btnExportarEfetivo:'colaboradores_exportar',btnCopiarEfetivo:'colaboradores_exportar',btnSalvarFerias:'ferias_cadastrar',btnNovaProgramacaoFerias:'ferias_cadastrar',btnImportarFerias:'ferias_importar',planilhaFerias:'ferias_importar',btnExportarExcel:'registros_exportar',btnExportarExcelRegistros:'registros_exportar',btnExportarFeriasExcel:'ferias_exportar',btnLimparTudo:'registros_limpar',btnGerar:'whatsapp_gerar',btnCopiar:'whatsapp_gerar',btnWhatsApp:'whatsapp_gerar',btnSalvarConfig:'configuracoes_alterar',btnGerenciarPeriodos:'configuracoes_alterar',btnExportar:'backup_gerenciar',btnExportarRapido:'backup_gerenciar',arquivoBackup:'backup_gerenciar',btnNovaPosicaoHF:'homem_frota_adicionar'};
  Object.entries(mapa).forEach(([id,p])=>{const el=$(id);if(el)el.classList.toggle('hidden',!temPermissao(p))});
  ['vpSalvar','vpSalvarRegras','vpRestaurar'].forEach(id=>$(id)?.classList.toggle('hidden',!temPermissao('ferias_cadastrar')));
  $('btnSalvarFaltasFerias')?.classList.toggle('hidden',!temPermissao('ferias_cadastrar')&&!temPermissao('ferias_editar'));
  $('btnSalvarFerias')?.classList.toggle('hidden',!temPermissao(editandoFeriasId?'ferias_editar':'ferias_cadastrar')||!!(editandoFeriasId&&programacaoFerias.some(r=>String(r.id)===String(editandoFeriasId)&&['REALIZADO','EM FÉRIAS'].includes(statusFeriasControle(r,hoje())))));
  atualizarResumoPdfAtestados();
  atualizarPermissaoPdfRegistros();
  if(!temPermissao('colaboradores_importar'))painelEfetivo('importacao',false);
  if(!temPermissao('colaboradores_cadastrar')&&!editandoEfetivoId)painelEfetivo('cadastro',false);
  const podeImportarHF=temPermissao('homem_frota_importar');
  $('btnAbrirImportacaoHF')?.classList.toggle('hidden',!podeImportarHF);$('btnImportarHF')?.classList.toggle('hidden',!podeImportarHF);$('planilhaHF')?.classList.toggle('hidden',!podeImportarHF);$('btnExportarHF')?.classList.toggle('hidden',!temPermissao('homem_frota_exportar'));
  document.querySelectorAll('[data-edit-ativo]').forEach(x=>x.classList.toggle('hidden',!temPermissao('ativos_editar')));
  document.querySelectorAll('[data-link-hf]').forEach(x=>x.classList.toggle('hidden',!temPermissao('homem_frota_vincular')));
  document.querySelectorAll('[data-unlink-hf]').forEach(x=>x.classList.toggle('hidden',!temPermissao('homem_frota_desvincular')));
  document.querySelectorAll('[data-edit-hf]').forEach(x=>x.classList.toggle('hidden',!temPermissao('homem_frota_editar')));
  document.querySelectorAll('[data-delete-hf]').forEach(x=>x.classList.toggle('hidden',!temPermissao('homem_frota_excluir')));
  document.querySelectorAll('[data-delete-colaborador]').forEach(x=>x.classList.toggle('hidden',!temPermissao('colaboradores_excluir')));
  document.querySelectorAll('#listaRegistros [data-edit]').forEach(x=>x.classList.toggle('hidden',!temPermissao('registros_editar')));
  document.querySelectorAll('#listaRegistros [data-delete]').forEach(x=>x.classList.toggle('hidden',!temPermissao('registros_excluir')));
  document.querySelectorAll('[data-edit-colaborador]').forEach(x=>x.classList.toggle('hidden',!temPermissao('colaboradores_editar')));
  document.querySelectorAll('[data-start-vacation],[data-adjust-cycle]').forEach(x=>x.classList.toggle('hidden',!temPermissao('ferias_cadastrar')));
  document.querySelectorAll('[data-edit-vacation],[data-reschedule-vacation],[data-cancel-vacation]').forEach(x=>x.classList.toggle('hidden',!temPermissao('ferias_editar')));
  document.querySelectorAll('[data-approve-vacation],[data-reject-vacation]').forEach(x=>x.classList.toggle('hidden',!temPermissao('ferias_aprovar')));
  $('usuarioConectado').querySelector('strong').textContent=usuarioAtual?.nome||'—';$('cloudUser').textContent='';const painelCat=$('gestaoCategoriasRH');if(painelCat)painelCat.classList.toggle('hidden',!usuarioAtual?.administrador);renderizarGestaoCategorias();
}
function alternarVisibilidadeSenha(){const input=$('loginSenha'),btn=$('btnVerSenhaLogin');const mostrar=input.type==='password';input.type=mostrar?'text':'password';btn.textContent=mostrar?'🙈':'👁';btn.setAttribute('aria-label',mostrar?'Ocultar senha':'Mostrar senha');btn.title=mostrar?'Ocultar senha':'Mostrar senha';input.focus()}
let autenticando=false;
function comTimeout(promise,ms,mensagem){let timer;return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(mensagem)),ms)})]).finally(()=>clearTimeout(timer))}
async function chamarRpcRapido(funcao,parametros,timeoutMs=5000){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    const resposta=await fetch(`${SUPABASE_URL}/rest/v1/rpc/${funcao}`,{
      method:'POST',
      headers:{'Content-Type':'application/json','apikey':SUPABASE_KEY,'Authorization':`Bearer ${SUPABASE_KEY}`},
      body:JSON.stringify(parametros),
      signal:controller.signal,
      cache:'no-store'
    });
    let dados=null;const texto=await resposta.text();
    if(texto){try{dados=JSON.parse(texto)}catch{dados=texto}}
    if(!resposta.ok){const msg=dados?.message||dados?.error_description||dados?.hint||`Falha de acesso (${resposta.status}).`;throw new Error(msg)}
    return dados;
  }catch(e){
    if(e.name==='AbortError')throw new Error('O servidor demorou para responder. Tente novamente.');
    throw e;
  }finally{clearTimeout(timer)}
}
async function carregarDepoisDoLogin(){statusNuvem(estaOnline()?'Carregando dados...':'Modo offline');try{if(estaOnline()){iniciarRealtime();await sincronizarFilaOffline();await carregarNuvem();await carregarHomemFrotaNuvem()}else carregarCacheOffline();if(estaOnline()&&temPermissao('usuarios_gerenciar'))carregarUsuarios().catch(console.error)}catch(e){console.error(e);carregarCacheOffline()}}
async function entrar(){
  if(autenticando)return;
  const login=$('loginUsuario').value.trim(),senha=$('loginSenha').value;
  if(!login||!senha){$('loginStatus').textContent='Informe usuário e senha.';return}
  autenticando=true;$('btnEntrar').disabled=true;$('btnEntrar').textContent='Entrando...';$('loginStatus').textContent='Validando acesso...';
  try{
    if(!estaOnline())throw new Error('SEM_CONEXAO');
    const data=await chamarRpcRapido('xcmg_login',{p_login:login,p_senha:senha},5000);
    if(!data?.token)throw new Error('Usuário ou senha inválidos.');
    localStorage.setItem(LAST_LOGIN_KEY,login);await salvarCredencialOffline(login,senha,data);abrirAplicacaoComUsuario(data,'Acesso liberado.');
  }catch(e){
    console.error(e);
    const offline=await autenticarOffline(login,senha);
    if(offline){localStorage.setItem(LAST_LOGIN_KEY,login);abrirAplicacaoComUsuario(offline,'Acesso offline liberado.');}
    else if(e.message==='SEM_CONEXAO'||e instanceof TypeError||/fetch|network|internet|conexão|abort/i.test(String(e.message||'')))$('loginStatus').textContent='Sem conexão. Entre uma vez online neste aparelho para liberar o acesso offline.';
    else $('loginStatus').textContent=e.message||'Não foi possível entrar.';
  }
  finally{autenticando=false;$('btnEntrar').disabled=false;$('btnEntrar').textContent='Entrar'}
}
async function restaurarSessao(){
  const salvo=lerLocal(AUTH_KEY,null);if(!salvo?.token)return;
  if(!estaOnline()&&acessoColaboradorIndividual(salvo)){localStorage.removeItem(AUTH_KEY);$('loginStatus').textContent='Acesso individual exige conexão.';return}
  if(!estaOnline()){usuarioAtual=salvo;$('loginScreen').classList.add('hidden');$('appShell').classList.remove('hidden');aplicarPermissoes();carregarCacheOffline();return}
  $('loginStatus').textContent='Verificando sessão salva...';
  try{const data=await chamarRpcRapido('xcmg_validar_sessao',{p_token:salvo.token},3500);if(!data?.token)throw new Error('Sessão expirada');abrirAplicacaoComUsuario(data,'Sessão validada.')}catch(e){
    const falhaRede=e instanceof TypeError||/fetch|network|internet|conexão|demorou|abort/i.test(String(e.message||''));
    if(falhaRede&&!acessoColaboradorIndividual(salvo)){abrirAplicacaoComUsuario(salvo,'Acesso offline com a sessão salva.');}
    else{localStorage.removeItem(AUTH_KEY);usuarioAtual=null;$('loginStatus').textContent=''}
  }
}
let saindo=false;
async function sair(){
  if(saindo)return;
  if(!confirm('Deseja realmente sair do sistema?'))return;
  saindo=true;
  const token=usuarioAtual?.token||'';
  const botao=$('btnSair');
  if(botao){botao.disabled=true;botao.textContent='Saindo...'}
  usuarioAtual=null;window.XCMGMonitor?.clear();window.XCMGPerfil?.clear();pesquisaUsuariosToken=null;selecionarGrupoUsuarios('lideranca');for(const id of ['usuariosCountLideranca','usuariosCountColaboradores','usuariosResumoTotal','usuariosResumoAtivos','usuariosResumoAdmins'])if($(id))$(id).textContent='—';if($('listaUsuarios'))$('listaUsuarios').innerHTML='<div class="empty">Carregando...</div>';window.__xcmgUsuarios=[];if($('buscaUsuarios'))$('buscaUsuarios').value='';if($('usuariosResultadoBusca'))$('usuariosResultadoBusca').textContent='';window.XCMGTreinamentos?.clear();window.XCMGAcessos?.clear();recadosBloqueadoToken=null;window.epiAplicarPermissoes?.();aplicarPermissoesDashboard();aplicarPermissaoEscalaPDF();
  fecharPdfRegistros();
  limparCompartilhamentoAtestados();
  window.recadosAtualizar?.();
  asoLoadSeq++;asoLoadToken=null;asoLoadScope='';asoLoading=false;asoLoadError='';asoData=[];asoReady=false;asoEfetivo=null;asoSnapshot=null;asoRenderedSnapshot=null;asoFerias=[]; $('asoRows').innerHTML=''; $('asoDialog').close();
  localStorage.removeItem(AUTH_KEY);
  sessionStorage.clear();
  $('appShell').classList.add('hidden');
  $('loginScreen').classList.remove('hidden');
  $('loginSenha').value='';
  $('loginSenha').type='password';
  $('btnVerSenhaLogin').textContent='👁';
  $('loginStatus').textContent='Sessão encerrada.';
  statusNuvem('Desconectado',true);
  $('cloudUser').textContent='Aguardando login';
  if(token){Promise.race([db.rpc('xcmg_logout',{p_token:token}),new Promise(r=>setTimeout(r,1500))]).catch(()=>{});}
  setTimeout(()=>{if(botao){botao.disabled=false;botao.textContent='↪ Sair'}saindo=false;$('loginUsuario').focus()},0);
}
let pesquisaUsuariosToken=null;
let grupoUsuariosAtual='lideranca';
function grupoUsuario(u){return !u.administrador&&acessoColaboradorIndividual(u)&&!liderancaVinculada(u)?'colaboradores':'lideranca'}
function selecionarGrupoUsuarios(grupo){
  grupoUsuariosAtual=grupo==='colaboradores'?'colaboradores':'lideranca';
  const col=grupoUsuariosAtual==='colaboradores';
  $('usuariosTabLideranca')?.setAttribute('aria-pressed',String(!col));
  $('usuariosTabColaboradores')?.setAttribute('aria-pressed',String(col));
  if($('usuariosAcoesLideranca'))$('usuariosAcoesLideranca').hidden=col;
  if($('usuariosAcoesColaboradores'))$('usuariosAcoesColaboradores').hidden=!col;
  if($('usuariosGrupoTitulo'))$('usuariosGrupoTitulo').textContent=col?'Colaboradores':'Liderança';
  if($('usuariosGrupoDescricao'))$('usuariosGrupoDescricao').textContent=col?'O acesso acompanha o status no Efetivo Geral. Bloqueios manuais de segurança precisam de liberação.':'Contas manuais ou vinculadas com perfil de liderança. Consulte o status e as permissões.';
  if($('buscaUsuarios'))$('buscaUsuarios').value='';
  renderizarBuscaUsuarios();
}
function normalizarBuscaUsuarios(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()}
async function carregarUsuarios(){if(!temPermissao('usuarios_gerenciar'))return;const token=usuarioAtual.token;const {data,error}=await db.rpc('xcmg_listar_usuarios',{p_token:token});if(usuarioAtual?.token!==token||!temPermissao('usuarios_gerenciar'))return;if(error){pesquisaUsuariosToken=null;for(const id of ['usuariosCountLideranca','usuariosCountColaboradores','usuariosResumoTotal','usuariosResumoAtivos','usuariosResumoAdmins'])if($(id))$(id).textContent='—';$('listaUsuarios').innerHTML='<div class="empty">Não foi possível carregar os usuários.</div>';if($('usuariosResultadoBusca'))$('usuariosResultadoBusca').textContent='';return}const lista=data||[];window.__xcmgUsuarios=lista;pesquisaUsuariosToken=token;
  if($('usuariosResumoTotal'))$('usuariosResumoTotal').textContent=lista.length;if($('usuariosResumoAtivos'))$('usuariosResumoAtivos').textContent=lista.filter(u=>u.ativo).length;if($('usuariosResumoAdmins'))$('usuariosResumoAdmins').textContent=lista.filter(u=>u.administrador&&u.ativo).length;
  renderizarBuscaUsuarios();
}
function renderizarBuscaUsuarios(){
  if(!temPermissao('usuarios_gerenciar')||!pesquisaUsuariosToken||pesquisaUsuariosToken!==usuarioAtual?.token)return;
  const todos=window.__xcmgUsuarios||[],busca=normalizarBuscaUsuarios($('buscaUsuarios')?.value);
  const termos=busca.split(/\s+/).filter(Boolean);
  const colaboradores=todos.filter(u=>grupoUsuario(u)==='colaboradores');
  const lideranca=todos.filter(u=>grupoUsuario(u)==='lideranca');
  $('usuariosCountLideranca').textContent=lideranca.length;
  $('usuariosCountColaboradores').textContent=colaboradores.length;
  const grupo=grupoUsuariosAtual==='colaboradores'?colaboradores:lideranca;
  const lista=grupo.filter(u=>{const texto=normalizarBuscaUsuarios([u.nome,u.login,u.matricula].filter(x=>x!=null).join(' '));return termos.every(t=>texto.includes(t))});
  const total=$('usuariosResultadoBusca');if(total)total.textContent=busca?lista.length+' de '+grupo.length+' usuário(s)':grupo.length+' usuário(s) no grupo';
  $('listaUsuarios').innerHTML=lista.length?lista.map(u=>{const perfil=inferirPerfilUsuario(u),qtd=(u.permissoes||[]).length,individual=acessoColaboradorIndividual(u);return `<div class="user-row user-row-v2"><div class="user-row-main"><div class="user-avatar">${escapar(siglaUsuario(u.nome))}</div><div class="user-row-info"><strong>${escapar(u.nome)}</strong><small>Login: ${escapar(u.login)}</small><div class="user-badges"><span class="user-badge profile">${escapar(perfil)}</span><span class="user-badge ${u.ativo?'active':'inactive'}">${u.ativo?'Ativo':individual?'Bloqueado':'Inativo'}</span>${u.administrador?'':`<span class="user-badge">${qtd} permissão(ões)</span>`}</div></div></div><details class="user-actions-menu"><summary>Ações ▾</summary><div class="user-actions-dropdown"><button class="secondary" data-edit-user="${u.id}">Editar acesso</button>${usuarioAtual?.administrador&&!u.administrador?`<button class="secondary" data-role-user="${u.id}" data-role-dest="${grupoUsuario(u)==='colaboradores'?'lideranca':'colaborador'}">Alterar para ${grupoUsuario(u)==='colaboradores'?'Liderança':'Colaborador'}</button>`:''}<button class="secondary" data-reset-user="${u.id}">Redefinir senha</button><button class="${u.ativo?'danger':'success'}" data-toggle-user="${u.id}" data-active="${u.ativo}">${individual?(u.ativo?'Bloquear acesso':'Liberar acesso'):(u.ativo?'Desativar usuário':'Ativar usuário')}</button></div></details></div>`}).join(''):'<div class="empty">'+(busca?'Nenhum usuário encontrado.':'Nenhum usuário cadastrado neste grupo.')+'</div>'}
$('buscaUsuarios')?.addEventListener('input',renderizarBuscaUsuarios);
$('usuariosTabLideranca')?.addEventListener('click',()=>selecionarGrupoUsuarios('lideranca'));
$('usuariosTabColaboradores')?.addEventListener('click',()=>selecionarGrupoUsuarios('colaboradores'));
async function salvarUsuario(){
  if(!exigirPermissao('usuarios_gerenciar'))return;
  if(modoNovoColaborador()){
    if(!usuarioAtual?.administrador)return alert('Apenas administradores podem criar acessos individuais.');
    if(!navigator.onLine)return alert('Conecte-se à internet para gerar acessos.');
    if(!window.XCMGAcessos?.openSingle)return alert('Não foi possível abrir o cadastro individual.');
    limparFormularioUsuario(true);selecionarGrupoUsuarios('colaboradores');window.XCMGAcessos.openSingle();return;
  }
  const btn=$('btnCriarUsuario'),status=$('statusUsuario');
  const nome=$('novoUsuarioNome').value.trim(),login=$('novoUsuarioLogin').value.trim(),senha=$('novoUsuarioSenha').value,administrador=$('novoUsuarioAdmin').checked,permissoes=permissoesSelecionadas();
  const editado=(window.__xcmgUsuarios||[]).find(u=>String(u.id)===String(editandoUsuarioId));
  if(acessoColaboradorIndividual(editado))permissoes.push('colaborador_acesso_individual_v1');
  if(!nome||!login){alert('Informe nome e login.');return}
  if(!editandoUsuarioId&&senha.length<6){alert('A senha inicial deve ter pelo menos 6 caracteres.');return}
  const eraEdicao=editandoUsuarioId!==null&&editandoUsuarioId!==undefined&&String(editandoUsuarioId)!=='';
  const textoOriginal=btn?.textContent||'';
  try{
    if(btn){btn.disabled=true;btn.textContent=eraEdicao?'Salvando...':'Criando...'}
    if(status)status.textContent='Salvando permissões...';
    const fn=eraEdicao?'xcmg_atualizar_usuario':'xcmg_criar_usuario';
    const args=eraEdicao?{p_token:usuarioAtual.token,p_id:Number(editandoUsuarioId),p_nome:nome,p_login:login,p_administrador:administrador,p_permissoes:permissoes}:{p_token:usuarioAtual.token,p_nome:nome,p_login:login,p_senha:senha,p_administrador:administrador,p_permissoes:permissoes};
    const {error}=await db.rpc(fn,args);
    if(error)throw error;
    if(status)status.textContent=eraEdicao?'Usuário e permissões atualizados com sucesso.':'Usuário criado com sucesso.';
    await carregarUsuarios();
    setTimeout(()=>{limparFormularioUsuario(true);if(status)status.textContent=''},700);
  }catch(e){
    console.error('Falha ao salvar usuário/permissões:',e);
    if(status)status.textContent='Não foi possível salvar. Verifique a mensagem exibida.';
    alert(`Não foi possível salvar as alterações.\n\n${e?.message||'Falha de conexão ou de gravação no banco de dados.'}`);
  }finally{
    if(btn){btn.disabled=false;btn.textContent=eraEdicao?'Salvar alterações':'Criar usuário'}
  }
}
function editarUsuario(id){const u=(window.__xcmgUsuarios||[]).find(x=>String(x.id)===String(id));if(!u)return;if(liderancaVinculada(u)&&!u.administrador){if(!usuarioAtual?.administrador)return alert('A edição deste perfil é exclusiva do administrador.');window.XCMGPerfil?.open(u.id,'lideranca');return}if(acessoColaboradorIndividual(u)&&!u.administrador){if(!usuarioAtual?.administrador)return alert('A edição de permissões dos colaboradores é exclusiva do administrador.');window.XCMGAcessos?.openExtras(u.id,u.nome);return}editandoUsuarioId=u.id;$('novoUsuarioNome').value=u.nome;$('novoUsuarioLogin').value=u.login;$('novoUsuarioSenha').value='';$('novoUsuarioAdmin').checked=u.administrador;const permissoesAtivas=new Set(permissoesEfetivas(u));document.querySelectorAll('#permissoesUsuario input').forEach(x=>{x.checked=permissoesAtivas.has(x.value);x.disabled=u.administrador&&x.value!=='epi_receber'});$('perfilAcessoUsuario').value=u.administrador?'administrador':acessoColaboradorIndividual(u)?'colaborador':'personalizado';$('btnCriarUsuario').textContent='Salvar alterações';sincronizarEditorDashboard();abrirEditorUsuario('editar')}
async function alternarUsuario(id,ativo){
  if(!exigirPermissao('usuarios_gerenciar'))return;
  const u=(window.__xcmgUsuarios||[]).find(x=>String(x.id)===String(id));
  if(ativo&&acessoColaboradorIndividual(u)&&!confirm('Bloquear manualmente o acesso de '+u.nome+'? O bloqueio de segurança permanecerá até a liberação pelo administrador, mesmo que o colaborador volte ao status Ativo.'))return;
  const {error}=await db.rpc('xcmg_alterar_status_usuario',{p_token:usuarioAtual.token,p_id:Number(id),p_ativo:!ativo});
  if(error){alert(error.message);return}await carregarUsuarios()
}
async function redefinirSenhaUsuario(id){const u=(window.__xcmgUsuarios||[]).find(x=>String(x.id)===String(id));if(acessoColaboradorIndividual(u)&&!u.administrador){if(!usuarioAtual?.administrador)return alert('A redefinição da senha individual é exclusiva do administrador.');window.XCMGAcessos?.openVaultFor(u.login);return}const senha=prompt('Digite a nova senha (mínimo 6 caracteres):');if(!senha)return;if(senha.length<6){alert('A senha deve ter pelo menos 6 caracteres.');return}const {error}=await db.rpc('xcmg_redefinir_senha_usuario',{p_token:usuarioAtual.token,p_id:Number(id),p_nova_senha:senha});if(error){alert(error.message);return}alert('Senha atualizada com sucesso.')}



// v6.5.9 — barra-resumo mobile fixa. Em vez de prender os elementos originais
// (comportamento inconsistente no Safari/PWA), cria uma camada fixa independente.
let mobileDashboardSummary=null;
function garantirMobileDashboardSummary(){
  if(mobileDashboardSummary) return mobileDashboardSummary;
  const el=document.createElement('div');
  el.className='mobile-dashboard-summary';
  el.setAttribute('aria-hidden','true');
  el.innerHTML=`
    <div class="mds-date">—</div>
    <div class="mds-status">● ONLINE</div>
    <div class="mds-kpis">
      <div class="mds-kpi"><span>EFETIVO</span><strong data-kpi="kpiEfetivo">0</strong></div>
      <div class="mds-kpi" data-kind="disponiveis"><span>DISP.</span><strong data-kpi="kpiDisponiveis">0</strong></div>
      <div class="mds-kpi" data-kind="ferias"><span>FÉRIAS</span><strong data-kpi="kpiFerias">0</strong></div>
      <div class="mds-kpi"><span>ATEST.</span><strong data-kpi="kpiAtestados">0</strong></div>
      <div class="mds-kpi"><span>FALTAS</span><strong data-kpi="kpiFaltas">0</strong></div>
    </div>`;
  document.body.appendChild(el);
  mobileDashboardSummary=el;
  return el;
}
function atualizarMobileDashboardSummary(){
  const el=garantirMobileDashboardSummary();
  const mobile=window.matchMedia('(max-width:720px)').matches;
  const dashboardAtivo=document.getElementById('dashboard')?.classList.contains('active');
  if(!mobile||!dashboardAtivo){el.classList.remove('is-visible');return;}
  const dataPainelMobile=dataReferenciaPainel();
  if(dataPainelMobile){
    const [y,m,d]=dataPainelMobile.split('-');
    el.querySelector('.mds-date').textContent=`${d}/${m}/${y}`;
  }
  const cloud=document.getElementById('cloudStatus');
  const st=el.querySelector('.mds-status');
  if(cloud&&st){
    st.textContent=(cloud.textContent||'').replace(/\s+/g,' ').trim();
    st.className='mds-status '+(cloud.className||'');
  }
  el.querySelectorAll('[data-kpi]').forEach(n=>{
    const src=document.getElementById(n.dataset.kpi);
    const card=src?.closest('[data-dash-perm]'),visivel=!!card&&podeVerDashboardItem(card.dataset.dashPerm);n.textContent=visivel?src.textContent:'';n.closest('.mds-kpi')?.classList.toggle('hidden',!visivel);
  });
  const metrics=document.querySelector('#dashboard .metrics');
  const limiar=metrics ? metrics.getBoundingClientRect().bottom : 180;
  const show=false; // v6.5.10: o bloco original fica congelado; resumo substituto desativado
  el.classList.toggle('is-visible',show);
  el.setAttribute('aria-hidden',show?'false':'true');
}
let mobileSummaryRaf=0;
function agendarMobileDashboardSummary(){
  if(mobileSummaryRaf)return;
  mobileSummaryRaf=requestAnimationFrame(()=>{mobileSummaryRaf=0;atualizarMobileDashboardSummary()});
}
window.addEventListener('scroll',agendarMobileDashboardSummary,{passive:true});
window.addEventListener('resize',agendarMobileDashboardSummary,{passive:true});

// Saudação e indicadores formam um único bloco fixo no celular.
// A altura real do bloco é reservada no fluxo para os painéis inferiores.
function atualizarStickyMobileDashboard(){
  const mobile=window.matchMedia('(max-width:720px)').matches;
  const dashboardAtivo=document.getElementById('dashboard')?.classList.contains('active');
  const registrosPaginaAtiva=!!document.getElementById('registros')?.classList.contains('active');
  const ativo=!!(mobile&&dashboardAtivo);

  // v6.5.52: Registros desktop sem deslocamento horizontal residual.
  // A classe existe apenas enquanto a página Registros está aberta no computador.
  const registrosDesktopAtivo=!!(!mobile&&registrosPaginaAtiva);
  document.body.classList.toggle('records-desktop-active',registrosDesktopAtivo);
  if(registrosDesktopAtivo){
    document.documentElement.scrollLeft=0;
    document.body.scrollLeft=0;
  }

  // v6.5.8: em iPhone/PWA usamos FIXED real. `position: sticky` pode falhar
  // conforme o contêiner de rolagem/browser. Aqui o topo e os KPIs ficam presos
  // ao viewport e o espaço ocupado é compensado no fluxo da página.
  document.body.classList.remove('dashboard-sticky-mobile','dashboard-sticky-compact');
  document.body.classList.toggle('dashboard-fixed-mobile',ativo);
  const saudacao=$('dashboardSaudacao');
  const saudacaoPrimeiro=!!(ativo&&saudacao&&!saudacao.hidden&&usuarioAtual&&!usuarioAtual.administrador&&acessoColaboradorIndividual(usuarioAtual)&&temPermissao('dashboard_ver'));
  document.body.classList.toggle('dashboard-greeting-first',saudacaoPrimeiro);
  if(!saudacaoPrimeiro)document.body.style.removeProperty('--dashboard-fixed-upper-h');

  const registrosAtivo=!!(mobile&&registrosPaginaAtiva);
  document.body.classList.toggle('records-fixed-mobile',registrosAtivo);

  if(!ativo){
    document.body.style.removeProperty('--dashboard-fixed-topbar-h');
    document.body.style.removeProperty('--dashboard-fixed-metrics-h');
  }

  if(registrosAtivo){
    requestAnimationFrame(()=>{
      const topbar=document.querySelector('.topbar');
      if(topbar) document.body.style.setProperty('--records-fixed-topbar-h',`${Math.ceil(topbar.getBoundingClientRect().height)}px`);
    });
  }else{
    document.body.style.removeProperty('--records-fixed-topbar-h');
  }

  if(!ativo) return;

  requestAnimationFrame(()=>{
    const topbar=document.querySelector('.topbar');
    const metrics=document.querySelector('#dashboard .metrics');
    if(topbar){
      const h=Math.ceil(topbar.getBoundingClientRect().height);
      document.body.style.setProperty('--dashboard-fixed-topbar-h',`${h}px`);
    }
    if(metrics){
      const h=Math.ceil(metrics.getBoundingClientRect().height);
      document.body.style.setProperty('--dashboard-fixed-metrics-h',`${h}px`);
    }
    if(document.body.classList.contains('dashboard-greeting-first')){
      const upper=$('dashboardUpper');
      if(upper)document.body.style.setProperty('--dashboard-fixed-upper-h',`${Math.ceil(upper.getBoundingClientRect().height)}px`);
    }

  });
}
let stickyMobileRaf=0;
function agendarStickyMobileDashboard(){
  if(stickyMobileRaf)return;
  stickyMobileRaf=requestAnimationFrame(()=>{stickyMobileRaf=0;atualizarStickyMobileDashboard()});
}
window.addEventListener('resize',agendarStickyMobileDashboard,{passive:true});
// Alterações de fonte, orientação, recados ou permissões podem mudar as alturas.
if(typeof ResizeObserver==='function'){
  const layoutObserver=new ResizeObserver(()=>{if(document.body.classList.contains('dashboard-greeting-first'))agendarStickyMobileDashboard()});
  for(const el of [document.querySelector('.topbar'),$('dashboardUpper')])if(el)layoutObserver.observe(el);
}
window.addEventListener('orientationchange',()=>setTimeout(atualizarStickyMobileDashboard,120),{passive:true});
$('btnEscalaAnterior')?.addEventListener('click',()=>moverMesEscala(-1));$('btnEscalaProximo')?.addEventListener('click',()=>moverMesEscala(1));$('btnEscalaHoje')?.addEventListener('click',irHojeEscala);$('btnEscalaPDF')?.addEventListener('click',abrirEscalaPDF);$('filtroTurmaEscala')?.addEventListener('change',renderizarEscala);$('escalaCalendario')?.addEventListener('click',e=>{const dia=e.target.closest('.schedule-day');if(dia)atualizarResumoEscala(dia.dataset.date)});
const cardFaltaMaoObra=$('cardFaltaMaoObra');if(cardFaltaMaoObra){const abrirFaltaMaoObra=()=>{if(!podeVerDashboardItem('dashboard_falta_mao_obra')||!temPermissao('homem_frota_ver'))return;abrirPagina('homemfrota');if($('hfFiltroStatus'))$('hfFiltroStatus').value='PENDENTE';renderizarHomemFrota();};cardFaltaMaoObra.addEventListener('click',abrirFaltaMaoObra);cardFaltaMaoObra.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();abrirFaltaMaoObra();}});}
document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>{abrirPagina(b.dataset.page);requestAnimationFrame(()=>{atualizarStickyMobileDashboard();atualizarMobileDashboardSummary()})}));document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>{abrirPagina(b.dataset.go);requestAnimationFrame(()=>{atualizarStickyMobileDashboard();atualizarMobileDashboardSummary()})}));
$('nome').addEventListener('change',preencherDadosColaborador);$('foto').addEventListener('change',()=>{const f=$('foto').files[0];removerFotoAtual=false;if(!f){mostrarFoto(fotoAtual.url);return}if(!f.type.startsWith('image/')||f.size>5*1024*1024){alert('Selecione uma imagem de até 5 MB.');$('foto').value='';mostrarFoto(fotoAtual.url);return}mostrarFoto(URL.createObjectURL(f))});$('btnRemoverFoto').addEventListener('click',()=>{removerFotoAtual=true;$('foto').value='';mostrarFoto('')});
carregarCategoriasLocais();atualizarSelectCategorias();$('categoriaMotivo').addEventListener('change',()=>{$('motivo').value='';atualizarListaMotivos();sincronizarTipoComMotivo();atualizarFormularioOcorrenciaEspecial()});$('motivo').addEventListener('input',sincronizarTipoComMotivo);$('motivo').addEventListener('change',()=>{sincronizarTipoComMotivo();salvarMotivoPersonalizado($('motivo').value)});$('btnAdicionarColaborador').addEventListener('click',adicionarColaborador);$('novoColaboradorNome').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();adicionarColaborador()}});$('btnImportarColaboradores').addEventListener('click',importarColaboradores);$('btnImportarFerias')?.addEventListener('click',importarFerias);$('btnExportarFeriasExcel')?.addEventListener('click',exportarFeriasExcel);$('planilhaFerias')?.addEventListener('change',e=>{const st=$('statusImportacaoFerias');if(st)st.textContent=e.target.files?.[0]?`Arquivo selecionado: ${e.target.files[0].name}. Clique em Importar férias.`:''});$('pesquisaProgramacaoFerias')?.addEventListener('input',renderizarProgramacaoFerias);$('filtroStatusFerias')?.addEventListener('change',renderizarProgramacaoFerias);$('marcarTodasFuncoesFerias')?.addEventListener('click',()=>{document.querySelectorAll('#opcoesFuncaoFerias input').forEach(c=>funcoesSelecionadasFerias.add(c.value));renderizarProgramacaoFerias()});$('limparFuncoesFerias')?.addEventListener('click',()=>{funcoesSelecionadasFerias.clear();renderizarProgramacaoFerias()});$('pesquisaColaborador').addEventListener('input',renderizarColaboradores);$('listaColaboradores').addEventListener('click',e=>{const id=e.target.dataset.deleteColaborador;if(id&&exigirPermissao('colaboradores_excluir'))excluirColaborador(id)});$('btnVerTodos').addEventListener('click',()=>abrirPagina('registros'));$('btnExportarRapido').addEventListener('click',exportar);$('inicio').addEventListener('change',()=>{if($('dias').value)atualizarPeriodoPorDias();else if($('fim').value)atualizarDiasPorPeriodo()});$('dias').addEventListener('input',()=>{const v=Number.parseInt($('dias').value,10);if($('dias').value&&(!Number.isInteger(v)||v<1)){$('dias').value='';return}atualizarPeriodoPorDias()});$('fim').addEventListener('change',atualizarDiasPorPeriodo);$('btnSalvar').addEventListener('click',salvarRegistro);$('btnCancelar').addEventListener('click',limparForm);$('btnSalvarConfig').addEventListener('click',salvarConfig);$('btnGerenciarPeriodos').addEventListener('click',abrirGestaoPeriodos);$('btnFecharPeriodos').addEventListener('click',fecharGestaoPeriodos);$('btnSalvarPeriodo').addEventListener('click',salvarPeriodoFechamento);$('btnCancelarPeriodo').addEventListener('click',cancelarEdicaoPeriodo);$('listaPeriodos').addEventListener('click',e=>{const ed=e.target.dataset.editPeriodo,del=e.target.dataset.deletePeriodo;if(ed)editarPeriodoFechamento(ed);if(del)excluirPeriodoFechamento(del)});$('modalPeriodos').addEventListener('click',e=>{if(e.target===$('modalPeriodos'))fecharGestaoPeriodos()});configurarFiltrosWhatsApp();$('btnPdfAtestados').addEventListener('click',gerarPdfAtestados);$('btnCompartilharAtestados').addEventListener('click',compartilharPdfMensagem);$('btnGerar').addEventListener('click',gerarMensagem);$('btnCopiar').addEventListener('click',async()=>{const t=gerarMensagem();if(!t)return;try{await navigator.clipboard.writeText(t)}catch{const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove()}$('statusMensagem').textContent='Mensagem copiada com sucesso.';setTimeout(()=>$('statusMensagem').textContent='',2500)});$('btnWhatsApp').addEventListener('click',()=>{const t=gerarMensagem();if(t)window.open('https://wa.me/?text='+encodeURIComponent(t),'_blank')});$('btnExportarExcel')?.addEventListener('click',gerarPlanilhaExcel);$('btnModoPrint').addEventListener('click',()=>{document.body.classList.toggle('records-print-mode');$('btnModoPrint').textContent=document.body.classList.contains('records-print-mode')?'✕ Sair do Print':'📷 Modo Print'});$('btnExportarExcelRegistros').addEventListener('click',gerarPlanilhaExcel);configurarPdfRegistros();$('btnLimparTudo').addEventListener('click',async()=>{if(!exigirPermissao('registros_limpar'))return;if(confirm('Deseja apagar todos os registros?')){const {error}=await db.from('xcmg_registros').delete().neq('id',0);if(error)alert('Não foi possível apagar os registros.');else await carregarNuvem(true)}});document.querySelectorAll('[data-occurrence-view]').forEach(btn=>btn.addEventListener('click',()=>selecionarVisualizacaoOcorrencias(btn.dataset.occurrenceView||'dia')));$('dataPainel').addEventListener('input',()=>{if(!podeAlterarDataPainel())sincronizarDataPainel()});$('dataPainel').addEventListener('change',()=>{sincronizarDataPainel();atualizarTudo();agendarMobileDashboardSummary()});$('mostrarTodosRegistros').checked=localStorage.getItem(VIEW_KEY)!=='0';$('mostrarTodosRegistros').addEventListener('change',()=>{localStorage.setItem(VIEW_KEY,$('mostrarTodosRegistros').checked?'1':'0');renderizarRegistros()});$('pesquisa').addEventListener('input',renderizarRegistros);$('filtroTipo').addEventListener('change',renderizarRegistros);$('filtroLocal').addEventListener('change',renderizarRegistros);$('filtroPeriodo').addEventListener('change',renderizarRegistros);$('listaRegistros').addEventListener('click',e=>{const ed=e.target.dataset.edit,del=e.target.dataset.delete;if(ed&&exigirPermissao('registros_editar'))editar(ed);if(del&&exigirPermissao('registros_excluir'))excluir(del)});$('btnExportar').addEventListener('click',exportar);$('arquivoBackup').addEventListener('change',e=>{if(e.target.files[0])importar(e.target.files[0]);e.target.value=''});
$('btnNovoColaboradorEfetivo')?.addEventListener('click',()=>{if(editandoEfetivoId)limparFormEfetivo();alternarPainelEfetivo('cadastro');});
$('btnAbrirImportacaoEfetivo')?.addEventListener('click',()=>{if(!exigirPermissao('colaboradores_importar'))return;alternarPainelEfetivo('importacao')});
$('btnCancelarEdicaoEfetivo')?.addEventListener('click',()=>{limparFormEfetivo();painelEfetivo('cadastro',false)});
$('btnFecharCadastroEfetivo')?.addEventListener('click',()=>{if(editandoEfetivoId)limparFormEfetivo();painelEfetivo('cadastro',false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('effectiveCadastroBox')?.classList.contains('effective-edit-drawer')){limparFormEfetivo();painelEfetivo('cadastro',false)}});
['filtroEfetivoArea','filtroEfetivoTurma','filtroEfetivoStatus'].forEach(id=>$(id)?.addEventListener('change',renderizarColaboradores));
$('btnCopiarEfetivo')?.addEventListener('click',copiarTabelaEfetivo);$('btnExportarEfetivo')?.addEventListener('click',exportarEfetivoExcel);
$('listaColaboradores')?.addEventListener('click',e=>{const editarId=e.target.dataset.editColaborador,historicoId=e.target.dataset.historyColaborador;if(editarId&&exigirPermissao('colaboradores_editar'))editarColaboradorEfetivo(editarId);if(historicoId)abrirHistoricoEfetivo(historicoId);if(editarId||historicoId)e.target.closest('details')?.removeAttribute('open')});
$('btnFecharHistoricoEfetivo')?.addEventListener('click',()=>$('modalHistoricoEfetivo').classList.add('hidden'));$('modalHistoricoEfetivo')?.addEventListener('click',e=>{if(e.target===$('modalHistoricoEfetivo'))e.currentTarget.classList.add('hidden')});
$('novoColaboradorCpf')?.addEventListener('input',e=>{let d=e.target.value.replace(/\D/g,'').slice(0,11);e.target.value=d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2')});
$('feriasColaborador')?.addEventListener('change',()=>{cicloProgramacaoSelecionado=null;chaveFormFerias='';const c=colaboradorFeriasSelecionado();if(c)cicloProgramacaoSelecionado=cicloPendenteFerias(c,dataReferenciaPainel());$('feriasInicio').value='';preencherDadosFerias();carregarFaltasFormularioFerias(true);calcularDatasFerias()});
$('feriasInicio')?.addEventListener('change',()=>{carregarFaltasFormularioFerias();calcularDatasFerias()});
$('feriasPeriodo')?.addEventListener('change',()=>{const c=colaboradorFeriasSelecionado();if(c){cicloProgramacaoSelecionado=cicloFeriasPorIndice(c.data_admissao,Number($('feriasPeriodo').value));$('feriasInicio').min=cicloProgramacaoSelecionado.inicioConcessao;carregarFaltasFormularioFerias(true);calcularDatasFerias()}});
$('feriasFaltas')?.addEventListener('change',()=>{carregarFaltasFormularioFerias(!$('feriasDias').disabled);calcularDatasFerias()});
$('feriasAbono')?.addEventListener('change',()=>{if($('feriasDias').disabled){atualizarSaldoFeriasFormulario();return}carregarFaltasFormularioFerias(true);calcularDatasFerias()});
$('btnSalvarFaltasFerias')?.addEventListener('click',gravarDireitoFeriasSomente);
$('btnCorrigirAbonoFerias')?.addEventListener('click',corrigirAbonoFerias);
$('feriasInicio')?.addEventListener('change',calcularDatasFerias);$('feriasDias')?.addEventListener('change',calcularDatasFerias);$('feriasDias')?.addEventListener('input',calcularDatasFerias);['feriasDias','feriasAbono','feriasInicio','feriasColaborador'].forEach(id=>$(id)?.addEventListener('change',atualizarSaldoFeriasFormulario));$('feriasDias')?.addEventListener('input',atualizarSaldoFeriasFormulario);
$('btnNovaProgramacaoFerias')?.addEventListener('click',limparFormFerias);$('btnFecharFormFerias')?.addEventListener('click',limparFormFerias);$('btnSalvarFerias')?.addEventListener('click',salvarFeriasManual);$('btnCancelarFerias')?.addEventListener('click',limparFormFerias);
async function excluirProgramacaoFerias(id){
  if(!usuarioAtual?.administrador){alert('Somente o administrador pode excluir programações de férias.');return}
  const registro=programacaoFerias.find(r=>String(r.id)===String(id));
  if(!registro){alert('Programação não encontrada. Atualize a lista.');return}
  if(['REALIZADO','EM FÉRIAS'].includes(statusFeriasControle(registro,hoje()))){alert('Histórico e férias em andamento estão protegidos.');return}
  const nome=registro.nome_completo||registro.nome||'colaborador';
  if(!confirm(`EXCLUSÃO DEFINITIVA\n\nColaborador: ${nome}\nMatrícula: ${registro.matricula||'—'}\nPeríodo: ${dataBR(registro.inicio)} a ${dataBR(registro.fim)}\n\nExcluir SOMENTE esta programação? Esta ação não pode ser desfeita.`))return;
  if(!confirm('Confirma a exclusão definitiva deste registro e do histórico vinculado a ele?'))return;
  if(!db||!estaOnline()){alert('A exclusão definitiva exige conexão com o Supabase.');return}
  // O histórico referencia a programação: apagar os filhos antes do registro principal.
  const {error:erroHistorico}=await db.from('xcmg_ferias_historico').delete().eq('programacao_id',id);
  if(erroHistorico){alert(`Não foi possível excluir o histórico vinculado. Nada foi removido da programação. ${erroHistorico.message||''}`);return}
  const {data,error}=await db.from(FERIAS_TABLE).delete().eq('id',id).select('id');
  if(error){alert(`Não foi possível excluir a programação. ${error.message||''}`);return}
  if(!Array.isArray(data)||data.length!==1){alert('Exclusão não confirmada pelo banco. Verifique as permissões e atualize a lista.');return}
  // Elimina gravações offline antigas que poderiam recriar esta programação.
  const filaPendente=filaOffline();
  const mesmaProgramacao=(item)=>{const d=item?.dados||{};return item?.entidade==='ferias_programacao' && String(d.matricula||'').trim()===String(registro.matricula||'').trim() && dataISOFlex(d.inicio)===dataISOFlex(registro.inicio) && dataISOFlex(d.fim)===dataISOFlex(registro.fim)};
  gravarLocal(QUEUE_KEY,filaPendente.filter(item=>!mesmaProgramacao(item)));
  // Não recuperar a linha excluída de cópias antigas no navegador.
  try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i)||'';if(k===FERIAS_KEY||!(/ferias/i.test(k)&&/program/i.test(k)))continue;let arr;try{arr=JSON.parse(localStorage.getItem(k)||'null')}catch{}if(Array.isArray(arr)){const filtrados=arr.filter(r=>!(String(r.id)===String(id)||(String(r.matricula||'').trim()===String(registro.matricula||'').trim()&&dataISOFlex(r.inicio)===dataISOFlex(registro.inicio)&&dataISOFlex(r.fim)===dataISOFlex(registro.fim))));if(filtrados.length!==arr.length)localStorage.setItem(k,JSON.stringify(filtrados))}}}catch(e){console.warn('Limpeza de cópias antigas de férias não concluída',e)}
  // Retira imediatamente o registro excluído do cache local.
  programacaoFerias=programacaoFerias.filter(r=>String(r.id)!==String(id));
  gravarLocal(FERIAS_KEY,programacaoFerias);
  if(String(editandoFeriasId)===String(id))limparFormFerias();
  await carregarProgramacaoFeriasNuvem();renderizarProgramacaoFerias();renderizarPendenciasFerias();atualizarDashboard();
  alert('Programação excluída com sucesso.');
}
$('listaProgramacaoFerias')?.addEventListener('click',e=>{const aprovar=e.target.dataset.approveVacation,rejeitar=e.target.dataset.rejectVacation,cancelar=e.target.dataset.cancelVacation,excluirFerias=e.target.dataset.deleteVacation,editarFerias=e.target.dataset.editVacation,detalhes=e.target.dataset.vacationDetails;const executar=(promessa)=>Promise.resolve(promessa).catch(err=>{console.error('Falha na ação de férias:',err);alert(`Não foi possível concluir a ação de férias. ${err?.message||''}`)});if(aprovar)executar(alterarStatusFerias(aprovar,'APROVADO'));if(rejeitar)executar(alterarStatusFerias(rejeitar,'NÃO APROVADO'));if(cancelar)executar(alterarStatusFerias(cancelar,'CANCELADO'));if(excluirFerias)executar(excluirProgramacaoFerias(excluirFerias));if(editarFerias)editarProgramacaoFerias(editarFerias);if(detalhes){const row=document.querySelector(`[data-vacation-detail-row="${CSS.escape(detalhes)}"]`);if(row){row.classList.toggle('hidden');e.target.textContent=row.classList.contains('hidden')?'Detalhes':'Fechar'}}});
$('listaPendenciasFerias')?.addEventListener('click',e=>{const editar=e.target.dataset.editVacation;if(editar){editarProgramacaoFerias(editar);return}const id=e.target.dataset.startVacation;if(id){iniciarProgramacaoColaborador(id,e.target.dataset.cycleIndex);return}const ajuste=e.target.dataset.adjustCycle;if(ajuste)ajustarPeriodoAquisitivo(ajuste)});
$('pesquisaPendenciasFerias')?.addEventListener('input',renderizarPendenciasFerias);
$('filtroPendenciasFerias')?.addEventListener('change',renderizarPendenciasFerias);
$('btnNovaPosicaoHF')?.addEventListener('click',()=>hfAbrirEditor());
$('btnAbrirImportacaoHF')?.addEventListener('click',()=>{if(!exigirPermissao('homem_frota_importar'))return;$('hfImportBox')?.classList.toggle('hidden');$('hfEditorBox')?.classList.add('hidden')});
$('btnFecharImportacaoHF')?.addEventListener('click',()=>$('hfImportBox')?.classList.add('hidden'));
$('btnFecharEditorHF')?.addEventListener('click',hfFecharEditor);$('btnCancelarHF')?.addEventListener('click',hfFecharEditor);$('btnSalvarHF')?.addEventListener('click',hfSalvar);
$('btnFecharVinculoHF')?.addEventListener('click',hfFecharVinculo);$('btnCancelarVinculoHF')?.addEventListener('click',hfFecharVinculo);$('btnSalvarVinculoHF')?.addEventListener('click',hfSalvarVinculo);$('hfVinculoProfissional')?.addEventListener('change',hfAtualizarDetalhesVinculo);
$('hfMatricula')?.addEventListener('change',hfSincronizarNomePorMatricula);$('hfMatricula')?.addEventListener('blur',hfSincronizarNomePorMatricula);
$('btnImportarHF')?.addEventListener('click',hfImportar);$('btnExportarHF')?.addEventListener('click',hfExportar);
$('btnCadastrarAtivo')?.addEventListener('click',()=>abrirEditorAtivo());$('btnFecharAtivo')?.addEventListener('click',fecharEditorAtivo);$('btnCancelarAtivo')?.addEventListener('click',fecharEditorAtivo);$('btnSalvarAtivo')?.addEventListener('click',salvarAtivo);$('ativosPesquisa')?.addEventListener('input',renderizarAtivos);$('ativosFiltroArea')?.addEventListener('change',renderizarAtivos);$('ativosFiltroRegime')?.addEventListener('change',renderizarAtivos);$('ativosFiltroStatus')?.addEventListener('change',renderizarAtivos);$('btnAbrirImportacaoAtivos')?.addEventListener('click',()=>{$('ativoImportBox')?.classList.toggle('hidden');$('ativoEditorBox')?.classList.add('hidden')});$('btnFecharImportacaoAtivos')?.addEventListener('click',()=>$('ativoImportBox')?.classList.add('hidden'));$('btnImportarAtivos')?.addEventListener('click',importarAtivos);$('btnExportarAtivos')?.addEventListener('click',exportarAtivos);
$('hfPesquisa')?.addEventListener('input',renderizarHomemFrota);$('hfFiltroArea')?.addEventListener('change',renderizarHomemFrota);$('hfFiltroStatus')?.addEventListener('change',renderizarHomemFrota);
$('hfLista')?.parentElement?.addEventListener('click',e=>{const ed=e.target.dataset.editHf,del=e.target.dataset.deleteHf,unlink=e.target.dataset.unlinkHf,link=e.target.dataset.linkHf;if(unlink)hfDesvincular(unlink);if(link)hfAbrirVinculo(link);if(ed)hfAbrirEditor(ed);if(del)hfExcluir(del);if(ed||del||unlink||link)e.target.closest('details')?.removeAttribute('open')});

$('btnTema').addEventListener('click',alternarTema);aplicarTema(document.documentElement.dataset.theme||'dark');
// ASO — dados exclusivamente via RPC autenticada.

function asoAdd(iso,n){return escalaISODate(new Date(escalaDataUTC(iso).getTime()+n*86400000))}
function asoHoliday(d){if(!d)return '';const fixed={'01-01':'Confraternização Universal','04-21':'Tiradentes','05-01':'Dia do Trabalhador','07-25':'Dia do Rodoviário','08-15':'Adesão do Pará','09-07':'Independência','10-05':'Aniversário de Canaã','10-12':'Nossa Senhora Aparecida','11-02':'Finados','11-15':'Proclamação da República','11-20':'Consciência Negra','08-28':'Dia do Evangélico','12-08':'Padroeira de Canaã','12-25':'Natal'};if(fixed[d.slice(5)])return fixed[d.slice(5)];const y=Number(d.slice(0,4)),a=y%19,b=Math.floor(y/100),c=y%100,h=(19*a+b-Math.floor(b/4)-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30,l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7,m=Math.floor((a+11*h+22*l)/451),v=h+l-7*m+114,e=new Date(Date.UTC(y,Math.floor(v/31)-1,v%31+1)).toISOString().slice(0,10);return d===asoAdd(e,-2)?'Sexta-feira da Paixão':d===asoAdd(e,60)?'Corpus Christi':''}
function asoBlocked(d){return !!d&&(escalaDataUTC(d).getUTCDay()===0||!!asoHoliday(d))}
function asoExpiry(iso,years=1){if(!iso)return '';const d=escalaDataUTC(iso),y=d.getUTCFullYear()+years,m=d.getUTCMonth();return escalaISODate(new Date(Date.UTC(y,m,Math.min(d.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()))))}
function asoToday(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).filter(x=>['year','month','day'].includes(x.type)).sort((a,b)=>['year','month','day'].indexOf(a.type)-['year','month','day'].indexOf(b.type)).map(x=>x.value).join('-')}
function asoDays(iso){return iso?Math.round((escalaDataUTC(iso)-escalaDataUTC(asoToday()))/86400000):null}
function asoAntecedencia(end,plan){return end&&plan?Math.round((escalaDataUTC(end)-escalaDataUTC(plan))/86400000):null}
function asoAntecedenciaPill(end,plan){const n=asoAntecedencia(end,plan);return `<span class="aso-pill aso-${n===null?'gray':n>=asoRules.minDays?'green':n>0?'yellow':'red'}" title="Dias entre o exame previsto e o vencimento">${n===null?'—':n+' d'}</span>`}
function asoClass(n){return n===null?'Pendente de cadastro':n<0?'Vencido':n===0?'Vence hoje':n<35?'A vencer':'Em dia'}
// Planejamento global: reservas manuais e confirmadas precedem sugestões.

function asoStrictTeam(c){return asoRules.strictTeams.includes(String(c.turma||'').trim().toUpperCase().replace(/^TURMA\s+/,''))}
function asoOutsideFirst(c,d){return asoStrictTeam(c)&&escalaPosicaoTrabalhoDaTurma(d,String(c.turma||'').trim().toUpperCase().replace(/^TURMA\s+/,''))!==1}
// v6.13.53: exceções manuais de escala e antecedência exigem confirmação.
function asoManualWarnings(c,end,plan){
  if(!plan||!end)return [];
  const warnings=[],ant=asoAntecedencia(end,plan);
  if(asoOutsideFirst(c,plan))warnings.push('• Esta data não é o primeiro dia de serviço da turma.');
  if(ant<asoRules.minDays||ant>asoRules.maxDays)warnings.push('• Antecedência de '+ant+' dias (padrão: '+asoRules.minDays+' a '+asoRules.maxDays+' dias).');
  return warnings;
}
function asoVacation(c,d){if(!d)return null;return asoFerias.find(f=>{const ci=String(c.id||''),fi=String(f.colaborador_id||''),cm=String(c.matricula||'').trim(),fm=String(f.matricula||'').trim();const same=ci&&fi?ci===fi:cm&&fm?cm===fm:mesmaPessoa(c,f);const st=normalizarTexto(f.status_aprovacao||f.status||'');return same&&!['cancelado','nao aprovado','reprogramar'].includes(st)&&dataISOFlex(f.inicio)&&dataISOFlex(f.fim)&&dataISOFlex(f.inicio)<=d&&d<=dataISOFlex(f.fim)})||null}
function asoVacationMessage(f){return 'Férias programadas de '+dataBR(f.inicio)+' a '+dataBR(f.fim)+'. Selecione outra data para o exame.'}
function asoVacationInput(){const el=$('asoPlan'),msg=$('asoVacationWarning');const f=asoEditing&&!el.disabled?asoVacation(asoEditing.c,el.value):null;el.setCustomValidity(f?asoVacationMessage(f):'');msg.hidden=!f;msg.textContent=f?asoVacationMessage(f):'';return f}
function asoAvailability(c,d){if(asoVacation(c,d))return false;const current=(asoEfetivo||colaboradores).find(x=>String(x.id)===String(c.id));return !!current&&colaboradorAtivo(current)}
function asoCandidates(c,end){const n=asoDays(end),out=[];if(n===null||n<=0)return out;const t=String(c.turma||'').trim().toUpperCase().replace(/^TURMA\s+/,'');for(let i=Math.max(0,n-asoRules.maxDays);i<=n-asoRules.minDays;i++){const d=asoAdd(asoToday(),i),pos=escalaPosicaoTrabalhoDaTurma(d,t);if(!pos||asoOutsideFirst(c,d)||asoBlocked(d)||asoVacation(c,d)||!asoAvailability(c,d))continue;const first=pos===1||(pos===2&&escalaDataUTC(asoAdd(d,-1)).getUTCDay()===0);out.push({d,first});}return out.sort((a,b)=>(asoRules.first?Number(b.first)-Number(a.first):0)||b.d.localeCompare(a.d)).map(x=>x.d)}
function asoDiagnostic(r){const t=String(r.c.turma||'').trim().toUpperCase().replace(/^TURMA\s+/,'');let escala=0,domingo=0,feriado=0,ferias=0,inativo=0;for(let d=asoAdd(r.end,-asoRules.maxDays);d<=asoAdd(r.end,-asoRules.minDays);d=asoAdd(d,1)){if(d<asoToday()||!escalaPosicaoTrabalhoDaTurma(d,t)||asoOutsideFirst(r.c,d))continue;escala++;if(escalaDataUTC(d).getUTCDay()===0)domingo++;else if(asoHoliday(d))feriado++;else if(asoVacation(r.c,d))ferias++;else if(!asoAvailability(r.c,d))inativo++;}return `${escala} dias na escala; ${domingo} domingos; ${feriado} feriados; ${ferias} férias; ${inativo} indisponíveis no efetivo`;}
function asoFunction(c){const f=normalizarTexto(c.funcao).replace(/\s+/g,' ');return /\boperador(?:a)?\b/.test(f)&&/\bguindastes?\b/.test(f)?'operador de guindaste':f}
function asoConflict(c,others){return others.length>=asoRules.limit||(asoRules.different&&others.length>0&&(!asoFunction(c)||others.some(x=>!asoFunction(x)||asoFunction(x)===asoFunction(c))))}
function asoAllocate(rows){
  const hardLimit=asoRules.limit===3?4:asoRules.limit;
  const slots=new Map(),reserve=r=>{if(r.plan){const list=slots.get(r.plan)||[];list.push(r.c);slots.set(r.plan,list)}};
  rows.forEach(reserve);
  const pending=asoReady?rows.filter(r=>!r.plan&&r.end&&r.a.status!=='Programado'):[];
  // Min-cost maximum flow: employee -> date/function -> date -> sink.
  const g=[],node=()=>{g.push([]);return g.length-1},source=node(),sink=node();
  function edge(u,v,cap,cost){const e={v,cap,cost,rev:g[v].length};g[u].push(e);g[v].push({v:u,cap:0,cost:-cost,rev:g[u].length-1});return e}
  const dates=new Map(),groups=new Map(),months=new Map(),choices=[],unknown=[];
  const weight=pending.length+1;
  const candidates=new Map(pending.map(r=>[r,asoCandidates(r.c,r.end)]));
  // Prioridade por vencimento domina o custo de antecedência, sem limitar o fluxo máximo.
  const expiryOrder=[...new Set(pending.map(r=>r.end))].sort();
  const expiryRank=new Map(expiryOrder.map((d,i)=>[d,i]));
  const maxExtra=Math.max(0,asoRules.maxDays-asoRules.minDays);
  // Monthly convex cost: each additional appointment costs more than the previous.
  // Keep maximum coverage and expiry priority above balancing, and balancing above preferences.
  const preferenceMax=(maxExtra+maxExtra*maxExtra)*weight+1;
  const monthWeight=pending.length*preferenceMax+1;
  const priorityWeight=pending.length*(monthWeight*(2*rows.length+1)+preferenceMax)+1;
  const exceptionWeight=(pending.length+1)*(expiryOrder.length*priorityWeight+monthWeight*(2*rows.length+1)+preferenceMax+pending.length+1);
  const dailyExceptionWeight=(pending.length+1)*exceptionWeight;
  const fixedMonths=new Map();
  for(const r of rows)if(r.plan){const m=r.plan.slice(0,7);fixedMonths.set(m,(fixedMonths.get(m)||0)+1)}
  function monthNode(d){const m=d.slice(0,7);if(!months.has(m)){const v=node();months.set(m,v);const fixed=fixedMonths.get(m)||0;for(let i=0;i<pending.length;i++)edge(v,sink,1,(2*(fixed+i)+1)*monthWeight)}return months.get(m)}
  pending.sort((a,b)=>candidates.get(a).length-candidates.get(b).length||a.end.localeCompare(b.end));
  for(const r of pending){
    const f=asoFunction(r.c);if(asoRules.different&&!f){unknown.push(r);continue}
    const u=node();edge(source,u,1,expiryRank.get(r.end)*priorityWeight+candidates.get(r).length);
    for(const d of candidates.get(r)){
      const fixed=slots.get(d)||[];if(fixed.length>=hardLimit|| (asoRules.different&&(fixed.some(c=>!asoFunction(c))||fixed.filter(c=>asoFunction(c)===f).length>=2)))continue;
      if(!dates.has(d)){const v=node();dates.set(d,v);edge(v,monthNode(d),Math.max(0,asoRules.limit-fixed.length),0);if(hardLimit>asoRules.limit&&fixed.length<hardLimit)edge(v,monthNode(d),1,dailyExceptionWeight)}
      let v=dates.get(d);
      if(asoRules.different){const key=JSON.stringify([d,f]);if(!groups.has(key)){const w=node();groups.set(key,w);const count=fixed.filter(c=>asoFunction(c)===f).length;if(count===0)edge(w,v,1,0);if(count<2)edge(w,v,1,exceptionWeight)}v=groups.get(key)}
      const pos=escalaPosicaoTrabalhoDaTurma(d,String(r.c.turma||'').trim().toUpperCase().replace(/^TURMA\s+/,''));
      const first=pos===1||(pos===2&&escalaDataUTC(asoAdd(d,-1)).getUTCDay()===0);
      const extra=asoAntecedencia(r.end,d)-asoRules.minDays;
      const cost=(extra+extra*extra)*weight+(asoRules.first&&!first?1:0);
      choices.push({r,d,e:edge(u,v,1,cost)});
    }
  }
  while(true){
    const dist=Array(g.length).fill(Infinity),prev=Array(g.length),inQ=Array(g.length).fill(false),q=[source];dist[source]=0;inQ[source]=true;
    for(let i=0;i<q.length;i++){const u=q[i];inQ[u]=false;for(let j=0;j<g[u].length;j++){const e=g[u][j];if(e.cap>0&&dist[u]+e.cost<dist[e.v]){dist[e.v]=dist[u]+e.cost;prev[e.v]=[u,j];if(!inQ[e.v]){inQ[e.v]=true;q.push(e.v)}}}}
    if(!prev[sink])break;
    for(let v=sink;v!==source;){const [u,j]=prev[v],e=g[u][j];e.cap--;g[v][e.rev].cap++;v=u}
  }
  for(const {r,d,e} of choices)if(e.cap===0){r.plan=d;reserve(r)}
  // Unknown functions can only occupy an otherwise empty day, as before.
  // Unknown functions must not share dates when distinct functions are required.
  // Match them globally to remaining empty dates rather than greedily.
  const owner=new Map();
  function place(r,seen){for(const d of [...candidates.get(r)].sort((a,b)=>b.localeCompare(a))){if((slots.get(d)||[]).length||seen.has(d))continue;seen.add(d);if(!owner.has(d)||place(owner.get(d),seen)){owner.set(d,r);return true}}return false}
  for(const r of unknown)place(r,new Set());
  for(const [d,r] of owner){r.plan=d;reserve(r)}
  for(const r of rows){if(r.plan||!r.end)continue;
    const ds=candidates.get(r)||[];
    if(r.a.status==='Programado'){r.reason='Agendamento sem data';continue}
    if(r.n<asoRules.minDays){r.reason='Prazo mínimo indisponível';continue}
    if(!ds.length){r.reason='Sem dia elegível na escala / disponibilidade — '+asoDiagnostic(r);continue}
    const reasons=new Set();
    for(const d of ds){const fixed=slots.get(d)||[];if(fixed.length>=hardLimit)reasons.add('Limite diário');if(asoRules.different&&fixed.length&&(!asoFunction(r.c)||fixed.some(c=>!asoFunction(c)||asoFunction(c)===asoFunction(r.c))))reasons.add('Conflito de função');}
    r.reason=ds.every(d=>(slots.get(d)||[]).length>0)?'Sem data livre — '+([...reasons].join(' / ')||'restrições de programação'):([...reasons].join(' / ')||'Sem vaga na janela permitida');
    r.reason+=' — '+ds.map(d=>d+': '+(slots.get(d)||[]).length+'/'+hardLimit+' vagas (padrão '+asoRules.limit+'), '+(slots.get(d)||[]).filter(c=>asoFunction(c)===asoFunction(r.c)).length+' mesma função').join('; ');
  }
  // Identify the exceptional slot once, on the complete schedule, fixed dates first.
  const dailyRanks=new Map(), dailyGroups=new Map();
  for(const r of rows)if(r.plan){if(!dailyGroups.has(r.plan))dailyGroups.set(r.plan,[]);dailyGroups.get(r.plan).push(r)}
  for(const group of dailyGroups.values()){
    const ordered=[...group].sort((a,b)=>Number(!!b.a.data_prevista)-Number(!!a.a.data_prevista)||(a.n??999999)-(b.n??999999)||String(a.c.nome_completo||a.c.nome_exibicao||'').localeCompare(String(b.c.nome_completo||b.c.nome_exibicao||''))||String(a.c.id).localeCompare(String(b.c.id)));
    ordered.forEach((r,i)=>dailyRanks.set(r,i));
  }
  for(const r of rows){
    const occupants=slots.get(r.plan)||[];
    const same=occupants.filter(c=>asoFunction(c)===asoFunction(r.c));
    r.functionException=!!r.plan&&asoRules.different&&!!asoFunction(r.c)&&same.length===2;
    r.dailyException=!!r.plan&&occupants.length>asoRules.limit&&occupants.length<=hardLimit;
    r.dailyExceptionLabel=r.dailyException&&dailyRanks.get(r)>=asoRules.limit;
    r.conflict=!!r.plan&&(occupants.length>hardLimit||(asoRules.different&&occupants.length>1&&(occupants.some(c=>!asoFunction(c))||same.length>2||(same.length>1&&!r.functionException))));
    r.vacationConflict=asoVacation(r.c,r.plan);
    r.invalidPlan=!!r.plan&&(r.plan<asoToday()||!r.end||r.plan>=r.end||asoBlocked(r.plan)||!escalaTurmaTrabalha(r.plan,String(r.c.turma||'').trim().toUpperCase().replace(/^TURMA\s+/,''))||!asoAvailability(r.c,r.plan)||(!r.a.data_prevista&&asoManualWarnings(r.c,r.end,r.plan).length>0));
    r.complementary=!!r.plan&&!r.a.data_prevista&&occupants.length<asoRules.limit;
    r.openSlots=r.plan?Math.max(0,asoRules.limit-occupants.length):0;
  }
  return rows;
}
function asoStatusAtual(a,n){const status=a.status||'Não programado';if(status==='Programado')return status;if(status==='Renovado')return n!==null&&n>=35?'Renovado':'Não programado';return 'Não programado'}
function asoStatusPill(a,n){const status=asoStatusAtual(a,n);return `<span class="aso-pill aso-${status==='Renovado'?'green':status==='Programado'?'blue':'gray'}">${status}</span>`}
function asoPlanMatches(plan,month,year){if(month==='none')return !plan;if(!month&&!year)return true;if(!plan)return false;return (!month||plan.slice(5,7)===month)&&(!year||plan.slice(0,4)===year)}
function asoFilterYears(rows){const el=$('asoYearFilter'),selected=el.value,years=[...new Set(rows.map(r=>r.plan&&r.plan.slice(0,4)).filter(y=>/^\d{4}$/.test(y)))];if(selected&&!years.includes(selected))years.push(selected);years.sort();el.replaceChildren(new Option('Todos os anos',''),...years.map(y=>new Option(y,y)));el.value=selected;el.disabled=$('asoMonthFilter').value==='none'}
function asoFilterRows(rows){const q=normalizarTexto($('asoBusca').value),f=$('asoFiltro').value,m=$('asoMonthFilter').value,y=$('asoYearFilter').value;return rows.filter(r=>(!q||normalizarTexto(`${r.c.nome_completo} ${r.c.matricula} ${r.c.funcao}`).includes(q))&&(!asoReady||!f||r.s===f)&&asoPlanMatches(r.plan,m,y))}
function asoList(filtered=true){const byId=new Map(asoData.map(x=>[String(x.colaborador_id),x]));const rows=(asoEfetivo||colaboradores).filter(colaboradorAtivo).map(c=>{const a=byId.get(String(c.id))||{},end=a.vencimento_excepcional||asoExpiry(a.data_exame),n=asoDays(end);return {c,a,end,n,s:asoClass(n),plan:a.data_prevista||''}}).sort((a,b)=>(a.n??999999)-(b.n??999999)||String(a.c.id).localeCompare(String(b.c.id)));const allocated=asoAllocate(rows);return filtered?asoFilterRows(allocated):allocated}
async function asoFreshDependencies(commit=true){
  const token=usuarioAtual?.token;
  if(!db||!estaOnline())throw new Error('Conexão necessária para verificar disponibilidade.');
  async function readAll(table){const out=[];for(let offset=0;;offset+=500){const {data,error}=await db.from(table).select('*').order('id',{ascending:true}).range(offset,offset+499);if(error)throw error;if(!Array.isArray(data))throw new Error('Resposta inválida: '+table);out.push(...data);if(data.length<500)return out;}}
  const [cols,ferias]=await Promise.all([readAll('xcmg_colaboradores'),readAll(FERIAS_TABLE)]);
  if(!token||usuarioAtual?.token!==token)throw new Error('Sessão alterada.');
  const deps={ferias:ferias.map(normalizarProgramacaoFerias).filter(Boolean),cols};
  if(commit){asoFerias=deps.ferias;asoEfetivo=deps.cols;}
  return deps;
}
// v6.13.27 — painel e menu compartilham o mesmo cálculo e as mesmas RPCs autenticadas.
function asoEscopoLeitura(){return temPermissao('aso_ver')?'completo':podeVerDashboardItem('dashboard_proximos_exames')?'dashboard':''}
function asoPodeLer(){return !!asoEscopoLeitura()}
function asoSnapshotAtual(){
  const token=usuarioAtual?.token,day=asoToday();
  if(!asoPodeLer()||!asoReady||!token||asoLoadToken!==token||asoLoadScope!==asoEscopoLeitura())return null;
  if(!asoSnapshot||asoSnapshot.token!==token||asoSnapshot.day!==day)
    asoSnapshot={token,day,rows:asoSortByPlan(asoList(false)),at:new Date().toISOString()};
  return asoSnapshot;
}
function asoDashboardMeses(ref=asoToday()){
  const [ano,mes]=ref.split('-').map(Number);
  return [new Date(Date.UTC(ano,mes-1,1)).toISOString().slice(0,7),new Date(Date.UTC(ano,mes,1)).toISOString().slice(0,7)];
}
function asoDashboardLinhas(rows,mes){
  return asoSortByPlan(rows.filter(r=>r.plan&&r.plan.slice(0,7)===mes&&r.end&&
    !['realizado','aguardando emissao do aso'].includes(normalizarTexto(r.a.status))&&
    !r.a.dashboard_ja_realizado&&(!r.a.data_exame||r.plan>dataISOFlex(r.a.data_exame))));
}
function asoDashboardStatus(r){
  const status=asoStatusAtual(r.a,r.n);
  const cor=status==='Programado'?'green':status==='Renovado'?'blue':'yellow';
  return {status,cor};
}
function renderizarExamesDashboard(){
  const el=$('listaProximosExames');if(!el)return;
  const token=usuarioAtual?.token||null;
  if(token!==asoDashboardToken){asoDashboardToken=token;asoDashboardExpanded.clear();}
  if(!podeVerDashboardItem('dashboard_proximos_exames')){el.textContent='';asoDashboardExpanded.clear();return;}
  const meses=asoDashboardMeses();
  for(const m of asoDashboardExpanded)if(!meses.includes(m))asoDashboardExpanded.delete(m);
  let snapshot=null;
  try{snapshot=estaOnline()?asoSnapshotAtual():null}catch(e){console.error('Dashboard ASO:',e)}
  const statusVazio=asoLoading?'Carregando exames…':!estaOnline()?'Conecte-se para consultar os exames.':asoLoadError?(asoLoadError==='MIGRACAO'?'Atualização do Supabase necessária. Solicite ao administrador.':asoLoadError==='ACESSO'?'Acesso não autorizado. Confirme a permissão e entre novamente.':'Exames indisponíveis. Tente novamente.'):'Aguardando sincronização…';
  const markup=meses.map(m=>{
    const dt=new Date(m+'-01T12:00:00Z');
    const nome=dt.toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).replace(' de ','/');
    const rows=snapshot?asoDashboardLinhas(snapshot.rows,m):[];
    const aberto=asoDashboardExpanded.has(m),visiveis=aberto?rows:rows.slice(0,3);
    return `<section class="dashboard-exames-mes"><div class="dashboard-exames-mes-heading"><h3>${escapar(nome)}</h3><span class="dashboard-exames-count">${snapshot?rows.length+' exame'+(rows.length===1?'':'s'):'—'}</span></div><div id="dashboardExames-${m}" class="dashboard-exames-rows">${snapshot?(rows.length?visiveis.map(r=>{
      const st=asoDashboardStatus(r),nomePessoa=r.c.nome_completo||r.c.nome_exibicao||'Colaborador';
      const fixada=!!r.a.data_prevista,confirmado=fixada&&st.status==='Programado';
      const alerta=r.vacationConflict?'Conflito com férias':r.conflict?'Conflito':r.invalidPlan?'Revisar data':asoOutsideFirst(r.c,r.plan)?'Fora do 1º dia':asoAntecedencia(r.end,r.plan)<asoRules.minDays?'Prazo crítico':asoAntecedencia(r.end,r.plan)>asoRules.maxDays?'Fora da janela':'';
      return `<div class="dashboard-exame-row"><div class="dashboard-exame-person"><strong>${escapar(nomePessoa)}</strong><small>${confirmado?'Exame':fixada?'Data fixada':'Data sugerida'}: <b>${dataBR(r.plan)}</b></small>${alerta?'<small class="dashboard-exame-alerta">'+escapar(alerta)+'</small>':''}</div><div class="dashboard-exame-status"><span class="dashboard-exame-pill ${st.cor}">${escapar(st.status)}</span>${r.s==='Vencido'||r.s==='Vence hoje'?'<span class="dashboard-exame-pill red">'+escapar(r.s)+'</span>':''}</div></div>`;
    }).join(''):'<div class="dashboard-exames-empty">Nenhum exame programado.</div>'):'<div class="dashboard-exames-empty">'+escapar(statusVazio)+'</div>'}</div>${rows.length>3?`<button type="button" class="dashboard-exames-more" data-dashboard-exames-mes="${m}" aria-controls="dashboardExames-${m}" aria-expanded="${aberto}">${aberto?'Ver menos':'Ver mais (+'+(rows.length-3)+' exames)'}</button>`:''}</section>`;
  }).join('');
  if(el.innerHTML!==markup)el.innerHTML=markup;
}
// v6.13.28 — leitura independente no servidor. O usuário restrito nunca
// chama a RPC integral do ASO. Não há concessão implícita de aso_ver.
function asoValidarRegras(data){
  return !!data&&Number.isInteger(data.minDays)&&Number.isInteger(data.maxDays)&&data.minDays>=1&&data.maxDays>=data.minDays&&Number.isInteger(data.limit)&&data.limit>=1&&Array.isArray(data.strictTeams);
}
async function asoLerFonte(token,escopo){
  if(escopo==='dashboard'){
    const resp=await db.rpc('xcmg_aso_dashboard_ler',{p_token:token});
    if(resp.error)throw resp.error;
    const dados=resp.data;
    if(!dados||!Array.isArray(dados.exames)||!asoValidarRegras(dados.regras))throw new Error('Resposta do painel inválida.');
    return {exames:dados.exames,regras:dados.regras};
  }
  if(escopo!=='completo')throw new Error('Acesso negado');
  const {data,error}=await db.rpc('xcmg_aso_listar',{p_token:token});if(error)throw error;
  const rules=await db.rpc('xcmg_aso_regras_ler',{p_token:token});if(rules.error)throw rules.error;
  if((data!=null&&!Array.isArray(data))||!asoValidarRegras(rules.data))throw new Error('Configuração ou resposta de exames inválida.');
  return {exames:data||[],regras:rules.data};
}
function asoErroPainel(e){
  const code=String(e?.code||'').toUpperCase(),msg=normalizarTexto(e?.message||'');
  if(['PGRST202','42883'].includes(code)||msg.includes('xcmg_aso_dashboard_ler')&&(msg.includes('schema cache')||msg.includes('not find')||msg.includes('does not exist')))return 'MIGRACAO';
  if(['42501','PGRST301','PGRST303'].includes(code)||msg.includes('acesso negado')||msg.includes('permission denied'))return 'ACESSO';
  return 'INDISPONIVEL';
}
async function asoLoad(force=false){
  const token=usuarioAtual?.token,escopo=asoEscopoLeitura();
  if(!token||!escopo||(asoLoading&&asoLoadToken===token&&asoLoadScope===escopo&&!force))return;
  const seq=++asoLoadSeq,valid=()=>usuarioAtual?.token===token&&asoEscopoLeitura()===escopo&&seq===asoLoadSeq;
  if(asoLoadToken!==token||asoLoadScope!==escopo){asoReady=false;asoSnapshot=null;asoRenderedSnapshot=null;asoData=[];asoEfetivo=null;asoFerias=[];}
  asoLoadToken=token;asoLoadScope=escopo;asoLoading=true;asoLoadError='';
  if(!asoReady)asoRender();else renderizarExamesDashboard();
  try{
    if(!db||!estaOnline())throw new Error('Conexão necessária.');
    const fonte=await asoLerFonte(token,escopo);if(!valid())return;
    const deps=await asoFreshDependencies(false);if(!valid())return;
    asoData=fonte.exames;asoRules={...asoDefaults,...fonte.regras};asoEfetivo=deps.cols;asoFerias=deps.ferias;
    asoSnapshot=null;asoReady=true;asoLoading=false;asoRender();
  }catch(e){
    if(!valid())return;
    asoReady=false;asoSnapshot=null;asoRenderedSnapshot=null;asoData=[];asoEfetivo=null;asoFerias=[];asoLoading=false;asoLoadError=asoErroPainel(e);
    asoRender();if(escopo==='completo')$('asoMsg').textContent='Datas dos exames indisponíveis. Verifique a conexão ou a permissão: '+(e.message||'erro de conexão');
  }finally{if(seq===asoLoadSeq){asoLoading=false;renderizarExamesDashboard();}}
}
function asoRender(){asoRenderedSnapshot=null;try{asoRenderCore()}catch(e){console.error('ASO:',e);$('asoMsg').textContent='Erro ao exibir exames periódicos: '+e.message;$('asoRows').innerHTML='<tr><td colspan="10">Falha ao carregar. Clique em Atualizar.</td></tr>'}finally{renderizarExamesDashboard()}}
function asoDiaEscala(c,plan){
  const t=String(c.turma||'').trim().toUpperCase().replace(/^TURMA\s+/,'');
  if(!['A','B','C','D'].includes(t)||!plan||!Number.isFinite(escalaDataUTC(plan).getTime()))return '<span class="aso-day-label" title="Escala indisponível">—</span>';
  const pos=escalaPosicaoTrabalhoDaTurma(plan,t);
  return pos?`<span class="aso-day-label" title="${pos}º dia de trabalho">${pos}ªd</span>`:'<span class="aso-day-label aso-day-off" title="Dia de folga">Folga</span>';
}
function asoSortByPlan(rows){return [...rows].sort((a,b)=>{if(Boolean(a.plan)!==Boolean(b.plan))return a.plan?-1:1;return String(a.plan||'').localeCompare(String(b.plan||''))||(a.n??999999)-(b.n??999999)||String(a.c.nome_completo||a.c.nome_exibicao||'').localeCompare(String(b.c.nome_completo||b.c.nome_exibicao||''),'pt-BR')||String(a.c.id).localeCompare(String(b.c.id))})}
function asoRenderCore(){if(!temPermissao('aso_ver')){$('asoRows').innerHTML='';$('asoKpis').innerHTML='';return}const all=asoSnapshotAtual()?.rows||asoList(false);asoFilterYears(all);$('asoConfig').classList.toggle('hidden',!temPermissao('aso_configurar'));$('asoConfig').disabled=!asoReady;$('asoKpis').innerHTML=['Total','Em dia','A vencer','Vence hoje','Vencido','Pendente de cadastro'].map(s=>`<div><span>${s}</span><strong>${s==='Total'?all.length:all.filter(r=>r.s===s).length}</strong></div>`).join('');$('asoExport').classList.toggle('hidden',!temPermissao('aso_exportar'));$('asoExport').disabled=!asoReady;$('asoRows').innerHTML=asoSortByPlan(asoFilterRows(all)).map(({c,a,end,n,s,plan,conflict,functionException,dailyExceptionLabel,reason,complementary,openSlots,vacationConflict,invalidPlan})=>`<tr><td>${escapar(c.area||'')} / ${escapar(c.turma||'')}</td><td>${escapar(c.matricula||'')}</td><td>${escapar(c.nome_completo||c.nome_exibicao)}<small>${escapar(c.funcao||'')}</small></td><td>${a.data_exame?dataBR(a.data_exame):'—'}</td><td>${end?dataBR(end):'—'}</td><td><span class="aso-pill aso-${n===null?'gray':n<=0?'red':n<35?'yellow':'green'}">${asoReady?(n??'—')+' · '+s:'Aguardando sincronização'}</span></td><td>${plan?dataBR(plan)+(a.data_prevista?' (fixada)':' (sugestão)')+' '+asoDiaEscala(c,plan)+(asoOutsideFirst(c,plan)?' <span class="aso-pill aso-yellow">Fora do 1º dia</span>':'')+(invalidPlan?' <span class="aso-pill aso-red">'+(asoHoliday(plan)?'Feriado: '+escapar(asoHoliday(plan)):'Revisar data')+'</span>':'')+(dailyExceptionLabel?' <span class="aso-pill aso-yellow">Exceção 4 por dia</span>':'')+(functionException?' <span class="aso-pill aso-yellow">Exceção de função</span>':'')+(conflict?' <span class="aso-pill aso-red">Conflito</span>':'')+(vacationConflict?' <span class="aso-pill aso-red" title="'+escapar(asoVacationMessage(vacationConflict))+'">Conflito com férias</span>':'')+(asoAntecedencia(end,plan)<asoRules.minDays?' <span class="aso-pill aso-yellow">Prazo crítico</span>':asoAntecedencia(end,plan)>asoRules.maxDays?' <span class="aso-pill aso-yellow">Fora da janela</span>':''):n!==null?escapar(reason||'Sem vaga na janela permitida'):'—'}</td><td class="aso-antecedencia">${asoAntecedenciaPill(end,plan)}</td><td>${!asoReady?'Datas indisponíveis':!end?'Pendente de cadastro':asoStatusPill(a,n)}</td><td>${temPermissao('aso_editar')?`<button class="secondary" data-aso-id="${escapar(c.id)}" ${asoReady?'':'disabled'}>${end?'Editar / renovar':'Cadastrar vencimento'}</button>`:''}</td></tr>`).join('')||'<tr><td colspan="10">Nenhum colaborador ativo encontrado para os filtros atuais.</td></tr>';if(!asoReady)$('asoKpis').innerHTML=`<div><span>Efetivo ativo</span><strong>${all.length}</strong></div>`;if(asoReady){asoRenderedSnapshot=asoSnapshot;$('asoMsg').textContent='v6.12.66 — '+all.filter(r=>r.plan).length+'/'+all.length+' com previsão • cálculo '+new Date(asoSnapshot.at).toLocaleString('pt-BR');}}
function asoEdit(id){if(!exigirPermissao('aso_editar')||!asoReady)return;const r=(asoRenderedSnapshot?.rows||[]).find(x=>String(x.c.id)===id);if(!r)return;asoEditing=r;$('asoPerson').textContent=r.c.nome_completo||r.c.nome_exibicao;$('asoDate').value=r.a.data_exame||'';$('asoOverride').value=r.end||'';$('asoPlan').value=r.a.data_prevista||'';$('asoPlan').title=r.plan?'Sugestão: '+dataBR(r.plan):'Sem sugestão';$('asoStatus').value=asoStatusAtual(r.a,r.n);$('asoRealDate').value=r.plan||asoToday();$('asoRealDate').max=asoToday();$('asoRealOption').disabled=!r.a.data_exame;asoToggleReal();$('asoHistory').textContent='Histórico: '+(r.a.historico||[]).map((h,i,arr)=>{const next=arr[i+1]||r.a;const oldEnd=h.vencimento_excepcional||asoExpiry(h.data_exame);const actual=next.data_exame&&next.data_exame>h.data_exame?asoAntecedencia(oldEnd,next.data_exame):null;return dataBR(h.data_exame)+(actual===null?'':' → renovação '+dataBR(next.data_exame)+' ('+actual+' d de antecedência)')}).join(' • ');asoVacationInput();$('asoDialog').showModal()}
function asoToggleReal(){const real=$('asoStatus').value==='Realizado';$('asoRealFields').hidden=!real;for(const id of ['asoOverride','asoDate','asoPlan'])$(id).disabled=real;$('asoRealDate').required=real;$('asoRealDate').disabled=!real;$('asoRealEnd').textContent=$('asoRealDate').value?dataBR(asoExpiry($('asoRealDate').value)):'—';asoVacationInput()}
async function asoSave(e){e.preventDefault();if(!exigirPermissao('aso_editar')||!asoReady||!asoEditing)return;const r=asoEditing;let o=$('asoOverride').value,d=$('asoDate').value,p=$('asoPlan').value,status=$('asoStatus').value,plan=p||null;const real=status==='Realizado';if(!real){try{await asoFreshDependencies()}catch(err){return alert('Não foi possível verificar disponibilidade: '+err.message)}const f=asoVacation(r.c,p);if(f){asoVacationInput();return alert(asoVacationMessage(f))}}if(real){d=$('asoRealDate').value;if(!r.a.data_exame||!d||d>asoToday()||d<=r.a.data_exame)return alert('Informe a data efetiva do exame, posterior ao último exame e não futura.');o=asoExpiry(d);plan=null;status='Renovado';if(!confirm('Confirmar exame realizado em '+dataBR(d)+'? Novo vencimento: '+dataBR(o)+'.'))return;}else{if(!o||!d||d>asoToday()||o<d)return alert('Confira a data do exame e o vencimento.');const changed=d!==r.a.data_exame||o!==r.end;if(changed&&!confirm('Confirma as datas informadas?'))return;if(changed&&p===(r.a.data_prevista||''))plan=null;if(changed&&status==='Renovado')status='Não programado';if(plan&&(plan<asoToday()||plan>=o||asoBlocked(plan)||!escalaTurmaTrabalha(plan,String(r.c.turma||'').trim().toUpperCase().replace(/^TURMA\s+/,''))||!asoAvailability(r.c,plan)))return alert('Data prevista inválida: escolha dia de trabalho disponível, antes do vencimento, exceto domingos e feriados.');}if(!real&&status==='Programado'&&!plan){plan=r.plan;if(!plan)return alert('Informe uma data para confirmar o agendamento.');}if(!real&&plan){const f=asoVacation(r.c,plan);if(f)return alert(asoVacationMessage(f));if(plan<asoToday()||plan>=o||asoBlocked(plan)||!escalaTurmaTrabalha(plan,String(r.c.turma||'').trim().toUpperCase().replace(/^TURMA\s+/,''))||!asoAvailability(r.c,plan))return alert('Data fora da escala disponível, do prazo ou em domingo/feriado.');const avisos=asoManualWarnings(r.c,o,plan);const others=asoList(false).filter(x=>String(x.c.id)!==String(r.c.id)&&x.plan===plan&&x.a.data_prevista).map(x=>x.c);const func=asoFunction(r.c),same=others.filter(x=>asoFunction(x)===func).length, daily=others.length>=asoRules.limit, repeated=asoRules.different&&same>0;
if(others.length>=4||(asoRules.different&&others.length&&(!func||others.some(x=>!asoFunction(x))||same>=2)))return alert('Limite absoluto ou conflito de função atingido.');
if(daily||repeated){const suggested=plan===r.plan&&!r.conflict&&(!daily||r.dailyException)&&(!repeated||r.functionException);if(!suggested)return alert('Exceção permitida somente na data indicada pela programação automática.');if(!confirm('Confirmar '+[daily?'quarta vaga excepcional':'',repeated?'repetição excepcional de função':''].filter(Boolean).join(' e ')+'?'))return;}if(avisos.length&&!confirm('Atenção: '+dataBR(plan)+'\n\n'+avisos.join('\n')+'\n\nDeseja manter esta data mesmo assim?'))return;}const b=e.submitter||$('asoForm').querySelector('[type=submit]');b.disabled=true;try{const {error}=await db.rpc('xcmg_aso_salvar',{p_token:usuarioAtual.token,p_id:Number(r.c.id),p_exame:d,p_vencimento:o,p_prevista:plan,p_status:status,p_revisao:r.a.revisao||0});if(error)throw error;$('asoDialog').close();await asoLoad(true)}catch(err){alert('Não foi possível salvar: '+err.message)}finally{b.disabled=false}}
function asoExportRows(rows,month){return month?rows.filter(r=>r.plan&&r.plan.slice(0,7)===month&&!r.vacationConflict&&!r.invalidPlan&&!r.conflict&&!["Realizado","Aguardando emissão do ASO"].includes(r.a.status)).sort((a,b)=>a.plan.localeCompare(b.plan)||String(a.c.nome_completo||"").localeCompare(String(b.c.nome_completo||""),"pt-BR")):rows}
async function asoExport(month=""){if(!exigirPermissao('aso_exportar')||!temPermissao('aso_ver')||!asoReady)return;if(!window.ExcelJS)return alert('ExcelJS indisponível.');const snapshot=asoRenderedSnapshot;if(!snapshot||snapshot.token!==usuarioAtual.token)throw new Error('Atualize a programação antes de exportar.');const all=snapshot.rows,blocked=month?all.filter(r=>r.plan?.slice(0,7)===month&&(r.vacationConflict||r.invalidPlan||r.conflict)).length:0;const rows=asoExportRows(all,month);if(blocked) $('asoExportMsg').textContent=blocked+' exame(s) excluído(s) por conflito ou data inválida.';if(month&&!rows.length){$('asoExportMsg').textContent=blocked?'Nenhum exame elegível; '+blocked+' conflito(s) ou data inválida.':'Nenhum exame previsto para o mês selecionado.';return}const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet(month?'Solicitação mensal':'Controle geral',{views:[{state:'frozen',ySplit:1}],pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0}});wb.creator='XCMG CONNECT';wb.description='Programação exibida em '+snapshot.at;ws.columns=[14,40,34,19,18,20,16,18].map(width=>({width}));ws.addRow(['Matrícula','Nome completo','Função','CPF','Último exame','Vencimento','Dias a vencer','Data do exame']);rows.forEach(({c,a,end,n,plan,functionException,dailyExceptionLabel,reason})=>{const row=ws.addRow([String(c.matricula||''),c.nome_completo||c.nome_exibicao,c.funcao||'',String(c.cpf||''),a.data_exame?escalaDataUTC(a.data_exame):null,end?escalaDataUTC(end):null,null,plan&&!asoBlocked(plan)?escalaDataUTC(plan):null]);if(plan&&asoBlocked(plan))row.getCell(8).note="Reprogramar: "+(asoHoliday(plan)||"Domingo");else if(functionException||dailyExceptionLabel||asoManualWarnings(c,end,plan).length)row.getCell(8).note=[functionException?'Exceção de função':'',dailyExceptionLabel?'Exceção 4 por dia':'',...asoManualWarnings(c,end,plan)].filter(Boolean).join(' / ');else if(!plan&&reason)row.getCell(8).note=reason;row.getCell(5).numFmt=row.getCell(6).numFmt=row.getCell(8).numFmt='dd/mm/yyyy';row.getCell(7).value={formula:`IF(F${row.number}="","",F${row.number}-TODAY())`,result:n??''};});ws.eachRow((r,i)=>{r.height=i===1?30:24;r.eachCell({includeEmpty:true},c=>{c.font={name:'Aptos',size:10,bold:i===1,color:{argb:'FF172B40'}};c.alignment={vertical:'middle',wrapText:true};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:i===1?'FF28C65B':i%2===0?'FFEAF2F8':'FFFFFFFF'}}})});if(ws.rowCount>1){ws.autoFilter=`A1:H${ws.rowCount}`;ws.addConditionalFormatting({ref:`G2:G${ws.rowCount}`,rules:[['$F2=""','FFD1D5DB'],['AND(ISNUMBER(G2),G2<=0)','FFF87171'],['AND(ISNUMBER(G2),G2>0,G2<35)','FFFACC15'],['AND(ISNUMBER(G2),G2>=35)','FF86EFAC']].map(([formula,color])=>({type:'expression',formulae:[formula],style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:color},fgColor:{argb:color}}}}))})}ws.headerFooter.oddHeader=month?'&CSOLICITAÇÃO DE EXAMES PERIÓDICOS - '+month.slice(5)+'/'+month.slice(0,4):'&CCONTROLE GERAL DE EXAMES PERIÓDICOS';ws.headerFooter.oddFooter='&LXCMG CONNECT&CPágina &P de &N';const url=URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const link=document.createElement('a');link.href=url;link.download=month?`SOLICITACAO_EXAMES_${["JANEIRO","FEVEREIRO","MARCO","ABRIL","MAIO","JUNHO","JULHO","AGOSTO","SETEMBRO","OUTUBRO","NOVEMBRO","DEZEMBRO"][Number(month.slice(5))-1]}_${month.slice(0,4)}.xlsx`:`CONTROLE_GERAL_EXAMES_PERIODICOS.xlsx`;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}
$('asoConfig').onclick=()=>{if(!temPermissao('aso_ver')||!exigirPermissao('aso_configurar'))return;if(!asoReady)return alert('Aguarde a sincronização ou clique em Atualizar.');$('asoLimit').value=asoRules.limit;$('asoMinDays').value=asoRules.minDays;$('asoMaxDays').value=asoRules.maxDays;$('asoDifferent').checked=asoRules.different;$('asoFirst').checked=asoRules.first;for(const t of ['A','B','C','D'])$('asoStrict'+t).checked=asoRules.strictTeams.includes(t);$('asoConfigDialog').showModal()};
$('asoConfigClose').onclick=()=>$('asoConfigDialog').close();
$('asoConfigForm').onsubmit=async e=>{e.preventDefault();if(!temPermissao('aso_ver')||!exigirPermissao('aso_configurar')||!asoReady)return;const limit=Number($('asoLimit').value),minDays=Number($('asoMinDays').value),maxDays=Number($('asoMaxDays').value);if(limit!==3||minDays!==15||maxDays!==60||!$('asoDifferent').checked||!$('asoStrictD').checked)return alert('Regras obrigatórias: 15–60 dias, 3 por dia, funções diferentes e primeiro dia D.');if(!Number.isInteger(minDays)||!Number.isInteger(maxDays)||minDays<15||maxDays<minDays||maxDays>365)return alert('Informe uma janela válida: mínimo de 15 dias e máximo de 365 dias.');const b=e.submitter;b.disabled=true;try{const {error}=await db.rpc('xcmg_aso_regras_salvar',{p_token:usuarioAtual.token,p_limit:limit,p_different:$('asoDifferent').checked,p_first:$('asoFirst').checked,p_min_days:minDays,p_max_days:maxDays,p_strict_teams:['A','B','C','D'].filter(t=>$('asoStrict'+t).checked)});if(error)throw error;$('asoConfigDialog').close();await asoLoad(true)}catch(e){alert(e.message)}finally{b.disabled=false}};

$('asoBusca').addEventListener('input',asoRender);$('asoFiltro').addEventListener('change',asoRender);$('asoMonthFilter').addEventListener('change',()=>{if($('asoMonthFilter').value==='none')$('asoYearFilter').value='';asoRender()});$('asoYearFilter').addEventListener('change',asoRender);$('asoClearFilters').onclick=()=>{for(const id of ['asoBusca','asoFiltro','asoMonthFilter','asoYearFilter'])$(id).value='';asoRender()};$('asoRefresh').onclick=async()=>{await asoLoad()};$('asoExport').onclick=()=>{if(!exigirPermissao('aso_exportar')||!asoReady)return;$('asoExportMonth').value=asoToday().slice(0,7);$('asoExportMsg').textContent='';$('asoExportDialog').showModal()};$('asoExportClose').onclick=()=>$('asoExportDialog').close();async function asoRunExport(month){const buttons=[$('asoExportAll'),$('asoExportMonthly')];buttons.forEach(b=>b.disabled=true);$('asoExportMsg').textContent='';try{await asoExport(month)}catch(e){$('asoExportMsg').textContent=e.message}finally{buttons.forEach(b=>b.disabled=false)}}$('asoExportAll').onclick=()=>asoRunExport('');$('asoExportMonthly').onclick=()=>{const m=$('asoExportMonth').value;if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)){$('asoExportMsg').textContent='Selecione mês e ano.';return}asoRunExport(m)};$('asoRows').onclick=e=>{const b=e.target.closest('[data-aso-id]');if(b)asoEdit(b.dataset.asoId)};$('asoOverride').addEventListener('input',()=>{$('asoDate').value=asoExpiry($('asoOverride').value,-1)});$('asoPlan').addEventListener('input',asoVacationInput);$('asoStatus').onchange=asoToggleReal;$('asoRealDate').oninput=asoToggleReal;$('asoForm').onsubmit=asoSave;$('asoClose').onclick=()=>$('asoDialog').close();setInterval(()=>{if($('aso').classList.contains('active'))asoRender()},60000);
$('listaProximosExames').addEventListener('click',e=>{
  const b=e.target.closest('[data-dashboard-exames-mes]');if(!b||!podeVerDashboardItem('dashboard_proximos_exames'))return;
  const mes=b.dataset.dashboardExamesMes;if(!asoDashboardMeses().includes(mes))return;
  if(asoDashboardExpanded.has(mes))asoDashboardExpanded.delete(mes);else asoDashboardExpanded.add(mes);
  renderizarExamesDashboard();
  $('listaProximosExames').querySelector('[data-dashboard-exames-mes="'+mes+'"]')?.focus({preventScroll:true});
});
function atualizarExamesDashboardVisivel(){
  if(!document.hidden&&$('dashboard')?.classList.contains('active')&&podeVerDashboardItem('dashboard_proximos_exames')){renderizarExamesDashboard();asoLoad();}
}
setInterval(atualizarExamesDashboardVisivel,60000);
document.addEventListener('visibilitychange',atualizarExamesDashboardVisivel);
window.addEventListener('online',atualizarExamesDashboardVisivel);
window.addEventListener('offline',renderizarExamesDashboard);


$('btnGerenciarMotivos')?.addEventListener('click',()=>{if(!exigirAdministrador())return;abrirPagina('configuracoes');const painel=$('gestaoCategoriasRH');painel?.classList.remove('hidden');renderizarGestaoCategorias();setTimeout(()=>painel?.scrollIntoView({behavior:'smooth',block:'start'}),80)});$('btnAdicionarCategoria')?.addEventListener('click',adicionarCategoria);$('listaCategoriasAdmin')?.addEventListener('click',acaoCategoriaAdmin);$('btnEntrar').addEventListener('click',entrar);$('btnVerSenhaLogin').addEventListener('click',alternarVisibilidadeSenha);['loginUsuario','loginSenha'].forEach(id=>$(id).addEventListener('keydown',e=>{if(e.key==='Enter')entrar()}));$('loginUsuario').value=localStorage.getItem(LAST_LOGIN_KEY)||'';if($('loginUsuario').value)$('loginSenha').focus();else $('loginUsuario').focus();$('btnSair').addEventListener('click',sair);$('btnCriarUsuario').addEventListener('click',salvarUsuario);$('btnNovoUsuario')?.addEventListener('click',()=>{limparFormularioUsuario(false);abrirEditorUsuario('novo')});$('btnFecharUsuarioEditor')?.addEventListener('click',()=>{limparFormularioUsuario(false);fecharEditorUsuario()});$('btnCancelarUsuario')?.addEventListener('click',()=>{limparFormularioUsuario(false);fecharEditorUsuario()});$('usuarioEditorBackdrop')?.addEventListener('click',()=>{limparFormularioUsuario(false);fecharEditorUsuario()});$('perfilAcessoUsuario')?.addEventListener('change',e=>aplicarPerfilUsuario(e.target.value));$('permDashboardMaster')?.addEventListener('change',sincronizarEditorDashboard);$('permDashboardTodos')?.addEventListener('click',()=>marcarItensDashboard(true));$('permDashboardNenhum')?.addEventListener('click',()=>marcarItensDashboard(false));$('novoUsuarioAdmin').addEventListener('change',()=>{const admin=$('novoUsuarioAdmin').checked;document.querySelectorAll('#permissoesUsuario input').forEach(x=>x.disabled=admin&&x.value!=='epi_receber');if(admin)$('perfilAcessoUsuario').value='administrador';else if($('perfilAcessoUsuario').value==='administrador')$('perfilAcessoUsuario').value='personalizado';sincronizarEditorDashboard()});$('listaUsuarios').addEventListener('click',e=>{const ed=e.target.dataset.editUser,rs=e.target.dataset.resetUser,tg=e.target.dataset.toggleUser;const role=e.target.dataset.roleUser;if(role&&usuarioAtual?.administrador)window.XCMGPerfil?.open(role,e.target.dataset.roleDest);if(ed)editarUsuario(ed);if(rs)redefinirSenhaUsuario(rs);if(tg)alternarUsuario(tg,e.target.dataset.active==='true');if(ed||rs||tg||role)e.target.closest('details')?.removeAttribute('open')});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('usuarioEditor')?.classList.contains('open')){limparFormularioUsuario(false);fecharEditorUsuario()}});$('dataPainel').value=asoToday();sincronizarDataPainel();setInterval(atualizarDataPainelBloqueada,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)atualizarDataPainelBloqueada()});window.addEventListener('focus',atualizarDataPainelBloqueada);window.addEventListener('offline',()=>{conexaoReal=false;statusNuvem(`Offline • ${filaOffline().length} alteração(ões) pendente(s)`,true)});window.addEventListener('online',async()=>{statusNuvem('Verificando conexão...');if(await verificarConexaoReal()){statusNuvem('Internet restabelecida. Sincronizando...');sincronizarFilaOffline().catch(console.error)}});setInterval(()=>verificarConexaoReal().catch(()=>{}),4000);verificarConexaoReal().catch(()=>{});restaurarSessao();atualizarStickyMobileDashboard();atualizarMobileDashboardSummary();
(()=>{'use strict';const el=id=>document.getElementById(id);let rows=[],sent=false,reply=null,token=null,busy=false;
const setText=(id,s)=>{const n=el(id);if(n.textContent!==s)n.textContent=s};const status=s=>setText('recStatus',s);const rpc=async(name,args={})=>{if(!podeAcessarRecados())throw Error('Sem permissão para acessar Recados.');const t=usuarioAtual?.token;if(!t||!db)throw Error('Conexão necessária');const {data,error}=await db.rpc('xcmg_recados_'+name,{p_token:t,...args});if(t!==usuarioAtual?.token)throw Error('Sessão alterada');if(error){if(error.code==='42501'&&/Sem permissão para acessar Recados/i.test(error.message||'')){recadosBloqueadoToken=t;aplicarAcessoRecados();}throw error}if(!podeAcessarRecados())throw Error('Sem permissão para acessar Recados.');return data};
function updateUnread(){
 const permitido=podeAcessarRecados(),sameSession=token===usuarioAtual?.token;
 const n=permitido&&sameSession?rows.filter(r=>!r.epi_id&&!r.enviado&&!r.lido).length:0;
 for(const id of ['recBadge','recBadgeMobile'])setText(id,n?`(${n})`:'');
 const header=el('recHeader'),badge=el('recHeaderCount'),alert=el('recDashboardAlert');
 header.classList.toggle('hidden',!permitido);header.classList.toggle('has-unread',n>0);badge.hidden=!n;
 setText('recHeaderCount',n>99?'99+':n?String(n):'');
 const label=n?`Abrir recados recebidos: ${n} não lido(s)`:'Abrir recados recebidos';
 header.setAttribute('aria-label',label);header.title=label;
 alert.hidden=!n;setText('recDashboardText',n===1?'Você tem 1 recado não lido':n?`Você tem ${n} recados não lidos`:'');
}
function openInbox(){if(!podeAcessarRecados())return;sent=false;abrirPagina('recados');}
el('recHeader').onclick=openInbox;el('recDashboardAlert').onclick=openInbox;
function reset(){rows=[];reply=null;el('recForm').reset();el('recForm').hidden=true;el('recLista').replaceChildren();el('recDest').replaceChildren();syncDest();status('');updateUnread();}
function node(tag,txt){const n=document.createElement(tag);n.textContent=txt;return n}function btn(txt,fn){const b=node('button',txt);b.type='button';b.className='secondary';b.onclick=async()=>{try{await fn()}catch(e){status(e.message)}};return b}
function render(){if(!podeAcessarRecados()){reset();return}updateUnread();el('recRecebidos').setAttribute('aria-pressed',String(!sent));el('recEnviados').setAttribute('aria-pressed',String(sent));const list=el('recLista');list.replaceChildren();for(const r of rows.filter(r=>!r.epi_id&&r.enviado===sent)){const card=node('article','');card.className='rec-card';card.append(node('strong',r.assunto),node('small',(r.enviado?'Para: '+r.destinatarios:'De: '+r.autor)+' · '+fmtDate(r.criado)+(!r.enviado&&!r.lido?' · Não lido':'')));const details=node('details','');details.append(node('summary','Visualizar recado'),node('p',r.mensagem));details.ontoggle=async()=>{if(details.open&&!r.enviado&&!r.lido){try{await rpc('ler',{p_id:r.id});r.lido=new Date().toISOString();card.querySelector('small').textContent=card.querySelector('small').textContent.replace(' · Não lido','');updateUnread();}catch(e){status(e.message)}}};if(!r.enviado)details.append(btn('Responder',()=>compose(r)));if(r.anexo_nome)details.append(btn('Baixar '+r.anexo_nome,async()=>{const data=await rpc('anexo',{p_id:r.id});if(!data)throw Error('Anexo indisponível');const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'application/octet-stream'}));const a=document.createElement('a');a.href=url;a.download=r.anexo_nome;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}));card.append(details);list.append(card)}if(!list.children.length)list.append(node('p','Nenhum recado.'))}
async function refresh(){const t=usuarioAtual?.token||null;if(t!==token){reset();token=t}if(!t||busy||!podeAcessarRecados())return;busy=true;try{const raw=await rpc('listar'),data=Array.isArray(raw)?raw.filter(r=>!r.epi_id):[];if(JSON.stringify(data)!==JSON.stringify(rows)||!el('recLista').children.length){rows=data;if(el('recados').classList.contains('active')&&el('recForm').hidden&&!el('recLista').querySelector('details[open]'))render();else{updateUnread();}}status('')}catch(e){if(t===usuarioAtual?.token&&podeAcessarRecados())status('Recados indisponíveis: '+e.message)}finally{busy=false}}
function destChecks(){return Array.from(el('recDest').querySelectorAll('input[type=checkbox]'))}
function syncDest(){const checks=destChecks(),n=checks.filter(c=>c.checked).length,all=el('recTodos');all.checked=checks.length>0&&n===checks.length&&!reply;all.indeterminate=!reply&&n>0&&n<checks.length;all.disabled=!!reply||!checks.length;setText('recDestCount',`${n} de ${checks.length} selecionado(s)`);el('recEnviar').disabled=!n;}
async function compose(r=null){const users=await rpc('usuarios');if(r&&!users.some(u=>String(u.id)===String(r.remetente)))throw Error('O remetente não possui mais acesso a Recados.');el('recForm').reset();reply=r?.id||null;el('recDest').replaceChildren();for(const u of users){const label=node('label','');label.className='rec-choice';const c=node('input','');c.type='checkbox';c.value=String(u.id);c.checked=!!r&&String(u.id)===String(r.remetente);c.disabled=!!r;c.onchange=syncDest;label.append(c,node('span',u.nome));el('recDest').append(label)}syncDest();el('recAssunto').value=r?('Re: '+r.assunto).slice(0,150):'';el('recForm').hidden=false;el('recMensagem').focus()}
el('recNovo').onclick=()=>compose().catch(e=>status(e.message));el('recCancelar').onclick=()=>{el('recForm').hidden=true;reply=null};el('recRecebidos').onclick=()=>{sent=false;render()};el('recEnviados').onclick=()=>{sent=true;render()};el('recAtualizar').onclick=refresh;el('recTodos').onchange=()=>{for(const c of destChecks())if(!c.disabled)c.checked=el('recTodos').checked;syncDest()};el('recForm').onsubmit=async e=>{e.preventDefault();const b=el('recEnviar');if(b.disabled||!podeAcessarRecados())return;b.disabled=true;try{const dest=destChecks().filter(c=>c.checked).map(c=>Number(c.value)),todos=el('recTodos').checked&&!reply,f=el('recArquivo').files[0];if(!todos&&!dest.length)throw Error('Selecione destinatário');if(todos&&!confirm('Enviar para todos os usuários autorizados?'))return;if(f&&f.size>2097152)throw Error('Anexo excede 2 MB');const t=usuarioAtual?.token;const data=f?await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(f)}):null;if(t!==usuarioAtual?.token)throw Error('Sessão alterada');await rpc('enviar',{p_dest:dest,p_todos:false,p_assunto:el('recAssunto').value,p_mensagem:el('recMensagem').value,p_resposta:reply,p_nome:f?.name||null,p_anexo:data});el('recForm').hidden=true;sent=true;await refresh();render();status('Recado enviado.')}catch(e){status(e.message||'Falha ao enviar')}finally{syncDest()}};window.recadosAplicarPermissao=()=>{if(!podeAcessarRecados()){if(rows.length||reply||!el('recForm').hidden||el('recLista').children.length||el('recDest').children.length)reset();else updateUnread()}else updateUnread()};window.recadosAtualizar=()=>{if(!podeAcessarRecados()){reset();token=null;return}if(token!==usuarioAtual.token){reset();token=usuarioAtual.token}if(el('recados').classList.contains('active')&&el('recForm').hidden)render();else updateUnread();return refresh()};setInterval(()=>{if(!document.hidden&&podeAcessarRecados()&&usuarioAtual?.token&&el('recForm').hidden)refresh()},30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&podeAcessarRecados()&&usuarioAtual?.token)refresh()});window.addEventListener('online',()=>{if(podeAcessarRecados()&&usuarioAtual?.token)refresh()});})();

// Solicitações de EPI — atendimento geral autorizado e histórico individual por sessão.
(function(){
const perms={Solicitar:'epi_solicitar',Minhas:'epi_solicitar',Receber:'epi_receber',Config:'epi_configurar'};
const statuses=['Pendente','Recebido','Solicitado','Parcial','Historico'];
const groupNames={Pendente:'Pendentes',Recebido:'Recebidos',Solicitado:'Solicitados',Parcial:'Entregas parciais',Historico:'Histórico'};
const statusGroup=s=>s==='Em atendimento'?'Pendente':['Pendente','Recebido','Solicitado','Parcial'].includes(s)?s:'Historico';
const pendingStatus=s=>statusGroup(s)!=='Historico';
const statusLabel=s=>({Pendente:'Pendente','Em atendimento':'Pendente (anterior)',Recebido:'Recebido pelo TST',Solicitado:'Solicitado ao almoxarifado',Parcial:'Entrega parcial',Entregue:'Entregue ao colaborador'})[s]||s;
const statusColor=s=>({Pendente:'epi-status-0',Recebido:'epi-status-1',Solicitado:'epi-status-almox',Parcial:'epi-status-parcial',Historico:s==='Cancelada'?'epi-status-3':'epi-status-2'})[statusGroup(s)];
const nextStep={Pendente:{status:'Recebido',label:'Confirmar recebimento pelo TST'},Recebido:{status:'Solicitado',label:'Confirmar solicitação ao almoxarifado'}};
const auditSteps=[['recebido','Recebido pelo TST'],['solicitado','Solicitado ao almoxarifado'],['entregue','Entregue ao colaborador']];
const dateFmt=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Belem'});
const fmtDate=v=>v&&Number.isFinite(Date.parse(v))?dateFmt.format(new Date(v)):'';
const localDay=v=>{
  if(!v||!Number.isFinite(Date.parse(v)))return '';
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(v)).map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day;
};
const auditValue=(r,key)=>r.etapas?.[key]||null;
const deliveryEvents=r=>Array.isArray(r.entregas)?r.entregas:[];
const posEvents=(r,index)=>deliveryEvents(r).filter(e=>Number(e.posicao)===index+1);
const legacyDelivered=r=>r.status==='Entregue'&&deliveryEvents(r).length===0;
function itemDelivery(r,i,index){
  const events=posEvents(r,index),total=Number(i.quantidade)||0;
  const delivered=legacyDelivered(r)?total:events.reduce((n,e)=>n+Math.max(0,Number(e.quantidade)||0),0);
  return {total,delivered,remaining:Math.max(0,total-delivered),reason:events.at(-1)?.motivo||'',events};
}
function totalsDelivery(r){
  return (r.itens||[]).reduce((acc,i,index)=>{const d=itemDelivery(r,i,index);return {total:acc.total+d.total,delivered:acc.delivered+d.delivered}}, {total:0,delivered:0});
}
function progressDelivery(r){
  const d=totalsDelivery(r);
  if(!d.total)return null;
  const box=node('div','','epi-delivery-progress');
  box.append(node('strong',d.delivered+' de '+d.total+' unidade(s) entregue(s)'));
  const bar=node('progress');bar.max=d.total;bar.value=d.delivered;bar.setAttribute('aria-label','Progresso da entrega');box.append(bar);
  return box;
}
function itemDeliverySummary(r,i,index){
  const d=itemDelivery(r,i,index),box=node('div','','epi-item-delivery-info');
  const label=d.remaining===0&&d.total>0?'Entregue':d.delivered>0?'Entrega parcial':r.status==='Cancelada'?'Cancelado':r.status==='Atendida'?'Atendimento anterior':'Pendente';
  box.append(node('span',label,'epi-pill '+(d.remaining===0&&d.total>0?'epi-status-2':d.delivered>0?'epi-status-parcial':'epi-status-0')));
  box.append(node('small',d.delivered+' entregue(s) · '+d.remaining+' pendente(s)'));
  if(d.remaining>0&&d.reason){const last=d.events.at(-1);box.append(node('small','Motivo: '+d.reason,'epi-pending-reason'));if(last?.em)box.append(node('small','Pendência registrada: '+[fmtDate(last.em),last.nome].filter(Boolean).join(' · ')))}
  for(const e of d.events)if(Number(e.quantidade)>0)box.append(node('small',e.quantidade+' entregue(s) · '+[fmtDate(e.em),e.nome].filter(Boolean).join(' · ')));
  return box;
}

let minhasRows=[],minhasSeq=0,minhasCount=0,minhasCountSeq=0,minhasAllowed=false;
let pendingCount=null,counterSeq=0,counterFlight=null,counterAllowed=false;
const confirmingDelivery=new Set();
const deletingHistory=new Set();
const historyStatus=s=>['Entregue','Atendida','Cancelada'].includes(s);
const photoStates=new WeakMap(),MAX_PHOTO_BYTES=250000,MAX_TOTAL_PHOTO_BYTES=4000000;
const requiresPhoto=c=>/(^|[^a-z0-9])(calcas?|camisas?|camisetas?|botas?|botinas?)([^a-z0-9]|$)/.test(String(c?.nome||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase());
const photoBytes=data=>Math.floor(data.length*3/4)-(data.endsWith('==')?2:data.endsWith('=')?1:0);
async function preparePhoto(file){
  if(!file||file.size>25*1024*1024)throw Error('Selecione uma foto de até 25 MB.');
  if(file.type&&!file.type.startsWith('image/'))throw Error('Selecione um arquivo de imagem.');
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Não foi possível abrir a foto. Use JPEG, PNG ou WebP.'));img.src=url});
    if(!img.naturalWidth||!img.naturalHeight)throw Error('Foto inválida.');
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Não foi possível preparar a foto.');
    let scale=Math.min(1,1280/Math.max(img.naturalWidth,img.naturalHeight));
    for(let attempt=0;attempt<5;attempt++){
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for(const quality of [.86,.72,.58,.44]){
        const uri=canvas.toDataURL('image/jpeg',quality);
        if(!uri.startsWith('data:image/jpeg;base64,'))throw Error('Não foi possível converter a foto.');
        const data=uri.split(',')[1];if(photoBytes(data)<=MAX_PHOTO_BYTES)return data;
      }
      scale*=.75;
    }
    throw Error('Foto muito grande. Escolha uma imagem menor.');
  }finally{URL.revokeObjectURL(url)}
}

let token=null, tab='', catalog=[], queue=[], person=null, catId=null, focusId=null, lookupSeq=0, lookupTimer=null, listSeq=0, catSeq=0, sendKey=null, sending=false, destSeq=0, destNames=null, respSeq=0, respBusy=false, respSelected=new Set();
const node=(tag,txt='',cls='')=>{const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;return e};
const button=(txt,fn,cls='secondary')=>{const b=node('button',txt,cls);b.type='button';b.onclick=fn;return b};
const opt=(v,t)=>{const e=node('option',t);e.value=v;return e};
const protocol=id=>'EPI-'+String(id).padStart(6,'0');
const isIndividual=()=>!!usuarioAtual&&!usuarioAtual.administrador&&acessoColaboradorIndividual(usuarioAtual);
const allowed=t=>!!perms[t]&&temPermissao(perms[t])&&(t!=='Minhas'||isIndividual());
const adminEpi=()=>usuarioAtual?.administrador===true;
const manage=()=>allowed('Receber')&&temPermissao('epi_gerenciar');
const exportAllowed=()=>allowed('Receber')&&temPermissao('epi_exportar');
const msg=(id,text)=>{$(id).textContent=text||''};
const err=e=>e?.message||'Não foi possível concluir a operação.';
async function rpc(name,args={}){
  const t=usuarioAtual?.token;if(!t||!db||!estaOnline())throw Error('Conecte-se à internet e entre novamente, se necessário.');
  const {data,error}=await db.rpc('xcmg_epi_'+name,{p_token:t,...args});
  if(t!==usuarioAtual?.token)throw Error('Sessão alterada.');
  if(error)throw Error(error.code==='PGRST202'||error.code==='42883'?'Atualização do EPI pendente no Supabase. Avise o administrador.':error.message);
  return data;
}
function canOpenEpi(){return !!token&&token===usuarioAtual?.token&&Object.keys(perms).some(allowed)}
function canCount(){return canOpenEpi()&&allowed('Receber')}
function renderCounter(){
  const visible=canOpenEpi(),countVisible=canCount(),n=countVisible?(pendingCount||0):allowed('Minhas')?minhasCount:0,txt=n>99?'99+':n?String(n):'';
  const mine=$('epiMinhasBadge');mine.hidden=!allowed('Minhas')||!minhasCount;mine.textContent=minhasCount>99?'99+':String(minhasCount||'');
  const header=$('epiHeader');header.classList.toggle('hidden',!visible);header.classList.toggle('has-unread',n>0);
  for(const id of ['epiHeaderCount','epiBadge','epiBadgeMobile']){const b=$(id);b.hidden=!n;if(b.textContent!==txt)b.textContent=txt}
  const label=countVisible&&pendingCount!==null?`Abrir atendimento de EPI: ${n} solicitação(ões) em aberto`:countVisible?'Abrir atendimento de EPI':allowed('Minhas')?'Minhas solicitações de EPI'+(n?': '+n+' atualizada(s)':''):'Abrir módulo de EPI';
  header.setAttribute('aria-label',label);header.title=label;
}
function setCounterFromRows(rows,t){
  if(!canCount()||t!==token||!Array.isArray(rows))return;
  counterSeq++;pendingCount=rows.filter(r=>pendingStatus(r.status)).length;renderCounter();
}
async function refreshCounter(){
  if(!canCount()||!estaOnline()||counterFlight?.token===token)return;
  const t=token,seq=++counterSeq,flight={token:t,seq};counterFlight=flight;
  try{
    const data=await rpc('contar_pendentes');
    if(!canCount()||t!==token||seq!==counterSeq)return;
    const n=Number(data);if(data===null||data===undefined||!Number.isSafeInteger(n)||n<0)throw Error('Contagem inválida.');
    pendingCount=n;renderCounter();
  }catch(e){
    // Uma instalação anterior pode ainda não ter a RPC de contagem.
    if(!canCount()||t!==token||seq!==counterSeq)return;
    try{const data=await rpc('listar');if(canCount()&&t===token&&seq===counterSeq)setCounterFromRows(data,t)}catch(_){}
  }finally{if(counterFlight===flight)counterFlight=null}
}
function openPending(){
  if(!canOpenEpi())return;
  tab=allowed('Receber')?'Receber':allowed('Minhas')?'Minhas':allowed('Solicitar')?'Solicitar':'Config';
  focusId=null;if(tab==='Receber'){$('epiFiltro').value='Aberto';$('epiPesquisa').value='';$('epiDataInicio').value='';$('epiDataFim').value=''}
  abrirPagina('epi');
}
function showMineProfile(c){
  const valid=!!c&&allowed('Minhas');
  $('epiMinhasIdentidade').hidden=!valid;
  msg('epiMinhasNome',valid?String(c.nome||''):'');
  msg('epiMinhasDados',valid?['Matrícula: '+String(c.matricula||''),c.funcao].filter(Boolean).join(' · '):'');
}
function setCadastroStatus(text,retry=false){
  const visible=allowed('Minhas')&&!!text;
  $('epiCadastroEstado').hidden=!visible;
  $('epiCadastroRetry').hidden=!visible||!retry;
  msg('epiCadastroMsg',visible?text:'');
  $('epiMinhasCadastroMsg').hidden=!visible;
  msg('epiMinhasCadastroMsg',visible?text:'');
}
function clearPerson(){
  person=null;lookupSeq++;showMineProfile(null);setCadastroStatus('');
  if(lookupTimer!==null){clearTimeout(lookupTimer);lookupTimer=null}
  $('epiMatricula').value='';$('epiFuncao').value='';$('epiBuscar').disabled=false;
  $('epiBuscaResultados').replaceChildren();$('epiBuscaResultados').hidden=true;msg('epiBuscaMsg','');
}
function syncIdentity(){
  const individual=isIndividual();
  $('epiDestinoBox').hidden=individual||!allowed('Solicitar');
  $('epiDadosPessoais').hidden=individual;
  $('epiInstrucoes').hidden=individual;
  $('epiNome').readOnly=individual;$('epiNome').required=!individual;
  for(const id of ['epiNome','epiMatricula','epiFuncao'])$(id).disabled=individual;
  $('epiBuscar').hidden=individual;
  if(!allowed('Minhas')){showMineProfile(null);setCadastroStatus('')}
  $('epiInstrucoes').textContent='Busque o colaborador e escolha os itens necessários.';
}
function syncSend(){ $('epiEnviar').disabled=sending||(isIndividual()?!person:!recipientsText(destNames)) }
function resetRequest(){clearPerson();$('epiForm').reset();$('epiItens').replaceChildren();addItem();sendKey=null;syncIdentity();syncSend()}
async function loadMe(){
  if(!isIndividual()||!allowed('Solicitar'))return;
  clearPerson();$('epiNome').value='';syncIdentity();syncSend();
  const t=token,seq=lookupSeq;setCadastroStatus('Carregando seu cadastro...');
  try{
    const c=await rpc('meu_cadastro');
    if(t!==token||seq!==lookupSeq||!isIndividual()||!allowed('Solicitar'))return;
    if(!c?.id||!c?.matricula)throw Error('Cadastro individual indisponível. Avise a programação.');
    choosePerson(c,seq,t);showMineProfile(c);setCadastroStatus('');syncSend();
  }catch(e){if(t===token&&seq===lookupSeq&&allowed('Minhas')){setCadastroStatus(err(e),true);syncSend()}}
}
function resetCat(){catId=null;$('epiCatForm').reset();$('epiCatSalvar').textContent='Salvar item'}
function reset(){
  minhasSeq++;minhasCountSeq++;minhasRows=[];minhasCount=0;minhasAllowed=false;$('epiMinhasLista').replaceChildren();$('epiMinhasFiltro').value='todos';msg('epiMinhasMsg','');
  lookupSeq++;listSeq++;catSeq++;destSeq++;counterSeq++;counterFlight=null;pendingCount=null;counterAllowed=false;destNames=null;catalog=[];queue=[];focusId=null;tab='';sending=false;closeResponsible();
  closePhotoViewer();confirmingDelivery.clear();deletingHistory.clear();resetRequest();resetCat();$('epiPesquisa').value='';$('epiFiltro').value='Aberto';$('epiDataInicio').value='';$('epiDataFim').value='';$('epiFila').replaceChildren();$('epiResumo').replaceChildren();$('epiCatalogo').replaceChildren();
  ['epiMsg','epiFilaMsg','epiCatMsg'].forEach(id=>msg(id,''));$('epiEnviar').disabled=true;$('epiBuscar').disabled=false;msg('epiDestinoNomes','Consultando responsáveis...');$('epiDestinoAtualizar').disabled=false;
}
// A navegação de EPI só é necessária quando existem duas ou mais seções autorizadas.
function syncEpiTabs(){
  const keys=Object.keys(perms),visible=keys.filter(allowed);
  $('epiTabs').hidden=visible.length<2;
  for(const k of keys){$('epiTab'+k).hidden=!visible.includes(k);$('epi'+k).hidden=!visible.includes(k)||tab!==k}
}
function reconcile(){
  const t=usuarioAtual?.token||null;if(t!==token){token=t;reset()}
  const mine=allowed('Minhas');if(mine!==minhasAllowed){minhasAllowed=mine;minhasSeq++;minhasCountSeq++;minhasCount=0;minhasRows=[];$('epiMinhasLista').replaceChildren();msg('epiMinhasMsg','');if(mine)refreshMineCount()}
  syncIdentity();
  const receive=canCount();if(receive!==counterAllowed){counterAllowed=receive;counterSeq++;counterFlight=null;pendingCount=null;if(receive)refreshCounter()}renderCounter();
  const label=allowed('Minhas')?'EPIs':allowed('Solicitar')?'Solicitar EPI':'Solicitações de EPI';const nav=document.querySelector('[data-page=epi] span:last-child');if(nav&&nav.textContent!==label)nav.textContent=label;const mobile=document.querySelector('[data-mobile-go=epi] strong');if(mobile&&mobile.textContent!==label)mobile.textContent=label;
  syncEpiTabs();
  $('epiExportar').hidden=!exportAllowed();$('epiExportarExcel').hidden=!exportAllowed()||$('epiFiltro').value!=='Historico';
  $('epiRespEditar').hidden=!adminEpi();if(!adminEpi()&&!$('epiRespBox').hidden)closeResponsible();
  if(!allowed('Receber')){if(photoViewerAuthorized)closePhotoViewer();queue=[];focusId=null;$('epiFila').replaceChildren();$('epiResumo').replaceChildren()}
  if(!allowed('Solicitar')){if(person||$('epiNome').value||lookupTimer!==null||!$('epiBuscaResultados').hidden)resetRequest();if(destNames!==null){destSeq++;destNames=null;msg('epiDestinoNomes','Consultando responsáveis...');$('epiEnviar').disabled=true}}
  if(!allowed('Config')){$('epiCatalogo').replaceChildren();if(catId!==null)resetCat()}
  if(!podeAcessarEpi()&&$('epi').classList.contains('active')){
    const first=document.querySelector('.nav-item:not(.hidden)');if(first)abrirPagina(first.dataset.page);else $('epi').classList.remove('active');
  }
}
function selectTab(k){
  if(!allowed(k))return;if(k!=='Solicitar')closeResponsible();tab=k;reconcile();
  for(const x of Object.keys(perms)){$('epiTab'+x).classList.toggle('primary',x===k);$('epiTab'+x).classList.toggle('secondary',x!==k);$('epiTab'+x).setAttribute('aria-pressed',String(x===k))}
  if(k==='Receber')loadQueue();else if(k==='Minhas'){loadMe();loadMine()}else {loadCatalog();if(k==='Solicitar'){if(isIndividual())loadMe();else loadRecipients()}}
}
function fillSelect(s){
  const current=s.value;s.replaceChildren(opt('','Selecione o EPI'));
  for(const c of catalog.filter(x=>x.ativo))s.append(opt(String(c.id),c.nome));
  if([...s.options].some(o=>o.value===current))s.value=current;
}
function syncItemRemoveButtons(){
  const rows=$('epiItens').children,multiple=rows.length>1;
  for(const row of rows){
    row.classList.toggle('epi-item-multiple',multiple);
    const remove=row.querySelector('.epi-remove');
    if(remove)remove.hidden=!multiple;
  }
}
function addItem(){
  if($('epiItens').children.length>=20)return;
  const row=node('div','','epi-item'),select=node('select'),qty=node('input'),size=node('input'),photo=node('input');
  select.required=true;select.className='epi-item-id';fillSelect(select);qty.type='number';qty.min='1';qty.max='100';qty.step='1';qty.required=true;qty.value='1';qty.className='epi-item-qty';size.maxLength=80;size.placeholder='Ex.: 42, M, G';size.className='epi-item-size';
  photo.type='file';photo.accept='image/*';photo.className='epi-item-photo';
  const label=(t,el)=>{const l=node('label');l.append(node('span',t),el);return l};
  const sizeLabel=label('Tamanho (se aplicável)',size),photoLabel=label('Foto do EPI (opcional)',photo);
  const box=node('div','','epi-photo-box'),state={id:select.value,seq:0,data:null,busy:false};photoStates.set(row,state);
  const preview=node('img','','epi-photo-preview');preview.alt='Prévia da foto anexada';preview.hidden=true;
  const feedback=node('small','','epi-photo-status');feedback.setAttribute('role','status');
  const clear=button('Remover foto',()=>clearPhoto(),'secondary epi-photo-clear');clear.hidden=true;
  function clearPhoto(){
    state.seq++;state.data=null;state.busy=false;photo.value='';preview.removeAttribute('src');preview.hidden=true;clear.hidden=true;feedback.textContent='';
  }
  select.onchange=()=>{
    const c=catalog.find(x=>String(x.id)===select.value);
    if(state.id!==select.value){clearPhoto();state.id=select.value}
    size.required=!!c?.tamanho_obrigatorio;sizeLabel.firstChild.textContent=size.required?'Tamanho (obrigatório)':'Tamanho (se aplicável)';
    box.hidden=!c;photo.disabled=!c;photo.required=requiresPhoto(c);photoLabel.firstChild.textContent=photo.required?'Foto do EPI (obrigatória)':'Foto do EPI (opcional)';
  };
  photo.onchange=async()=>{
    const file=photo.files?.[0],seq=++state.seq,t=token;state.data=null;state.busy=!!file;preview.removeAttribute('src');preview.hidden=true;clear.hidden=!file;feedback.textContent=file?'Preparando foto...':'';
    if(!file)return;
    try{
      const data=await preparePhoto(file);
      if(seq!==state.seq||t!==token||!row.isConnected||!allowed('Solicitar'))return;
      state.data=data;preview.src='data:image/jpeg;base64,'+data;preview.hidden=false;feedback.textContent='Foto anexada.';
    }catch(e){if(seq===state.seq&&t===token&&row.isConnected){photo.value='';clear.hidden=true;feedback.textContent=err(e)}}
    finally{if(seq===state.seq)state.busy=false}
  };
  const remove=button('',()=>{
    if(!row.isConnected||$('epiItens').children.length<=1)return;
    clearPhoto();row.remove();syncItemRemoveButtons();
  },'secondary epi-remove');
  remove.setAttribute('aria-label','Remover este item');remove.title='Remover este item';
  remove.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 10v6m4-6v6"/></svg>';
  sizeLabel.className='epi-item-size-label';
  box.append(photoLabel,feedback,preview,clear);
  row.append(label('EPI',select),label('Qtd.',qty),sizeLabel,remove,box);$('epiItens').append(row);select.onchange();syncItemRemoveButtons();
}
function closeResponsible(){
  respSeq++;respBusy=false;respSelected=new Set();$('epiRespBox').hidden=true;$('epiRespLista').replaceChildren();msg('epiRespMsg','');$('epiRespSalvar').disabled=true;$('epiRespCancelar').disabled=false;$('epiRespEditar').disabled=false;
}
function syncResponsible(){ $('epiRespSalvar').disabled=respBusy||!adminEpi()||respSelected.size===0 }
async function openResponsible(){
  if(!adminEpi())return;
  closeResponsible();const t=token,seq=++respSeq;$('epiRespBox').hidden=false;respBusy=true;syncResponsible();msg('epiRespMsg','Carregando usuários...');
  try{
    const data=await rpc('responsaveis_ler');
    if(t!==token||seq!==respSeq||!adminEpi())return;
    const list=Array.isArray(data)?data:[];respSelected=new Set(list.filter(u=>u.selecionado).map(u=>String(u.id)));
    for(const u of list){
      const l=node('label','','epi-resp-opcao'),c=node('input'),name=node('span',u.nome+(u.login?' ('+u.login+')':''));
      c.type='checkbox';c.checked=respSelected.has(String(u.id));c.onchange=()=>{if(c.checked)respSelected.add(String(u.id));else respSelected.delete(String(u.id));syncResponsible()};
      l.append(c,name);$('epiRespLista').append(l);
    }
    msg('epiRespMsg',list.length?'':'Nenhum usuário ativo encontrado.');
  }catch(e){if(t===token&&seq===respSeq)msg('epiRespMsg',err(e))}
  finally{if(t===token&&seq===respSeq){respBusy=false;syncResponsible()}}
}
async function saveResponsible(){
  if(!adminEpi()||respBusy||!respSelected.size)return;
  const t=token,seq=respSeq;respBusy=true;syncResponsible();$('epiRespCancelar').disabled=true;$('epiRespEditar').disabled=true;
  for(const l of $('epiRespLista').children)if(l.firstChild)l.firstChild.disabled=true;
  msg('epiRespMsg','Salvando responsáveis...');
  try{
    await rpc('responsaveis_salvar',{p_ids:[...respSelected].map(Number)});
    if(t!==token||seq!==respSeq||!adminEpi())return;
    closeResponsible();await loadRecipients();if(t===token&&adminEpi())msg('epiMsg','Responsáveis atualizados. Os próximos pedidos serão enviados à nova seleção.');
  }catch(e){if(t===token&&seq===respSeq)msg('epiRespMsg',err(e))}
  finally{if(t===token&&seq===respSeq){respBusy=false;$('epiRespCancelar').disabled=false;$('epiRespEditar').disabled=false;for(const l of $('epiRespLista').children)if(l.firstChild)l.firstChild.disabled=false;syncResponsible()}}
}
function recipientsText(data){return Array.isArray(data)?data.filter(x=>typeof x==='string'&&x.trim()).join(' • '):''}
async function loadRecipients(){
  if(!allowed('Solicitar')||isIndividual())return;
  const t=token,seq=++destSeq;destNames=null;$('epiEnviar').disabled=true;$('epiDestinoAtualizar').disabled=true;msg('epiDestinoNomes','Consultando responsáveis...');
  try{
    const data=await rpc('destinatarios');
    if(t!==token||seq!==destSeq||!allowed('Solicitar'))return;
    destNames=Array.isArray(data)?data:[];
    msg('epiDestinoNomes',recipientsText(destNames)||'Nenhum responsável configurado. Avise o administrador.');
  }catch(e){if(t===token&&seq===destSeq&&allowed('Solicitar'))msg('epiDestinoNomes',err(e))}
  finally{if(t===token&&seq===destSeq){$('epiDestinoAtualizar').disabled=false;syncSend()}}
}
async function loadCatalog(){
  if(!allowed('Solicitar')&&!allowed('Config'))return;
  const t=token,seq=++catSeq,id=tab==='Config'?'epiCatMsg':'epiMsg';
  try{const data=await rpc('catalogo_ler');if(t!==token||seq!==catSeq)return;catalog=Array.isArray(data)?data:[];document.querySelectorAll('#epiItens .epi-item-id').forEach(s=>{fillSelect(s);s.onchange()});if(allowed('Config'))renderCatalog();if(!catalog.some(c=>c.ativo)&&tab==='Solicitar')msg(id,'Nenhum EPI ativo no catálogo. Avise o responsável.')}
  catch(e){if(t===token&&seq===catSeq)msg(id,err(e))}
}
function choosePerson(c,seq,t){
  if(t!==token||seq!==lookupSeq||!allowed('Solicitar'))return;
  clearPerson();person=c;$('epiNome').value=c.nome||'';$('epiMatricula').value=c.matricula||'';$('epiFuncao').value=c.funcao||'';
  msg('epiBuscaMsg','Colaborador selecionado.');msg('epiMsg','');
}
async function lookup(){
  if(!allowed('Solicitar')||isIndividual())return false;
  const q=$('epiNome').value.trim();clearPerson();const seq=lookupSeq,t=token;
  if(q.replace(/\s/g,'').length<3){msg('epiBuscaMsg','Digite pelo menos 3 letras do nome.');return false}
  $('epiBuscar').disabled=true;msg('epiBuscaMsg','Buscando colaboradores...');
  try{
    const data=await rpc('buscar_nome',{p_nome:q});
    if(t!==token||seq!==lookupSeq||q!==$('epiNome').value.trim()||!allowed('Solicitar'))return false;
    const rows=Array.isArray(data)?data:[];
    if(!rows.length){msg('epiBuscaMsg','Nenhum colaborador ativo encontrado.');return false}
    const results=$('epiBuscaResultados');
    for(const c of rows){
      const b=button('',()=>choosePerson(c,seq,t),'secondary epi-busca-opcao');
      b.append(node('strong',c.nome||''),node('small',[String(c.matricula||''),c.funcao||''].filter(Boolean).join(' · ')));
      results.append(b);
    }
    results.hidden=false;msg('epiBuscaMsg',rows.length===30?'Mostrando até 30 resultados. Refine o nome se necessário.':'Selecione o colaborador.');return true;
  }catch(e){if(t===token&&seq===lookupSeq&&allowed('Solicitar'))msg('epiBuscaMsg',err(e));return false}
  finally{if(t===token&&seq===lookupSeq)$('epiBuscar').disabled=false}
}
function onNameInput(){
  if(isIndividual())return;
  clearPerson();msg('epiMsg','');
  if(!allowed('Solicitar'))return;
  const q=$('epiNome').value.trim();
  if(q.replace(/\s/g,'').length<3){if(q)msg('epiBuscaMsg','Digite pelo menos 3 letras do nome.');return}
  lookupTimer=setTimeout(()=>{lookupTimer=null;lookup()},450);
}
async function submit(e){
  e.preventDefault();if(sending||!allowed('Solicitar'))return;
  if(!isIndividual()&&!recipientsText(destNames)){msg('epiMsg','Consulte os responsáveis antes de enviar.');return}
  if(!person||(!isIndividual()&&($('epiNome').value.trim()!==String(person.nome).trim()||$('epiMatricula').value.trim()!==String(person.matricula).trim()))){msg('epiMsg',isIndividual()?'Seu cadastro ainda não foi carregado. Atualize a página.':'Busque o nome e selecione o colaborador antes de enviar.');return}
  const rows=[...$('epiItens').children];
  if(rows.some(r=>photoStates.get(r)?.busy)){msg('epiMsg','Aguarde o processamento das fotos.');return}
  const items=rows.map(r=>({id:r.querySelector('.epi-item-id').value,quantidade:Number(r.querySelector('.epi-item-qty').value),tamanho:r.querySelector('.epi-item-size').value.trim(),foto_base64:photoStates.get(r)?.data||null}));
  if(!items.length||items.some(i=>!i.id||!Number.isInteger(i.quantidade)||i.quantidade<1||i.quantidade>100||(catalog.find(c=>String(c.id)===i.id)?.tamanho_obrigatorio&&!i.tamanho))){msg('epiMsg','Confira os itens, quantidades e tamanhos.');return}
  const missing=items.find(i=>requiresPhoto(catalog.find(c=>String(c.id)===i.id))&&!i.foto_base64);
  if(missing){msg('epiMsg','Anexe a foto obrigatória de '+catalog.find(c=>String(c.id)===missing.id).nome+'.');return}
  if(items.reduce((n,i)=>n+(i.foto_base64?photoBytes(i.foto_base64):0),0)>MAX_TOTAL_PHOTO_BYTES){msg('epiMsg','As fotos excedem o limite total de 4 MB. Divida a solicitação.');return}
  const payload={p_matricula:String(person.matricula),p_itens:items,p_observacao:$('epiObs').value.trim()};
  const signature=JSON.stringify(payload);
  if(!sendKey||sendKey.signature!==signature)sendKey={signature,key:crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')};
  const t=token;sending=true;$('epiEnviar').disabled=true;msg('epiMsg','Enviando solicitação...');
  try{const data=await rpc('enviar',{...payload,p_chave:sendKey.key});if(t!==token)return;resetRequest();if(isIndividual()){$('epiMinhasFiltro').value='todos';selectTab('Minhas');msg('epiMinhasMsg','Solicitação enviada! Protocolo: '+data.protocolo+'.')}else msg('epiMsg','Solicitação enviada! Protocolo: '+data.protocolo+'. Guarde este número.');refreshCounter()}
  catch(e){if(t===token)msg('epiMsg',err(e)+' Você pode tentar novamente.')}
  finally{if(t===token){sending=false;syncSend()}}
}
function renderMine(){
  const list=$('epiMinhasLista');list.replaceChildren();if(!allowed('Minhas'))return;
  const filter=$('epiMinhasFiltro').value;
  const records=minhasRows.filter(r=>filter==='todos'||(filter==='aberto'?pendingStatus(r.status):!pendingStatus(r.status)));
  for(const r of records){
    const card=node('article','','rec-card epi-card epi-mine-card'),head=node('div','','epi-card-head');
    head.append(node('strong',protocol(r.id)),node('span',statusLabel(r.status),'epi-pill '+statusColor(r.status)));
    card.append(head,node('small','Solicitado em '+fmtDate(r.criado)));const progress=progressDelivery(r);if(progress)card.append(progress);
    const items=node('ul','','epi-mine-items');
    for(const [index,i] of (r.itens||[]).entries()){const li=node('li',String(i.quantidade)+' × '+String(i.nome)+(i.tamanho?' · Tamanho '+i.tamanho:''));li.append(itemDeliverySummary(r,i,index));items.append(li)}
    card.append(items);if(r.observacao)card.append(node('p','Observação: '+r.observacao));
    const steps=node('ol','','epi-mine-steps'),all=[['criado','Solicitação enviada'],...auditSteps];
    const done=r.status==='Entregue'?3:['Solicitado','Parcial'].includes(r.status)?2:r.status==='Recebido'?1:0;
    for(const [index,[key,label]] of all.entries()){
      const audit=key==='criado'?{em:r.criado}:auditValue(r,key);
      const completed=!!audit||index===0||index===done&&done>0;
      const li=node('li','',(completed?'epi-mine-done':index===done+1&&!historyStatus(r.status)?'epi-mine-current':''));
      li.append(node('strong',label));
      if(audit?.em)li.append(node('small',[fmtDate(audit.em),audit.nome].filter(Boolean).join(' · ')));
      else if(completed||index<done)li.append(node('small','Registro anterior sem detalhes da etapa'));
      else if(index===done+1&&!historyStatus(r.status))li.append(node('small',r.status==='Parcial'?'Aguardando itens restantes':'Aguardando'));
      steps.append(li);
    }
    card.append(steps);
    if(r.status==='Cancelada')card.append(node('p','Solicitação cancelada.'));
    if(r.status==='Atendida')card.append(node('p','Atendimento finalizado no sistema anterior.'));
    list.append(card);
  }
  if(!records.length)list.append(node('p','Nenhuma solicitação neste filtro.'));
}
const mineVisible=()=>allowed('Minhas')&&tab==='Minhas'&&$('epi').classList.contains('active')&&!document.hidden;
async function loadMine(quiet=false){
  if(!mineVisible())return;
  const t=token,seq=++minhasSeq;
  if(!quiet)msg('epiMinhasMsg','Carregando suas solicitações...');
  try{
    const data=await rpc('minhas');
    if(t!==token||seq!==minhasSeq||!mineVisible())return;
    const rows=Array.isArray(data)?data:[];
    if(!quiet||JSON.stringify(rows)!==JSON.stringify(minhasRows)){minhasRows=rows;renderMine()}
    if(!quiet&&!$('epiMinhasMsg').textContent.startsWith('Solicitação enviada!'))msg('epiMinhasMsg','');
    // Marca apenas o horário máximo efetivamente recebido (não o horário do cliente).
    const dates=rows.map(r=>r.atualizado).filter(x=>x&&Number.isFinite(Date.parse(x)));
    const latest=dates.sort((a,b)=>Date.parse(b)-Date.parse(a))[0];
    if(latest&&mineVisible())await rpc('minhas_vistas',{p_ate:latest});
    if(t===token&&seq===minhasSeq)refreshMineCount();
  }catch(e){if(t===token&&seq===minhasSeq&&mineVisible())msg('epiMinhasMsg',err(e))}
}
async function refreshMineCount(){
  if(!allowed('Minhas')||!token||token!==usuarioAtual?.token||!estaOnline())return;
  const t=token,seq=++minhasCountSeq;
  try{
    const n=Number(await rpc('minhas_novidades'));
    if(t!==token||seq!==minhasCountSeq||!allowed('Minhas'))return;
    if(Number.isSafeInteger(n)&&n>=0){minhasCount=n;renderCounter()}
  }catch(e){/* A seção individual exibe a falha ao abrir. */}
}
function refreshMine(){
  if(!allowed('Minhas')||!token||document.hidden)return;
  if(mineVisible())loadMine(true);else refreshMineCount();
}
function filtered(){
  const q=$('epiPesquisa').value.trim().toLocaleLowerCase('pt-BR'),s=$('epiFiltro').value;
  const start=$('epiDataInicio').value,end=$('epiDataFim').value;
  return queue.filter(r=>{
    const inGroup=s==='Aberto'?pendingStatus(r.status):s==='Historico'?hasHistory(r):statusGroup(r.status)===s;
    return inGroup&&(s!=='Historico'||historyRowsFor(r).some(x=>historyDateMatch(x,start,end)))&&(!q||[r.nome,r.matricula,r.funcao,protocol(r.id),...(r.itens||[]).map(i=>i.nome)].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(q)));
  });
}
function renderQueue(){
  if(!allowed('Receber'))return;
  const isHistory=$('epiFiltro').value==='Historico';
  $('epi').classList.toggle('epi-history-mode',isHistory);
  $('epiHistoricoFiltros').hidden=!isHistory;
  $('epiExportarExcel').hidden=!isHistory||!exportAllowed();
  $('epiExportar').textContent='Exportar CSV';
  $('epiResumo').replaceChildren();for(const s of statuses){
    const b=button('',()=>{$('epiFiltro').value=s;renderQueue()},'secondary epi-resumo-'+s);
    b.append(node('span',groupNames[s]),node('strong',String(queue.filter(r=>s==='Historico'?hasHistory(r):statusGroup(r.status)===s).length)));
    b.setAttribute('aria-pressed',String($('epiFiltro').value===s));$('epiResumo').append(b)
  }
  $('epiFila').replaceChildren();
  const records=filtered();
  if(isHistory){renderHistory(records);return;}
  for(const r of records)$('epiFila').append(requestCard(r));
  if(!records.length)$('epiFila').append(node('p','Nenhuma solicitação encontrada.'));
}
function requestCard(r){
    const card=node('article','','rec-card epi-card');card.dataset.epiId=r.id;
    const head=node('div','','epi-card-head');head.append(node('strong',protocol(r.id)+' · '+r.nome),node('span',statusLabel(r.status),'epi-pill '+statusColor(r.status)));card.append(head,node('small',r.matricula+' · '+r.funcao+' · '+fmtDate(r.criado)));
    const progress=progressDelivery(r);if(progress)card.append(progress);
    const ul=node('ul');for(const [index,i] of (r.itens||[]).entries()){
      const li=node('li',i.quantidade+' × '+i.nome+(i.tamanho?' — '+i.tamanho:''));
      li.append(itemDeliverySummary(r,i,index));
      if(i.tem_foto&&i.foto_posicao){
        const area=node('div','','epi-foto-atendimento'),img=node('img','','epi-foto-recebida'),info=node('small');
        img.alt='Foto do EPI: '+i.nome;img.hidden=true;info.setAttribute('role','status');
        const b=button('Ver foto',async()=>{
          if(!allowed('Receber')||b.disabled)return;
          if(!img.hidden){img.hidden=true;img.removeAttribute('src');b.textContent='Ver foto';return}
          const t=token;b.disabled=true;info.textContent='Carregando foto...';
          try{
            const data=await rpc('foto_ler',{p_id:r.id,p_posicao:i.foto_posicao});
            if(t!==token||!allowed('Receber')||!area.isConnected)return;
            const encoded=String(data||'').replace(/\s/g,'');
            if(!encoded||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)||photoBytes(encoded)>MAX_PHOTO_BYTES)throw Error('Foto indisponível.');
            img.src='data:image/jpeg;base64,'+encoded;img.hidden=false;b.textContent='Ocultar foto';info.textContent='';
          }catch(e){if(t===token&&allowed('Receber')&&area.isConnected)info.textContent=err(e)}
          finally{b.disabled=false}
        },'secondary epi-foto-ver');
        area.append(b,info,img);li.append(area);
      }
      ul.append(li);
    }card.append(ul);
    const dest=node('div','','epi-dest-historico');dest.append(node('strong','Enviado para: '),node('span',recipientsText(r.destinatarios)||'Destinatário não disponível'));card.append(dest);
    if(r.observacao)card.append(node('p','Observação: '+r.observacao));
    const timeline=node('ol','','epi-etapas');
    for(const [key,label] of auditSteps){
      const info=auditValue(r,key);
      const legacy=key==='entregue'&&r.status==='Entregue'&&!info&&r.atendente_nome;
      const done=!!info||!!legacy;
      const li=node('li','',done?'epi-etapa-ok':'');
      li.append(node('span',(done?'✓ ':'○ ')+label));
      if(info)li.append(node('small',info.nome+' · '+fmtDate(info.em)));
      else if(legacy)li.append(node('small',r.atendente_nome+' · '+fmtDate(r.atualizado)+' (registro anterior)'));
      else if(historyStatus(r.status))li.append(node('small','Sem registro desta etapa'));
      timeline.append(li);
    }
    card.append(timeline);
    if(r.status==='Em atendimento')card.append(node('small','Pedido anterior: confirme o recebimento para iniciar o novo fluxo.'));
    const anterior=auditValue(r,'anterior');
    if(anterior?.nome&&r.status!=='Entregue')card.append(node('small','Registro anterior: '+anterior.nome+' · '+fmtDate(anterior.em)+' · '+anterior.status));
    else if(r.atendente_nome&&!auditSteps.some(([key])=>auditValue(r,key))&&r.status!=='Entregue')card.append(node('small','Registro anterior: '+r.atendente_nome+' · '+fmtDate(r.atualizado)));
    if(r.nota)card.append(node('p','Atendimento: '+r.nota));
    const step=nextStep[statusGroup(r.status)];
    if(manage()&&step){
      const b=button(step.label,()=>confirmStep(r,b),'primary epi-confirmar-entrega epi-acao-'+step.status);
      b.disabled=confirmingDelivery.has(String(r.id));if(b.disabled)b.textContent='Confirmando...';
      card.append(b);
    }
    if(manage()&&['Solicitado','Parcial'].includes(r.status))card.append(deliveryEditor(r));
    if(adminEpi()&&historyStatus(r.status)){
      const b=button('Excluir histórico',()=>deleteHistory(r,b),'danger epi-excluir-historico');
      b.disabled=deletingHistory.has(String(r.id));
      if(b.disabled)b.textContent='Excluindo...';
      card.append(b);
    }
    return card;
}
// Uma linha por entrega efetiva (posição e quantidade), inclusive de um protocolo aberto.
function legacyDeliveryInfo(r){
  return auditValue(r,'entregue')||(r.status==='Entregue'&&r.atendente_nome?{nome:r.atendente_nome,em:r.atualizado}:null);
}
const hasHistory=r=>historyStatus(r.status)||deliveryEvents(r).some(e=>Number(e.quantidade)>0);
function historyRowsFor(r){
  const events=deliveryEvents(r);
  if(events.length){
    return events.filter(e=>Number(e.quantidade)>0).flatMap(e=>{
      const index=Number(e.posicao)-1,i=r.itens?.[index];
      return i?[{r,i:{...i,quantidade:Number(e.quantidade)},index,delivery:e,rowStatus:'Entregue'}]:[];
    });
  }
  if(!historyStatus(r.status))return [];
  return (r.itens?.length?r.itens:[{}]).map((i,index)=>({r,i,index,delivery:r.status==='Entregue'?legacyDeliveryInfo(r):null,rowStatus:r.status}));
}
function historyDateMatch(x,start,end){
  const day=localDay(x.delivery?.em||x.r.atualizado||x.r.criado);
  return (!start||day>=start)&&(!end||day<=end);
}
function historyItems(records){
  const query=$('epiPesquisa').value.trim().toLocaleLowerCase('pt-BR');
  const matches=v=>String(v??'').toLocaleLowerCase('pt-BR').includes(query);
  const start=$('epiDataInicio').value,end=$('epiDataFim').value;
  return records.flatMap(r=>{
    const all=!query||[r.nome,r.matricula,r.funcao,protocol(r.id)].some(matches);
    return historyRowsFor(r).filter(x=>historyDateMatch(x,start,end)&&(all||matches(x.i.nome)));
  }).sort((a,b)=>String(b.delivery?.em||b.r.atualizado||'').localeCompare(String(a.delivery?.em||a.r.atualizado||'')));
}
function renderHistory(records){
  const list=$('epiFila'),items=historyItems(records);
  if(!items.length){list.append(node('p','Nenhum registro encontrado no histórico.'));return}
  list.append(node('p',new Set(items.map(x=>String(x.r.id))).size+' solicitação(ões) · '+items.length+' linha(s) de item (inclui entregas parciais)','epi-history-count'));
  const wrap=node('div','','epi-history-wrap'),table=node('table','','epi-history-table'),thead=node('thead'),header=node('tr'),tbody=node('tbody');
  const labels=['Matrícula','Nome','Função','Item','Qtd.','Tamanho','Protocolo','Status','Entrega','Detalhes'];
  for(const label of labels){const th=node('th',label);th.scope='col';header.append(th)}
  thead.append(header);table.append(thead,tbody);wrap.append(table);list.append(wrap);
  let opened=null;
  function closeDetails(){
    if(!opened)return;
    opened.row.remove();opened.button.textContent='Detalhes';opened.button.setAttribute('aria-expanded','false');opened=null;
  }
  for(const {r,i,delivery,rowStatus} of items){
    const tr=node('tr','','epi-history-row');tr.dataset.epiId=r.id;
    const vals=[r.matricula,r.nome,r.funcao,i.nome,i.quantidade,i.tamanho,protocol(r.id),statusLabel(rowStatus),fmtDate(delivery?.em)];
    vals.forEach((val,j)=>{
      const td=node('td',String(val??'')||'—');td.dataset.label=labels[j];
      if(j===7){td.replaceChildren(node('span',String(val||'—'),'epi-pill '+statusColor(rowStatus)))}
      tr.append(td);
    });
    const actions=node('td','','epi-history-action');actions.dataset.label='Detalhes';
    const b=button('Detalhes',()=>{
      const same=opened?.button===b;closeDetails();if(same)return;
      if(!allowed('Receber'))return;
      const detail=node('tr','','epi-history-detail'),cell=node('td');cell.colSpan=10;cell.append(requestCard(r));detail.append(cell);
      tr.after(detail);opened={row:detail,button:b};b.textContent='Fechar';b.setAttribute('aria-expanded','true');
      if(window.matchMedia?.('(max-width:720px)').matches)detail.scrollIntoView({behavior:'smooth',block:'nearest'});
    });
    b.setAttribute('aria-expanded','false');b.setAttribute('aria-label','Detalhes de '+protocol(r.id)+' – '+String(i.nome||r.nome));
    actions.append(b);tr.append(actions);tbody.append(tr);
  }
}
async function deleteHistory(r,b){
  const id=String(r.id);
  if(!adminEpi()||!allowed('Receber')||!historyStatus(r.status)||b.disabled||deletingHistory.has(id))return;
  if(!confirm('Excluir '+protocol(r.id)+' do histórico de EPI? O registro ficará fora do atendimento e dos relatórios, preservado para auditoria.'))return;
  const t=token;deletingHistory.add(id);b.disabled=true;b.textContent='Excluindo...';msg('epiFilaMsg','');
  try{
    await rpc('historico_excluir',{p_id:r.id});
    if(t!==token||!adminEpi()||!allowed('Receber'))return;
    listSeq++;queue=queue.filter(x=>String(x.id)!==id);setCounterFromRows(queue,t);
    deletingHistory.delete(id);renderQueue();msg('epiFilaMsg','Histórico excluído: '+protocol(r.id)+'.');
  }catch(e){if(t===token&&adminEpi()&&allowed('Receber'))msg('epiFilaMsg',err(e))}
  finally{if(t===token){deletingHistory.delete(id);b.disabled=false;b.textContent='Excluir histórico';if(b.isConnected)renderQueue()}}
}
function deliveryEditor(r){
  const details=node('details','','epi-delivery-editor'),summary=node('summary','Registrar entrega / pendência');
  details.append(summary);
  const controls=[],box=node('div','','epi-delivery-fields');
  box.append(node('p','Informe a quantidade entregue agora. Para saldo pendente, registre o motivo.'));
  for(const [index,i] of (r.itens||[]).entries()){
    const d=itemDelivery(r,i,index);if(d.remaining<=0)continue;
    const line=node('div','','epi-delivery-line'),title=node('strong',i.nome+(i.tamanho?' · '+i.tamanho:'')+' — saldo: '+d.remaining);
    const qty=node('input'),reason=node('input'),qtyLabel=node('label'),reasonLabel=node('label');
    qty.type='number';qty.min='0';qty.max=String(d.remaining);qty.step='1';qty.value='0';qty.inputMode='numeric';
    reason.type='text';reason.maxLength=300;reason.placeholder='Ex.: sem estoque no almoxarifado';reason.value=d.reason;
    qtyLabel.append(node('span','Quantidade entregue agora'),qty);reasonLabel.append(node('span','Motivo do saldo pendente'),reason);
    const sync=()=>{reasonLabel.hidden=qty.value!==''&&Number(qty.value)===d.remaining};qty.oninput=sync;sync();
    line.append(title,qtyLabel,reasonLabel);box.append(line);controls.push({index,d,qty,reason,sync});
  }
  const all=button('Selecionar todo saldo',()=>{for(const c of controls){c.qty.value=String(c.d.remaining);c.sync()}});
  const b=button('Registrar entrega / pendência',async()=>{
    if(!manage()||b.disabled||confirmingDelivery.has(String(r.id)))return;
    const items=[];
    for(const c of controls){
      const qty=Number(c.qty.value),motivo=c.reason.value.trim();
      if(c.qty.value===''||!Number.isInteger(qty)||qty<0||qty>c.d.remaining){c.qty.focus();feedback.textContent='Confira a quantidade: de 0 até '+c.d.remaining+'.';return}
      if(qty<c.d.remaining&&!motivo){c.reason.focus();feedback.textContent='Informe o motivo de cada saldo pendente.';return}
      items.push({posicao:c.index+1,quantidade:qty,motivo:qty===c.d.remaining?'':motivo});
    }
    const n=items.reduce((sum,x)=>sum+x.quantidade,0);
    if(!confirm(n?'Confirma a entrega de '+n+' unidade(s) de '+protocol(r.id)+' para '+r.nome+'?':'Confirma registrar as pendências sem entregar itens?'))return;
    const id=String(r.id),t=token;confirmingDelivery.add(id);b.disabled=true;all.disabled=true;feedback.textContent='Registrando...';
    for(const c of controls){c.qty.disabled=true;c.reason.disabled=true}
    try{
      const data=await rpc('registrar_entrega',{p_id:r.id,p_revisao:Number(r.revisao_entrega||0),p_itens:items});
      if(t!==token||!allowed('Receber'))return;
      if(!data||!['Solicitado','Parcial','Entregue'].includes(data.status))throw Error('Resposta de entrega inválida.');
      listSeq++;queue=queue.map(x=>String(x.id)===id?{...x,...data}:x);setCounterFromRows(queue,t);
      confirmingDelivery.delete(id);renderQueue();
      msg('epiFilaMsg',protocol(r.id)+' — '+statusLabel(data.status)+(data.status==='Entregue'?'. Pedido concluído.':'. Saldo mantido em aberto.'));
    }catch(e){if(t===token&&allowed('Receber')){const message=err(e);await loadQueue();if(t===token&&allowed('Receber'))msg('epiFilaMsg',message+' Confira o saldo atual antes de tentar novamente.')}}
    finally{if(t===token){confirmingDelivery.delete(id);if(allowed('Receber'))renderQueue()}}
  },'primary');
  const feedback=node('div','','status');feedback.setAttribute('role','status');
  const toolbar=node('div','','epi-toolbar');toolbar.append(all,b);
  b.disabled=confirmingDelivery.has(String(r.id))||!controls.length;all.disabled=b.disabled;
  box.append(toolbar,feedback);details.append(box);return details;
}
async function confirmStep(r,b){
  const id=String(r.id),step=nextStep[statusGroup(r.status)];
  if(!manage()||!step||confirmingDelivery.has(id)||b.disabled)return;
  const t=token;confirmingDelivery.add(id);b.disabled=true;b.textContent='Confirmando...';msg('epiFilaMsg','');
  try{
    const data=await rpc('avancar_etapa',{p_id:r.id,p_status_esperado:r.status,p_proximo:step.status});
    if(t!==token||!allowed('Receber'))return;
    if(!data||data.status!==step.status)throw Error('Não foi possível confirmar a etapa. Atualize e tente novamente.');
    listSeq++;
    queue=queue.map(x=>String(x.id)===id?{...x,...data}:x);setCounterFromRows(queue,t);
    confirmingDelivery.delete(id);renderQueue();
    msg('epiFilaMsg',protocol(r.id)+' — '+statusLabel(data.status)+(data.status==='Entregue'?'. Arquivado no histórico.':'.'));
  }catch(e){
    if(t===token&&allowed('Receber')){
      const message=err(e);await loadQueue();
      if(t===token&&allowed('Receber'))msg('epiFilaMsg',message+' Confira a situação atual antes de tentar novamente.');
    }
  }finally{
    if(t===token){confirmingDelivery.delete(id);if(allowed('Receber'))renderQueue()}
  }
}
async function loadQueue(){
  if(!allowed('Receber'))return;const t=token,seq=++listSeq;msg('epiFilaMsg','Carregando solicitações...');
  try{const data=await rpc('listar');if(t!==token||seq!==listSeq||!allowed('Receber'))return;queue=Array.isArray(data)?data:[];setCounterFromRows(queue,t);if(focusId!==null){const r=queue.find(x=>String(x.id)===String(focusId));$('epiFiltro').value=r?statusGroup(r.status):'Aberto';$('epiDataInicio').value='';$('epiDataFim').value='';$('epiPesquisa').value=protocol(focusId)}renderQueue();msg('epiFilaMsg','');if(focusId!==null){const card=[...$('epiFila').querySelectorAll('[data-epi-id]')].find(c=>String(c.dataset.epiId)===String(focusId));if(card)card.scrollIntoView({behavior:'smooth',block:'center'});else msg('epiFilaMsg','Solicitação não encontrada.');focusId=null}}
  catch(e){if(t===token&&seq===listSeq){queue=[];renderQueue();msg('epiFilaMsg',err(e))}}
}
function csvCell(v){let s=String(v??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
// Documento de entrega: somente EPIs efetivamente entregues, sem as etapas de auditoria.
const deliveryDocumentItems=()=>historyItems(filtered()).filter(x=>x.rowStatus==='Entregue'&&Number(x.i.quantidade)>0);
function documentItemDescription(i){
  const nome=String(i.nome??'').trim();
  const quantidade=String(i.quantidade??'').trim();
  const tamanho=String(i.tamanho??'').trim();
  const infos=[];
  if(quantidade)infos.push('Quantidade: '+quantidade.padStart(2,'0'));
  if(tamanho)infos.push((/^\d+(?:[.,]\d+)?(?:\s*[/–-]\s*\d+)?$/.test(tamanho)?'Numeração: ':'Tamanho: ')+tamanho);
  return [nome,infos.join(' - ')].filter(Boolean).join('\n');
}
const historyColumns=[
  ['Data da entrega',17,(r,i,item)=>item.delivery?.em,'date'],
  ['Protocolo',16,r=>protocol(r.id)],
  ['Matrícula',14,r=>String(r.matricula??'')],
  ['Nome',34,r=>r.nome],
  ['Função',29,r=>r.funcao],
  ['Item entregue',39,(r,i)=>documentItemDescription(i)],
  ['Foto',49,()=> '']
];
const dateOnly=iso=>iso&&Number.isFinite(Date.parse(iso))?new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'America/Belem'}).format(new Date(iso)):'';
const historyValues=(item,dateConvert=dateOnly)=>historyColumns.map(([, ,get,type])=>{
  const val=get(item.r,item.i,item);
  if(type==='date')return val?dateConvert(val):'';
  return String(val??'');
});
function excelLocalDate(iso){
  if(!Number.isFinite(Date.parse(iso)))return '';
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(iso)).map(x=>[x.type,x.value]));
  return new Date(Date.UTC(+parts.year,+parts.month-1,+parts.day));
}
// Em instalação local, usa um link interno no XLSX; no endereço publicado, link protegido do app.
function epiCanUseWebPhotoLinks(){
  const url=new URL(window.location.href);
  if(!['http:','https:'].includes(url.protocol))return false;
  const h=url.hostname.toLowerCase().replace(/^\[|\]$/g,'');
  if(h==='localhost'||h.endsWith('.localhost')||h.endsWith('.local')||h.endsWith('.lan')||!/[.:]/.test(h)||h==='0.0.0.0'||h==='::1'||/^127\.|^10\.|^192\.168\.|^172\.(1[6-9]|2[0-9]|3[01])\.|^169\.254\.|^(fc|fd|fe[89ab])[0-9a-f]*:/i.test(h))return false;
  return true;
}
// Link permanente para o aplicativo, nunca para uma imagem pública ou para um token.
function epiPhotoRef(id,pos){
  const sid=String(id??''),position=String(pos??'');
  if(!/^[1-9]\d{0,18}$/.test(sid)||!/^([1-9]|1[0-9]|20)$/.test(position))return null;
  return {id:sid,pos:Number(position)};
}
function epiPhotoUrl(id,pos){
  const ref=epiPhotoRef(id,pos);
  if(!ref)throw Error('Foto sem referência válida em '+protocol(id)+'.');
  const url=new URL(window.location.href);
  if(!epiCanUseWebPhotoLinks())throw Error('Endereço local: use o link interno da planilha Excel.');
  url.search='';url.hash='';url.username='';url.password='';
  url.searchParams.set('epi_foto',ref.id);url.searchParams.set('pos',String(ref.pos));
  return url.href;
}
let photoViewerSeq=0,photoViewerAuthorized=false;
function closePhotoViewer(){
  photoViewerSeq++;photoViewerAuthorized=false;
  const dlg=$('epiFotoDialog'),img=$('epiFotoImagem');
  img.hidden=true;img.removeAttribute('src');img.alt='Foto do EPI';
  msg('epiFotoStatus','');msg('epiFotoTitulo','Foto do EPI');
  if(dlg.open)dlg.close();
}
function clearPhotoLink(){
  const url=new URL(window.location.href);
  if(!url.searchParams.has('epi_foto'))return;
  url.searchParams.delete('epi_foto');url.searchParams.delete('pos');
  try{window.history.replaceState(null,'',url.href)}catch(_){}
}
async function openPhotoLink(){
  const url=new URL(window.location.href);
  if(!url.searchParams.has('epi_foto')||!usuarioAtual?.token)return;
  const dlg=$('epiFotoDialog'),img=$('epiFotoImagem');
  if(dlg.open)return;
  const ref=epiPhotoRef(url.searchParams.get('epi_foto'),url.searchParams.get('pos'));
  const t=usuarioAtual.token,seq=++photoViewerSeq;
  const valid=()=>seq===photoViewerSeq&&t===usuarioAtual?.token&&allowed('Receber')&&dlg.open;
  img.hidden=true;img.removeAttribute('src');img.alt='Foto do EPI';
  msg('epiFotoTitulo','Foto do EPI');msg('epiFotoStatus','Carregando foto...');
  photoViewerAuthorized=allowed('Receber');dlg.showModal();
  if(!photoViewerAuthorized){msg('epiFotoStatus','Acesso não autorizado. Entre com um usuário habilitado para receber solicitações de EPI.');return}
  if(!ref){msg('epiFotoStatus','Link da foto inválido.');return}
  try{
    // Verifica também se o pedido continua acessível no Histórico, inclusive exclusão lógica.
    const records=await rpc('listar');
    if(!valid())return;
    const record=Array.isArray(records)?records.find(r=>String(r.id)===ref.id):null;
    const item=record?.itens?.find((i,index)=>i.tem_foto&&Number(i.foto_posicao)===ref.pos&&itemDelivery(record,i,index).delivered>0);
    if(!item)throw Error('Foto indisponível ou solicitação não localizada no histórico.');
    const data=await rpc('foto_ler',{p_id:ref.id,p_posicao:ref.pos});
    if(!valid())return;
    const encoded=String(data||'').replace(/\s/g,'');
    if(!encoded||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)||photoBytes(encoded)>MAX_PHOTO_BYTES)throw Error('Foto indisponível.');
    msg('epiFotoTitulo',protocol(ref.id)+' · '+String(item.nome||'EPI'));
    img.alt='Foto anexada: '+String(item.nome||'EPI');img.src='data:image/jpeg;base64,'+encoded;img.hidden=false;
    msg('epiFotoStatus','');
  }catch(e){if(valid())msg('epiFotoStatus',err(e))}
}
// Somente o ato explícito de exportar com confirmação gera uma cópia pública.
// O original permanece privado e o objeto do Storage usa um nome aleatório.
const epiExportBucket='xcmg-ocorrencias';
function approvePhotoExport(items){
  if(!items.some(({i})=>i.tem_foto))return true;
  return confirm('Gerar links diretos das fotos selecionadas? Como nos anexos de Registros, qualquer pessoa que possuir o endereço poderá abrir essa foto. As demais fotos e o histórico permanecem privados. Compartilhe a planilha somente com pessoas autorizadas.');
}
async function exportPhotoUrl(item,t){
  const ref=epiPhotoRef(item.r.id,item.i.foto_posicao);
  if(!ref)throw Error('Referência da foto indisponível.');
  const check=()=>{if(t!==token||!exportAllowed())throw Error('Sessão ou permissão alterada.')};
  check();
  const args={p_id:ref.id,p_posicao:ref.pos};
  let result=await rpc('link_preparar',args);check();
  const path=String(result?.objeto||'');
  if(!/^epi-documentos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/i.test(path))throw Error('Endereço da foto inválido.');
  const bucket=db.storage.from(epiExportBucket);
  if(result.pronto!==true){
    const data=await rpc('foto_ler',args);check();
    const encoded=String(data||'').replace(/\s/g,'');
    if(!encoded||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)||photoBytes(encoded)>MAX_PHOTO_BYTES)throw Error('Foto indisponível.');
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw Error('Formato da foto inválido.');
    const {error}=await bucket.upload(path,new Blob([bytes],{type:'image/jpeg'}),{cacheControl:'3600',upsert:false,contentType:'image/jpeg'});
    check();
    // Confirma a existência pelo servidor. Também cobre dois usuários exportando ao mesmo tempo.
    result=await rpc('link_preparar',args);check();
    if(result?.objeto!==path||result.pronto!==true)throw Error(error?.message||'O Storage não confirmou a criação da foto.');
  }
  const {data}=bucket.getPublicUrl(path);
  const link=String(data?.publicUrl||'');
  const expected=new URL('/storage/v1/object/public/'+epiExportBucket+'/'+path,SUPABASE_URL).href;
  if(link!==expected)throw Error('Endereço público inválido.');
  return link;
}
async function deliveryExportRows(items,t,dateConvert,onProgress){
  const rows=[];let errors=0,done=0,total=items.filter(({i})=>i.tem_foto).length;
  for(const item of items){
    if(t!==token||!exportAllowed())throw Error('Sessão ou permissão alterada.');
    const values=historyValues(item,dateConvert);
    if(item.i.tem_foto){
      onProgress?.(++done,total);
      try{values[6]=await exportPhotoUrl(item,t)}
      catch(e){
        if(t!==token||!exportAllowed())throw e;
        if(/Atualização do EPI pendente|bucket de anexos/i.test(err(e)))throw e;
        errors++;console.warn('Link de foto não gerado:',protocol(item.r.id),err(e));
      }
    }
    rows.push(values);
  }
  return {rows,errors};
}
let exportingHistory=false;
async function exportHistoryExcel(){
  if(!exportAllowed()||$('epiFiltro').value!=='Historico'||exportingHistory)return;
  const items=deliveryDocumentItems();
  if(!items.length){msg('epiFilaMsg','Não há EPIs entregues neste filtro para exportar.');return}
  if(!window.ExcelJS){msg('epiFilaMsg','Excel indisponível. Verifique a conexão ou use Exportar CSV.');return}
  if(!approvePhotoExport(items))return;
  const t=token,b=$('epiExportarExcel');exportingHistory=true;b.disabled=true;b.textContent='Gerando Excel...';
  msg('epiFilaMsg','');
  try{
    const wb=new window.ExcelJS.Workbook();wb.creator='XCMG CONNECT';wb.subject='Registro de entregas de EPI';wb.calcProperties={...wb.calcProperties,fullCalcOnLoad:true};
    const ws=wb.addWorksheet('ENTREGAS DE EPI',{views:[{state:'frozen',ySplit:1}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.2,right:0.2,top:0.35,bottom:0.35,header:0.15,footer:0.15}}});
    ws.columns=historyColumns.map(([,width])=>({width}));
    const head=ws.addRow(historyColumns.map(([label])=>label));head.height=34;
    head.eachCell({includeEmpty:true},c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF28C65B'}};c.font={name:'Aptos',size:10,bold:true,color:{argb:'FF071E13'}};c.alignment={vertical:'middle',horizontal:'center',wrapText:true};c.border={bottom:{style:'medium',color:{argb:'FF167C38'}}};});
    const exported=await deliveryExportRows(items,t,excelLocalDate,(done,total)=>msg('epiFilaMsg','Gerando link da foto '+done+' de '+total+'...'));
    if(t!==token||!exportAllowed())return;
    const photoErrors=exported.errors;
    for(let index=0;index<exported.rows.length;index++){
      const values=exported.rows[index],photoLink=values[6];
      const lineCount=Math.max(1,...values.map((v,j)=>typeof v==='string'?v.split(/\n/).reduce((n,l)=>n+Math.max(1,Math.ceil(l.length/(historyColumns[j][1]-2))),0):1));
      if(photoLink)values[6]={text:photoLink,hyperlink:photoLink,tooltip:photoLink};
      const row=ws.addRow(values);
      row.height=Math.min(300,Math.max(42,lineCount*14+8));
      row.eachCell({includeEmpty:true},(c,j)=>{
        const type=historyColumns[j-1]?.[3];
        c.font={name:'Aptos',size:10,color:{argb:'FF172B40'},bold:j===4||j===6};
        c.alignment={vertical:'middle',horizontal:j<=3?'center':'left',wrapText:true};
        c.fill={type:'pattern',pattern:'solid',fgColor:{argb:index%2?'FFEAF2F8':'FFFFFFFF'}};
        c.border={bottom:{style:'hair',color:{argb:'FFD8E3ED'}}};
        c.numFmt=type==='date'?'dd/mm/yyyy':'@';
        if(j===7&&photoLink){c.numFmt='General';c.font={name:'Aptos',size:10,bold:true,underline:true,color:{argb:'FF0563C1'}};}
      });
    }
    ws.autoFilter={from:{row:1,column:1},to:{row:items.length+1,column:historyColumns.length}};
    ws.printTitlesRow='1:1';
    ws.headerFooter.oddHeader='&LXCMG CONNECT&CENTREGAS DE EPI';
    ws.headerFooter.oddFooter='&LXCMG CONNECT&RPágina &P de &N';
    ws.pageSetup.printArea='A1:G'+(items.length+1);
    msg('epiFilaMsg','Finalizando documento Excel...');
    const buffer=await wb.xlsx.writeBuffer();
    if(t!==token||!exportAllowed())return;
    const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');
    a.href=url;a.download='XCMG_Entregas_EPI_'+localDay(new Date().toISOString())+'.xlsx';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    msg('epiFilaMsg','Excel gerado: '+items.length+' linha(s) de item.'+(photoErrors?' Atenção: '+photoErrors+' link(s) não gerado(s). Confira os anexos no sistema.':''));
  }catch(e){if(t===token&&exportAllowed())msg('epiFilaMsg','Não foi possível gerar o Excel: '+err(e))}
  finally{exportingHistory=false;b.disabled=false;b.textContent='Exportar Excel'}
}
async function exportCsv(){
  if(!exportAllowed()||exportingHistory)return;
  const isHistory=$('epiFiltro').value==='Historico',items=isHistory?deliveryDocumentItems():[];
  if(isHistory&&!approvePhotoExport(items))return;
  const t=token,b=$('epiExportar');exportingHistory=true;b.disabled=true;
  try{
    let rows,errors=0;
    if(isHistory){
      const data=await deliveryExportRows(items,t,dateOnly,(done,total)=>msg('epiFilaMsg','Gerando link da foto '+done+' de '+total+'...'));
      rows=[historyColumns.map(([label])=>label),...data.rows];errors=data.errors;
    }else rows=[['Protocolo','Data','Matrícula','Nome','Função','Itens','Observação','Enviado para','Status','Atendente','Nota',...auditSteps.flatMap(([,label])=>[label+' - responsável',label+' - data/hora'])],...filtered().map(r=>[protocol(r.id),fmtDate(r.criado),r.matricula,r.nome,r.funcao,(r.itens||[]).map((i,index)=>{const d=itemDelivery(r,i,index);return i.quantidade+' × '+i.nome+(i.tamanho?' — '+i.tamanho:'')+' [entregue: '+d.delivered+'; saldo: '+d.remaining+(d.remaining&&d.reason?'; '+d.reason:'')+']'}).join('; '),r.observacao,recipientsText(r.destinatarios),statusLabel(r.status),r.atendente_nome,r.nota,...auditSteps.flatMap(([key])=>{const a=auditValue(r,key);return a?[a.nome,fmtDate(a.em)]:key==='entregue'&&r.status==='Entregue'&&r.atendente_nome?[r.atendente_nome,fmtDate(r.atualizado)]:['','']})])];
    if(t!==token||!exportAllowed())return;
    const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=isHistory?'XCMG_Entregas_EPI.csv':'solicitacoes-epi.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    if(isHistory)msg('epiFilaMsg','CSV gerado.'+(errors?' Atenção: '+errors+' link(s) não gerado(s).':''));
  }catch(e){if(t===token&&exportAllowed())msg('epiFilaMsg','Não foi possível exportar o CSV: '+err(e))}
  finally{exportingHistory=false;b.disabled=false}
}
async function deleteCatalogItem(c,b){
  if(!allowed('Config')||b.disabled)return;
  if(!confirm('Excluir "'+c.nome+'" do catálogo? Pedidos já registrados serão preservados.'))return;
  const t=token;b.disabled=true;msg('epiCatMsg','Excluindo item...');
  try{
    await rpc('catalogo_excluir',{p_id:c.id});
    if(t!==token||!allowed('Config'))return;
    catSeq++;catalog=catalog.filter(x=>String(x.id)!==String(c.id));
    if(String(catId)===String(c.id))resetCat();
    renderCatalog();
    document.querySelectorAll('#epiItens .epi-item-id').forEach(s=>{fillSelect(s);s.onchange()});
    msg('epiCatMsg','Item excluído. As solicitações anteriores foram preservadas.');
    await loadCatalog();
  }catch(e){if(t===token&&allowed('Config'))msg('epiCatMsg',err(e))}
  finally{b.disabled=false}
}
function renderCatalog(){
  if(!allowed('Config'))return;$('epiCatalogo').replaceChildren();
  for(const c of catalog){
    const row=node('div','','epi-cat-row'),actions=node('div','','epi-cat-actions');
    const edit=button('Editar',()=>{catId=c.id;$('epiCatNome').value=c.nome;$('epiCatTamanho').checked=c.tamanho_obrigatorio;$('epiCatAtivo').checked=c.ativo;$('epiCatSalvar').textContent='Salvar alteração';$('epiCatNome').focus()});
    const del=button('Excluir',()=>deleteCatalogItem(c,del),'danger');
    actions.append(edit,del);row.append(node('span',c.nome+' · '+(c.ativo?'Ativo':'Inativo')+(c.tamanho_obrigatorio?' · exige tamanho':'')+(requiresPhoto(c)?' · exige foto':'')),actions);$('epiCatalogo').append(row);
  }
  if(!catalog.length)$('epiCatalogo').append(node('p','Nenhum item cadastrado.'));
}
$('epiCatForm').onsubmit=async e=>{e.preventDefault();if(!allowed('Config'))return;const t=token,b=$('epiCatSalvar');b.disabled=true;try{await rpc('catalogo_salvar',{p_id:catId,p_nome:$('epiCatNome').value,p_tamanho:$('epiCatTamanho').checked,p_ativo:$('epiCatAtivo').checked});if(t!==token)return;resetCat();await loadCatalog();msg('epiCatMsg','Item salvo.')}catch(e){if(t===token)msg('epiCatMsg',err(e))}finally{b.disabled=false}};
$('epiCadastroRetry').onclick=()=>loadMe();$('epiMinhasAtualizar').onclick=()=>{loadMe();loadMine()};$('epiMinhasFiltro').onchange=renderMine;
$('epiCatCancelar').onclick=resetCat;$('epiBuscar').onclick=lookup;$('epiNome').oninput=onNameInput;$('epiNome').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();lookup()}};
$('epiRespEditar').onclick=openResponsible;$('epiRespSalvar').onclick=saveResponsible;$('epiRespCancelar').onclick=closeResponsible;$('epiDestinoAtualizar').onclick=loadRecipients;$('epiForm').onsubmit=submit;$('epiAdicionar').onclick=addItem;$('epiPesquisa').oninput=renderQueue;$('epiFiltro').onchange=renderQueue;$('epiDataInicio').onchange=renderQueue;$('epiDataFim').onchange=renderQueue;$('epiAtualizar').onclick=loadQueue;$('epiExportar').onclick=exportCsv;$('epiExportarExcel').onclick=exportHistoryExcel;
for(const k of Object.keys(perms))$('epiTab'+k).onclick=()=>selectTab(k);
$('epiHeader').onclick=openPending;
window.epiAtualizarContador=refreshCounter;
setInterval(()=>{if(!document.hidden){if(canCount())refreshCounter();refreshMine()}},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshCounter();refreshMine()}});
window.addEventListener('online',()=>{refreshCounter();refreshMine()});
window.epiAplicarPermissoes=()=>{
  reconcile();
  // Se a permissão da seção atual mudar enquanto o EPI está aberto, abre
  // a primeira seção autorizada sem exigir um botão de navegação.
  if($('epi').classList.contains('active')&&!allowed(tab)){
    const k=Object.keys(perms).find(allowed);if(k)selectTab(k)
  }
};
window.epiAbrir=()=>{reconcile();const k=focusId!==null&&allowed('Receber')?'Receber':allowed(tab)?tab:Object.keys(perms).find(allowed);if(k)selectTab(k)};
window.epiAbrirSolicitacao=id=>{if(!allowed('Receber'))return;focusId=id;abrirPagina('epi')};
window.epiAbrirLinkFoto=openPhotoLink;
$('epiFotoFechar').onclick=()=>closePhotoViewer();
$('epiFotoDialog').addEventListener('close',()=>{photoViewerSeq++;photoViewerAuthorized=false;$('epiFotoImagem').hidden=true;$('epiFotoImagem').removeAttribute('src');clearPhotoLink()});
$('epiFotoImagem').addEventListener('error',()=>{if($('epiFotoDialog').open&&!$('epiFotoImagem').hidden){$('epiFotoImagem').hidden=true;msg('epiFotoStatus','Não foi possível exibir a foto.')}});
if(usuarioAtual?.token)queueMicrotask(()=>{reconcile();openPhotoLink()});
})();

// Evita ciclo infinito: aplicarPermissoes altera textos e isso também gera mutações.
const observerPermissoes=new MutationObserver((records)=>{
  if(!usuarioAtual||!records.some(r=>Array.from(r.addedNodes).some(n=>n.nodeType===1 && (n.matches('[data-edit],[data-delete],[data-edit-ativo],[data-link-hf],[data-unlink-hf],[data-edit-hf],[data-delete-hf],[data-delete-colaborador],[data-edit-colaborador],[data-start-vacation],[data-adjust-cycle],[data-edit-vacation],[data-reschedule-vacation],[data-cancel-vacation],[data-approve-vacation],[data-reject-vacation]')||n.querySelector('[data-edit],[data-delete],[data-edit-ativo],[data-link-hf],[data-unlink-hf],[data-edit-hf],[data-delete-hf],[data-delete-colaborador],[data-edit-colaborador],[data-start-vacation],[data-adjust-cycle],[data-edit-vacation],[data-reschedule-vacation],[data-cancel-vacation],[data-approve-vacation],[data-reject-vacation]')))))return;
  observerPermissoes.disconnect();
  aplicarPermissoes();
  observerPermissoes.observe(document.body,{subtree:true,childList:true});
});
observerPermissoes.observe(document.body,{subtree:true,childList:true});
// Indicadores isolados: somente leitura dos dados existentes.
function iaCalcular(regs,cols,mes,agora){
 const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
 const dia=x=>{const t=dataISOFlex(x);return /^\d{4}-\d{2}-\d{2}$/.test(t)&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString().slice(0,10)===t?t:''};
 const add=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
 const inicioMes=mes?mes+'-01':'',fimMes=mes?add(new Date(Date.UTC(+mes.slice(0,4),+mes.slice(5,7),1)).toISOString().slice(0,10),-1):'';
 const detalhes=[],pessoas=new Map(),mensal=new Map(),funcoes=new Map(),duracao=new Map(),ativos=new Set(),ids=new Set();let total=0,semVinculo=0,semData=0;
 for(const r of regs){if(norm(r.motivo)!=='atestado medico'&&!( !norm(r.motivo)&&norm(r.tipo)==='atestado medico'))continue;
 const mat=norm(r.matricula),nome=norm(r.nome_completo||r.nome);const matches=cols.filter(c=>mat?norm(c.matricula)===mat:nome&&norm(c.nome_completo||c.nome_exibicao)===nome);
 if(matches.length!==1){semVinculo++;continue}const c=matches[0];if(!['d','turma d'].includes(norm(c.turma)))continue;
 const key=norm(c.matricula)||String(c.id||norm(c.nome_completo));const i=dia(r.inicio),f=dia(r.fim);if(!i||!f||f<i){semData++;continue}if(r.id!=null){if(ids.has(String(r.id)))continue;ids.add(String(r.id))}
 if(i<=agora&&f>=agora)ativos.add(key);if(mes&&(f<inicioMes||i>fimMes))continue;
 const a=mes&&i<inicioMes?inicioMes:i,z=mes&&f>fimMes?fimMes:f;
 const p=pessoas.get(key)||{nome:String(c.nome_completo||c.nome_exibicao||r.nome_completo||r.nome||'Não informado'),matricula:String(c.matricula||r.matricula||''),funcao:String(c.funcao||r.funcao_colaborador||'Não informada'),quantidade:0,dias:new Set()};p.quantidade++;pessoas.set(key,p);total++;
 for(let d=a;d<=z;d=add(d,1))p.dias.add(d);
 const m=i.slice(0,7);if(!mes||m===mes)mensal.set(m,(mensal.get(m)||0)+1);
 const func=c.funcao||r.funcao_colaborador||'Não informada';funcoes.set(func,(funcoes.get(func)||0)+1);
 detalhes.push({nome:p.nome,matricula:p.matricula,funcao:p.funcao,inicio:i,fim:f,dias:(Date.parse(f)-Date.parse(i))/86400000+1,diasPeriodo:(Date.parse(z)-Date.parse(a))/86400000+1});
 const n=(Date.parse(f)-Date.parse(i))/86400000+1,k=n===1?'1 dia':n<=3?'2 a 3 dias':n<=7?'4 a 7 dias':'Acima de 7 dias';duracao.set(k,(duracao.get(k)||0)+1);
 }
 const lista=[...pessoas.values()].map(p=>({nome:p.nome,matricula:p.matricula,funcao:p.funcao,quantidade:p.quantidade,dias:p.dias.size,perdidos:[...p.dias].filter(d=>escalaTurmaTrabalha(d,'D')).length}));
 return {total,ativos:ativos.size,lista,detalhes,dias:lista.reduce((n,p)=>n+p.dias,0),perdidos:lista.reduce((n,p)=>n+p.perdidos,0),mensal:[...mensal].sort(),funcoes:[...funcoes],duracao:[...duracao],semVinculo,semData};
}
function iaRenderSeguro(){try{
 const page=$('indicadoresAtestados'),box=$('iaConteudo');if(!page||!box)return;if(!usuarioAtual?.administrador){box.replaceChildren();return}if(!page.classList.contains('active'))return;
 const modo=$('iaModo'),mes=$('iaMes');if(!mes.value)mes.value=hoje().slice(0,7);mes.style.display=modo.value==='todos'?'none':'';
 const d=iaCalcular(registros,colaboradores,modo.value==='todos'?'':mes.value,hoje()),esc=x=>escapar(String(x));
 const month=m=>new Date(m+'-01T12:00:00').toLocaleDateString('pt-BR',{month:'short',year:'numeric'}), fmt=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:1});
 const rank=k=>d.lista.slice().sort((a,b)=>b[k]-a[k]||a.nome.localeCompare(b.nome,'pt-BR')).slice(0,5).map((p,i)=>[`${i+1}º — ${$('iaAnon').checked?'Colaborador '+(d.lista.indexOf(p)+1):p.nome}`,p[k]]);
 const chart=(title,items,color)=>`<article class="ia-card" style="--ia-accent:${color}"><h3>${esc(title)}</h3>${items.length?items.map(([n,v])=>`<div class="ia-row" title="${esc(n)}: ${v}"><div><span>${esc(n)}</span><strong>${v}</strong></div><div class="ia-track"><i style="width:${100*v/Math.max(1,...items.map(x=>x[1]))}%"></i></div></div>`).join(''):'<p>Nenhum registro no período.</p>'}</article>`;
 const months=d.mensal, max=Math.max(1,...months.map(x=>x[1]));
 const last=months.at(-1), prev=months.at(-2);let comparison='';if(last&&prev){const next=new Date(prev[0]+'-01T00:00:00Z');next.setUTCMonth(next.getUTCMonth()+1);if(next.toISOString().slice(0,7)===last[0]&&prev[1])comparison=`<p class="ia-note">${month(last[0])} × ${month(prev[0])}: ${fmt((last[1]-prev[1])/prev[1]*100)}% de variação nos registros.</p>`;}
 const colors=['#3b82f6','#f59e0b','#8b5cf6','#ef4444'], buckets=['1 dia','2 a 3 dias','4 a 7 dias','Acima de 7 dias'].map(n=>[n,new Map(d.duracao).get(n)||0]);let offset=0;const arcs=buckets.map(([n,v],i)=>{const len=d.total?v/d.total*100:0;const arc=`<circle cx="60" cy="60" r="43" pathLength="100" fill="none" stroke="${colors[i]}" stroke-width="20" stroke-dasharray="${len} ${100-len}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)"/>`;offset+=len;return v?arc:''}).join('');
 box.innerHTML=`<div class="ia-kpis">${[['Atestados médicos',d.total,'#3b82f6'],['Dias de afastamento',d.dias,'#f59e0b'],['Dias de trabalho perdidos',d.perdidos,'#ef4444'],['Colaboradores envolvidos',d.lista.length,'#0ea5e9'],['Afastados hoje',d.ativos,'#10b981'],['Dias únicos / atestado',d.total?fmt(d.dias/d.total):'0','#8b5cf6']].map(([n,v,c],i)=>`<article class="ia-card ia-kpi" style="--ia-accent:${c}"><span class="ia-icon" aria-hidden="true">${['▤','▦','◷','♟','✓','∑'][i]}</span><small>${n}</small><strong>${v}</strong></article>`).join('')}</div><div class="ia-grid"><article class="ia-card"><h3>Evolução mensal de atestados</h3><div class="ia-month-scroll"><div class="ia-columns">${months.map(([m,v])=>`<div class="ia-column" title="${esc(month(m))}: ${v} atestados"><strong>${v}</strong><i style="height:${v/max*150}px;--ia-accent:${v===max?'#f59e0b':'#3b82f6'}"></i><small>${month(m)}</small></div>`).join('')||'<p>Nenhum registro no período.</p>'}</div></div>${comparison}</article><article class="ia-card"><h3>Duração dos atestados</h3><div class="ia-donut"><svg viewBox="0 0 120 120" role="img" aria-label="Distribuição por duração"><circle cx="60" cy="60" r="43" fill="none" stroke="#64748b" opacity=".25" stroke-width="20"/>${arcs}<text x="60" y="65" text-anchor="middle" fill="currentColor" font-size="20" font-weight="bold">${d.total}</text></svg><div>${buckets.map(([n,v],i)=>`<p><i style="background:${colors[i]}"></i>${n}: <strong>${v} (${d.total?fmt(v/d.total*100):0}%)</strong></p>`).join('')}</div></div></article>${chart('TOP 5 — Quantidade de atestados',rank('quantidade'),'#3b82f6')}${chart('TOP 5 — Dias de afastamento',rank('dias'),'#f59e0b')}${chart('Atestados por função',d.funcoes.slice().sort((a,b)=>b[1]-a[1]),'#0ea5e9')}<article class="ia-card ia-summary"><h3>Resumo gerencial</h3>${comparison||'<p>Comparativo mensal indisponível.</p>'}<p><strong>${d.total?fmt(buckets[0][1]/d.total*100):0}%</strong> dos registros têm duração de um dia.</p><p><strong>${d.ativos}</strong> colaboradores afastados na data de referência.</p><p><strong>${d.total?fmt(d.funcoes.slice().sort((a,b)=>b[1]-a[1]).slice(0,2).reduce((a,x)=>a+x[1],0)/d.total*100):0}%</strong> dos registros nas duas funções com maior quantidade (não é taxa de adoecimento).</p><details><summary>Critérios e qualidade dos dados</summary><p>Registros que abrangem o período. Evolução mensal por início. Afastados hoje independe do filtro. Dias sobrepostos da mesma pessoa contados uma vez.</p><p>Registros sem vínculo identificável: <strong>${d.semVinculo}</strong> (todas as turmas possíveis).</p><p>Sem datas válidas na Turma D: <strong>${d.semData}</strong>.</p><p>Dias de trabalho perdidos: cálculo pela escala existente, sujeito à conferência operacional.</p></details></article></div>`;
 }catch(e){console.error('Indicadores de atestados:',e);const b=$('iaConteudo');if(b)b.textContent='Não foi possível exibir os indicadores. Os demais menus permanecem independentes.'}}
function iaInicializar(){
 $('iaAnon').addEventListener('change',iaRenderSeguro);
 $('iaPresent').addEventListener('click',async()=>{const p=$('indicadoresAtestados');try{if(document.fullscreenElement===p){await document.exitFullscreen();return}if(!p.requestFullscreen){alert('Tela cheia indisponível neste navegador.');return}$('iaAnon').checked=true;iaRenderSeguro();await p.requestFullscreen()}catch(e){alert('Não foi possível abrir tela cheia.')}});
 document.addEventListener('fullscreenchange',()=>{$('iaPresent').textContent=document.fullscreenElement===$('indicadoresAtestados')?'Sair da apresentação':'Modo apresentação'});
 $('iaModo').addEventListener('change',iaRenderSeguro);$('iaMes').addEventListener('change',iaRenderSeguro);
$('iaExcel').addEventListener('click',async()=>{try{
 if(!usuarioAtual?.administrador)return;
 if($('iaAnon').checked)return alert('Desative a opção Ocultar nomes para exportar o relatório nominal.');
 if(!window.XLSX||!window.ExcelJS)return alert('Bibliotecas de Excel indisponíveis. Verifique a conexão.');
 const mes=$('iaModo').value==='todos'?'':$('iaMes').value;
 if($('iaModo').value!=='todos'&&!mes)return alert('Selecione o mês.');
 const d=iaCalcular(registros,colaboradores,mes,hoje()),w=XLSX.utils.book_new();
 const add=(nome,headers,rows,widths)=>{const ws=XLSX.utils.aoa_to_sheet([headers,...rows]);ws['!cols']=widths.map(wch=>({wch}));XLSX.utils.book_append_sheet(w,ws,nome)};
 const ordenados=d.lista.slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
 const headers=['Matrícula','Nome completo','Função','Turma','Quantidade de atestados','Dias únicos de afastamento','Dias de trabalho perdidos'];
 const linha=p=>[p.matricula,p.nome,p.funcao,'D',p.quantidade,p.dias,p.perdidos];
 add('COLABORADORES',headers,ordenados.map(linha),[16,42,38,10,24,26,26]);
 add('ATESTADOS',['Matrícula','Nome completo','Função','Turma','Data início','Data final','Dias do atestado','Dias no período'],d.detalhes.slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')||a.inicio.localeCompare(b.inicio)).map(p=>[p.matricula,p.nome,p.funcao,'D',dataBR(p.inicio),dataBR(p.fim),p.dias,p.diasPeriodo]),[16,42,38,10,16,16,20,20]);
 for(const [k,nome] of [['quantidade','TOP 5 ATESTADOS'],['dias','TOP 5 DIAS']])add(nome,['Posição',...headers],d.lista.slice().sort((a,b)=>b[k]-a[k]||a.nome.localeCompare(b.nome,'pt-BR')).slice(0,5).map((p,i)=>[i+1,...linha(p)]),[12,16,42,38,10,24,26,26]);
 add('RESUMO',['Indicador','Valor'],[['Turma','D'],['Período',mes||'Todos'],['Atestados',d.total],['Colaboradores',d.lista.length],['Dias únicos de afastamento',d.dias],['Dias de trabalho perdidos',d.perdidos],['Afastados na data de referência',d.ativos],['Data de referência',dataBR(hoje())],['Sem vínculo (todas as turmas possíveis)',d.semVinculo],['Sem datas válidas na Turma D',d.semData],['Critério','Atestados que abrangem o período; dias únicos sem sobreposição.']], [45,48]);
 await exportarPlanilhaCorporativa(w,`XCMG_Atestados_Turma_D_${mes||'Todos'}.xlsx`);
 }catch(e){console.error('Exportação de atestados:',e);alert('Não foi possível exportar.')}});
$('iaPrint').addEventListener('click',()=>{if(!usuarioAtual?.administrador)return;const w=window.open('','_blank');if(!w)return alert('Permita a abertura da janela de impressão.');w.document.write('<html><head><title>Indicadores Turma D</title><style>@page{size:A4 landscape;margin:10mm}body{font:13px Arial;color:#172c40;padding:16px}.ia-kpis,.ia-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}.ia-card{border:1px solid #ccd6df;padding:12px;break-inside:avoid}.ia-kpi strong{display:block;font-size:24px}.ia-row>div:first-child{display:flex;justify-content:space-between;gap:8px}.ia-track{height:8px;background:#ddd}.ia-track i,.ia-column i{display:block;background:var(--ia-accent,#3b82f6);print-color-adjust:exact}.ia-columns{display:flex;gap:12px;align-items:end}.ia-column{display:grid;text-align:center}.ia-donut svg{width:120px}.ia-donut{display:flex;gap:12px;align-items:center}</style></head><body><h1>Indicadores de Atestados – Turma D</h1>'+document.getElementById('iaConteudo').innerHTML+'</body></html>');w.document.close();w.print()});
}
iaInicializar();vpInicializar();vpCalInicializar();

})();

// v6.10.10 — dropdown próprio para o filtro de status das férias.
// Evita o menu nativo branco/invisível do Edge/Chrome no Windows e mantém
// o <select> original como fonte de valor para toda a lógica existente.
(function iniciarFiltroStatusFeriasCustom(){
  const select=document.getElementById('filtroStatusFerias');
  if(!select || select.dataset.customReady==='1') return;
  select.dataset.customReady='1';
  select.classList.add('vacation-native-select-hidden');

  const root=document.createElement('div');
  root.className='vacation-status-dropdown';
  const trigger=document.createElement('button');
  trigger.type='button';
  trigger.className='vacation-status-trigger';
  trigger.setAttribute('aria-haspopup','listbox');
  trigger.setAttribute('aria-expanded','false');
  const menu=document.createElement('div');
  menu.className='vacation-status-menu';
  menu.setAttribute('role','listbox');

  const atualizar=()=>{
    const opt=select.options[select.selectedIndex] || select.options[0];
    trigger.textContent=opt?.textContent || 'Todos os status';
    [...menu.querySelectorAll('.vacation-status-option')].forEach(btn=>{
      const ativo=btn.dataset.value===select.value;
      btn.classList.toggle('is-selected',ativo);
      btn.setAttribute('aria-selected',ativo?'true':'false');
    });
  };
  const fechar=()=>{
    root.classList.remove('is-open');
    trigger.setAttribute('aria-expanded','false');
  };
  const abrir=()=>{
    root.classList.add('is-open');
    trigger.setAttribute('aria-expanded','true');
    const atual=menu.querySelector('.is-selected') || menu.querySelector('.vacation-status-option');
    requestAnimationFrame(()=>atual?.focus({preventScroll:true}));
  };

  [...select.options].forEach(opt=>{
    const btn=document.createElement('button');
    btn.type='button';
    btn.className='vacation-status-option';
    btn.dataset.value=opt.value;
    btn.textContent=opt.textContent;
    btn.setAttribute('role','option');
    btn.addEventListener('click',()=>{
      select.value=opt.value;
      select.dispatchEvent(new Event('change',{bubbles:true}));
      atualizar();
      fechar();
      trigger.focus();
    });
    menu.appendChild(btn);
  });

  trigger.addEventListener('click',()=>root.classList.contains('is-open')?fechar():abrir());
  trigger.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown' || e.key==='Enter' || e.key===' '){e.preventDefault();abrir();}
    if(e.key==='Escape'){e.preventDefault();fechar();}
  });
  menu.addEventListener('keydown',e=>{
    const itens=[...menu.querySelectorAll('.vacation-status-option')];
    const i=itens.indexOf(document.activeElement);
    if(e.key==='ArrowDown'){e.preventDefault();(itens[Math.min(i+1,itens.length-1)]||itens[0])?.focus();}
    if(e.key==='ArrowUp'){e.preventDefault();(itens[Math.max(i-1,0)]||itens[0])?.focus();}
    if(e.key==='Escape'){e.preventDefault();fechar();trigger.focus();}
  });
  document.addEventListener('pointerdown',e=>{if(!root.contains(e.target))fechar();});
  select.addEventListener('change',atualizar);

  select.insertAdjacentElement('afterend',root);
  root.append(trigger,menu);
  atualizar();
})();

// v6.10.27 — formulário de férias expansível: a consulta fica como foco principal da tela.
(function(){
  function configurarPainelCadastroFerias(){
    const area=document.getElementById('vacationFormArea');
    const abrir=document.getElementById('btnNovaProgramacaoFerias');
    const fechar=document.getElementById('btnFecharFormFerias');
    if(!area||!abrir||abrir.dataset.boundVacationForm==='1') return;
    abrir.dataset.boundVacationForm='1';
    const mostrar=()=>{area.classList.remove('vacation-edit-drawer');document.body.classList.remove('vacation-drawer-open');area.classList.remove('hidden'); setTimeout(()=>area.scrollIntoView({behavior:'smooth',block:'start'}),20);};
    const ocultar=()=>{area.classList.remove('vacation-edit-drawer');document.body.classList.remove('vacation-drawer-open');area.classList.add('hidden');};
    abrir.addEventListener('click',mostrar);
    fechar?.addEventListener('click',ocultar);
    document.addEventListener('click',e=>{
      const b=e.target.closest?.('[data-action="programar-ferias"],.btn-programar-ferias');
      if(b) mostrar();
    });
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&area.classList.contains('vacation-edit-drawer')){limparFormFerias();area.classList.add('hidden')}});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',configurarPainelCadastroFerias);
  else configurarPainelCadastroFerias();
})();


/* v6.10.97 — isola o arraste horizontal do menu mobile para não deslocar a página */
(function(){
  function instalarArrasteMenuMobile(){
    var nav=document.querySelector('.sidebar nav');
    if(!nav || nav.dataset.dragIsolado==='1') return;
    nav.dataset.dragIsolado='1';
    var startX=0,startY=0,startScroll=0,dragHorizontal=false;
    nav.addEventListener('touchstart',function(e){
      if(window.innerWidth>720 || !e.touches || !e.touches[0]) return;
      var t=e.touches[0];
      startX=t.clientX; startY=t.clientY; startScroll=nav.scrollLeft; dragHorizontal=false;
    },{passive:true});
    nav.addEventListener('touchmove',function(e){
      if(window.innerWidth>720 || !e.touches || !e.touches[0]) return;
      var t=e.touches[0], dx=t.clientX-startX, dy=t.clientY-startY;
      if(!dragHorizontal && Math.abs(dx)>6 && Math.abs(dx)>Math.abs(dy)) dragHorizontal=true;
      if(dragHorizontal){
        e.preventDefault();
        nav.scrollLeft=startScroll-dx;
      }
    },{passive:false});
    nav.addEventListener('touchend',function(){dragHorizontal=false;},{passive:true});
    nav.addEventListener('touchcancel',function(){dragHorizontal=false;},{passive:true});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',instalarArrasteMenuMobile);
  else instalarArrasteMenuMobile();
})();

/* v6.10.98 — arraste manual da barra mobile; impede o Safari de mover a viewport */
(function(){
  function instalarMenuMobileV61098(){
    var nav=document.querySelector('.sidebar nav');
    if(!nav || nav.dataset.gestoV61098==='1') return;
    nav.dataset.gestoV61098='1';
    var sx=0,sy=0,sl=0,ativo=false,horizontal=false;
    function inicio(e){
      if(window.innerWidth>720 || !e.touches || e.touches.length!==1) return;
      var t=e.touches[0]; sx=t.clientX; sy=t.clientY; sl=nav.scrollLeft; ativo=true; horizontal=false;
    }
    function mover(e){
      if(!ativo || window.innerWidth>720 || !e.touches || !e.touches[0]) return;
      var t=e.touches[0],dx=t.clientX-sx,dy=t.clientY-sy;
      if(!horizontal && Math.abs(dx)>4 && Math.abs(dx)>Math.abs(dy)) horizontal=true;
      if(horizontal){
        if(e.cancelable) e.preventDefault();
        e.stopPropagation();
        nav.scrollLeft=sl-dx;
        window.scrollTo(0,window.scrollY);
      }
    }
    function fim(){ativo=false;horizontal=false;}
    nav.addEventListener('touchstart',inicio,{passive:true});
    nav.addEventListener('touchmove',mover,{passive:false});
    nav.addEventListener('touchend',fim,{passive:true});
    nav.addEventListener('touchcancel',fim,{passive:true});
    document.addEventListener('touchmove',function(e){
      if(window.innerWidth<=720 && nav.contains(e.target) && horizontal){
        if(e.cancelable) e.preventDefault();
      }
    },{passive:false,capture:true});
    function centralizarAtivo(){
      if(window.innerWidth>720) return;
      var item=nav.querySelector('.nav-item.active');
      if(!item) return;
      var alvo=item.offsetLeft-(nav.clientWidth-item.offsetWidth)/2;
      nav.scrollLeft=Math.max(0,alvo);
    }
    nav.addEventListener('click',function(){setTimeout(centralizarAtivo,40);});
    setTimeout(centralizarAtivo,120);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',instalarMenuMobileV61098);
  else instalarMenuMobileV61098();
})();


/* v6.10.99 — trava o eixo X da viewport e entrega o gesto somente ao menu inferior */
(function(){
  function instalarBloqueioHorizontalDefinitivo(){
    var nav=document.querySelector('.sidebar nav');
    if(!nav || nav.dataset.lockX61099==='1') return;
    nav.dataset.lockX61099='1';

    var ativo=false,sx=0,sy=0,sl=0,lastY=0;
    function zerarEixoX(){
      try{
        document.documentElement.scrollLeft=0;
        document.body.scrollLeft=0;
        if(Math.abs(window.scrollX||0)>0) window.scrollTo(0, window.scrollY||lastY||0);
      }catch(_e){}
    }

    document.addEventListener('touchstart',function(e){
      if(window.innerWidth>720 || !e.touches || e.touches.length!==1) return;
      if(!nav.contains(e.target)) return;
      var t=e.touches[0];
      ativo=true; sx=t.clientX; sy=t.clientY; sl=nav.scrollLeft; lastY=window.scrollY||0;
      zerarEixoX();
    },{capture:true,passive:true});

    document.addEventListener('touchmove',function(e){
      if(!ativo || window.innerWidth>720 || !e.touches || !e.touches[0]) return;
      var t=e.touches[0];
      var dx=t.clientX-sx;
      /* Qualquer movimento iniciado na barra pertence à barra, nunca à viewport. */
      if(e.cancelable) e.preventDefault();
      e.stopPropagation();
      nav.scrollLeft=sl-dx;
      zerarEixoX();
    },{capture:true,passive:false});

    function finalizar(){
      if(!ativo) return;
      ativo=false;
      zerarEixoX();
    }
    document.addEventListener('touchend',finalizar,{capture:true,passive:true});
    document.addEventListener('touchcancel',finalizar,{capture:true,passive:true});

    /* Última barreira contra qualquer scroll horizontal/rubber-band do Safari. */
    window.addEventListener('scroll',function(){
      if(window.innerWidth<=720 && Math.abs(window.scrollX||0)>0) zerarEixoX();
    },{passive:true});
    window.addEventListener('resize',function(){ if(window.innerWidth<=720) zerarEixoX(); },{passive:true});
    window.addEventListener('orientationchange',function(){ setTimeout(zerarEixoX,50); },{passive:true});

    setTimeout(zerarEixoX,0);
    setTimeout(zerarEixoX,250);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',instalarBloqueioHorizontalDefinitivo);
  else instalarBloqueioHorizontalDefinitivo();
})();

/* v6.13.67 — Mais menus em diálogo nativo, fora da hierarquia do Dashboard. */
(function(){
  function instalarMenuMobileFixo(){
    var trigger=document.getElementById('mobileMoreTrigger');
    var menu=document.getElementById('mobileMoreMenu');
    var backdrop=document.getElementById('mobileMoreBackdrop');
    var nav=document.querySelector('.sidebar nav');
    var close=document.getElementById('mobileMoreClose'),body=document.getElementById('mobileMoreBody'),shell=document.getElementById('appShell'),install=document.getElementById('pwaInstallMore');
    if(!trigger||!menu||!backdrop||!nav||trigger.dataset.menuFixo61101==='1') return;
    trigger.dataset.menuFixo61101='1';
    var principais=['dashboard','colaboradores','homemfrota','ferias','escala'];

    var origens=Array.from(nav.querySelectorAll('.nav-item[data-page]'));
    var opcoes=Array.from(menu.querySelectorAll('[data-mobile-go]'));
    var ordem=principais.concat(['treinamentos','aso','ativos','ocorrencias','registros','indicadoresAtestados','mensagem','epi','recados','configuracoes','usuarios']);
    var grupos=Array.from(menu.querySelectorAll('.mobile-more-group'));
    function atualizarGrupos(){grupos.forEach(function(g){g.hidden=!Array.from(g.querySelectorAll('button')).some(function(b){return !b.hidden;});});}
    // A mesma fonte de permissão da navegação original: .hidden.
    // Até 6 atalhos, com 56 px de largura mínima e 2 px de intervalo.
    function calcularMenus(largura,permitidos){
      var capacidade=Math.max(2,Math.min(6,Math.floor((largura+2)/58)));
      var ordenados=ordem.filter(function(p){return permitidos.indexOf(p)!==-1;});
      var limite=ordenados.length>capacidade?capacidade-1:ordenados.length;
      return {diretos:ordenados.slice(0,limite),extras:ordenados.slice(limite)};
    }
    function paginaAtiva(){
      var ativo=nav.querySelector('.nav-item.active[data-page]');
      return ativo?ativo.dataset.page:'';
    }
    function fecharMenuVisual(){
      if(menu.open&&typeof menu.close==='function')menu.close();
      document.body.classList.remove('mobile-more-open');
      menu.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      menu.setAttribute('aria-hidden','true');
      backdrop.setAttribute('aria-hidden','true');
      trigger.setAttribute('aria-expanded','false');
    }
    function sincronizarOpcoes(){
      var celular=window.innerWidth<=720;
      var logado=!shell||!shell.classList.contains('hidden');
      var largura=nav.clientWidth||window.innerWidth;
      var permitidos=origens.filter(function(btn){return !btn.classList.contains('hidden');}).map(function(btn){return btn.dataset.page;});
      var distribuicao=calcularMenus(largura,permitidos);
      if(celular)nav.dataset.mobileAdaptive='1';else delete nav.dataset.mobileAdaptive;
      var ativo=paginaAtiva();
      origens.forEach(function(btn){
        var pagina=btn.dataset.page;
        var pos=distribuicao.diretos.indexOf(pagina);
        if(celular&&pos!==-1){
          btn.dataset.mobileDirect='1';
          btn.style.setProperty('--mobile-nav-order',String(pos));
        }else{
          delete btn.dataset.mobileDirect;
          btn.style.removeProperty('--mobile-nav-order');
        }
      });
      opcoes.forEach(function(btn){
        var pagina=btn.dataset.mobileGo;
        var oculto=!celular||!logado||distribuicao.extras.indexOf(pagina)===-1;
        if(btn.hidden!==oculto)btn.hidden=oculto;
        btn.classList.toggle('is-active',!btn.hidden&&pagina===ativo);
      });
      atualizarGrupos();
      var temMais=celular&&logado&&distribuicao.extras.length>0;
      trigger.hidden=!temMais;
      trigger.classList.toggle('is-active',temMais&&distribuicao.extras.indexOf(ativo)!==-1);
      if(!temMais)fecharMenuVisual();
      return temMais;
    }
    function abrirMenu(){
      if(!sincronizarOpcoes())return;
      menu.setAttribute('aria-hidden','false');
      menu.classList.add('is-open');
      var modal=false;
      if(typeof menu.showModal==='function'){
        try{if(!menu.open)menu.showModal();modal=menu.open;}catch(_){}
      }
      if(!modal){backdrop.classList.add('is-open');backdrop.setAttribute('aria-hidden','false');}
      document.body.classList.add('mobile-more-open');
      trigger.setAttribute('aria-expanded','true');
      if(body)body.scrollTop=0;
      if(close)try{close.focus({preventScroll:true});}catch(_){close.focus();}
    }
    function fecharMenu(){
      fecharMenuVisual();
      sincronizarOpcoes();
    }
    function alternarMenu(e){
      if(e){e.preventDefault();e.stopPropagation();}
      if(menu.classList.contains('is-open')) fecharMenu(); else abrirMenu();
    }

    trigger.addEventListener('click',alternarMenu);
    backdrop.addEventListener('click',fecharMenu);
    if(close)close.addEventListener('click',fecharMenu);
    if(install)install.addEventListener('click',fecharMenu);
    menu.addEventListener('cancel',function(e){e.preventDefault();fecharMenu();});
    menu.addEventListener('close',function(){if(!menu.open&&menu.classList.contains('is-open'))fecharMenu();});
    menu.addEventListener('click',function(e){
      if(e.target!==menu)return;
      var r=menu.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)fecharMenu();
    });
    function navegarPeloMais(btn,e){
      if(e){e.preventDefault();e.stopPropagation();}
      if(!btn || btn.hidden) return;
      var pagina=btn.dataset.mobileGo;
      var origem=nav.querySelector('.nav-item[data-page="'+pagina+'"]');
      fecharMenu();
      /* Usa exatamente o mesmo botão de navegação do sistema para preservar permissões e comandos. */
      if(origem && !origem.classList.contains('hidden')){
        origem.click();
      }
      requestAnimationFrame(sincronizarOpcoes);
    }
    menu.querySelectorAll('[data-mobile-go]').forEach(function(btn){
      btn.style.pointerEvents='auto';
      btn.addEventListener('click',function(e){navegarPeloMais(btn,e);});
    });
    nav.querySelectorAll('.nav-item').forEach(function(btn){
      btn.addEventListener('click',function(){fecharMenu();requestAnimationFrame(sincronizarOpcoes);});
    });
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&menu.classList.contains('is-open')){e.preventDefault();fecharMenu();}});
    window.addEventListener('resize',function(){if(window.innerWidth>720) fecharMenu();sincronizarOpcoes();},{passive:true});

    /* Permissões e troca de página alteram classes dos itens originais. */
    var observer=new MutationObserver(function(){sincronizarOpcoes();});
    nav.querySelectorAll('.nav-item').forEach(function(item){observer.observe(item,{attributes:true,attributeFilter:['class']});});
    if(shell)observer.observe(shell,{attributes:true,attributeFilter:['class']});
    if(install)new MutationObserver(atualizarGrupos).observe(install,{attributes:true,attributeFilter:['hidden']});

    if(typeof ResizeObserver==='function'){
      var dimensoes=new ResizeObserver(function(){sincronizarOpcoes();});
      dimensoes.observe(nav);
    }
    sincronizarOpcoes();

    /* O menu deixou de ser rolável; qualquer scrollLeft legado é neutralizado. */
    function zerarRolagemMenu(){if(window.innerWidth<=720 && nav.scrollLeft!==0) nav.scrollLeft=0;}
    nav.addEventListener('scroll',zerarRolagemMenu,{passive:true});
    setTimeout(function(){zerarRolagemMenu();sincronizarOpcoes();},80);
    setTimeout(function(){zerarRolagemMenu();sincronizarOpcoes();},400);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',instalarMenuMobileFixo);
  else instalarMenuMobileFixo();
})();

// V5.3: expansão visual independente das ações e dos detalhes originais.
document.addEventListener('click',function(e){
 const btn=e.target.closest('.vacation-mobile-expand');
 if(!btn)return;
 const card=btn.closest('tr.vacation-main-row');
 if(!card)return;
 const open=card.classList.toggle('vacation-mobile-expanded');
 btn.setAttribute('aria-expanded',String(open));
 btn.textContent=open?'⌃':'⌄';
});

// v5.4 — expansão visual das pendências no celular; sem alterar registros ou ações.
document.addEventListener('click',function(e){
 const btn=e.target.closest('.vacation-pending-expand');
 if(!btn)return;
 const tr=btn.closest('tr');if(!tr)return;
 const open=tr.classList.toggle('vacation-pending-expanded');
 btn.setAttribute('aria-expanded',String(open));btn.textContent=open?'⌃':'⌄';
});




