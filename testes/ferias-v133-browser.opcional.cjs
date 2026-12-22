// Teste de regressão com DOM real; execute com Playwright/Chromium disponíveis.
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const src=fs.readFileSync(__dirname+'/../js/app.js','utf8'),html=fs.readFileSync(__dirname+'/../index.html','utf8');
function extract(n){const i=src.indexOf('function '+n+'('),j=src.indexOf('\nfunction ',i+1);return src.slice(i,j).split('\nasync function ')[0]}
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage();
 const form=html.match(/<select id="feriasAbono">[\s\S]*?<\/select>/)[0];
 await page.setContent(form+'<input id="feriasFaltas" value="0"><input id="feriasDireito"><input id="feriasDias" value="20"><div id="resumoSaldoFeriasCadastro"></div><button id="btnCorrigirAbonoFerias">Salvar correção</button>');
 await page.addScriptTag({content:`
 const $=id=>document.getElementById(id),colaborador={id:1},ciclo={inicio:'2025-07-02',limite:'2027-07-01'};
 let r={id:7,colaborador_id:1,inicio:'2026-12-22',fim:'2027-01-10',abono:'NÃO',status_aprovacao:'APROVADO'};
 let programacaoFerias=[r],editandoFeriasId=7,usuarioAtual={nome:'Teste'},direitosFeriasOnline=true,vpSugestoes=[{colaborador_id:1,periodo:ciclo.inicio}],vpSemVaga=[],calls=[],msgs=[];
 const colaboradorFeriasSelecionado=()=>colaborador,cicloFormularioFerias=()=>ciclo,programacaoPertenceEfetivoAtivo=()=>true,statusFeriasControle=()=> 'EM FÉRIAS',hoje=()=> '2026-12-22',exigirPermissao=()=>true,estaOnline=()=>true,faltasCicloFerias=()=>0,temAbonoFerias=r=>r.abono==='SIM',resumoSaldoFerias=(c,z,id,f)=>({direito:30,abonos:0,abono:0,saldo:30,gozados:0,tamanhos:[]}),diasInclusivosISO=()=>20,dataBR=x=>x,escapar=x=>String(x);
 const db={rpc:async(n,p)=>{calls.push({n,p});r.abono=p.p_abono?'SIM':'NÃO';return{error:null}}};
 const limparFormFerias=()=>{},carregarProgramacaoFeriasNuvem=async()=>{},renderizarProgramacaoFerias=()=>{},atualizarDashboard=()=>{},vpRender=()=>{};
 window.alert=x=>msgs.push(x);window.prompt=()=> 'Comprovado pelo RH';window.confirm=x=>{msgs.push(x);return true};
 ${extract('validarParcelasFerias')}
 ${extract('atualizarSaldoFeriasFormulario')}
 async ${extract('corrigirAbonoFerias')}
 $('feriasAbono').addEventListener('change',atualizarSaldoFeriasFormulario);$('btnCorrigirAbonoFerias').addEventListener('click',corrigirAbonoFerias);atualizarSaldoFeriasFormulario();
 `});
 await page.selectOption('#feriasAbono','SIM');
 const estado=await page.evaluate(()=>({valor:$('feriasAbono').value,rotulo:$('feriasAbono').selectedOptions[0].textContent,resumo:$('resumoSaldoFeriasCadastro').textContent}));
 assert.equal(estado.valor,'SIM');assert.equal(estado.rotulo,'SIM — 10 dias');assert.match(estado.resumo,/Abono total: 10 dias/);assert.match(estado.resumo,/Saldo após programação: 0 dias/);
 await page.click('#btnCorrigirAbonoFerias');
 await page.waitForFunction(()=>calls.length===1&&msgs.some(m=>m.startsWith('Abono corrigido.')));
 const salvo=await page.evaluate(()=>({call:calls[0],r,previa:vpSugestoes,msgs}));
 assert.equal(salvo.call.n,'xcmg_ferias_corrigir_abono_v132');assert.equal(salvo.call.p.p_abono,true);assert.equal(salvo.call.p.p_abono_anterior,false);assert.equal(salvo.r.inicio,'2026-12-22');assert.equal(salvo.r.fim,'2027-01-10');assert.equal(salvo.r.status_aprovacao,'APROVADO');assert.equal(salvo.previa.length,0);
 await page.evaluate(()=>{$('feriasAbono').value=temAbonoFerias(r)?'SIM':'NÃO';atualizarSaldoFeriasFormulario()});
 assert.equal(await page.locator('#feriasAbono').inputValue(),'SIM');
 await page.selectOption('#feriasAbono','NÃO');assert.match(await page.locator('#resumoSaldoFeriasCadastro').textContent(),/Saldo após programação: 10 dias/);
 await page.click('#btnCorrigirAbonoFerias');await page.waitForFunction(()=>calls.length===2);assert.equal(await page.evaluate(()=>calls[1].p.p_abono),false);
 console.log('OK v133 Chromium: seleção real, resumo SIM/NÃO, envio RPC simulado, reabertura e remoção de saldo obsoleto.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
