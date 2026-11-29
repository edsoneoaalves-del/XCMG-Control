const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const s=fs.readFileSync(__dirname+'/js/app.js','utf8');
const fn=s.split('\n').find(x=>x.startsWith('async function asoExport('));
const filter=s.split('\n').find(x=>x.startsWith('function asoExportRows('));
const ctx=vm.createContext({});
vm.runInContext(`let asoReady=true,usuarioAtual={token:'a'},asoRenderedSnapshot={token:'a',at:'2026-11-29',rows:[{c:{matricula:'1',nome_completo:'Teste'},a:{},plan:'2027-03-01',n:20}]};const exigirPermissao=()=>true,temPermissao=()=>true;const window={ExcelJS:true};let captured=[];const cell=()=>({});const ws={addRow:r=>{captured.push(r);return {number:captured.length,getCell:cell}},eachRow:()=>{},addConditionalFormatting:()=>{},headerFooter:{},rowCount:2};const ExcelJS={Workbook:class{addWorksheet(){return ws}xlsx={writeBuffer:async()=>[]}}};const escalaDataUTC=x=>new Date(x);const URL={createObjectURL:()=>'',revokeObjectURL:()=>{}};const Blob=class{};const document={createElement:()=>({click(){}})};const setTimeout=()=>{};`,ctx);
vm.runInContext(filter+'\n'+fn,ctx);
(async()=>{await vm.runInContext('asoExport()',ctx);assert.equal(vm.runInContext('captured[1][7].toISOString().slice(0,10)',ctx),'2027-03-01');await vm.runInContext('asoExport("2027-03")',ctx);assert.equal(vm.runInContext('captured[3][0]',ctx),'1');await assert.rejects(vm.runInContext('usuarioAtual.token="b";asoExport()',ctx),/Atualize/);console.log('PASS exportação geral, mensal e isolamento de sessão');})().catch(e=>{console.error(e);process.exitCode=1});
