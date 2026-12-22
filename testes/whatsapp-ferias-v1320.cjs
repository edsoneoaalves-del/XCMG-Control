// Exercita as funções reais da versão, com dados fictícios; não utiliza Supabase.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/../js/app.js','utf8');
function extract(n){
 const i=src.indexOf('function '+n+'(');
 assert(i>=0,n);
 const j=src.slice(i+1).search(/\n(?:async )?function /);
 return j<0?src.slice(i):src.slice(i,i+1+j);
}
const ref='2026-12-22',els={waDataInicio:{value:ref},waDataFim:{value:ref},dataPainel:{value:ref}};
let selecionados=['Férias','Atestado','Desligamento','Folga compensada'];
const cols=[
 {id:1,nome_completo:'Pessoa Confirmada',matricula:'101',status:'Ativo',funcao:'OPERADOR DE GUINDASTE',area:'USINA'},
 {id:2,nome_completo:'Pessoa Desligada',matricula:'102',status:'Desligado'},
 {id:3,nome_completo:'Pessoa Previa',matricula:'103',status:'Ativo'},
 {id:4,nome_completo:'Pessoa Pendente',matricula:'104',status:'Ativo'},
 {id:5,nome_completo:'Pessoa Cancelada',matricula:'105',status:'Ativo'},
 {id:6,nome_completo:'Pessoa Futura',matricula:'106',status:'Ativo'},
 {id:7,nome_completo:'Pessoa Realizada',matricula:'107',status:'Ativo'},
 {id:8,nome_completo:'Pessoa Manual',matricula:'108',status:'Ativo'},
 {id:9,nome_completo:'Pessoa Sem Status',matricula:'109'},
 {id:10,nome_completo:'Pessoa Parcial',matricula:'110',status:'Ativo'},
 {id:11,nome_completo:'Pessoa Reprogramada',matricula:'111',status:'Ativo'},
 {id:12,nome_completo:'Pessoa Nao Aprovada',matricula:'112',status:'Ativo'}
];
function mk(id,st,de='2026-12-04',ate='2026-12-23'){
 const c=cols.find(x=>x.id===id)||{nome_completo:'Pessoa Fora Do Efetivo',matricula:'999'};
 return {id:1000+id,colaborador_id:id,nome_completo:c.nome_completo,matricula:c.matricula,status_aprovacao:st,inicio:de,fim:ate,origem:'aplicativo'};
}
const registros=[
 {...mk(8,'APROVADO'),tipo:'Férias',descricao:'Registro antigo sem programação oficial'},
 {...mk(99,'APROVADO'),tipo:'Férias'},
 {...mk(1,'APROVADO'),tipo:'Férias',descricao:'Férias programadas'},
 {...mk(5,'APROVADO'),tipo:'Férias',descricao:'Registro manual antigo cancelado no módulo Férias'},
 {...mk(2,''),tipo:'Desligamento',motivo:'Desligamento'},
 {...mk(1,''),tipo:'Atestado',motivo:'Atestado Médico'},
 {...mk(1,''),tipo:'Folga compensada',categoria:'Férias',motivo:'Folga compensada'}
];
const rows=[
 mk(1,'APROVADO'), {...mk(1,'APROVADO'),id:2001,atualizado_em:'2026-12-05'},
 mk(2,'APROVADO'),mk(3,'PRÉ-PROGRAMADO'),mk(4,'APROVAÇÃO RH PENDENTE'),
 mk(5,'CANCELADO'),mk(99,'APROVADO'),mk(9,'APROVADO'),mk(10,'AGUARDANDO APROVAÇÃO RH'),
 mk(11,'REPROGRAMAR'),mk(12,'NÃO APROVADO'),mk(6,'PROGRAMADO','2027-01-01','2027-01-20'),
 mk(7,'REALIZADO','2026-12-01','2026-12-10')
];
const cache=new Map();
const ctx=vm.createContext({
 colaboradores:cols,registros,programacaoFerias:rows,config:{turma:'D'},feriasNuvemDisponivel:false,FERIAS_KEY:'official',
 hoje:()=>ref,$:id=>els[id],document:{querySelectorAll:()=>selecionados.map(value=>({value}))},
 lerLocal:(k,d)=>cache.has(k)?cache.get(k):d,gravarLocal:(k,v)=>cache.set(k,v),
 localStorage:{length:1,key:()=> 'legacy_programacao_ferias',getItem:()=>JSON.stringify([mk(1,'APROVADO')])}
});
for(const n of ['normalizarTexto','organizarNome','dataBR','dataISOFlex','diferencaDiasISO','diasInclusivosISO','somarDiasInclusivosISO','ehRegistroFerias','ehEspelhoProgramacaoFerias','registrosManuais','feriasColaboradorAtivo','resolverColaboradorFerias','programacaoPertenceEfetivoAtivo','programacoesFeriasEfetivoAtivo','normalizarProgramacaoFerias','dadosEfetivoFerias','chaveProgramacaoFerias','chaveProgramacaoFeriasCanonica','feriasMarleyRegistroAntigo','consolidarProgramacaoFeriasCanonica','statusPlanilhaParaApp','ehFeriasImportada','aprovacaoRHConfirmada','statusFeriasControle','programacaoComoRegistro','identidadePessoa','chavePessoaPeriodo','deduplicarRegistros','ehAtestadoMedicoWhatsApp','ehFaltaMaoObraRegistro','nomeCompletoRegistro','campoMensagemWhatsApp','turmaMensagemWhatsApp','colaboradorMensagemWhatsApp','abreviarFuncaoWhatsApp','detalhesProfissionaisMensagemWhatsApp','feriasWhatsAppNoPeriodo','dadosWhatsApp','formatarMensagemWhatsApp','carregarProgramacaoFeriasLocal','salvarProgramacaoFerias','reconstruirProgramacaoFeriasDosRegistros'])vm.runInContext(extract(n),ctx);
const itens=cat=>Array.from(ctx.dadosWhatsApp().grupos.find(g=>g.cat===cat).itens);
assert.deepEqual(itens('Férias').map(x=>x.colaborador_id),[1]);
assert.equal(itens('Férias')[0].origem_programacao,true);
assert.equal(itens('Atestado').length,1);
assert.equal(itens('Desligamento').length,1); // histórico de outras categorias não é filtrado pelo efetivo
assert.equal(itens('Folga compensada').length,1);
const msg=ctx.formatarMensagemWhatsApp(ctx.dadosWhatsApp());
assert.match(msg,/\*FÉRIAS \(1\)\*/);
assert.match(msg,/\*1\. Pessoa Confirmada\*/);
assert.match(msg,/Op\. Guindaste \| USINA/);
assert.match(msg,/04\/12 a 23\/12 \| 20 dias/);
assert.doesNotMatch(msg,/Pessoa Fora Do Efetivo|Pessoa Manual|Pessoa Previa|Pessoa Pendente|Pessoa Cancelada/);
// Um intervalo amplo inclui férias realizadas que intersectam o filtro, não só vigentes hoje.
els.waDataInicio.value='2026-12-01';els.waDataFim.value='2027-01-02';
assert.deepEqual(itens('Férias').map(x=>x.colaborador_id),[6,1,7]);
els.waDataInicio.value='2026-12-24';els.waDataFim.value='2026-12-31';
assert.equal(itens('Férias').length,0);
els.waDataInicio.value=ref;els.waDataFim.value=ref;
selecionados=['Atestado'];assert.equal(ctx.dadosWhatsApp().unicos.length,1);
// Listas oficiais vazias não podem ser preenchidas com ocorrências/espelhos ou cache legado.
selecionados=['Férias'];
ctx.programacaoFerias=[];ctx.feriasNuvemDisponivel=true;cache.set('official',[]);
assert.equal(ctx.reconstruirProgramacaoFeriasDosRegistros().length,0);
ctx.feriasNuvemDisponivel=false;
assert.equal(ctx.carregarProgramacaoFeriasLocal().length,0);
assert.equal(ctx.reconstruirProgramacaoFeriasDosRegistros().length,0);
assert.equal(itens('Férias').length,0);
// Recuperação legada só na falta de uma chave oficial (instalações antigas).
cache.delete('official');
assert.equal(ctx.carregarProgramacaoFeriasLocal().length,1);
console.log('OK v6.13.20: efetivo ativo, confirmação RH, cancelamento, períodos, exclusão de órfãos/espelhos, deduplicação, conteúdo WhatsApp, outros motivos preservados e cache oficial vazio protegido.');
