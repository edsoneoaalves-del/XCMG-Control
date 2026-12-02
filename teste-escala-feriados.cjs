const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const s=fs.readFileSync(__dirname+'/js/app.js','utf8');
const nodes={escalaCalendario:{},escalaFeriadoSelecionado:{},filtroTurmaEscala:{value:'TODAS'}};
const ctx=vm.createContext({nodes,document:{querySelectorAll:()=>[]}});
vm.runInContext(`const $=id=>nodes[id],escapar=s=>s,dataBR=s=>s.split('-').reverse().join('/');let escalaMesAtual={ano:2027,mes:3},escalaDataSelecionada='2027-04-21';`+s.slice(s.indexOf('const ESCALA_BASE_ISO='),s.indexOf('// v6.10.85 — Homem × Frota')).replace(/let escalaMesAtual[^;]*;/g,'').replace(/let escalaDataSelecionada[^;]*;/g,'')+s.slice(s.indexOf('function asoAdd('),s.indexOf('function asoExpiry(')),ctx);
vm.runInContext('renderizarEscala()',ctx);
assert.match(nodes.escalaCalendario.innerHTML,/schedule-holiday[^>]*data-date="2027-04-21"[^>]*Tiradentes/);
assert.equal(nodes.escalaFeriadoSelecionado.hidden,false);
assert.match(nodes.escalaFeriadoSelecionado.textContent,/Tiradentes/);
vm.runInContext("atualizarResumoEscala('2027-04-22')",ctx);assert.equal(nodes.escalaFeriadoSelecionado.hidden,true);
for(const turma of ['A','B','C','D']){nodes.filtroTurmaEscala.value=turma;vm.runInContext('renderizarEscala()',ctx);assert.match(nodes.escalaCalendario.innerHTML,/schedule-holiday[^>]*data-date="2027-04-21"/);}
console.log('PASS calendário, feriado selecionado, filtros de turma');

vm.runInContext("escalaMesAtual={ano:2027,mes:7};renderizarEscala()",ctx);assert.match(nodes.escalaCalendario.innerHTML,/schedule-holiday[^>]*data-date="2027-08-28"[^>]*Dia do Evangélico/);vm.runInContext("atualizarResumoEscala('2027-11-30')",ctx);assert.equal(nodes.escalaFeriadoSelecionado.hidden,true);console.log('PASS mudança Dia do Evangélico');
