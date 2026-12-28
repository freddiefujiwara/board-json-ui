import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGantt } from '../skills/progress-gantt/scripts/build.mjs';
import { parseBoard } from 'board-json';
const task=(label,status,count,start,end,owner='A')=>({label,owner,start,end,status,count});
const input={title:'Sample progress',hours:14,now:8,tasks:[
  task('Plan','done',4,0,2), task('Build','done',4,2,4), task('Check','done',4,4,6),
  task('共同レビュー','active',3,6,9,'B'),task('完了確認','pending',5,9,14,'C')]};
const byId=(p,id)=>p.objects.find(o=>o.id===id);
test('20 tasks, 60% done; correct status colors, positions and NOW',()=>{
  const [p]=buildGantt(input);
  assert.match(byId(p,'progress').text,/12\/20 completed  \|  60%/);
  assert.equal(byId(p,'counts').text,'3 in progress  |  5 not started');
  assert.equal(byId(p,'bar-0').color,'#D9DEE3');
  assert.equal(byId(p,'bar-3').color,'#587E9E');
  assert.equal(byId(p,'bar-4').color,'#283F55');
  assert.equal(byId(p,'now').x,336+816*8/14);
  assert.equal(byId(p,'bar-3').x,336+816*6/14);
  assert.ok(Math.abs(byId(p,'bar-3').w-816*3/14)<1e-8);
  assert.ok(byId(p,'task-3').text.includes('共同レビュー'));
  assert.ok(byId(p,'task-4').text.includes('完了確認'));
});
test('every page is valid Board JSON, in bounds, within object limit, and text fits',()=>{
  const tasks=Array.from({length:20},(_,i)=>task('Task '+(i+1),'done',1,0,1));
  const pages=buildGantt({...input,tasks});
  assert.equal(pages.length,3);
  assert.equal(pages.reduce((n,p)=>n+p.objects.filter(o=>o.id.startsWith('task-')&&o.id!=='task-heading').length,0),20);
  for(const p of pages){
    assert.ok(p.objects.length<=50);
    parseBoard(JSON.stringify(p));
    assert.match(byId(p,'progress').text,/20\/20 completed  \|  100%/);
    for(const o of p.objects){
      assert.ok(o.x>=0&&o.y>=0&&o.x+o.w<=1200&&o.y+o.h<=675);
      if(o.type==='text') assert.ok([...o.text].length*o.h<=o.w,'one-line '+o.id);
    }
  }
});
test('empty and boundary NOW positions',()=>{
  const [p]=buildGantt({...input,tasks:[],now:0});
  assert.equal(byId(p,'progress').text,'No tasks');
  assert.equal(byId(p,'now').x,336);
  assert.equal(byId(buildGantt({...input,now:14})[0],'now').x,1150);
});
test('rejects invalid status, long labels, wrong time and count without silently dropping input',()=>{
  for(const change of [{status:'lost'},{end:15},{count:0},{label:'長'.repeat(100)}]){
    assert.throws(()=>buildGantt({...input,tasks:[{...input.tasks[0],...change}]}));
  }
  assert.throws(()=>buildGantt({...input,now:15}));
});
