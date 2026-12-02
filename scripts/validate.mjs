import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const data=JSON.parse(read('data/scores.json'));
const fixture=JSON.parse(read('scripts/expected-display.json'));
const app=read('app.js');
const formatter=app.match(/const number = value => \{[\s\S]*?\n  \};/)[0];
const number=vm.runInNewContext(`(()=>{${formatter};return number})()`);
assert.equal(data.categories.reduce((s,c)=>s+c.prompts,0),900);
assert.deepEqual(data.evaluators.map(e=>e.id),['gemini-2.5-pro','qwen3.5-35b-a3b','qwen3-vl-32b-thinking']);
assert.equal(crypto.createHash('sha256').update(JSON.stringify(data.evaluators[0])).digest('hex'),'0b441b4a7b3c52c6f854a59ad08e3b636dd2e9c3bd5995a7465c8f7cd0710c35','Existing Gemini results changed');
const modelIds=data.evaluators[0].models.map(m=>m.id);
const flatten=(m,mode)=>data.categories.flatMap(c=>[...c.metrics.map(k=>m[mode][c.id][k.id]),m[mode][c.id].total]).concat(m[mode].overall);
const expectedCounts={original:[3198,3181,3194,4798],pipeline:[3199,3196,3195,4795]};
const csvRows=read('data/scores.csv').trim().split(/\r?\n/).slice(1).map(line=>line.split(','));
assert.equal(csvRows.length,384);
let totals=0,displayed=0,deltas=0;
for(const evaluator of data.evaluators){
 const models=evaluator.models;
 assert.equal(models.length,16);assert.deepEqual(models.map(m=>m.id),modelIds);assert.equal(new Set(modelIds).size,16);
 for(const mode of ['original','pipeline'])for(const [i,m] of models.entries()){
  for(const c of data.categories){
   const v=m[mode][c.id];assert.ok(v.samples>0&&v.samples<=c.prompts);
   assert.ok(Math.abs(c.metrics.reduce((s,k)=>s+k.weight,0)-1)<1e-12);
   for(const k of c.metrics)assert.ok(Number.isFinite(v[k.id])&&v[k.id]>=0&&v[k.id]<=100);
   assert.ok(Math.abs(c.metrics.reduce((s,k)=>s+v[k.id]*k.weight,0)-v.total)<1e-9);totals++;
   const matches=csvRows.filter(row=>row[0]===evaluator.label&&row[1]===m.name&&row[3]===mode&&row[4]===c.id);assert.equal(matches.length,1);
   const row=matches[0];assert.equal(row[2],m.group);assert.equal(Number(row[11]),v.samples);
   for(const [column,key] of [[5,'reasoning'],[6,'text'],[7,'details'],[8,'quality'],[9,'total']]){
    if(v[key]===undefined)assert.equal(row[column],'');else assert.ok(Math.abs(Number(row[column])-v[key])<1e-7);
   }
   if(mode==='pipeline')assert.ok(Math.abs(Number(row[10])-(v.total-m.original[c.id].total))<1e-7);else assert.equal(row[10],'');
  }
  assert.ok(Math.abs(data.categories.reduce((s,c)=>s+m[mode][c.id].total,0)/4-m[mode].overall)<1e-9);
  if(evaluator.id==='gemini-2.5-pro'){
   assert.equal(fixture[mode][i].model,m.id);
   assert.deepEqual(flatten(m,mode).map(number),fixture[mode][i].display,`${mode}: ${m.name}`);
   if(mode==='pipeline'){const a=flatten(m,'original');assert.deepEqual(flatten(m,mode).map((v,j)=>number(Math.abs(v-a[j]))),fixture.pipeline_deltas[i]);}
  }
  displayed+=16;if(mode==='pipeline')deltas+=16;
 }
 for(const mode of Object.keys(expectedCounts))assert.deepEqual(data.categories.map(c=>models.reduce((s,m)=>s+m[mode][c.id].samples,0)),expectedCounts[mode]);
 if(evaluator.protocol){
  assert.equal(evaluator.protocol.complete,true);assert.equal(evaluator.protocol.evaluatedImages,28756);assert.equal(evaluator.protocol.combinations,128);assert.equal(evaluator.protocol.descriptionStep,true);
  assert.equal(Object.values(evaluator.protocol.temperatureCounts).reduce((a,b)=>a+b,0),28756);
  assert.match(evaluator.protocol.sourceSummarySha256,/^[a-f0-9]{64}$/);assert.match(evaluator.protocol.completionAuditSha256,/^[a-f0-9]{64}$/);
 }
}
assert.equal(data.evaluators[1].protocol.thinking,false);assert.deepEqual(data.evaluators[1].protocol.temperatureCounts,{'0':28756});
const vl=data.evaluators[2].protocol;assert.equal(vl.thinking,true);assert.deepEqual(vl.temperatureCounts,{'0':28744,'0.6':11,'0.8':1});
assert.equal(vl.temperatureExceptions.length,12);assert.equal(vl.temperatureExceptions.filter(e=>e.temperature===.6).length,11);assert.equal(vl.temperatureExceptions.filter(e=>e.temperature===.8).length,1);
assert.deepEqual(vl.temperatureExceptions.filter(e=>e.seed!==undefined),[{model:'flux1-schnell',setting:'original',category:'textual',imageId:'0195.png',temperature:.6,seed:1234,completePriorRepliesReused:true}]);
const html=read('index.html');
for(const [,url] of html.matchAll(/(?:href|src)="([^"]+)"/g)){
  if(url.startsWith('#'))assert.ok(html.includes(`id="${url.slice(1)}"`),`Missing anchor ${url}`);
  else if(!url.startsWith('https://'))assert.ok(fs.existsSync(path.join(root,url.split(/[?#]/)[0])),`Missing file ${url}`);
}
for(const file of ['index.html','styles.css','app.js','data/scores.json','data/scores.csv','data/models.json']){
  const content=read(file);
  assert.ok(!/\/mnt\/dolphinfs|\/Users\/kaiyue|Bearer\s|sk-[a-zA-Z0-9]{15}|gh[pousr]_[a-zA-Z0-9]{20}|aigc\.sankuai|APP_ID\s*=/.test(content),`Private infrastructure/credential in ${file}`);
}
assert.ok(html.includes('ACL Findings 2026'));
assert.ok(!html.includes('ICLR 2026'));
console.log(`PASS: 3 evaluators × 16 models × 2 settings; ${totals} weighted category totals; ${displayed} displayed scores; ${deltas} deltas; image counts; internal links; public-export checks.`);

const metadata=JSON.parse(read('data/models.json'));
for(const evaluator of data.evaluators) for(const model of evaluator.models){
 const info=metadata[model.id];
 assert.ok(info, `Missing metadata: ${model.id}`);
 assert.match(info.released,/^20\d{2}-(0[1-9]|1[0-2])$/);
 assert.ok(info.parametersB===null || (Number.isFinite(info.parametersB)&&info.parametersB>0));
 assert.ok(info.source.startsWith('https://'));
}
assert.ok(!html.includes('Download scores'));
assert.ok(!html.includes('= column best'));
assert.ok(!html.includes('<strong>Figure 2.</strong>'));
assert.ok(!html.includes('<strong>Figure 3.</strong>'));
console.log('PASS: model metadata coverage, release months, parameter counts and requested display removals.');
