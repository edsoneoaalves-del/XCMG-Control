/* XCMG CONNECT — instalação assistida, sem interromper o acesso. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const banner=$('pwaInstallBanner'),action=$('pwaInstallAction'),later=$('pwaInstallLater'),
    title=$('pwaInstallTitle'),text=$('pwaInstallText'),steps=$('pwaInstallSteps'),
    copy=$('pwaInstallCopy'),copyField=$('pwaInstallCopyField'),feedback=$('pwaInstallFeedback'),
    login=$('pwaInstallLogin'),more=$('pwaInstallMore'),inline=$('pwaInstallInline'),
    desktop=$('btnInstalar'),trigger=$('mobileMoreTrigger');
  if(!banner||!action||!later||!desktop||!copy||!copyField||!feedback)return;
  const dismissedKey='xcmg_pwa_install_dismissed_v1',installedKey='xcmg_pwa_installed_v1';
  const read=k=>{try{return localStorage.getItem(k)==='1'}catch(_){return false}};
  const write=(k,v)=>{try{if(v)localStorage.setItem(k,'1');else localStorage.removeItem(k)}catch(_){}};
  const ua=navigator.userAgent||'';
  const ios=/iPhone|iPad|iPod/i.test(ua)||(/Mac/i.test(navigator.platform||'')&&navigator.maxTouchPoints>1);
  const android=/Android/i.test(ua)||navigator.userAgentData?.platform==='Android';
  const mobile=ios||android||navigator.userAgentData?.mobile===true;
  // Detect known embedded browsers when signalled by UA; absence is not proof of an external browser.
  const embedded=/WhatsApp|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|Line\/|;\s*wv\)|\bwv\b/i.test(ua);
  const safari=ios&&/Safari\//i.test(ua)&&!/CriOS|FxiOS|EdgiOS|OPiOS|GSA|DuckDuckGo/i.test(ua)&&!embedded;
  const chromiumAndroid=android&&/Chrome\//i.test(ua)&&!embedded;
  const supported=window.isSecureContext&&/^https?:$/.test(location.protocol);
  const standaloneMedia=window.matchMedia('(display-mode: standalone)');
  const fullscreenMedia=window.matchMedia('(display-mode: fullscreen)');
  const minimalMedia=window.matchMedia('(display-mode: minimal-ui)');
  const narrow=window.matchMedia('(max-width: 720px)');
  const standalone=()=>navigator.standalone===true||standaloneMedia.matches||fullscreenMedia.matches||minimalMedia.matches;
  let deferred=null,dismissed=read(dismissedKey),installed=read(installedKey),
      attempted=false,busy=false,timer=null,mode='',revision=0;
  function eligible(){return supported&&!installed&&!standalone();}
  function hidden(el,value){if(el&&el.hidden!==value)el.hidden=value;}
  function hideBanner(){
    revision++;mode='';banner.hidden=true;
    if(timer!==null){clearTimeout(timer);timer=null;}
  }
  function markInstalled(){
    installed=true;deferred=null;write(installedKey,true);hideBanner();refresh();
  }
  function refresh(){
    const allowed=eligible(),phone=allowed&&mobile,hasAction=allowed&&(phone||!!deferred);
    desktop.classList.toggle('hidden',!allowed||!deferred);
    hidden(login,!hasAction);
    hidden(more,!phone);
    hidden(inline,!phone||!narrow.matches||!trigger?.hidden);
    if(!allowed)hideBanner();
  }
  function dismiss(){
    dismissed=true;write(dismissedKey,true);hideBanner();refresh();
  }
  function setBanner(next,heading,description,items,showAction,showCopy,closeLabel){
    revision++;mode=next;attempted=true;
    title.textContent=heading;text.textContent=description;
    steps.replaceChildren(...items.map(item=>{const li=document.createElement('li');li.textContent=item;return li;}));
    steps.hidden=!items.length;action.hidden=!showAction;
    action.textContent='Instalar aplicativo';copy.hidden=!showCopy;copy.textContent='Copiar link';
    copyField.hidden=true;copyField.value='';feedback.hidden=true;feedback.textContent='';
    later.textContent=closeLabel||'Agora não';banner.hidden=false;
  }
  function nativeOffer(){
    setBanner('native','Instale o XCMG CONNECT','Acesse a Turma D diretamente pela tela inicial.',[],true,false,'Agora não');
  }
  function instructions(){
    if(!eligible()||!mobile)return;
    if(embedded||(ios&&!safari)||(android&&!chromiumAndroid)){
      const browser=ios?'Safari':'Chrome';
      setBanner('external','Instale pelo '+browser,
        'Para instalar, abra o endereço no navegador do celular.',[
          'No menu do aplicativo, procure “Abrir no navegador”.',
          'Se não encontrar, copie o link e cole no '+browser+'.'
        ],false,true,'Agora não');
    }else if(ios){
      setBanner('ios','Adicionar à Tela de Início',
        'Instale o XCMG CONNECT pelo Safari.',[
          'Toque em Compartilhar (quadrado com seta para cima).',
          'Escolha “Adicionar à Tela de Início” e toque em Adicionar. Se aparecer “Abrir como App da Web”, mantenha ativado.'
        ],false,false,'Entendi');
    }else{
      setBanner('android','Adicionar à tela inicial',
        'Se a instalação direta não aparecer, use o menu do Chrome.',[
          'Toque nos três pontos (⋮).',
          'Escolha “Instalar app” ou “Adicionar à tela inicial” e confirme.'
        ],false,false,'Entendi');
    }
  }
  function promotion(){
    if(!eligible()||!mobile||dismissed||attempted||busy||!banner.hidden)return;
    if(deferred)nativeOffer();else instructions();
  }
  function schedule(){
    if(timer!==null||attempted||dismissed||!mobile||!eligible())return;
    timer=setTimeout(()=>{timer=null;promotion();},1200);
  }
  async function install(){
    if(!eligible()||busy)return;
    if(!deferred){instructions();return;}
    const event=deferred;deferred=null;busy=true;hideBanner();
    try{
      // Abrir a confirmação nativa diretamente no gesto de clique/toque.
      await event.prompt();
      const result=await event.userChoice;
      if(result?.outcome==='accepted')markInstalled();
      else dismiss();
    }catch(_){if(mobile&&eligible())instructions();}
    finally{busy=false;refresh();}
  }
  async function copyLink(){
    if(!eligible()||mode!=='external'||banner.hidden)return;
    const link=new URL('./',location.href).href, current=revision;
    try{
      if(!navigator.clipboard?.writeText)throw new Error('Clipboard indisponível');
      await navigator.clipboard.writeText(link);
      if(current!==revision)return;
      feedback.textContent='Link copiado. Cole no navegador do celular.';feedback.hidden=false;
    }catch(_){
      if(current!==revision)return;
      copyField.value=link;copyField.hidden=false;copyField.focus();copyField.select();
      feedback.textContent='Toque e segure o link para copiar.';feedback.hidden=false;
    }
  }
  function manual(){
    if(trigger?.getAttribute('aria-expanded')==='true')trigger.click();
    if(eligible())install();
  }
  action.addEventListener('click',install);
  copy.addEventListener('click',copyLink);
  later.addEventListener('click',dismiss);
  desktop.addEventListener('click',manual);
  [login,more,inline].filter(Boolean).forEach(btn=>btn.addEventListener('click',manual));
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    if(!supported||standalone())return;
    // A new eligibility event is reliable evidence that installation is available again.
    if(installed){installed=false;write(installedKey,false);}
    deferred=event;refresh();
    // If the prompt arrives after the fallback instructions, upgrade the visible card without a second invitation.
    if(!banner.hidden&&!busy&&mobile&&mode!=='native')nativeOffer();
    schedule();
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
