const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app.js','utf8');
const helpers = source.slice(source.indexOf('  function replaceWeekGrid('),source.indexOf('  function renderTasks()'));
function fixture(){
  const parent={scrollTop:160,scrollLeft:7,parentElement:null};
  function column(kind,date,top){return {dataset:{kind,date},list:{scrollTop:top},querySelector(){return this.list;}};}
  const grid={dataset:{renderedWeek:'2026-11-30'},scrollTop:0,scrollLeft:12,parentElement:parent,columns:[column('overdue','',40),column('day','2026-12-01',180)],querySelectorAll(){return this.columns;},set innerHTML(value){this.columns=[column('overdue','',0),column('day','2026-12-01',0)];this.scrollLeft=0;parent.scrollTop=0;}};
  const dialog={open:true};
  const list={dataset:{renderedDay:'day:2026-12-01'},scrollTop:220,details:{open:true},querySelector(){return this.details;},set innerHTML(value){this.scrollTop=0;this.details={open:false};}};
  const context={weekStart:'2026-11-30',activeDayKind:'day',activeDayDate:'2026-12-01',$:id=>({weekGrid:grid,dayDialog:dialog,dayDialogList:list}[id])};
  vm.createContext(context);vm.runInContext(helpers,context);return {context,grid,parent,dialog,list};
}
test('mantém rolagem da semana ao atualizar',()=>{const {context,grid,parent}=fixture();context.replaceWeekGrid('novo');assert.equal(grid.columns[0].list.scrollTop,40);assert.equal(grid.columns[1].list.scrollTop,180);assert.equal(grid.scrollLeft,12);assert.equal(parent.scrollTop,160);});
test('mantém rolagem e concluídas abertas no mesmo dia',()=>{const {context,list}=fixture();context.replaceDayDialogList('novo');assert.equal(list.scrollTop,220);assert.equal(list.details.open,true);});
test('outro dia e reabertura começam no topo',()=>{const {context,list,dialog}=fixture();context.activeDayDate='2026-12-02';context.replaceDayDialogList('outro');assert.equal(list.scrollTop,0);assert.equal(list.details.open,false);list.scrollTop=100;dialog.open=false;context.replaceDayDialogList('reabrir');assert.equal(list.scrollTop,0);});
test('outra semana não herda rolagem da anterior',()=>{const {context,grid}=fixture();context.weekStart='2026-12-07';context.replaceWeekGrid('outra');assert.equal(grid.columns[0].list.scrollTop,0);assert.equal(grid.dataset.renderedWeek,'2026-12-07');});
