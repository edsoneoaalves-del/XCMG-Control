// Exercita o filtro e a renderização reais com dados fictícios, sem acesso ao Supabase.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/../js/app.js','utf8');
function extract(n){
 const i=src.indexOf('function '+n+'(');assert(i>=0,n);
 const j=src.slice(i+1).search(/\n(?:async )?function /);
 return j<0?src.slice(i):src.slice(i,i+1+j);
}
const ref='2026-12-22',els={dataPainel:{value:ref},painelProximasFerias:{hidden:true},listaProximasFerias:{innerHTML:''},totalProximasFerias:{textContent:''}};
const cols=Array.from({length:20},(_,i)=>({id:i+1,matricula:String(100+i+1),nome_completo:'Pessoa '+(i+1),status:i===11?'Desligado':'Ativo',funcao:'Operador'}));
function mk(id,st,inicio='2027-02-01',fim='2027-02-10',extra={}){
 const c=cols.find(x=>x.id===id)||{nome_completo:'Pessoa órfã',matricula:'999'};
 return {id:1000+id,colaborador_id:id,nome_completo:c.nome_completo,matricula:c.matricula,status_aprovacao:st,inicio,fim,origem:'aplicativo',...extra};
}
const rows=[
 mk(1,'APROVADO','2027-02-10','2027-03-01'),
 mk(2,'PROGRAMADO','2027-01-02','2027-01-11'),
 mk(3,'PRÉ-PROGRAMADO','2027-04-01','2027-04-10'),
 mk(4,'AGUARDANDO APROVAÇÃO RH','2027-01-01','2027-01-10'),
 mk(5,'APROVAÇÃO RH PENDENTE'),
 mk(6,'ALERTA PARA ENVIAR AO RH'),
 mk(7,'CANCELADO'),mk(8,'NÃO APROVADO'),mk(9,'REPROGRAMAR'),
 mk(10,'APROVADO','2026-12-20','2027-01-10'),
 mk(11,'REALIZADO','2026-12-01','2026-12-10'),
 mk(12,'APROVADO'),mk(999,'APROVADO'),
 mk(13,'APROVADO PELO RH','2027-01-01','2027-01-10',{origem:'planilha'}),
 mk(14,'PROGRAMADO PARCIAL','2027-02-01','2027-02-10',{origem:'planilha'}),
 mk(15,'REALIZADO','2027-04-01','2027-04-10'),
 mk(16,'PRÉ-PROGRAMADO','2027-04-01','2027-04-10',{origem:'registro'}),
 mk(2,'PROGRAMADO','2027-01-02','2027-01-11',{id:2002,atualizado_em:'2026-12-22'}),
 mk(17,'APROVADO','2027-02-11','2027-02-20'),
 mk(18,'APROVADO','2027-03-01','2027-03-10'),
 mk(19,'APROVADO','2027-03-11','2027-03-20'),
 mk(20,'APROVADO','2026-12-22','2026-12-31')
];
const ctx=vm.createContext({colaboradores:cols,programacaoFerias:rows,registros:[],feriasNuvemDisponivel:true,FERIAS_KEY:'official',hoje:()=>ref,$:id=>els[id],lerLocal:(k,d)=>d});
for(const n of ['normalizarTexto','organizarNome','dataBR','dataISOFlex','diferencaDiasISO','diasInclusivosISO','somarDiasInclusivosISO','feriasColaboradorAtivo','resolverColaboradorFerias','programacaoPertenceEfetivoAtivo','programacoesFeriasEfetivoAtivo','normalizarProgramacaoFerias','dadosEfetivoFerias','chaveProgramacaoFeriasCanonica','feriasMarleyRegistroAntigo','consolidarProgramacaoFeriasCanonica','statusPlanilhaParaApp','ehFeriasImportada','aprovacaoRHConfirmada','statusFeriasControle','nomeCompletoRegistro','escapar','reconstruirProgramacaoFeriasDosRegistros','proximasFerias','renderizarProximasFerias'])vm.runInContext(extract(n),ctx);
const ids=()=>Array.from(ctx.proximasFerias(ref),r=>r.colaborador_id);
const before=JSON.stringify(rows);
assert.deepEqual(ids(),[13,2,1,17,18,19]);
assert.equal(JSON.stringify(rows),before,'não altera o planejamento');
ctx.renderizarProximasFerias(ref);
assert.equal(els.totalProximasFerias.textContent,6);
assert.equal(els.painelProximasFerias.hidden,false);
assert.equal((els.listaProximasFerias.innerHTML.match(/vacation-alert-row /g)||[]).length,5);
assert.match(els.listaProximasFerias.innerHTML,/\+1 período\(s\) de férias programado\(s\)/);
assert.match(els.listaProximasFerias.innerHTML,/01\/01\/2027/);
assert.doesNotMatch(els.listaProximasFerias.innerHTML,/>Pessoa [3456789]</i);
rows.find(r=>r.colaborador_id===4).status_aprovacao='APROVADO';
assert.deepEqual(ids(),[13,4,2,1,17,18,19]);
ctx.renderizarProximasFerias(ref);
assert.equal(els.totalProximasFerias.textContent,7);
rows.find(r=>r.colaborador_id===4).status_aprovacao='AGUARDANDO APROVAÇÃO RH';
assert.deepEqual(ids(),[13,2,1,17,18,19]);
ctx.programacaoFerias=[];
ctx.renderizarProximasFerias(ref);
assert.equal(els.totalProximasFerias.textContent,0);
assert.match(els.listaProximasFerias.innerHTML,/Nenhum período de férias programado/);
assert.equal(ctx.proximasFerias('invalid').length,0);
console.log('OK v6.13.21: confirmação definitiva, exclusão de pré-programações/parciais, efetivo ativo, datas futuras, ordenação, deduplicação, contagem, atualização e estado vazio.');
