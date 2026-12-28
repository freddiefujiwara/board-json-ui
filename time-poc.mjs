import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { getLlama, LlamaChatSession } from 'node-llama-cpp';
import { buildTimeSeries } from './skills/time-series/scripts/build.mjs';
const skill=await readFile(new URL('./skills/time-series/SKILL.md',import.meta.url),'utf8');
const fixtures=JSON.parse(await readFile(new URL('./fixtures/time-series.json',import.meta.url),'utf8'));
const output=resolve('results/time-series');
await mkdir(output,{recursive:true});
const modelPath=resolve(process.env.BOARD_MODEL||'models/qwen2.5-1.5b-instruct-q4_k_m.gguf');
const llama=await getLlama({gpu:false,build:'never'});
const model=await llama.loadModel({modelPath,gpuLayers:0});
const grammar=await llama.createGrammarForJsonSchema({
 type:'object',properties:{
  title:{type:'string'},heading:{type:'string'},unit:{type:'string'},
  points:{type:'array',minItems:2,maxItems:100,items:{type:'object',properties:{date:{type:'string'},value:{type:'number'}},required:['date','value'],additionalProperties:false}},
  insights:{type:'array',minItems:1,maxItems:2,items:{type:'string'}},
  actions:{type:'array',minItems:1,maxItems:2,items:{type:'string'}}
 },required:['title','heading','unit','points','insights','actions'],additionalProperties:false});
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
  assert.deepEqual(data,expected,'model must preserve every point and field and field');
  const pages=buildTimeSeries(data);
  assert.deepEqual(pages,buildTimeSeries(expected));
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
