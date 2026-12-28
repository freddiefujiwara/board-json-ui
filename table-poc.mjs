import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { getLlama, LlamaChatSession } from 'node-llama-cpp';
import { buildNumericTable } from './skills/numeric-table/scripts/build.mjs';
const skill=await readFile(new URL('./skills/numeric-table/SKILL.md',import.meta.url),'utf8');
const fixtures=JSON.parse(await readFile(new URL('./fixtures/numeric-table.json',import.meta.url),'utf8'));
const output=resolve('results/numeric-table');
await mkdir(output,{recursive:true});
const modelPath=resolve(process.env.BOARD_MODEL||'models/qwen2.5-1.5b-instruct-q4_k_m.gguf');
const llama=await getLlama({gpu:false,build:'never'});
const model=await llama.loadModel({modelPath,gpuLayers:0});
// Inputs are already structured. Constrain the JSON envelope to the supplied
// field names and array counts, not to any expected value; this prevents a
// model inventing absent optional status fields or duplicating metric cards.
function shape(value){
 if(Array.isArray(value))return {type:'array',minItems:value.length,maxItems:value.length,items:value.length?shape(value[0]):{type:'object'}};
 if(value&&typeof value==='object')return {type:'object',properties:Object.fromEntries(Object.entries(value).map(([k,v])=>[k,shape(v)])),required:Object.keys(value),additionalProperties:false};
 return {type:typeof value};
}
const results=[];
const count=Number(process.env.BOARD_REPEATS||'2');
assert.ok(Number.isInteger(count)&&count>=1&&count<=5);
const selected=fixtures.filter(f=>!process.env.BOARD_CASE||f.id===process.env.BOARD_CASE);
assert.ok(selected.length,'Unknown BOARD_CASE');
for(let i=0;i<count;i++)for(const f of selected){
 const grammar=await llama.createGrammarForJsonSchema(shape(f.input));
 const context=await model.createContext({contextSize:4096,threads:Number(process.env.BOARD_CPU_THREADS||'4')});
 const session=new LlamaChatSession({contextSequence:context.getSequence(),systemPrompt:'The input JSON already conforms to the skill. Your only task is to copy it verbatim as valid compact JSON. Do not alter strings or infer any data. Return only JSON.'});
 const t=performance.now(); let raw='',error=null;
 const keys='Allowed top-level keys: '+Object.keys(f.input).join(', ')+'. Exactly '+f.input.columns.length+' columns and '+f.input.rows.length+' rows. Preserve every character of each cell; do not remove commas or percent signs, do not prefix values with labels, do not translate Japanese.';
 try{
  raw=await session.prompt(skill+'\n\nActual task data: '+JSON.stringify(f.input)+'\nReturn the exact input JSON for the script. Copy all supplied values exactly. Never add omitted fields, nulls, empty strings or extra items. The input JSON is already structured; return its exact contents. Do not return the final board. '+keys,{grammar,temperature:0,seed:i+1,maxTokens:1400,signal:AbortSignal.timeout(120000)});
  const data=JSON.parse(raw);
  const expected=f.input;
  assert.deepEqual(data,expected,'model must preserve every cell and field');
  const pages=buildNumericTable(data);
  assert.deepEqual(pages,buildNumericTable(expected));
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
