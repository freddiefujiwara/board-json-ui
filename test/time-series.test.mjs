import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { inflateSync } from 'node:zlib';
import { parseBoard } from 'board-json';
import { buildTimeSeries,chartGeometry,tickDomain,layout } from '../skills/time-series/scripts/build.mjs';
import { chartPng } from '../skills/time-series/scripts/raster.mjs';

const input={title:'Orders increased',subtitle:'Fake example',heading:'Orders',unit:'orders',
 points:[{date:'2024-01-01',value:10},{date:'2024-01-04',value:20},{date:'2024-01-11',value:15}],
 insights:['Order count rose','Peak was temporary'],actions:['Check stock','Review next week'],note:'Example only'};
const byId=(p,id)=>p.objects.find(o=>o.id===id);
const content=o=>o.text.replaceAll('\n','');
function decodePng(src){
 const png=Buffer.from(src.split(',')[1],'base64');
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 const width=png.readUInt32BE(16),height=png.readUInt32BE(20),idat=[];
 for(let i=8;i<png.length;){const n=png.readUInt32BE(i),type=png.toString('ascii',i+4,i+8);if(type==='IDAT')idat.push(png.subarray(i+8,i+8+n));i+=n+12}
 return {width,height,raw:inflateSync(Buffer.concat(idat))};
}
test('true irregular date spacing and value geometry, exact source points',()=>{
 const {plot,domain}=chartGeometry(input.points);
 assert.equal(plot[0].x,layout.pad);
 assert.equal(plot.at(-1).x,layout.w-layout.pad);
 assert.ok(Math.abs((plot[1].x-plot[0].x)/(plot[2].x-plot[0].x)-.3)<1e-9);
 for(const [i,p] of plot.entries()){
  assert.equal(p.value,input.points[i].value);assert.equal(p.date,input.points[i].date);
  assert.ok(Math.abs(p.y-(layout.pad+(domain.max-p.value)/(domain.max-domain.min)*(layout.h-2*layout.pad)))<1e-9);
 }
});
test('five ticks cover constant, negative, zero-crossing and fractional values',()=>{
 for(const values of [[10,10],[0,0],[-22,-5],[-10,14],[.001,.006],[100000,120000]]){
  const {min,max,ticks}=tickDomain(values);
  assert.equal(ticks.length,5);assert.ok(min<=Math.min(...values)&&max>=Math.max(...values)&&max>min);
  const d=ticks[1]-ticks[0];
  for(let i=1;i<ticks.length;i++)assert.ok(Math.abs(ticks[i]-ticks[i-1]-d)<Math.max(Math.abs(d)*1e-12,1e-12));
 }
});
test('3x transparent PNG has antialiasing, line color, markers, and no interpolation overshoot',()=>{
 const {plot}=chartGeometry(input.points);
 const {width,height,raw}=decodePng(chartPng(plot));
 assert.equal(width,2880);assert.equal(height,720);
 const stride=width*4+1,pixel=(x,y)=>raw.subarray(Math.round(y)*stride+1+Math.round(x)*4,Math.round(y)*stride+5+Math.round(x)*4);
 assert.deepEqual([...pixel(0,0)],[0,0,0,0]);
 const a=plot[0],b=plot[1];
 assert.deepEqual([...pixel((a.x+b.x)*1.5,(a.y+b.y)*1.5)],[0x44,0x6C,0x89,255]);
 for(const p of plot)assert.equal(pixel(p.x*3,p.y*3)[3],255);
 assert.equal(pixel((plot.at(-1).x+5)*3,plot.at(-1).y*3)[3],255);
 assert.equal(pixel((plot[0].x-5)*3,plot[0].y*3)[3],0);
 assert.ok(raw.some((v,i)=>i%stride>=4&&(i%stride-4)%4===0&&v>0&&v<255));
});
test('one valid schema-1 page has exact supplied text, 5 grid lines and cards',()=>{
 const [board]=buildTimeSeries(input);
 parseBoard(JSON.stringify(board));assert.equal(board.schema,1);
 assert.equal(board.objects.filter(o=>o.id.startsWith('grid-')).length,5);
 assert.equal(board.objects.filter(o=>o.id.startsWith('y-tick-')).length,5);
 assert.equal(content(byId(board,'start-value')),'10');assert.equal(content(byId(board,'end-value')),'15');
 assert.equal(content(byId(board,'start-end-summary')),'10 → 15 orders');
 assert.equal(content(byId(board,'insights-bullet-0')),'• '+input.insights[0]);
 assert.equal(content(byId(board,'actions-bullet-1')),'• '+input.actions[1]);
 assert.equal(byId(board,'next-arrow').type,'image');
 assert.ok(board.objects.length<50);
 for(const o of board.objects){
  const h=o.type==='text'?o.h+(o.text.split('\n').length-1)*o.h*1.2:o.h;
  assert.ok(o.x>=0&&o.y>=0&&o.x+o.w<=1200&&o.y+h<=675,o.id);
  if(o.type==='text')for(const line of o.text.split('\n'))assert.ok([...line].length*o.h<=o.w,o.id);
 }
});
test('long Japanese bullet wraps without loss and cards stay clear',()=>{
 const sentence='サンプルの注文数を確認してから、次の週の需要と在庫について確認する。';
 const [board]=buildTimeSeries({...input,insights:[sentence,'結果を確認する']});
 const b=byId(board,'insights-bullet-0'),next=byId(board,'insights-bullet-1');
 assert.equal(content(b),'• '+sentence);assert.equal(b.text.split('\n').length,2);
 assert.ok(b.y+b.h*2.2<next.y);
});
test('rejects duplicate, unsorted, invalid dates, missing data, too-long labels and nonfinite values',()=>{
 for(const date of ['2024-01-01','2023-12-31','2024-02-30','2024/01/03']){
  const points=input.points.map(p=>({...p}));points[1].date=date;
  assert.throws(()=>buildTimeSeries({...input,points}));
 }
 assert.throws(()=>buildTimeSeries({...input,points:[input.points[0]]}));
 assert.throws(()=>buildTimeSeries({...input,points:[input.points[0],{...input.points[1],value:Infinity}]}));
 assert.throws(()=>buildTimeSeries({...input,insights:[]}));
 assert.throws(()=>buildTimeSeries({...input,title:'長'.repeat(100)}));
});
test('CLI matches deterministic entry point',()=>{
 const res=spawnSync(process.execPath,['skills/time-series/scripts/build.mjs'],{input:JSON.stringify(input),encoding:'utf8'});
 assert.equal(res.status,0,res.stderr);assert.deepEqual(JSON.parse(res.stdout),buildTimeSeries(input));
});
