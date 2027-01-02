/* XCMG CONNECT 6.13.92 — presença aproximada, sem geolocalização. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),header=$('monitorHeader'),counter=$('monitorCount'),dialog=$('monitorDialog'),
 list=$('monitorLista'),status=$('monitorStatus'),summary=$('monitorResumo'),onlineTab=$('monitorOnline'),
 historyTab=$('monitorHistorico'),grantTab=$('monitorAutorizar');
 if(!header||!dialog||!counter||!list||!status||!summary)return;
 let ctx,token=null,epoch=0,allowed=false,admin=false,loading=false,pending=false,show='online',snapshot=null,grantBusy=false,grants=[],grantSeq=0;
 const ua=navigator.userAgent||'';
 const device=/iPhone|iPad|iPod/i.test(ua)||(/Mac/i.test(navigator.platform||'')&&navigator.maxTouchPoints>1)?'iPhone/iPad':/Android/i.test(ua)||navigator.userAgentData?.platform==='Android'?'Android':navigator.userAgentData?.mobile===true?'Outro':'Computador';
 const fmt=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'});
 const element=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
 const valid=(t,e)=>!!t&&ctx?.token()===t&&token===t&&epoch===e;
 const onDashboard=()=>Boolean(ctx?.dashboard());
 function syncHeader(){
   const visible=allowed&&onDashboard()&&!!token;
   header.classList.toggle('hidden',!visible);
   if(!visible&&dialog.open)dialog.close();
 }
 function clear(){
   epoch++;token=null;allowed=false;admin=false;loading=false;pending=false;grantBusy=false;grantSeq++;snapshot=null;grants=[];
   counter.textContent='—';status.textContent='';summary.textContent='';list.replaceChildren();grantTab.hidden=true;
   if(dialog.open)dialog.close();syncHeader();
 }
 function errorState(){
   snapshot=null;counter.textContent='—';summary.textContent='Dados indisponíveis';
   list.replaceChildren();status.textContent='Não foi possível atualizar. Tente novamente.';
 }
 async function rpc(name,args,t){
   let timeout;
   try{
    const {data,error}=await Promise.race([ctx.db.rpc(name,{p_token:t,...args}),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Tempo esgotado')),8000)})]);
    if(error)throw Error(error.message||'Falha de comunicação');return data;
   }finally{clearTimeout(timeout)}
 }
 function syncTabs(){
   onlineTab.setAttribute('aria-pressed',String(show==='online'));historyTab.setAttribute('aria-pressed',String(show==='history'));
   grantTab.setAttribute('aria-pressed',String(show==='grants'));grantTab.hidden=!admin;
 }
 function time(v){try{return fmt.format(new Date(v))}catch{return '—'}}
 function render(){
   if(!dialog.open||!allowed)return;
   syncTabs();
   if(show==='grants')return;
   list.replaceChildren();
   if(!snapshot){status.textContent='Carregando acessos...';return}
   const rows=Array.isArray(snapshot.pessoas)?snapshot.pessoas:[];
   const selected=show==='online'?rows.filter(r=>r.online):rows;
   status.textContent=selected.length?show==='history'?'Última atividade por usuário, até 30 dias.':'':'Nenhum usuário nesta lista.';
   for(const r of selected){
     const row=element('div','','monitor-row'),info=element('div','','monitor-info'),
       name=element('strong',r.nome||'Usuário'),identity=element('small',r.matricula?'Matrícula: '+r.matricula:'Login: '+(r.login||'—')),
       devices=element('small',(Array.isArray(r.dispositivos)?r.dispositivos:[]).join(' • ')+' · '+time(r.ultimo_acesso)),
       badge=element('span',r.online?'Online':'Offline',r.online?'monitor-pill monitor-on':'monitor-pill');
     info.append(name,identity,devices);row.append(info,badge);list.append(row);
   }
 }
 function renderGrants(){
   if(!dialog.open||!allowed||!admin||show!=='grants')return;
   list.replaceChildren();status.textContent=grantBusy?'Atualizando autorizações...':grants.length?'Autorize apenas líderes que precisam consultar os acessos.':'Nenhum líder elegível.';
   if(grantBusy)return;
   for(const g of grants){
     const row=element('div','','monitor-row'),info=element('div','','monitor-info'),btn=element('button',g.autorizado?'Revogar':'Autorizar',g.autorizado?'secondary':'primary');
     btn.type='button';info.append(element('strong',g.nome||'Usuário'),element('small','Login: '+(g.login||'—')));
     btn.addEventListener('click',()=>changeGrant(g));row.append(info,btn);list.append(row);
   }
 }
 async function loadGrants(){
   if(!admin||!dialog.open||show!=='grants')return;
   const t=token,e=epoch,seq=++grantSeq;grantBusy=true;grants=[];renderGrants();
   try{
    const data=await rpc('xcmg_monitor_autorizacoes',{},t);
    if(!valid(t,e)||seq!==grantSeq)return;grants=Array.isArray(data)?data:[];
    grantBusy=false;renderGrants();
   }catch(_){if(valid(t,e)&&seq===grantSeq){grantBusy=false;status.textContent='Não foi possível consultar autorizações.';list.replaceChildren();}}
 }
 async function changeGrant(g){
   if(grantBusy||!admin||show!=='grants'||!dialog.open)return;
   const t=token,e=epoch,seq=++grantSeq;grantBusy=true;renderGrants();
   try{
    await rpc('xcmg_monitor_autorizar',{p_usuario:g.id,p_autorizar:!g.autorizado},t);
    if(!valid(t,e)||seq!==grantSeq)return;grantBusy=false;await loadGrants();
   }catch(_){if(valid(t,e)&&seq===grantSeq){grantBusy=false;renderGrants();status.textContent='Não foi possível alterar a autorização.';}}
 }
 async function pulse(force=false){
   if(!ctx)return;
   const t=ctx.token()||null;
   if(t!==token){clear();token=t;}
   if(!t||document.hidden)return;
   if(!ctx.online()){if(allowed)errorState();return}
   if(loading){if(force)pending=true;return}
   const e=epoch,details=dialog.open&&show!=='grants';loading=true;
   try{
    const data=await rpc('xcmg_monitor_pulso',{p_dispositivo:device,p_detalhes:details},t);
    if(!valid(t,e))return;
    allowed=data?.permitido===true;admin=allowed&&data?.administrador===true;
    if(!allowed){counter.textContent='—';snapshot=null;grants=[];list.replaceChildren();status.textContent='';summary.textContent='';grantSeq++;grantBusy=false;syncHeader();return}
    const n=Number(data.online)||0,m=Number(data.celulares)||0;
    counter.textContent=String(n);header.setAttribute('aria-label','Monitor de acessos: '+n+' online');
    summary.textContent=n+' online · '+m+' pelo celular';
    grantTab.hidden=!admin;syncHeader();
    if(dialog.open&&show==='grants'&&!admin){show='online';snapshot=null;list.replaceChildren();pending=true}
    if(details){snapshot=data;render()}else if(dialog.open&&show!=='grants'){pending=true}
   }catch(_){if(valid(t,e)&&allowed){errorState();}}
   finally{if(valid(t,e)){loading=false;if(pending){pending=false;pulse()}}}
 }
 function selectTab(tab){
   if(!allowed||!dialog.open||tab==='grants'&&!admin)return;
   show=tab;syncTabs();list.replaceChildren();
   if(tab==='grants'){loadGrants();return}
   grantSeq++;grantBusy=false;render();pulse(true);
 }
 header.addEventListener('click',()=>{if(!allowed||!onDashboard()||!token)return;show='online';snapshot=null;status.textContent='Carregando acessos...';list.replaceChildren();syncTabs();if(!dialog.open)dialog.showModal();pulse(true)});
 $('monitorFechar').addEventListener('click',()=>dialog.close());
 onlineTab.addEventListener('click',()=>selectTab('online'));historyTab.addEventListener('click',()=>selectTab('history'));grantTab.addEventListener('click',()=>selectTab('grants'));
 dialog.addEventListener('close',()=>{snapshot=null;grants=[];grantSeq++;grantBusy=false;list.replaceChildren();status.textContent=''});
 window.XCMGMonitor={
   init(c){
    ctx=c;
    setInterval(()=>pulse(),60000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)pulse(true)});
    window.addEventListener('online',()=>pulse(true));
    window.addEventListener('offline',()=>{if(allowed)errorState()});
    const dash=$('dashboard');if(dash&&typeof MutationObserver==='function')new MutationObserver(syncHeader).observe(dash,{attributes:true,attributeFilter:['class']});
   },
   permissions(){pulse(true);syncHeader();},clear
 };
})();
