import {readFile, mkdir, writeFile} from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import {resolve} from 'node:path';
import {getLlama, LlamaChatSession} from 'node-llama-cpp';
import {verifyBoard} from './validation.mjs';

const modelPath = resolve(process.env.BOARD_MODEL || 'models/qwen2.5-1.5b-instruct-q4_k_m.gguf');
const modelRevision = process.env.BOARD_MODEL_REVISION || '91cad51170dc346986eccefdc2dd33a9da36ead9';
const skill = await readFile(resolve(process.env.BOARD_SKILL || 'SKILL.md'), 'utf8');
const allCases = JSON.parse(await readFile(new URL('./fixtures/appointments.json', import.meta.url), 'utf8'));
const cases = process.env.BOARD_CASE ? allCases.filter(c=>c.id===process.env.BOARD_CASE) : allCases;
if(!cases.length) throw new Error('No matching cases');
const resultDir = resolve(process.env.BOARD_RESULTS || 'results');
await mkdir(resultDir, {recursive:true});
const count = Number(process.env.BOARD_REPEATS || '2');
if (!Number.isInteger(count) || count < 1 || count > 5) throw new Error('BOARD_REPEATS must be 1..5');
const threads = Number(process.env.BOARD_CPU_THREADS || '4');
const start = performance.now();
const llama = await getLlama({gpu:false, build:'never'});
const model = await llama.loadModel({modelPath, gpuLayers:0});
const loadSeconds = (performance.now() - start) / 1000;
const grammar = await llama.createGrammarForJsonSchema({
  type:'object',
  properties:{
    schema:{type:'integer'},
    demo:{type:'boolean'},
    orientation:{type:'string'},
    objects:{type:'array', minItems:1, maxItems:10, items:{
      type:'object', properties:{
        id:{type:'string'}, type:{type:'string'},
        x:{type:'integer'}, y:{type:'integer'}, w:{type:'integer'}, h:{type:'integer'},
        text:{type:'string'}
      }, required:['id','type','x','y','w','h','text'], additionalProperties:false
    }}
  }, required:['schema','demo','orientation','objects'], additionalProperties:false
});
const results=[];
for(let repeat=0;repeat<count;repeat++) {
  for(const test of cases) {
    const context=await model.createContext({contextSize:2048,threads});
    const session=new LlamaChatSession({contextSequence:context.getSequence(),systemPrompt:'You are a Board JSON generator. Follow the provided skill and return only JSON.'});
    const input = process.env.BOARD_COUNTED_INPUT === '0' ? test.appointments : {appointmentCount:test.appointments.length, appointments:test.appointments};
    const prompt = process.env.BOARD_COUNTED_INPUT === '0'
      ? skill+'\n\nAppointments (fictional test data):\n'+JSON.stringify(input)+'\n\nOutput the complete Board JSON now.'
      : skill+'\n\nActual input JSON (use only this data):\n'+JSON.stringify(input)+'\n\nReturn Board JSON for this input. Output JSON only.';
    let raw='', error=null;
    const t=performance.now();
    try {
      raw=await session.prompt(prompt,{grammar,temperature:0,seed:repeat+1,maxTokens:900,signal:AbortSignal.timeout(120000)});
      verifyBoard(raw,test.appointments);
    } catch(e) {error=e.message;}
    const seconds=(performance.now()-t)/1000;
    await writeFile(resolve(resultDir,test.id+'-'+(repeat+1)+'.json'),raw);
    const record={case:test.id,repeat:repeat+1,pass:!error,seconds:+seconds.toFixed(3),error};
    results.push(record);
    console.log(JSON.stringify(record));
    session.dispose();
    await context.dispose();
  }
}
const report={model:modelPath.split('/').at(-1),modelRevision,engine:'node-llama-cpp@3.22.5',cpuThreads:threads,modelLoadSeconds:+loadSeconds.toFixed(3),passed:results.filter(r=>r.pass).length,total:results.length,results};
await writeFile(resolve(resultDir,'report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
await model.dispose();
await llama.dispose();
if (report.passed!==report.total) process.exitCode=1;
