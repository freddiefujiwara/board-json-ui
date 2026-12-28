import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {parseBoard} from 'board-json';
import {buildComparison,comparisonGeometry,axisDomain,numberData,palette} from '../skills/item-comparison/scripts/build.mjs';
const fixtures=JSON.parse(readFileSync(new URL('../fixtures/item-comparison.json',import.meta.url),'utf8'));
const salon=fixtures[0].input,costs=fixtures[1].input;
const byId=(p,id)=>p.objects.find(o=>o.id===id);
const content=o=>o.text.replaceAll('\n','');
const bottom=o=>o.y+(o.type==='text'?o.h+(o.text.split('\n').length-1)*o.h*1.2:o.h);
const right=o=>o.x+o.w;
test('ordered categories, proportional native rectangles, value labels immediately after ends',()=>{
 const [p]=buildComparison(salon);parseBoard(JSON.stringify(p));assert.equal(p.schema,1);
 const g=comparisonGeometry(salon.items,salon.unit);
 for(const [i,item] of salon.items.entries()){
  const bar=byId(p,'item-'+i+'-bar'),value=byId(p,'item-'+i+'-value');
  assert.equal(content(byId(p,'item-'+i+'-label')),item.label);
  assert.equal(bar.type,'rect');assert.equal(bar.x,g.start);
  assert.ok(Math.abs(bar.w-(g.end-g.start)*item.value/g.domain.max)<1e-8);
  assert.equal(value.x,bar.x+bar.w+12);
  assert.equal(value.text,String(item.value)+salon.unit);
 }
 assert.equal(content(byId(p,'insight-body')),salon.insight);
 assert.equal(content(byId(p,'action-body')),salon.action);
 assert.equal(byId(p,'action-arrow').type,'image');
});
test('regular zero-based five- or six-tick grid covers constant, small, large and zero values',()=>{
 for(const max of [0,.35,.00001,1,23,100,1e12]){
  const d=axisDomain(max);assert.ok([5,6].includes(d.ticks.length));assert.equal(d.ticks[0],0);
  assert.ok(d.max>=max);for(let i=1;i<d.ticks.length;i++)assert.ok(Math.abs(d.ticks[i]-d.ticks[i-1]-d.step)<Math.max(1e-15,d.step*1e-12));
 }
 const [p]=buildComparison(costs);
 assert.equal(p.objects.filter(o=>o.id.startsWith('grid-')).length,comparisonGeometry(costs.items,costs.unit).domain.ticks.length);
 assert.equal(byId(p,'tick-0').text,'0');
 assert.equal(byId(p,'item-1-bar'),undefined);
 assert.equal(byId(p,'item-1-value').text,'0円');
 assert.equal(byId(p,'item-1-value').x,comparisonGeometry(costs.items,costs.unit).start+12);
 assert.equal(byId(p,'item-0-value').text,'1,200円');
 const allZero={title:'None',unit:'件',items:[{label:'A',value:0},{label:'B',value:0}]};
 const [z]=buildComparison(allZero);assert.equal(z.objects.filter(o=>o.id.endsWith('-bar')).length,0);
});
test('emphasis is explicitly controlled, not inferred from magnitude or order',()=>{
 const [p]=buildComparison(salon);assert.equal(byId(p,'item-0-bar').color,palette.highlight);
 for(let i=1;i<salon.items.length;i++)assert.equal(byId(p,'item-'+i+'-bar').color,palette.bar);
 const [none]=buildComparison({...salon,items:salon.items.map(({label,value})=>({label,value}))});
 assert.ok(none.objects.filter(o=>o.id.endsWith('-bar')).every(o=>o.color===palette.bar));
 const [lower]=buildComparison({...salon,items:salon.items.map((i,j)=>({...i,highlight:j===3}))});
 assert.equal(byId(lower,'item-3-bar').color,palette.highlight);assert.equal(byId(lower,'item-0-bar').color,palette.bar);
});
test('2–6 rows, long Japanese labels, large numbers and units remain in bounds without clipping',()=>{
 for(const n of [2,3,4,5,6]){
  const data={title:'項目の比較',subtitle:'架空データ',unit:'円',items:Array.from({length:n},(_,i)=>({label:i===0?'長い日本語サンプル項目の名前を確認する':('項目'+i),value:i===0?'999,999,999,999.00':i*100})),insight:'サンプルの確認',action:'次の工程を確認'};
  const [p]=buildComparison(data);parseBoard(JSON.stringify(p));assert.ok(p.objects.length<=50);
  const labels=p.objects.filter(o=>/^item-\d+-label$/.test(o.id));
  for(let i=1;i<labels.length;i++)assert.ok(bottom(labels[i-1])<labels[i].y);
  assert.equal(content(labels[0]),data.items[0].label);
  for(const o of p.objects)assert.ok(o.x>=0&&o.y>=0&&right(o)<=1200&&bottom(o)<=675,o.id);
  assert.equal(byId(p,'item-0-value').text,'999,999,999,999.00円');
 }
});
test('invalid data and unsupported long strings fail without inventing values',()=>{
 for(const value of [-1,NaN,Infinity,'x','1,2,00',1e13,1e-15])assert.throws(()=>numberData(value));
 assert.deepEqual(numberData('1,200.00'),{numeric:1200,display:'1,200.00'});
 for(const items of [[],[salon.items[0]],Array(7).fill(salon.items[0])])assert.throws(()=>buildComparison({...salon,items}));
 assert.throws(()=>buildComparison({...salon,items:[{label:'長'.repeat(500),value:1},salon.items[0]]}));
 assert.throws(()=>buildComparison({...salon,items:[{label:'A',value:1,highlight:'yes'},salon.items[0]]}));
 assert.throws(()=>buildComparison({...salon,unit:'長'.repeat(100)}));
});
test('CLI returns exact valid Board JSON',()=>{
 const r=spawnSync(process.execPath,['skills/item-comparison/scripts/build.mjs'],{input:JSON.stringify(salon),encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(r.stdout),buildComparison(salon));
});
