/* XCMG Control — instalação PWA no Android e iOS, sem interromper o acesso. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const banner=$('pwaInstallBanner'),action=$('pwaInstallAction'),later=$('pwaInstallLater'),
        title=$('pwaInstallTitle'),text=$('pwaInstallText'),steps=$('pwaInstallSteps'),
        login=$('pwaInstallLogin'),more=$('pwaInstallMore'),inline=$('pwaInstallInline'),
        desktop=$('btnInstalar'),trigger=$('mobileMoreTrigger');
  if(!banner||!action||!later||!desktop)return;
  const dismissedKey='xcmg_pwa_install_dismissed_v1',installedKey='xcmg_pwa_installed_v1';
  const read=k=>{try{return localStorage.getItem(k)==='1'}catch(_){return false}};
  const write=(k,v)=>{try{if(v)localStorage.setItem(k,'1');else localStorage.removeItem(k)}catch(_){}};
  const ua=navigator.userAgent||'';
  const ios=/iPhone|iPad|iPod/i.test(ua)||(/Mac/i.test(navigator.platform||'')&&navigator.maxTouchPoints>1);
  const android=/Android/i.test(ua)||navigator.userAgentData?.platform==='Android';
  const mobile=ios||android||navigator.userAgentData?.mobile===true;
  const supported=window.isSecureContext&&/^https?:$/.test(location.protocol);
  const media=q=>window.matchMedia(q);
  const standaloneMedia=media('(display-mode: standalone)');
  const fullscreenMedia=media('(display-mode: fullscreen)');
  const minimalMedia=media('(display-mode: minimal-ui)');
  const narrow=media('(max-width: 720px)');
  const standalone=()=>navigator.standalone===true||standaloneMedia.matches||fullscreenMedia.matches||minimalMedia.matches;
  let deferred=null, dismissed=read(dismissedKey), installed=read(installedKey),
      attempted=false, busy=false, timer=null;
  function markInstalled(){
    installed=true;deferred=null;write(installedKey,true);hideBanner();refresh();
  }
  function eligible(){return supported&&!installed&&!standalone();}
  function refresh(){
    const allowed=eligible(), phone=mobile&&allowed;
    desktop.classList.toggle('hidden',!allowed||!deferred);
    if(login)login.hidden=!phone;
    if(more)more.hidden=!phone;
    if(inline)inline.hidden=!phone||!narrow.matches||!trigger?.hidden;
    if(!phone)hideBanner();
  }
  function hideBanner(){
    banner.hidden=true;
    if(timer!==null){clearTimeout(timer);timer=null;}
  }
  function dismiss(){
    dismissed=true;write(dismissedKey,true);hideBanner();refresh();
  }
  function promotion(){
    if(!eligible()||!mobile||dismissed||attempted||busy||!banner.hidden)return;
    attempted=true;title.textContent='Instale o XCMG CONTROL';
    text.textContent='Adicione o aplicativo à tela inicial do seu celular para acessar com mais facilidade.';
    steps.hidden=true;steps.replaceChildren();action.hidden=false;
    action.textContent='Instalar aplicativo';later.textContent='Agora não';banner.hidden=false;
  }
  function schedule(){
    if(timer!==null||attempted||dismissed||!mobile||!eligible())return;
    timer=setTimeout(()=>{timer=null;promotion();},1200);
  }
  function instructions(){
    if(!eligible()||!mobile)return;
    attempted=true;title.textContent='Adicionar à tela inicial';
    text.textContent=ios?'No iPhone, siga os passos abaixo no Safari.':'No Android, siga os passos abaixo no Chrome.';
    let items=ios?[
      'Abra este endereço no Safari.',
      'Toque no botão Compartilhar (quadrado com seta para cima).',
      'Escolha Adicionar à Tela de Início.',
      'Se aparecer a opção Abrir como App da Web, mantenha-a ativada e toque em Adicionar.'
    ]:[
      'Abra este endereço no Chrome.',
      'Toque no menu de três pontos (⋮).',
      'Escolha Instalar app ou Adicionar à tela inicial. Se necessário, escolha Instalar.',
      'Confirme para criar o ícone do XCMG CONTROL na tela inicial.'
    ];
    steps.replaceChildren(...items.map(item=>{const li=document.createElement('li');li.textContent=item;return li;}));
    steps.hidden=false;action.hidden=true;later.textContent='Entendi';banner.hidden=false;
  }
  async function install(){
    if(!eligible()||busy)return;
    if(!deferred){instructions();return;}
    const event=deferred;deferred=null;busy=true;hideBanner();
    try{
      // A abertura deve ocorrer diretamente a partir do toque do usuário.
      await event.prompt();
      const result=await event.userChoice;
      if(result?.outcome==='accepted')markInstalled();
      else dismiss();
    }catch(_){if(mobile&&eligible())instructions();}
    finally{busy=false;refresh();}
  }
  function manual(){
    if(trigger?.getAttribute('aria-expanded')==='true')trigger.click();
    if(eligible())install();
  }
  action.addEventListener('click',install);
  later.addEventListener('click',dismiss);
  desktop.addEventListener('click',install);
  [login,more,inline].filter(Boolean).forEach(btn=>btn.addEventListener('click',manual));
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    if(!supported||standalone())return;
    // Um novo evento de elegibilidade permite reinstalar após desinstalação.
    if(installed){installed=false;write(installedKey,false);}
    deferred=event;refresh();schedule();
  });
  window.addEventListener('appinstalled',markInstalled);
  [standaloneMedia,fullscreenMedia,minimalMedia,narrow].forEach(query=>{
    const change=()=>{if(standalone())markInstalled();else{refresh();schedule();}};
    if(query.addEventListener)query.addEventListener('change',change);
    else if(query.addListener)query.addListener(change);
  });
  window.addEventListener('pageshow',()=>{refresh();schedule();});
  if(trigger&&typeof MutationObserver==='function'){
    new MutationObserver(refresh).observe(trigger,{attributes:true,attributeFilter:['hidden']});
  }
  if(standalone())markInstalled();else{refresh();schedule();}
  if(supported&&'serviceWorker' in navigator){
    const register=()=>navigator.serviceWorker.register('./service-worker.js').catch(()=>{});
    if(document.readyState==='complete')register();else window.addEventListener('load',register,{once:true});
  }
})();
