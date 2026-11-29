import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const data=JSON.parse(read('data/scores.json'));
const fixture=JSON.parse(read('scripts/expected-display.json'));
const app=read('app.js');
const formatter=app.match(/const number = value => \{[\s\S]*?\n  \};/)[0];
const number=vm.runInNewContext(`(()=>{${formatter};return number})()`);
assert.equal(data.categories.reduce((s,c)=>s+c.prompts,0),900);
assert.equal(data.evaluators.length,1);
const models=data.evaluators[0].models;
assert.equal(models.length,16);assert.equal(new Set(models.map(m=>m.id)).size,16);
const flatten=(m,mode)=>data.categories.flatMap(c=>[...c.metrics.map(k=>m[mode][c.id][k.id]),m[mode][c.id].total]).concat(m[mode].overall);
let totals=0,displayed=0,deltas=0;
for(const mode of ['original','pipeline'])for(const [i,m] of models.entries()){
  for(const c of data.categories){
    const v=m[mode][c.id];assert.ok(v.samples>0&&v.samples<=c.prompts);
    assert.ok(Math.abs(c.metrics.reduce((s,k)=>s+k.weight,0)-1)<1e-12);
    for(const k of c.metrics)assert.ok(Number.isFinite(v[k.id])&&v[k.id]>=0&&v[k.id]<=100);
    assert.ok(Math.abs(c.metrics.reduce((s,k)=>s+v[k.id]*k.weight,0)-v.total)<1e-9);totals++;
  }
  assert.ok(Math.abs(data.categories.reduce((s,c)=>s+m[mode][c.id].total,0)/4-m[mode].overall)<1e-9);
  assert.equal(fixture[mode][i].model,m.id);
  assert.deepEqual(flatten(m,mode).map(number),fixture[mode][i].display,`${mode}: ${m.name}`);displayed+=16;
  if(mode==='pipeline'){
    const a=flatten(m,'original');
    assert.deepEqual(flatten(m,mode).map((v,j)=>number(Math.abs(v-a[j]))),fixture.pipeline_deltas[i]);deltas+=16;
  }
}
const expectedCounts={original:[3198,3181,3194,4798],pipeline:[3199,3196,3195,4795]};
for(const mode of Object.keys(expectedCounts))assert.deepEqual(data.categories.map(c=>models.reduce((s,m)=>s+m[mode][c.id].samples,0)),expectedCounts[mode]);
const html=read('index.html');
for(const [,url] of html.matchAll(/(?:href|src)="([^"]+)"/g)){
  if(url.startsWith('#'))assert.ok(html.includes(`id="${url.slice(1)}"`),`Missing anchor ${url}`);
  else if(!url.startsWith('https://'))assert.ok(fs.existsSync(path.join(root,url)),`Missing file ${url}`);
}
for(const file of ['index.html','styles.css','app.js','data/scores.json','data/scores.csv','data/models.json']){
  const content=read(file);
  assert.ok(!/\/mnt\/dolphinfs|\/Users\/kaiyue|Bearer\s|sk-[a-zA-Z0-9]{15}|gh[pousr]_[a-zA-Z0-9]{20}|aigc\.sankuai|APP_ID\s*=/.test(content),`Private infrastructure/credential in ${file}`);
}
assert.ok(html.includes('ACL Findings 2026'));
assert.ok(!html.includes('ICLR 2026'));
console.log(`PASS: 16 models × 2 settings; ${totals} weighted category totals; ${displayed} displayed scores; ${deltas} deltas; image counts; internal links; public-export checks.`);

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
