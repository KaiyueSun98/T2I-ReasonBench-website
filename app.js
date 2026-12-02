'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const GROUPS = {diffusion:'Diffusion models',unified:'Unified multimodal models',proprietary:'Proprietary models'};
  const COLORS = {diffusion:'#3675b4',unified:'#a06a24',proprietary:'#437e61'};
  // Match the manuscript's Python formatting: exact midpoint ties round to even.
  const number = value => {
    if(Number.isInteger(value*4) && !Number.isInteger(value*2)) {
      const lower=Math.floor(value*10);
      return ((lower%2===0?lower:lower+1)/10).toFixed(1);
    }
    return value.toFixed(1);
  };
  const escape = str => String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const change = value => {
    const rounded = Number(number(Math.abs(value)));
    return `<span class="delta ${rounded===0?'unchanged':value>0?'increase':'decrease'}">${rounded===0?'0.0':(value>0?'+':'−')+rounded.toFixed(1)}</span>`;
  };
  let data, metadata, evaluator, tableCategory='all', tableGroup='all', search='';
  const sort = {original:null,pipeline:null};
  const visibleGroups = new Set(Object.keys(GROUPS));
  let chartCategory='overall', chartMode='original', chartMetric='total', focusModel='all';
  const models = () => evaluator.models;
  const category = id => data.categories.find(c=>c.id===id);
  const displayName = (m,mode) => m.id==='bagel'?`${m.name} ${mode==='original'?'w/ Thinking':'w/o Thinking'}`:m.name;
  const get = (m,mode,key) => key==='overall'?m[mode].overall:key.split('.').reduce((v,k)=>v[k],m[mode]);
  function renderEvaluatorTabs() {
    for (const target of ['evaluator-tabs','landscape-evaluators']) {
      $(target).innerHTML = data.evaluators.map(e=>`<button role="tab" id="${target}-${e.id}" aria-selected="${e.id===evaluator.id}" tabindex="${e.id===evaluator.id?0:-1}" aria-controls="${target==='evaluator-tabs'?'results-panel':'landscape-chart'}" data-id="${e.id}">${escape(e.label)}</button>`).join('');
      $(target).querySelectorAll('button').forEach(button=> {
        button.addEventListener('click',()=>{selectEvaluator(button.dataset.id);$(target).querySelector('[aria-selected="true"]').focus({preventScroll:true});});
        button.addEventListener('keydown',event=>{
          if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
          event.preventDefault(); const current=data.evaluators.findIndex(e=>e.id===evaluator.id);
          const i=event.key==='Home'?0:event.key==='End'?data.evaluators.length-1:(current+(event.key==='ArrowRight'?1:-1)+data.evaluators.length)%data.evaluators.length;
          selectEvaluator(data.evaluators[i].id); $(target).querySelector('[aria-selected="true"]').focus();
        });
      });
    }
  }
  function renderEvaluatorContext() {
    const paper=evaluator.id==='gemini-2.5-pro';
    $('data-status').textContent=evaluator.description||'Gemini 2.5 Pro · Revised manuscript results · 16 generation models';
    $('original-source').textContent=paper?'Direct image generation · Paper Table 5':`Direct image generation · ${evaluator.sourceLabel}`;
    $('pipeline-source').textContent=paper?'LLM-rewritten prompts · Paper Table 6':`LLM-rewritten prompts · ${evaluator.sourceLabel}`;
    $('evaluator-source-note').textContent=evaluator.methodNote||'Component values reproduce Tables 5 and 6 of the revised manuscript (900 prompts, including 300 scientific prompts). The linked arXiv preprint and code repository may contain an earlier release.';
    $('results-panel').setAttribute('aria-labelledby',`evaluator-tabs-${evaluator.id}`);
    $('landscape-chart').dataset.evaluator=evaluator.id;
  }
  function selectEvaluator(id) { evaluator=data.evaluators.find(e=>e.id===id);renderEvaluatorTabs();renderEvaluatorContext();renderTables();populateModelSelect();renderChart(); }
  function renderTables() { renderTable('original');renderTable('pipeline'); }
  function renderTable(mode) {
    const cats=data.categories.filter(c=>tableCategory==='all'||c.id===tableCategory);
    const keys=cats.flatMap(c=>[...c.metrics.map(m=>`${c.id}.${m.id}`),`${c.id}.total`]).concat('overall');
    let rows=models().filter(m=>(tableGroup==='all'||m.group===tableGroup)&&m.name.toLowerCase().includes(search));
    const s=sort[mode];
    if(s) rows.sort((a,b)=>s.key==='model'?s.direction*a.name.localeCompare(b.name):s.direction*(get(a,mode,s.key)-get(b,mode,s.key)));
    function heading(label,key,extra='') {
      const active=s?.key===key;
      return `<th scope="col" class="${extra}" ${active?`aria-sort="${s.direction===1?'ascending':'descending'}"`:''}><button data-sort="${key}" title="Sort by ${escape(label)}" aria-label="Sort ${mode} by ${escape(label)}">${label}<span class="sort-icon" aria-hidden="true">${active?(s.direction===1?'↑':'↓'):'↕'}</span></button></th>`;
    }
    let html=`<caption class="sr-only">${mode==='original'?'Original':'Pipeline'} prompt component scores on a 0–100 scale</caption><thead><tr><th class="model-head" rowspan="2" scope="col"><button data-sort="model" aria-label="Sort ${mode} by model">Model <span aria-hidden="true">↕</span></button></th>`;
    html+=cats.map(c=>`<th class="${c.id} category-end" colspan="${c.metrics.length+1}" scope="colgroup">${c.label}</th>`).join('');
    html+=`<th rowspan="2" class="overall" scope="col" ${s?.key==='overall'?`aria-sort="${s.direction===1?'ascending':'descending'}"`:''}><button data-sort="overall" aria-label="Sort ${mode} by overall">Overall <span aria-hidden="true">${s?.key==='overall'?(s.direction===1?'↑':'↓'):'↕'}</span></button></th></tr><tr>`;
    html+=cats.map(c=>c.metrics.map(m=>heading(m.short,`${c.id}.${m.id}`,c.id)).join('')+heading('Total',`${c.id}.total`,'total category-end')).join('');
    html+='</tr></thead><tbody>';
    let lastGroup='';
    for(const m of rows) {
      if(!s&&m.group!==lastGroup){html+=`<tr class="family-row"><th colspan="${keys.length+1}" scope="rowgroup">${GROUPS[m.group]}</th></tr>`;lastGroup=m.group;}
      html+=`<tr data-model="${m.id}"><th scope="row" class="model-cell"><i class="dot ${m.group}" aria-hidden="true"></i>${escape(m.name)}${m.id==='bagel'?`<small>${mode==='original'?'with Thinking':'without Thinking'}</small>`:''}</th>`;
      for(const k of keys) {
        const val=get(m,mode,k), original=get(m,'original',k);
        const cls=k==='overall'?'overall':k.endsWith('.total')?'total category-end':'';
        html+=`<td class="${cls}" data-key="${k}" data-value="${val}" title="${escape(displayName(m,mode))} · ${k}: ${val.toFixed(4)}${mode==='pipeline'?` (change ${(val-original).toFixed(4)})`:''}"><span class="score">${number(val)}</span>${mode==='pipeline'?change(val-original):''}</td>`;
      }
      html+='</tr>';
    }
    if(!rows.length)html+=`<tr><td colspan="${keys.length+1}" style="text-align:center;padding:28px">No matching models. Try another name or reset the filters.</td></tr>`;
    html+='</tbody>';
    $(`${mode}-table`).innerHTML=html;
    $(`${mode}-table`).querySelectorAll('[data-sort]').forEach(button=>button.addEventListener('click',()=>{
      const key=button.dataset.sort;
      sort[mode]={key,direction:sort[mode]?.key===key?-sort[mode].direction:key==='model'?1:-1};
      renderTable(mode);
      $(`${mode}-table`).querySelector(`[data-sort="${key}"]`).focus({preventScroll:true});
    }));
    if(mode==='original')$('original-count').textContent=`${rows.length} / ${models().length} models`;
  }
  function populateModelSelect() {
    $('chart-model').innerHTML='<option value="all">All models</option>'+models().map(m=>`<option value="${m.id}">${escape(m.name)}</option>`).join('');
    if(!models().some(m=>m.id===focusModel))focusModel='all';
    $('chart-model').value=focusModel;
  }
  function populateMetricSelect() {
    const options=chartCategory==='overall'?[{id:'total',label:'Overall score'}]:[{id:'total',label:'Weighted total'},...category(chartCategory).metrics];
    if(!options.some(m=>m.id===chartMetric))chartMetric='total';
    $('chart-metric').innerHTML=options.map(m=>`<option value="${m.id}">${m.label}</option>`).join('');
    $('chart-metric').value=chartMetric;
  }
  const chartValue = (m,mode) => chartCategory==='overall'?m[mode].overall:m[mode][chartCategory][chartMetric];
  const chartLabel = () => chartCategory==='overall'?'Overall':category(chartCategory).label;
  const metricLabel = () => chartCategory==='overall'?'Overall':chartMetric==='total'?'Weighted total':category(chartCategory).metrics.find(m=>m.id===chartMetric).label;
  const releaseDate = info => new Date(`${info.released}-15T00:00:00Z`).getTime();
  const radius = info => info.parametersB===null?16:6*Math.sqrt(info.parametersB);
  function detail(m) {
    const info=metadata[m.id];
    const entries=chartCategory==='overall'?data.categories.map(c=>({label:c.label,a:m.original[c.id].total,b:m.pipeline[c.id].total})):
      category(chartCategory).metrics.map(v=>({label:v.label,a:m.original[chartCategory][v.id],b:m.pipeline[chartCategory][v.id]}));
    const a=chartCategory==='overall'?m.original.overall:m.original[chartCategory].total,b=chartCategory==='overall'?m.pipeline.overall:m.pipeline[chartCategory].total;
    $('point-detail').innerHTML=`<div class="detail-layout"><div><p class="eyebrow">${chartLabel()}</p><h3>${escape(m.name)}</h3><p class="detail-group">${GROUPS[m.group]}</p><p>Released ${info.released}<br>Parameters: ${escape(info.sizeLabel)}</p><a href="${info.source}" target="_blank" rel="noopener">Model source ↗</a></div><div><div class="detail-line head"><span>Score (0–100)</span><span>Original</span><span>Pipeline</span></div>${entries.map(v=>`<div class="detail-line"><span>${v.label}</span><b>${number(v.a)}</b><b>${number(v.b)}</b></div>`).join('')}<div class="detail-line"><span>${chartCategory==='overall'?'Overall':'Weighted total'}</span><b>${number(a)}</b><b>${number(b)}</b></div></div><div><p class="detail-change">${chartCategory==='overall'?'Overall':'Total'} change ${change(b-a)}</p><p class="quiet">${m.id==='bagel'?'Original: with Thinking.<br>Pipeline: without Thinking.':'Original and pipeline use the corresponding scores in the leaderboards above.'}</p></div></div>`;
  }
  function renderMetadata() {
    $('model-metadata').innerHTML='<thead><tr><th scope="col">Model</th><th scope="col">Release month</th><th scope="col">Parameters</th><th scope="col">Source</th></tr></thead><tbody>'+models().map(m=>{const i=metadata[m.id];return `<tr><th scope="row">${escape(m.name)}</th><td>${i.released}</td><td>${escape(i.sizeLabel)}</td><td><a href="${i.source}" target="_blank" rel="noopener">Primary source ↗</a></td></tr>`;}).join('')+'</tbody>';
  }
  function renderChart() {
    const active=models().filter(m=>visibleGroups.has(m.group)&&(focusModel==='all'||m.id===focusModel));
    const modes=chartMode==='both'?['original','pipeline']:[chartMode];
    const all=active.flatMap(m=>modes.map(mode=>({m,mode,info:metadata[m.id],score:chartValue(m,mode)})));
    const zoom=Number($('chart-zoom').value);
    $('chart-zoom-value').textContent=`${zoom.toFixed(1)}×`;
    const W=1100*zoom,H=620*zoom,left=80,right=W-60,top=55,bottom=H-76;
    const xmin=Date.UTC(2024,0,1),xmax=Date.UTC(2025,11,1);
    const ymin=all.length?Math.max(0,Math.floor((Math.min(...all.map(p=>p.score))-12)/10)*10):0;
    const ymax=all.length?Math.min(100,Math.ceil((Math.max(...all.map(p=>p.score))+12)/10)*10):100;
    const x=v=>left+(v-xmin)/(xmax-xmin)*(right-left),y=v=>bottom-(v-ymin)/(ymax-ymin)*(bottom-top);
    const chart=$('landscape-chart');
    chart.setAttribute('viewBox',`0 0 ${W} ${H}`);
    chart.style.width=zoom===1?'100%':`${zoom*100}%`;
    chart.style.minWidth=`${1000*zoom}px`;
    chart.setAttribute('aria-label',`${chartLabel()}: ${metricLabel()} score by release date`);
    let svg=`<title>${chartLabel()}: ${metricLabel()} score by release date</title><desc>Each labeled bubble is a model. Area is proportional to published parameter count; unknown sizes have fixed-size dashed outlines. Original prompts use pale fills and pipeline prompts use solid fills. Zoom and scroll to explore.</desc><rect width="${W}" height="${H}" fill="white"/>`;
    const step=zoom>=2?2:3;
    for(let month=0;month<24;month+=step){const d=Date.UTC(2024,month,1);if(d>xmax)break;const date=new Date(d),label=date.toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'});svg+=`<line class="chart-grid" x1="${x(d)}" x2="${x(d)}" y1="${top}" y2="${bottom}"/><text class="chart-axis" text-anchor="middle" x="${x(d)}" y="${bottom+27}">${label}</text>`;}
    for(let t=ymin;t<=ymax;t+=10)svg+=`<line class="chart-grid" x1="${left}" x2="${right}" y1="${y(t)}" y2="${y(t)}"/><text class="chart-axis" text-anchor="end" x="${left-14}" y="${y(t)+4}">${t}</text>`;
    svg+=`<text class="axis-title" x="${(left+right)/2}" y="${H-18}" text-anchor="middle">Release date</text><text class="axis-title" transform="translate(23 ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">${metricLabel()} score (0–100)</text>`;
    if(chartMode==='both')for(const m of active)svg+=`<line class="chart-connector" stroke="${COLORS[m.group]}" x1="${x(releaseDate(metadata[m.id]))}" x2="${x(releaseDate(metadata[m.id]))}" y1="${y(chartValue(m,'original'))}" y2="${y(chartValue(m,'pipeline'))}"/>`;
    // Label placement leaves the true date and score coordinates unchanged.
    const points=all.map(p=>({...p,cx:x(releaseDate(p.info)),cy:y(p.score),r:radius(p.info)}));
    const occupied=[];
    const labels=[];
    for(const p of [...points].sort((a,b)=>a.cy-b.cy||b.cx-a.cx)){
      const text=p.m.name+(chartMode==='both'?` (${p.mode==='original'?'O':'P'})`:''),width=text.length*6.9+8,height=20;
      const candidates=[];
      for(let distance=0;distance<230;distance+=22){
        for(const side of [1,-1])for(const dy of (distance===0?[0]:[-distance,distance])){
          const lx=side===1?p.cx+p.r+10:p.cx-p.r-10-width,ly=p.cy-10+dy;
          candidates.push({x:lx,y:ly,w:width,h:height,cost:distance});
        }
        candidates.push({x:p.cx-width/2,y:p.cy-p.r-26-distance,w:width,h:height,cost:distance+15});
        candidates.push({x:p.cx-width/2,y:p.cy+p.r+9+distance,w:width,h:height,cost:distance+15});
      }
      const overlaps=(a,b)=>a.x<b.x+b.w+4&&a.x+a.w+4>b.x&&a.y<b.y+b.h+3&&a.y+a.h+3>b.y;
      const ranked=candidates.filter(c=>c.x>=left+4&&c.x+c.w<=W-12&&c.y>=14&&c.y+c.h<=bottom-3).map(c=>({c,cost:c.cost+occupied.filter(o=>overlaps(c,o)).length*10000+points.filter(o=>overlaps(c,{x:o.cx-o.r,y:o.cy-o.r,w:o.r*2,h:o.r*2})).length*1500})).sort((a,b)=>a.cost-b.cost);
      const box=ranked[0]?.c||{x:p.cx+10,y:p.cy-25,w:width,h:height};occupied.push(box);labels.push({p,box,text});
    }
    for(const {p,box} of labels){const tx=Math.max(box.x,Math.min(p.cx,box.x+box.w)),ty=Math.max(box.y,Math.min(p.cy,box.y+box.h));svg+=`<line class="label-connector" stroke="${COLORS[p.m.group]}" x1="${p.cx}" y1="${p.cy}" x2="${tx}" y2="${ty}"/>`;}
    // Render larger bubbles first so smaller ones remain selectable.
    for(const p of [...points].sort((a,b)=>b.r-a.r)){
      const title=`${p.m.name} · ${p.mode}\n${metricLabel()}: ${number(p.score)}\nReleased: ${p.info.released}\nParameters: ${p.info.sizeLabel}`;
      svg+=`<circle class="chart-point" data-id="${p.m.id}" data-mode="${p.mode}" data-score="${p.score}" data-release="${p.info.released}" data-parameters="${p.info.parametersB??'unknown'}" cx="${p.cx}" cy="${p.cy}" r="${p.r}" stroke="${COLORS[p.m.group]}" stroke-width="2" ${p.info.parametersB===null?'stroke-dasharray="5 4"':''} fill="${COLORS[p.m.group]}" fill-opacity="${p.mode==='original'?'.13':'.65'}" tabindex="0" role="button" aria-label="${escape(title.replaceAll('\n',', '))}"><title>${escape(title)}</title></circle>`;
    }
    for(const {p,box,text} of labels)svg+=`<text class="point-label" data-model-label="${p.m.id}" x="${box.x+4}" y="${box.y+14}">${escape(text)}</text>`;
    if(!all.length)svg+=`<text x="${W/2}" y="${H/2}" text-anchor="middle" class="axis-title">Select a model family to show results.</text>`;
    chart.innerHTML=svg;
    chart.querySelectorAll('.chart-point').forEach(point=>{
      const show=()=>{detail(models().find(m=>m.id===point.dataset.id));chart.querySelectorAll('.chart-point').forEach(p=>p.style.opacity=p.dataset.id===point.dataset.id?'1':'.3');};
      const reset=()=>chart.querySelectorAll('.chart-point').forEach(p=>p.style.opacity='1');
      point.addEventListener('mouseenter',show);point.addEventListener('focus',show);
      point.addEventListener('click',()=>{focusModel=point.dataset.id;$('chart-model').value=focusModel;renderChart();});
      point.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();point.dispatchEvent(new MouseEvent('click'));}});
      point.addEventListener('mouseleave',reset);point.addEventListener('blur',reset);
    });
    if(active.length&&focusModel!=='all')detail(active[0]);
    else $('point-detail').innerHTML='<p class="eyebrow">Explore a model</p><p>Hover over or focus a bubble to compare original and pipeline scores. Select a bubble to isolate that model; choose “All models” to restore the full view.</p>';
  }
  async function init() {
    try {
      const responses=await Promise.all([fetch('data/scores.json',{cache:'no-cache'}),fetch('data/models.json',{cache:'no-cache'})]);
      if(responses.some(r=>!r.ok))throw new Error('Data unavailable');
      [data,metadata]=await Promise.all(responses.map(r=>r.json()));evaluator=data.evaluators[0];
      renderMetadata();
      $('table-category').insertAdjacentHTML('beforeend',data.categories.map(c=>`<option value="${c.id}">${c.label}</option>`).join(''));
      $('chart-category').innerHTML='<option value="overall">Overall (four-category mean)</option>'+data.categories.map(c=>`<option value="${c.id}">${c.label}</option>`).join('');
      $('chart-category').value=chartCategory;populateModelSelect();populateMetricSelect();renderEvaluatorTabs();renderEvaluatorContext();renderTables();renderChart();
      $('table-category').addEventListener('change',e=>{tableCategory=e.target.value;sort.original=sort.pipeline=null;renderTables();});
      $('table-group').addEventListener('change',e=>{tableGroup=e.target.value;renderTables();});
      $('model-search').addEventListener('input',e=>{search=e.target.value.trim().toLowerCase();renderTables();});
      $('reset-tables').addEventListener('click',()=>{tableCategory=tableGroup='all';search='';sort.original=sort.pipeline=null;$('table-category').value=$('table-group').value='all';$('model-search').value='';renderTables();});
      $('chart-category').addEventListener('change',e=>{chartCategory=e.target.value;populateMetricSelect();renderChart();});
      $('chart-mode').addEventListener('change',e=>{chartMode=e.target.value;renderChart();});
      $('chart-metric').addEventListener('change',e=>{chartMetric=e.target.value;renderChart();});
      $('chart-model').addEventListener('change',e=>{focusModel=e.target.value;renderChart();});
      $('chart-zoom').addEventListener('input',renderChart);
      $('chart-families').querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>{const g=button.dataset.group;visibleGroups.has(g)?visibleGroups.delete(g):visibleGroups.add(g);button.setAttribute('aria-pressed',String(visibleGroups.has(g)));renderChart();}));
    }catch(error){$('data-status').innerHTML='The interactive scores could not be loaded. Please reload the page.';console.error(error);}
  }
  $('copy-citation').addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText($('bibtex').textContent);$('copy-status').textContent='BibTeX copied.';}
    catch{const selection=window.getSelection(),range=document.createRange();range.selectNodeContents($('bibtex'));selection.removeAllRanges();selection.addRange(range);$('copy-status').textContent='Citation selected. Press Ctrl+C or ⌘C to copy.';}
  });
  init();
})();
