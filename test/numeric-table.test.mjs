import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {parseBoard} from 'board-json';
import {buildNumericTable,columnGeometry,palette} from '../skills/numeric-table/scripts/build.mjs';
import {measureText} from '../skills/numeric-table/scripts/metrics.mjs';
const fixtures=JSON.parse(readFileSync(new URL('../fixtures/numeric-table.json',import.meta.url),'utf8'));
const fake=fixtures[0].input,sample=fixtures[1].input;
const byId=(p,id)=>p.objects.find(o=>o.id===id);
const content=o=>o.text.replaceAll('\n','');
const bottom=o=>o.y+(o.type==='text'?o.h+(o.text.split('\n').length-1)*o.h*1.2:o.h);
const right=o=>o.x+o.w;
const inside=(o,b)=>o.x>=b.x&&o.y>=b.y&&right(o)<=right(b)+1e-8&&bottom(o)<=bottom(b)+1e-8;

test('six by four Japanese table fits 49 editable native objects and preserves all labels and data',()=>{
 const [p]=buildNumericTable(fake);
 parseBoard(JSON.stringify(p));assert.equal(p.schema,1);assert.equal(p.objects.length,49);
 assert.deepEqual([byId(p,'header-bg').x,byId(p,'header-bg').y,byId(p,'header-bg').w,byId(p,'header-bg').h],[48,132,1104,42]);
 assert.equal(p.objects.filter(o=>o.id.startsWith('row-line-')).length,6);
 assert.equal(p.objects.filter(o=>o.id.startsWith('column-line-')).length,3);
 for(let r=0;r<fake.rows.length;r++)for(let c=0;c<fake.columns.length;c++){
  const o=byId(p,'row-'+r+'-col-'+c);assert.equal(o.type,'text');assert.equal(o.text,fake.rows[r][c]);
  assert.equal(o.y,187+r*46);
 }
 for(const [i,col] of fake.columns.entries())assert.equal(byId(p,'head-'+i).text,col.label);
 assert.equal(content(byId(p,'insight-body')),fake.insight);
 assert.equal(content(byId(p,'action-body')),fake.action);
 assert.equal(content(byId(p,'footer')),fake.footer);
 assert.equal(byId(p,'action-arrow').type,'image');
});
test('all numeric cells AND headers share exact metric right anchor, including differing widths',()=>{
 for(const {input} of fixtures){
  const [p]=buildNumericTable(input),geometry=columnGeometry(input.columns);
  for(const [c,column] of input.columns.entries()){
   const cells=[byId(p,'head-'+c),...input.rows.map((_,r)=>byId(p,'row-'+r+'-col-'+c))];
   for(const o of cells)if(column.type==='number'){
    assert.ok(Math.abs(o.x+measureText(o.text,o.h)-geometry[c].anchor)<1e-8,o.id);
   }else assert.equal(o.x,geometry[c].anchor);
  }
 }
 const [p]=buildNumericTable(fake),long=byId(p,'row-0-col-1'),short=byId(p,'row-1-col-1');
 assert.equal(long.text,'1,200');assert.equal(short.text,'40');
 assert.ok(long.x<short.x);
 assert.equal(columnGeometry(fake.columns)[1].anchor,640);
 assert.equal(columnGeometry(fake.columns)[2].anchor,870);
 assert.equal(columnGeometry(fake.columns)[3].anchor,1120);
 assert.ok(measureText('115%',20)<measureText('105%',20)); // "11" kerning.
});
test('only explicitly highlighted numeric cells are dark, peers muted',()=>{
 const [p]=buildNumericTable(fake);
 assert.equal(byId(p,'row-1-col-3').text,'90%');assert.equal(byId(p,'row-1-col-3').color,palette.ink);
 assert.equal(byId(p,'row-3-col-3').color,palette.ink);
 for(const id of ['row-0-col-3','row-2-col-3','row-4-col-3','row-5-col-3','row-1-col-2'])assert.equal(byId(p,id).color,palette.muted);
 const [none]=buildNumericTable({...fake,highlights:[]});
 assert.equal(byId(none,'row-1-col-3').color,palette.muted);
});
test('3-column currency table without optional cards plus 2/5-column layouts remain in bounds',()=>{
 for(const n of [2,3,4,5]){
  const input=n===3?sample:{title:'Sample',columns:Array.from({length:n},(_,i)=>({label:'Value '+i,type:i?'number':'text'})),rows:Array.from({length:4},()=>Array.from({length:n},(_,i)=>i?'1.25%':'Label'))};
  const [p]=buildNumericTable(input);parseBoard(JSON.stringify(p));
  assert.ok(p.objects.length<=50);
  for(const o of p.objects)assert.ok(inside(o,{x:0,y:0,w:1200,h:675}),o.id);
  const geometry=columnGeometry(input.columns);
  for(const r of input.rows.keys())for(const [c,g] of geometry.entries())assert.ok(inside(byId(p,'row-'+r+'-col-'+c),{x:g.left,y:174+46*r,w:g.w,h:46}));
 }
 const [p]=buildNumericTable(sample);
 assert.equal(byId(p,'insight-card'),undefined);assert.equal(byId(p,'action-card'),undefined);
 assert.equal(byId(p,'row-0-col-2').text,'$1,200.00');
});
test('custom exact host measurement is used; mixed numeric strings and decimals remain unchanged',()=>{
 const input={title:'Sample',columns:[{label:'Metric',type:'text'},{label:'Value',type:'number'}],rows:[['Change','−12.50%'],['Count',0],['Amount','€1,000.00']]};
 const measure=(s,h)=>[...s].length*h*.8;
 const [p]=buildNumericTable(input,{measure});
 const edge=columnGeometry(input.columns)[1].anchor;
 for(const id of ['head-1','row-0-col-1','row-1-col-1','row-2-col-1']){
  const o=byId(p,id);assert.ok(Math.abs(o.x+measure(o.text,o.h)-edge)<1e-8);
 }
 assert.equal(byId(p,'row-0-col-1').text,'−12.50%');assert.equal(byId(p,'row-1-col-1').text,'0');
});
test('invalid highlights, too many objects, wrong rows and overflowing text fail without omission',()=>{
 for(const h of [[{row:-1,column:3}],[{row:0,column:0}],[{row:0,column:3},{row:0,column:3}]])assert.throws(()=>buildNumericTable({...fake,highlights:h}));
 assert.throws(()=>buildNumericTable({...fake,rows:[['too few']]}));
 assert.throws(()=>buildNumericTable({...fake,rows:[...fake.rows,fake.rows[0]]}));
 assert.throws(()=>buildNumericTable({...fake,rows:[['長'.repeat(300),'1','2','3']]}));
 const cols=[...fake.columns,{label:'Extra',type:'number'}],rows=fake.rows.map(r=>[...r,'1']);
 assert.throws(()=>buildNumericTable({...fake,columns:cols,rows}),/50 objects/);
});
test('CLI returns the exact deterministic board',()=>{
 const r=spawnSync(process.execPath,['skills/numeric-table/scripts/build.mjs'],{input:JSON.stringify(fake),encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(r.stdout),buildNumericTable(fake));
});
