import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { parseBoard } from 'board-json';
import { buildProcess,buildProcessRow,palette } from '../skills/process-flow/scripts/build.mjs';
const step=(i,highlight=false)=>({title:'Step '+i,detail:'Sample detail '+i,highlight});
const input=n=>({title:'Sample process',subtitle:'Example workflow',note:'Optional note',steps:Array.from({length:n},(_,i)=>step(i+1))});
const byId=(p,id)=>p.objects.find(o=>o.id===id);
const within=(o,b)=>o.x>=b.x&&o.y>=b.y&&o.x+o.w<=b.x+b.w+1e-8&&o.y+o.h<=b.y+b.h+1e-8;
const measuredH=o=>o.h+(o.text.split('\n').length-1)*o.h*1.2;
const lines=(o)=>o.text.split('\n');
test('2–5 steps retain source order, equal cards, matching arrows and valid v1 board',()=>{
 for(let n=2;n<=5;n++){
  const data=input(n),[board]=buildProcess(data);
  parseBoard(JSON.stringify(board));
  assert.equal(board.schema,1);
  assert.ok(board.objects.length<50);
  const cards=board.objects.filter(o=>o.id.endsWith('-card'));
  const arrows=board.objects.filter(o=>o.id.endsWith('-arrow'));
  assert.equal(cards.length,n);assert.equal(arrows.length,n-1);
  for(let i=0;i<n;i++){
   const card=cards[i],id='step-'+(i+1);
   assert.equal(card.color,palette.pale);assert.equal(card.w,cards[0].w);
   assert.equal(card.y,cards[0].y);
   for(const [suffix,value] of [['number',String(i+1).padStart(2,'0')],['title',data.steps[i].title],['detail',data.steps[i].detail]]){
    const o=byId(board,id+'-'+suffix);
    assert.equal(lines(o).join(''),value);
    assert.ok(within({...o,h:measuredH(o)},card),o.id);
    for(const line of lines(o)) assert.ok([...line].length*o.h<=o.w,o.id);
   }
   if(i===n-1)continue;
   const a=arrows[i],next=cards[i+1];
   assert.equal(a.type,'image');
   assert.equal(next.x-(card.x+card.w),32);
   assert.equal(a.x+a.w/2,(card.x+card.w+next.x)/2);
   assert.equal(a.y+a.h/2,card.y+card.h/2);
   assert.ok(a.x>card.x+card.w&&a.x+a.w<next.x);
   assert.equal(a.src,arrows[0].src);
   assert.equal(Buffer.from(a.src.split(',')[1],'base64').subarray(1,4).toString(),'PNG');
  }
  for(const o of board.objects) assert.ok(within({...o,h:o.type==='text'?measuredH(o):o.h},{x:0,y:0,w:1200,h:675}),o.id);
 }
});
test('Japanese text wraps without loss; heading and body do not overlap',()=>{
 const data=input(5);data.steps[1]={title:'共同レビューと確認',detail:'サンプル文章を確認し、次の工程に進む前にすべての項目をチェックする。',highlight:false};
 const [board]=buildProcess(data),title=byId(board,'step-2-title'),detail=byId(board,'step-2-detail');
 assert.equal(title.h,21);assert.equal(detail.h,14);
 assert.equal(lines(title).join(''),data.steps[1].title);
 assert.equal(lines(detail).join(''),data.steps[1].detail);
 assert.ok(lines(title).length>1&&lines(detail).length>1);
 assert.ok(title.y+measuredH(title)+10<=detail.y);
 assert.ok(detail.y+measuredH(detail)<byId(board,'step-2-card').y+byId(board,'step-2-card').h-12);
});
function luminance(hex){
 const vals=hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
 return vals[0]*0.2126+vals[1]*0.7152+vals[2]*0.0722;
}
function contrast(a,b){const l=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (l[0]+.05)/(l[1]+.05)}
test('emphasis only when supplied; text contrast meets 4.5:1',()=>{
 const data=input(3);data.steps[1].highlight=true;
 const [board]=buildProcess(data);
 for(let i=1;i<=3;i++){
  const id='step-'+i,card=byId(board,id+'-card');
  assert.equal(card.color,i===2?palette.highlight:palette.pale);
  for(const suffix of ['number','title','detail']){
   const text=byId(board,id+'-'+suffix);
   assert.ok(contrast(text.color,card.color)>=4.5,text.id);
   assert.equal(text.color,i===2?palette.white:suffix==='title'?palette.heading:palette.detail);
  }
 }
 assert.ok(contrast(palette.detail,'#FFFFFF')>=4.5);
});
test('rejects invalid count, missing labels, nonboolean highlight or long text',()=>{
 for(const n of [0,1,6])assert.throws(()=>buildProcess(input(n)));
 for(const change of [{title:''},{detail:'長'.repeat(300)},{title:'長'.repeat(100)},{highlight:'yes'}]){
  const data=input(5);Object.assign(data.steps[0],change);
  assert.throws(()=>buildProcess(data));
 }
 assert.throws(()=>buildProcessRow(input(2).steps,{w:500}));
});
test('reusable row uses bounds and prefix; CLI yields exact deterministic board',()=>{
 const data=input(2),objs=buildProcessRow(data.steps,{prefix:'custom',x:100,y:300,w:1000,h:250});
 assert.ok(objs.every(o=>o.id.startsWith('custom-')&&within(o,{x:100,y:300,w:1000,h:250})));
 const res=spawnSync(process.execPath,['skills/process-flow/scripts/build.mjs'],{input:JSON.stringify(data),encoding:'utf8'});
 assert.equal(res.status,0,res.stderr);
 assert.deepEqual(JSON.parse(res.stdout),buildProcess(data));
});
