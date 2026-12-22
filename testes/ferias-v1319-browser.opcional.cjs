// Testes de layout em Chromium com o HTML/CSS e os renderizadores reais (dados fictícios, sem acesso ao Supabase).
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=__dirname+'/..',src=fs.readFileSync(root+'/js/app.js','utf8'),css=fs.readFileSync(root+'/css/style.css','utf8'),engine=fs.readFileSync(root+'/js/ferias-planejamento.js','utf8');
const html=fs.readFileSync(root+'/index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
function extract(n){const i=src.indexOf('function '+n+'('),j=src.indexOf('\nfunction ',i+1);assert(i>=0,n);return src.slice(i,j).split('\nasync function ')[0]}
const functions=['statusPlanilhaParaApp','ehFeriasImportada','aprovacaoRHConfirmada','statusFeriasControle','diasAntecedenciaFerias','tipoConfirmacaoFerias','vpCategoriaConsulta','vpConsultaHistorica','vpHistoricoCompleto','vpFonteConsulta','vpPessoa','vpExistentes','vpTurma','vpAno','vpData','validarParcelasFerias','vpSalvasPlanejamento','vpValidarSalva','vpLinhaSalva','vpFiltrarSugestoes','vpMarcarExibidas','vpRender','vpModoPlanejamento','vpSelecionarTab','vpInicializar'];
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.setContent(html);await page.addStyleTag({content:css});await page.addScriptTag({content:engine});
 await page.addScriptTag({content:`
 const $=id=>document.getElementById(id),VP=XCMGFeriasPlanejamento,hoje=()=> '2026-12-22',ref=hoje();
 $('loginScreen').classList.add('hidden');$('appShell').classList.remove('hidden');document.querySelectorAll('.page').forEach(x=>x.classList.remove('active'));$('ferias').classList.add('active');
 const nomes=['Alexandre de Oliveira dos Santos Pereira','Juliana Ferreira de Souza','Carlos Alberto de Santana','Bruno de Souza','Mariana Teixeira','Patrícia Ribeiro','Guilherme da Silva','Antônio Marques'];
 const colaboradores=nomes.map((nome_completo,i)=>({id:i+1,nome_completo,matricula:String(100+i),funcao:i<3?'OPERADOR DE CAMINHÃO TIPO MUNC':'TÉCNICO DE PROGRAMAÇÃO',turma:'D'}));
 const mk=(id,inicio,status_aprovacao)=>({id,colaborador_id:id,nome_completo:nomes[id-1],matricula:String(99+id),funcao:colaboradores[id-1].funcao,inicio,fim:VP.add(inicio,29),retorno:VP.add(inicio,30),status_aprovacao,origem:'aplicativo',dias:30});
 const rows=[mk(1,'2027-03-01','PRÉ-PROGRAMADO'),mk(2,'2027-03-14','APROVADO'),mk(3,'2027-03-02','AGUARDANDO APROVAÇÃO RH'),mk(4,'2028-04-01','PRÉ-PROGRAMADO'),mk(5,'2026-12-12','APROVADO'),mk(6,'2026-01-12','APROVADO'),mk(7,'2026-03-12','PRÉ-PROGRAMADO')];
 let vpTab='programacoes',vpModoJanela='planejamento',vpAnoPrevia=null,vpGravando=false,vpPreviaEditada=false,vpSugestoes=[],vpSemVaga=[],vpDetalheAberto=null;
 const vpConfig=VP.regras(),vpCanceladas=[],programacaoFerias=rows,usuarioAtual={administrador:true},funcoesSelecionadasFerias=new Set(),ciclo={inicio:'2025-07-01',fim:'2026-06-30',inicioConcessao:'2026-07-01',limite:'2029-06-30'};
 const programacoesFeriasEfetivoAtivo=()=>rows,programacaoPertenceEfetivoAtivo=()=>true,colaboradorDaProgramacaoFerias=r=>colaboradores.find(c=>c.id===r.colaborador_id),consolidarProgramacaoFeriasCanonica=x=>x,normalizarProgramacaoFerias=x=>x,normalizarTexto=x=>String(x??'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase(),dataISOFlex=x=>x||'',dataBR=x=>x?x.split('-').reverse().join('/'):'',escapar=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),diferencaDiasISO=(a,b)=>Math.round((new Date(b)-new Date(a))/86400000),diasInclusivosISO=(a,b)=>diferencaDiasISO(a,b)+1,cicloRegistroFerias=()=>ciclo,resumoSaldoFerias=()=>({direito:30,saldo:0,faltas:0,abono:0,abonos:0,tamanhos:[30]}),temAbonoFerias=()=>false,vpPos=()=>1,vpFeriadoProximo=()=>'',temPermissao=()=>true,vpAtualizarSugestoes=()=>{},vpRegrasForm=()=>{},vpGerar=ano=>{vpAnoPrevia=ano},vpSalvarRegras=async()=>{},renderizarProgramacaoFerias=()=>{},vpRegistrarGozoHistorico=async()=>{},alterarStatusFerias=async()=>{},editarProgramacaoFerias=()=>{},iniciarProgramacaoColaborador=()=>{},vpCalAbrir=()=>{},vpSalvarPrevia=async()=>{};
 ${functions.map(extract).join('\n')}
 vpInicializar();
 vpSelecionarTab('planejamento');
 `});
 const counts=()=>page.locator('#vpResumo .vp-stat').evaluateAll(es=>es.map(e=>[e.querySelector('span').textContent,+e.querySelector('strong').textContent]));
 assert.deepEqual(await counts(),[['Pré-programados',1],['Fluxo RH',1],['Programados',1],['Em férias',0],['Realizados',0]]);
 assert.equal(await page.locator('.vacation-kpis').isVisible(),false);
 assert.equal(await page.locator('#btnExportarFeriasExcel').textContent(),'Exportar ano');
 assert.equal(await page.locator('#vpPreview .vp-saved-row').count(),2);
 assert.match(await page.locator('#vpPreview').innerText(),/Férias já programadas na mesma função/);
 for(const width of [1440,1024,768,430,390,320]){
   await page.setViewportSize({width,height:900});
   const geom=await page.evaluate(()=>{
    const pane=document.querySelector('#ferias .vacation-manager-layout'),table=document.querySelector('#vpPreview table'),row=document.querySelector('#vpPreview .vp-saved-row'),p=pane.getBoundingClientRect(),t=table.getBoundingClientRect();
    const visible=[...pane.querySelectorAll('#vpJanela button,#vpJanela input,#vpJanela select,.vp-tabs button,.vacation-heading-actions button')].filter(e=>e.getClientRects().length&&!e.closest('#vpDistribuicao'));
    const out=visible.filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>p.right+2||r.left<p.left-2||e.scrollWidth>e.clientWidth+3&&e.tagName==='BUTTON')}).map(e=>[e.id||e.textContent.trim(),e.getBoundingClientRect().right,e.scrollWidth,e.clientWidth]);
    return {width:innerWidth,pane:p.width,table:t.width,mode:getComputedStyle(row).display,out,scroll:document.documentElement.scrollWidth};
   });
   console.log(geom);
   assert(geom.table<=geom.pane+1,'Tabela excede o painel em '+width);
   assert.equal(geom.out.length,0,'Controles extrapolados em '+width+': '+JSON.stringify(geom.out));
   assert(geom.scroll<=width+1,'Rolagem horizontal da página em '+width);
   assert.equal(geom.mode,geom.pane>890?'table-row':'grid');
   if(process.env.VP_SCREENSHOTS&&[1440,390,320].includes(width))await page.screenshot({path:process.env.VP_SCREENSHOTS+'/ferias-'+width+'.png',fullPage:false});
 }
 await page.locator('#vpAno').fill('2028');await page.locator('#vpAno').press('Enter');
 assert.deepEqual(await counts(),[['Pré-programados',1],['Fluxo RH',0],['Programados',0],['Em férias',0],['Realizados',0]]);
 await page.locator('#vpAno').fill('2026');await page.locator('#vpAno').press('Enter');assert.deepEqual(await counts(),[['Pré-programados',0],['Fluxo RH',1],['Programados',0],['Em férias',1],['Realizados',1]]);
 await page.locator('[data-vp-tab="pendencias"]').click();assert.equal(await page.locator('.vacation-kpis').isVisible(),false);assert.equal(await page.locator('#vpPendencias').isVisible(),true);
 await page.locator('[data-vp-tab="historico"]').click();assert.equal(await page.locator('.vacation-kpis').isVisible(),false);
 await page.locator('[data-vp-tab="programacoes"]').click();assert.equal(await page.locator('.vacation-kpis').isVisible(),true);assert.equal(await page.locator('#btnExportarFeriasExcel').textContent(),'Exportar Excel');
 await page.locator('[data-vp-tab="planejamento"]').click();await page.locator('#vpAbrirRegras').click();assert.equal(await page.locator('#vpAnoControle').isVisible(),false);await page.locator('#vpAbrirRegras').click();assert.equal(await page.locator('#vpAnoControle').isVisible(),true);
 console.log('OK v6.13.19 Chromium: layout desktop/tablet/celular, indicadores exclusivos, filtro de ano, alternância de abas e regras.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
