/* XCMG Control 6.12.95 — motor puro de planejamento: nunca grava no banco. */
(function(root){
'use strict';
const grupos={empilhadeira:'Empilhadeira',prancha:'Prancha',seguranca:'Técnico de segurança',supervisor:'Supervisor',rigger:'Rigger',sinaleiro:'Sinaleiro de carga',guindaste:'Guindaste',munck:'Munck',outros:'Demais funções'};
const padrao={inicio:1,fim:31,primeiro:true,excecaoGuindaste:2,limites:{empilhadeira:1,prancha:1,seguranca:1,supervisor:1,rigger:1,sinaleiro:1,guindaste:1,munck:2,outros:0}};
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function grupo(v){v=norm(v);if(v.includes('empilhadeira'))return'empilhadeira';if(v.includes('prancha'))return'prancha';if(v.includes('seguranca'))return'seguranca';if(v.includes('supervisor'))return'supervisor';if(/rigg?er|ringger|rinnger/.test(v))return'rigger';if(v.includes('sinaleir'))return'sinaleiro';if(/mun(c|k)|munck/.test(v))return'munck';if(v.includes('guindaste'))return'guindaste';return'outros'}
function regras(v={}){v=v||{};const int=(x,d,min,max)=>Number.isInteger(Number(x))&&x!==null&&x!==''&&Number(x)>=min&&Number(x)<=max?Number(x):d;const inicio=int(v.inicio,padrao.inicio,1,31),fim=int(v.fim,padrao.fim,inicio,31),limites={};for(const k of Object.keys(grupos))limites[k]=int(v.limites?.[k],padrao.limites[k],0,100);return{inicio:1,fim:31,primeiro:typeof v.primeiro==='boolean'?v.primeiro:true,excecaoGuindaste:Math.max(limites.guindaste,int(v.excecaoGuindaste,2,0,100)),limites}}
function add(iso,n){const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
const max=(...a)=>a.sort().at(-1), min=(...a)=>a.sort()[0];
function sobrepoe(a,b){return a.inicio<=b.fim&&a.fim>=b.inicio}
function pessoa(r){return String(r.pessoa||r.colaborador_id||r.matricula||r.nome_completo||r.nome||'')}
function familia(r){return r.grupo||grupo(r.funcao_colaborador||r.funcao)}
// Férias já confirmadas (Programações), nunca previsões ou fluxo RH.
function conflitosProgramados(item,rows){
 const f=norm(item.funcao_colaborador||item.funcao).replace(/\s+/g,' '),g=familia(item);
 if(!item.inicio||!item.fim||item.fim<item.inicio||(!f&&g==='outros'))return[];
 const id=pessoa(item);
 return ativos(rows).filter(r=>{
  const st=norm(r.status||r.status_aprovacao),rf=norm(r.funcao_colaborador||r.funcao).replace(/\s+/g,' '),rg=familia(r);
  return ['programado','aprovado','aprovado pelo rh','em ferias'].includes(st)
   &&!(id&&pessoa(r)===id)&&!(item.id!=null&&r.id!=null&&String(r.id)===String(item.id))
   &&((f&&rf===f)||(g!=='outros'&&rg===g))&&sobrepoe(r,item);
 }).sort((a,b)=>a.inicio.localeCompare(b.inicio)||String(a.nome||a.nome_completo||'').localeCompare(String(b.nome||b.nome_completo||''),'pt-BR'));
}
function alertasProgramados(item,rows){
 const br=d=>String(d).split('-').reverse().join('/');
 return conflitosProgramados(item,rows).map(r=>'⚠ Férias já programadas na mesma função: '+(r.nome||r.nome_completo||'Colaborador')+' — '+(r.funcao_colaborador||r.funcao||grupos[familia(r)]||'Função')+' ('+br(r.inicio)+' a '+br(r.fim)+').');
}
function ativos(rows){return rows.filter(r=>r.inicio&&r.fim&&!['cancelado','nao aprovado','reprogramar'].includes(norm(r.status_aprovacao||r.status)))}
// Uma programação já salva no ano tem prioridade sobre qualquer nova sugestão automática.
function programadaNoAno(rows,c,ano){const id=pessoa(c);return ano&&id?ativos(rows).find(r=>pessoa(r)===id&&r.inicio.slice(0,4)===String(ano)):null}
// Ano operacional para a pré-programação automática, independente do ano consultado.
function proximoAno(ref){return Number(String(ref).slice(0,4))+1}
function automaticoNoAno(ano,ref){return Number(ano)===proximoAno(ref)}
function contarPreProgramadosProximoAno(rows,situacoes,ref){
 const ano=String(proximoAno(ref));
 return rows.filter((r,i)=>String(r.inicio||'').slice(0,4)===ano&&situacoes[i]==='PRÉ-PROGRAMADO').length;
}
function contagem(rows,g,mes){return new Set(ativos(rows).filter(r=>familia(r)===g&&r.inicio.slice(0,7)===mes).map(pessoa)).size}
function pico(rows,g,inicio,fim){const rr=ativos(rows).filter(r=>familia(r)===g&&sobrepoe(r,{inicio,fim}));let n=0;for(let d=inicio;d<=fim;d=add(d,1)){n=Math.max(n,new Set(rr.filter(r=>r.inicio<=d&&r.fim>=d).map(pessoa)).size)}return n}
function avaliar(item,rows,cfg,work){
 const errors=[],alerts=[],dias=Number(item.dias),g=familia(item);
 if(!item.inicio||!Number.isInteger(dias)||dias<1||dias>30)return{errors:['Informe data e dias válidos.'],alerts};
 let fim;try{fim=add(item.inicio,dias-1)}catch{return{errors:['Data inválida.'],alerts}}
 if(item.inicio<item.minimo||fim>item.limite)errors.push('Fora do período disponível/concessivo.');
 if(!work(item.inicio,item.turma))errors.push('Início em folga ou turma inválida.');
 if(dias>item.saldo)errors.push('Dias acima do saldo.');
 const candidato={...item,fim};const outros=ativos(rows).filter(r=>r.chave!==item.chave||!item.chave);
 if(outros.some(r=>pessoa(r)===pessoa(item)&&sobrepoe(r,candidato)))errors.push('Sobreposição para o mesmo colaborador.');

 const alertasConflito=alertasProgramados(candidato,outros);alerts.push(...alertasConflito);
 if(cfg.primeiro&&work(item.inicio,item.turma)!==1)alerts.push('Não é o primeiro dia de trabalho.');
 const conjunto=[...outros,candidato],n=contagem(conjunto,g,item.inicio.slice(0,7)),p=pico(conjunto,g,item.inicio,fim),lim=cfg.limites[g];
 if(g==='guindaste'&&lim&&Math.max(n,p)>lim&&Math.max(n,p)<=cfg.excecaoGuindaste)alerts.push('Exceção de guindaste.');
 return{errors,alerts,fim,retorno:add(fim,1),n,p,conflitosProgramados:alertasConflito.length};
}
function gerar({ano,candidatos,existentes,config,work,hoje}){
 const cfg=regras(config),rows=ativos(existentes).slice(),sugestoes=[],semVaga=[];
 const ordenar=candidatos.slice().sort((a,b)=>a.limite.localeCompare(b.limite)||a.minimo.localeCompare(b.minimo)||String(a.nome).localeCompare(String(b.nome),'pt-BR'));
 for(const c of ordenar){
  const existente=programadaNoAno(rows,c,ano);
  if(existente){
   // Abertura de outro ciclo, sem urgência, fica para o planejamento do ano seguinte.
   // Saldo do mesmo ciclo ou vencimento neste ano requer acompanhamento manual.
   if(c.fracionado||c.tamanhos?.length||c.limite<=ano+'-12-31')semVaga.push({...c,tipoRevisao:'programado',motivo:'Já possui programação no ano ('+existente.inicio.split('-').reverse().join('/')+'). Saldo pendente: '+c.saldo+' dia(s); limite: '+c.limite.split('-').reverse().join('/')+'. Revisar manualmente.'});
   continue;
  }
  const inicioMin=max(c.minimo,ano+'-01-01',add(hoje,1)),fimMax=min(ano+'-12-31',c.limite);
  const g=familia(c),diaMax=cfg.fim,lim=cfg.limites[g];
  let melhor=null;
  if(c.saldo>0&&c.saldo<=30&&c.turma&&inicioMin<=fimMax){
   // Preferência de uma pessoa por mês em toda a janela; exceção de guindaste só numa segunda busca.
   const opcoes=[];
   for(let d=inicioMin;d<=fimMax;d=add(d,1)){
    const pos=work(d,c.turma);if(!pos)continue;
    const item={...c,inicio:d,dias:c.saldo,grupo:g};const a=avaliar(item,rows,cfg,work);
    if(a.errors.length)continue;
    const excesso=lim?Math.max(0,Math.max(a.n,a.p)-lim):0;
    const score=[a.conflitosProgramados,excesso, cfg.primeiro&&pos!==1?1:0, d<add(hoje,60)?1:0, a.n+a.p];
    opcoes.push({item,a,score});
   }
   opcoes.sort((x,y)=>{for(let i=0;i<x.score.length;i++)if(x.score[i]!==y.score[i])return x.score[i]-y.score[i];return x.item.inicio.localeCompare(y.item.inicio)});
   if(opcoes.length){const {item,a}=opcoes[0];melhor={...item,fim:a.fim,retorno:a.retorno,alerts:a.alerts};}
  }
  if(melhor){sugestoes.push(melhor);rows.push(melhor)}else semVaga.push({...c,tipoRevisao:c.limite<inicioMin||!c.turma?'revisao':'sem-vaga',motivo:c.limite<inicioMin?'Prazo concessivo vencido ou fora do ano.':!c.turma?'Turma inválida.':'Sem data válida dentro do prazo concessivo e da escala.'});
 }
 return{sugestoes,semVaga};
}
const api={grupos,padrao,regras,grupo,add,sobrepoe,pessoa,familia,ativos,conflitosProgramados,alertasProgramados,programadaNoAno,proximoAno,automaticoNoAno,contarPreProgramadosProximoAno,contagem,pico,avaliar,gerar};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.XCMGFeriasPlanejamento=api;
})(typeof globalThis!=='undefined'?globalThis:this);
