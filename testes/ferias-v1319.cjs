const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),VP=require('../js/ferias-planejamento.js');
const css=fs.readFileSync(__dirname+'/../css/style.css','utf8');
const src=fs.readFileSync(__dirname+'/../js/app.js','utf8'),html=fs.readFileSync(__dirname+'/../index.html','utf8');
function extract(n){const i=src.indexOf('function '+n+'('),j=src.indexOf('\nfunction ',i+1);assert(i>=0,n);return src.slice(i,j).split('\nasync function ')[0]}
const ref='2026-12-22',cols=[1,2,3,4,5,6].map(id=>({id,matricula:String(id),nome_completo:'Pessoa '+id,funcao:'Sinaleiro',turma:'D'}));
const mk=(id,ini,fim,st)=>({id,colaborador_id:id,nome_completo:'Pessoa '+id,matricula:String(id),funcao:'Sinaleiro',inicio:ini,fim,retorno:VP.add(fim,1),status_aprovacao:st,origem:'aplicativo'});
const rows=[mk(1,'2027-02-03','2027-03-04','PRÉ-PROGRAMADO'),mk(2,'2027-02-09','2027-03-10','APROVADO'),mk(3,'2026-12-20','2027-01-18','APROVADO'),mk(4,'2026-11-01','2026-11-30','APROVADO'),mk(5,'2026-11-01','2026-11-30','PRÉ-PROGRAMADO'),mk(6,'2028-01-01','2028-01-30','PRÉ-PROGRAMADO')];
const els=new Map();function el(id){if(!els.has(id)){const classes=new Set(id==='ferias'?['active']:[]);els.set(id,{id,value:id==='vpAno'?'2027':'',innerHTML:'',textContent:'',events:{},attrs:{},classList:{contains:n=>classes.has(n),toggle(n,b){if(b)classes.add(n);else classes.delete(n)},add:n=>classes.add(n)},setAttribute(n,v){this.attrs[n]=v},dispatchEvent(){},addEventListener(n,f){this.events[n]=f},querySelector:()=>({focus(){}})});}return els.get(id)}
const ciclo={inicio:'2025-07-01',fim:'2026-06-30',inicioConcessao:'2026-07-01',limite:'2027-06-30'};
const ctx=vm.createContext({VP,vpConfig:VP.regras(),vpTab:'planejamento',vpModoJanela:'planejamento',vpAnoPrevia:null,vpGravando:false,vpPreviaEditada:false,vpSugestoes:[],vpSemVaga:[],vpDetalheAberto:null,programacaoFerias:rows,vpCanceladas:[],colaboradores:cols,usuarioAtual:{administrador:true},programacoesFeriasEfetivoAtivo:()=>rows,programacaoPertenceEfetivoAtivo:()=>true,colaboradorDaProgramacaoFerias:r=>cols.find(c=>c.id===r.colaborador_id),consolidarProgramacaoFeriasCanonica:x=>x,normalizarProgramacaoFerias:x=>x,normalizarTexto:x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),dataISOFlex:x=>x||'',dataBR:x=>x||'',escapar:x=>String(x??''),hoje:()=>ref,diferencaDiasISO:(a,b)=>Math.round((new Date(b)-new Date(a))/86400000),diasInclusivosISO:(a,b)=>Math.round((new Date(b)-new Date(a))/86400000)+1,cicloRegistroFerias:()=>ciclo,resumoSaldoFerias:()=>({direito:30,saldo:0,faltas:0,abono:0,abonos:0,tamanhos:[30]}),temAbonoFerias:()=>false,vpPos:()=>1,vpFeriadoProximo:()=>'',temPermissao:()=>true,document:{querySelectorAll:()=>[],querySelector:()=>null},funcoesSelecionadasFerias:new Set(),Event:class{},exigirPermissao:()=>false,$:el,vpAtualizarSugestoes:()=>{},vpRegrasForm:()=>{},vpGerar:()=>{},vpExportarAno:()=>{},vpModoPlanejamento:()=>{},vpSelecionarTab:()=>{},vpSalvarRegras:()=>{},renderizarProgramacaoFerias:()=>{},vpRegistrarGozoHistorico:async()=>{},alterarStatusFerias:async(id,st)=>{rows.find(r=>String(r.id)===id).status_aprovacao=st;ctx.vpRender()},alert:()=>{}});
for(const n of ['statusPlanilhaParaApp','ehFeriasImportada','aprovacaoRHConfirmada','statusFeriasControle','diasAntecedenciaFerias','tipoConfirmacaoFerias','vpCategoriaConsulta','vpConsultaHistorica','vpHistoricoCompleto','vpFonteConsulta','vpPessoa','vpExistentes','vpTurma','vpAno','vpData','validarParcelasFerias','vpSalvasPlanejamento','vpValidarSalva','vpLinhaSalva','vpFiltrarSugestoes','vpMarcarExibidas','vpRender','vpInicializar','vpSelecionarTab','vpModoPlanejamento'])vm.runInContext(extract(n),ctx);
const counts=()=>Object.fromEntries([...el('vpResumo').innerHTML.matchAll(/<span>([^<]+)<\/span><strong>(\d+)<\/strong>/g)].map(m=>[m[1],Number(m[2])]));
ctx.vpInicializar();
ctx.vpSelecionarTab('planejamento');
assert.equal(el('ferias').attrs['data-ferias-view'],'planejamento');
assert.equal(el('btnExportarFeriasExcel').textContent,'Exportar ano');
assert.deepEqual(counts(),{'Pré-programados':0,'Fluxo RH':1,'Programados':1,'Em férias':0,'Realizados':0});
assert.match(el('vpPreview').innerHTML,/Férias já programadas na mesma função/);
assert.equal(el('vpJanela').classList.contains('hidden'),false);
el('vpAno').value='2028';ctx.vpRender();
assert.deepEqual(counts(),{'Pré-programados':1,'Fluxo RH':0,'Programados':0,'Em férias':0,'Realizados':0});
el('vpAno').value='2026';ctx.vpRender();
assert.deepEqual(counts(),{'Pré-programados':0,'Fluxo RH':1,'Programados':0,'Em férias':1,'Realizados':1});
ctx.vpModoPlanejamento('configuracoes');assert(el('vpAnoControle').classList.contains('hidden'));assert.equal(el('vpJanelaTitulo').textContent,'Regras do planejamento');
ctx.vpModoPlanejamento('planejamento');assert(!el('vpAnoControle').classList.contains('hidden'));assert.equal(el('vpJanelaTitulo').textContent,'Planejamento anual');
for(const tab of ['pendencias','historico','outros','programacoes']){
 ctx.vpSelecionarTab(tab);assert.equal(el('ferias').attrs['data-ferias-view'],tab);assert.equal(el('btnExportarFeriasExcel').textContent,'Exportar Excel');assert(el('vpJanela').classList.contains('hidden'));
}
ctx.vpSelecionarTab('planejamento');assert.equal(el('btnExportarFeriasExcel').textContent,'Exportar ano');
ctx.vpGravando=true;ctx.vpSelecionarTab('programacoes');assert.equal(el('ferias').attrs['data-ferias-view'],'planejamento');
assert.equal((html.match(/id="btnExportarFeriasExcel"/g)||[]).length,1);assert.doesNotMatch(html,/id="vpExportar"/);
assert.match(src,/function exportarFeriasExcel\(\)\{if\(vpTab==='planejamento'\)return vpExportarAno\(\)/);
assert.match(css,/#ferias:not\(\[data-ferias-view="programacoes"\]\) \.vacation-kpis\{display:none!important/);
assert.match(css,/@container ferias-layout \(max-width: 860px\)/);
assert.match(css,/@container ferias-layout \(max-width: 560px\)/);
assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.equal((html.match(/id="vpAno"/g)||[]).length,1);
console.log('OK v6.13.19: indicadores anuais exclusivos, anos independentes, alternância das abas, exportação unificada, regras, bloqueio durante gravação e contrato do CSS responsivo.');
