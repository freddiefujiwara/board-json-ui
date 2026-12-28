import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { getLlama, LlamaChatSession } from 'node-llama-cpp';
import { buildProcess } from './skills/process-flow/scripts/build.mjs';
const skill=await readFile(new URL('./skills/process-flow/SKILL.md',import.meta.url),'utf8');
const fixtures=JSON.parse(await readFile(new URL('./fixtures/process-flow.json',import.meta.url),'utf8'));
const output=resolve('results/process-flow');
await mkdir(output,{recursive:true});
const modelPath=resolve(process.env.BOARD_MODEL||'models/qwen2.5-1.5b-instruct-q4_k_m.gguf');
const llama=await getLlama({gpu:false,build:'never'});
const model=await llama.loadModel({modelPath,gpuLayers:0});
const grammar=await llama.createGrammarForJsonSchema({
 type:'object',properties:{
  title:{type:'string'},
  steps:{type:'array',minItems:2,maxItems:5,items:{type:'object',properties:{
   title:{type:'string'},detail:{type:'string'},highlight:{type:'boolean'}
  },required:['title','detail','highlight'],additionalProperties:false}}
 },required:['title','steps'],additionalProperties:false});
const results=[];
const count=Number(process.env.BOARD_REPEATS||'2');
assert.ok(Number.isInteger(count)&&count>=1&&count<=5);
for(let i=0;i<count;i++)for(const f of fixtures){
 const context=await model.createContext({contextSize:4096,threads:Number(process.env.BOARD_CPU_THREADS||'4')});
 const session=new LlamaChatSession({contextSequence:context.getSequence(),systemPrompt:'Read the skill and make the input JSON for the script. Do not call tools. Return only JSON.'});
 const t=performance.now(); let raw='',error=null;
 try{
  raw=await session.prompt(skill+'\n\nActual task data: '+JSON.stringify(f.input)+'\nReturn the exact input JSON for the script. Copy all supplied values exactly. Do not return the final board.',{grammar,temperature:0,seed:i+1,maxTokens:700,signal:AbortSignal.timeout(120000)});
  const data=JSON.parse(raw);
  const expected=f.input;
  assert.deepEqual(data,expected,'model must preserve every step and field');
  const pages=buildProcess(data);
  assert.deepEqual(pages,buildProcess(expected));
  await writeFile(resolve(output,f.id+'-'+(i+1)+'-boards.json'),JSON.stringify(pages));
 }catch(e){error=e.message;}
 await writeFile(resolve(output,f.id+'-'+(i+1)+'-raw.json'),raw);
 const record={case:f.id,repeat:i+1,seconds:+((performance.now()-t)/1000).toFixed(3),pass:!error,error};
 results.push(record); console.log(JSON.stringify(record));
 session.dispose();await context.dispose();
}
await writeFile(resolve(output,'report.json'),JSON.stringify(results,null,2));
await model.dispose();await llama.dispose();
if(results.some(r=>!r.pass))process.exitCode=1;
