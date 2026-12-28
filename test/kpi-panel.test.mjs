import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {inflateSync} from 'node:zlib';
import {parseBoard} from 'board-json';
import {buildKpiPanel,metricValue,widthEm,palette} from '../skills/kpi-panel/scripts/build.mjs';
import {metricIcon} from '../skills/kpi-panel/scripts/icon.mjs';

const fixtures=JSON.parse(readFileSync(new URL('../fixtures/kpi-panel.json',import.meta.url),'utf8'));
const fake=fixtures[0].input,business=fixtures[1].input;
const byId=(p,id)=>p.objects.find(o=>o.id===id);
const content=o=>o.text.replaceAll('\n','');
const bottom=o=>o.y+(o.type==='text'?o.h+(o.text.split('\n').length-1)*o.h*1.2:o.h);
const right=o=>o.x+o.w;
const inside=(o,b)=>o.x>=b.x&&o.y>=b.y&&right(o)<=right(b)+1e-9&&bottom(o)<=bottom(b)+1e-9;
test('weather fixture preserves exact metrics, status, units and optional icon; approved layout',()=>{
 const [board]=buildKpiPanel(fake);parseBoard(JSON.stringify(board));
 assert.equal(board.schema,1);
 for(const [id,expected] of [['title',fake.title],['subtitle',fake.subtitle],['primary-label','Temperature'],['primary-value','18°C'],['primary-condition','Sunny'],['primary-note','Sample at noon'],['secondary-0-value','41%'],['secondary-1-value','6 km/h'],['action-0-detail','Enjoy an outdoor break']])assert.equal(content(byId(board,id)),expected);
 const card=byId(board,'primary-card'),value=byId(board,'primary-value'),icon=byId(board,'primary-icon');
 assert.deepEqual([card.x,card.y,card.w,card.h,card.color],[48,137,525,313,palette.primary]);
 assert.equal(value.h,92);assert.equal(icon.type,'image');
 assert.ok(right(value)<icon.x);
 assert.ok(right(byId(board,'primary-condition'))<icon.x);
 assert.ok(bottom(icon)<byId(board,'primary-note').y);
 for(const [i,metric] of fake.secondary.entries()){
  const b=byId(board,'secondary-'+i+'-card');
  assert.deepEqual([b.x,b.y,b.w,b.h,b.color],[597,137+167*i,555,146,palette.card]);
  assert.equal(byId(board,'secondary-'+i+'-label').text,metric.label);
 }
});
test('generic business KPI without icon, supporting text or actions stays uncluttered',()=>{
 const [board]=buildKpiPanel(business);
 for(const id of ['primary-icon','primary-condition','primary-note','subtitle','secondary-1-card','actions-heading','action-0-card','footer'])assert.equal(byId(board,id),undefined);
 assert.equal(byId(board,'primary-value').text,'216 orders');
 assert.equal(byId(board,'secondary-0-value').text,'3 orders');
 assert.equal(byId(board,'secondary-0-card').y,220);
 assert.ok(byId(board,'primary-value').h<92);
 assert.ok(byId(board,'primary-value').h>=24);
});
test('all objects stay in bounds, cards contain text and text fields do not overlap',()=>{
 for(const {input} of fixtures){
  const [p]=buildKpiPanel(input);
  assert.ok(p.objects.length<=50);
  for(const o of p.objects)assert.ok(inside(o,{x:0,y:0,w:1200,h:675}),o.id);
  for(const prefix of ['primary','secondary-0','secondary-1','action-0','action-1']){
   const card=byId(p,prefix+'-card');if(!card)continue;
   const items=p.objects.filter(o=>o.id.startsWith(prefix+'-')&&o!==card);
   for(const o of items){
    assert.ok(inside(o,card),o.id);
    if(o.type==='text')for(const line of o.text.split('\n'))assert.ok(widthEm(line)*o.h<=o.w+10,o.id);
   }
   for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
    const a=items[i],b=items[j];
    assert.ok(right(a)<=b.x||right(b)<=a.x||bottom(a)<=b.y||bottom(b)<=a.y,a.id+' vs '+b.id);
   }
  }
 }
});
test('Japanese labels and notes fit; unit and exact string formatting preserved',()=>{
 const data={title:'サンプル売上の状況',primary:{label:'今月の取引件数',value:'001.50',unit:'万円',condition:'確認済み',note:'サンプル情報'},secondary:[{label:'達成率',value:0,unit:'%'},{label:'進捗',value:'未設定'}],actions:[{label:'実績の確認',detail:'サンプルの取引履歴を確認し、次の予定に向けて資料の内容を見直す。'}],actionHeading:'次の確認',footer:'架空データ'};
 const [p]=buildKpiPanel(data);
 assert.equal(byId(p,'primary-value').text,'001.50 万円');
 assert.equal(byId(p,'secondary-0-value').text,'0%');
 assert.equal(byId(p,'action-0-card').w,1104);
 assert.equal(content(byId(p,'action-0-detail')),data.actions[0].detail);
 assert.equal(byId(p,'footer').text,data.footer);
 assert.equal(metricValue({value:123,unit:'kg'}),'123 kg');
});
function decode(src){
 const p=Buffer.from(src.split(',')[1],'base64');assert.equal(p.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 const idat=[];for(let i=8;i<p.length;){const n=p.readUInt32BE(i);if(p.toString('ascii',i+4,i+8)==='IDAT')idat.push(p.subarray(i+8,i+8+n));i+=n+12}
 const w=p.readUInt32BE(16),h=p.readUInt32BE(20);return {w,h,data:inflateSync(Buffer.concat(idat))};
}
test('built-in icons are original 3x transparent PNGs with antialiasing and approved color',()=>{
 for(const name of ['sun','trend-up']){
  const {w,h,data}=decode(metricIcon(name)),stride=w*4+1;
  assert.equal(w,390);assert.equal(h,390);
  assert.deepEqual([...data.subarray(1,5)],[0,0,0,0]);
  let opaque=0,partial=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*stride+1+x*4,a=data[i+3];if(a===255)opaque++;else if(a>0)partial++;
   if(a>0)assert.deepEqual([...data.subarray(i,i+3)],[0x58,0x7e,0x9e]);
  }
  assert.ok(opaque>1000&&partial>100);
 }
 assert.throws(()=>metricIcon('https://example.test/image'));
});
test('rejects invalid or missing values, unknown icon, too many cards, and overflow',()=>{
 for(const change of [{value:''},{value:Infinity},{icon:'unknown'},{label:'長'.repeat(150)},{unit:''}])
  assert.throws(()=>buildKpiPanel({...fake,primary:{...fake.primary,...change}}));
 for(const secondary of [[],[...fake.secondary,...fake.secondary]])assert.throws(()=>buildKpiPanel({...fake,secondary}));
 assert.throws(()=>buildKpiPanel({...fake,actions:[...fake.actions,...fake.actions]}));
 assert.throws(()=>buildKpiPanel({...fake,actions:[{label:'長'.repeat(300),detail:'x'}]}));
 assert.throws(()=>buildKpiPanel({...fake,actions:[{label:'Sample',detail:'長'.repeat(500)}]}));
});
test('CLI renders the exact board from structured input',()=>{
 const r=spawnSync(process.execPath,['skills/kpi-panel/scripts/build.mjs'],{input:JSON.stringify(fake),encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(r.stdout),buildKpiPanel(fake));
});
