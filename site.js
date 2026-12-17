'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const config = Object.freeze({ quotesPath: '', proxyReadKey: '' }); // Set a same-origin HTTPS proxy path and a publishable read key to enable; provider secrets belong on the server.
  const assets = [
    ['SPX','S&P 500','المؤشر الأمريكي','index',5892.43,0.68,9.1,1],
    ['IXIC','NASDAQ','ناسداك المركّب','index',18824.17,1.12,13.2,2],
    ['EGX30','EGX30','مؤشر البورصة المصرية','index',31348.52,-0.47,10.3,3],
    ['TASI','تاسي','مؤشر السوق السعودية','index',11986.4,0.32,4.6,4],
    ['AAPL','Apple','تقنية · AAPL','stock',224.37,0.59,8.8,5],
    ['MSFT','Microsoft','تقنية · MSFT','stock',425.62,-0.31,12.4,6],
    ['NVDA','NVIDIA','تقنية · NVDA','stock',138.87,1.85,22.8,7],
    ['GOOGL','Alphabet','تقنية · GOOGL','stock',172.48,-0.74,11.7,8]
  ].map(([id,name,desc,kind,close,daily,annual,seed]) => ({id,name,desc,kind,close,daily,annual,seed,unit:kind==='index'?'نقطة':'دولار'}));
  const getAsset = (id) => assets.find(x => x.id === id);
  const defaults = assets.slice(0,4).map(x=>x.id);
  const periods = {day:'يوم',week:'أسبوع',month:'شهر',year:'سنة'};
  const horizon = {day:1,week:5,month:22,year:252};
  const price = v => new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
  const pct = v => (v<0?'−':v>0?'+':'')+Math.abs(v).toFixed(2)+'%';
  const tone = v => v<0?'down':v>0?'up':'';
  const arrow = v => v<0?'▼':v>0?'▲':'•';
  const read = (key,fallback) => {try {return JSON.parse(localStorage.getItem(key)) ?? fallback;} catch {return fallback;}};
  const write = (key,value) => {try {localStorage.setItem(key,JSON.stringify(value));return true;} catch {return false;}};
  const ids = (key,fallback) => {const x=read(key,fallback); return Array.isArray(x) ? [...new Set(x.filter(id=>getAsset(id)))]:fallback;};
  const query = new URLSearchParams(location.search);
  const el = (tag,cls,txt) => {const x=document.createElement(tag); if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x;};
  const bdi = (txt,cls) => el('bdi',cls,txt);

  // Deterministic synthetic prices. Overlapping periods use the same points and the day change agrees with the ticker.
  function quoteAt(a,ago) {
    if(ago<=0) return a.close;
    const prev=a.close/(1+a.daily/100);
    if(ago<=1) {
      const x=ago, ripple=Math.sin(x*2*Math.PI)*(1-x)*x*0.008;
      return a.close+(prev-a.close)*x+a.close*ripple*Math.sin(a.seed);
    }
    const x=(ago-1)/251;
    const vol=a.kind==='index'?0.026:0.054;
    const wav=Math.sin(Math.PI*Math.sqrt(x))*Math.sin(x*14+a.seed)*vol+Math.sin(Math.PI*x)*Math.sin(x*31+a.seed)*vol*0.64;
    const annualStart=a.close/(1+a.annual/100);
    return prev+(annualStart-prev)*x + a.close*(wav+(Math.sin((ago-1)*1.14+a.seed)-Math.sin(a.seed))*0.004*Math.sin(Math.PI*x));
  }
  function series(a,p) {
    const d=horizon[p];
    const n=p==='day'?28:p==='week'?15:p==='month'?23:50;
    return Array.from({length:n},(_,i)=>quoteAt(a,d*(1-i/(n-1))));
  }
  const change=(a,p)=>(a.close/quoteAt(a,horizon[p])-1)*100;
  function spark(a) {
    const vals=series(a,'month'), lo=Math.min(...vals), hi=Math.max(...vals);
    const pts=vals.map((v,i)=>`${i*90/(vals.length-1)},${30-28*((v-lo)/(hi-lo||1))}`).join(' ');
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'), line=document.createElementNS(ns,'polyline');
    svg.setAttribute('viewBox','0 0 92 32');svg.setAttribute('class','spark '+tone(change(a,'month')));svg.setAttribute('aria-hidden','true');
    line.setAttribute('fill','none');line.setAttribute('stroke','currentColor');line.setAttribute('stroke-width','2');line.setAttribute('points',pts);
    svg.append(line);return svg;
  }

  // The optional adapter expects a same-origin proxy returning {quotes:[{id,price,changePct,asOf}]}.
  // It never mixes spot data into the simulated chart or lab. If off or unavailable, demo data stays visible.
  async function requestQuotes() {
    if(!config.quotesPath || !config.proxyReadKey || location.protocol!=='https:') return [];
    const endpoint=new URL(config.quotesPath,location.href);
    if(endpoint.origin!==location.origin) return [];
    try {
      const r=await fetch(endpoint,{headers:{'Authorization':`Bearer ${config.proxyReadKey}`},cache:'no-store',signal:AbortSignal.timeout(3500)});
      if(!r.ok)return [];
      const data=await r.json();
      if(!Array.isArray(data.quotes))return [];
      return data.quotes.filter(q=>q && getAsset(q.id) && Number.isFinite(q.price) && q.price>0 && Number.isFinite(q.changePct) && typeof q.asOf==='string' && Number.isFinite(Date.parse(q.asOf)));
    } catch { return []; }
  }
  if($('ticker-items') || $('markets-app')) requestQuotes().then(quotes=>{
    if(!quotes.length)return;
    const root=$('markets-app') || $('ticker-items').closest('.ticker');
    const panel=el('aside','notice'); panel.append(el('strong',null,'أسعار واردة من الخادم الوسيط، منفصلة عن النموذج:'));
    const rows=el('ul');
    for(const q of quotes) {const r=el('li'); r.append(bdi(getAsset(q.id).name),' · ',bdi(price(q.price)),' · ',bdi(pct(q.changePct)),' · ',bdi(new Date(q.asOf).toISOString()));rows.append(r);}
    panel.append(rows);root.prepend(panel);
  });

  const theme=$('theme');
  if(theme) {
    const paint=()=>{
      const isLight=document.documentElement.dataset.theme==='light';
      theme.textContent=isLight?'☾ ليلي':'☀ نهاري'; theme.setAttribute('aria-pressed',String(isLight));
      theme.setAttribute('aria-label',isLight?'تبديل إلى الوضع الليلي':'تبديل إلى الوضع النهاري');
      document.querySelector('meta[name=theme-color]').content=isLight?'#f7f8fb':'#0B0E14';
    };
    paint(); theme.addEventListener('click',()=>{
      const value=document.documentElement.dataset.theme==='light'?'dark':'light';
      document.documentElement.dataset.theme=value;
      try{localStorage.setItem('cf-theme',value);}catch{} paint();
    });
  }
  if($('ticker-items')) {
    const chips=ids('cf-ticker',defaults).map(id=>{
      const a=getAsset(id),chip=el('a','ticker-chip');chip.href='markets.html?asset='+a.id;
      chip.append(bdi(a.name),bdi(price(a.close)),bdi(arrow(a.daily)+' '+pct(a.daily),tone(a.daily)));return chip;
    });
    $('ticker-items').replaceChildren(...(chips.length?chips:[el('span',null,'لم تختر رموزاً للشريط')]));
  }
  if($('ticker-settings')) {
    const root=$('ticker-settings'),status=$('ticker-status');
    const inputs=[];
    let picked=ids('cf-ticker',defaults);
    for(const a of assets) {
      const label=el('label','check-row'),opt=el('input');opt.type='checkbox';opt.value=a.id;
      opt.checked=picked.includes(a.id); label.append(opt,bdi(a.name)); root.append(label);inputs.push(opt);
      opt.addEventListener('change',()=>{
        picked=inputs.filter(x=>x.checked).map(x=>x.value);
        status.textContent=write('cf-ticker',picked)?'تم حفظ الشريط.':'تعذّر الحفظ على هذا المتصفح.';
      });
    }
    $('ticker-reset').addEventListener('click',()=>{
      inputs.forEach(x=>x.checked=defaults.includes(x.value));
      status.textContent=write('cf-ticker',defaults)?'تمت استعادة الرموز الأصلية.':'تعذّر الحفظ على هذا المتصفح.';
    });
  }
  if($('lab-asset')) {
    const sel=$('lab-asset'), time=$('lab-period'), apply=$('lab-apply');
    let optgroup;
    for(const [label,group] of [['قائمة المتابعة',assets.filter(a=>ids('cf-watch',[]).includes(a.id))],['كل الأصول',assets]]) {
      if(!group.length)continue;
      optgroup=el('optgroup');optgroup.label=label;
      group.forEach(a=>{const op=el('option',null,a.name);op.value=a.id;optgroup.append(op);});sel.append(optgroup);
    }
    if(getAsset(query.get('asset')))sel.value=query.get('asset');
    if(Object.hasOwn(periods,query.get('period')))time.value=query.get('period');
    function benchmark(){const a=getAsset(sel.value);return a?{name:a.name,period:periods[time.value],move:change(a,time.value),applied:apply.checked}:null;}
    window.chaosLab={benchmark};
    function updateLab(){
      const b=benchmark(), line=$('lab-impact');
      time.disabled=apply.disabled=!b;
      if(!b)apply.checked=false;
      line.replaceChildren(...(b?['نموذج توضيحي: ',bdi(b.name),' · ',bdi(pct(b.move),tone(b.move)),` خلال فترة ${b.period}.`]:['أضف مرجعاً لتقدير أثر تغيّر السوق على الإيراد.']));
      document.dispatchEvent(new Event('chaos-benchmark'));
    }
    for(const x of [sel,time,apply]) x.addEventListener('change',updateLab);
    updateLab();
    if(query.get('scenario')==='launch') document.addEventListener('DOMContentLoaded',()=>document.querySelector('[data-preset=launch]')?.click(),{once:true});
  }
  if($('markets-app')) {
    const vis=$('chart'), range=$('chart-point'), compare=$('compare');
    let selected=getAsset(query.get('asset')) || assets[0], period='month', comparison='', fav=ids('cf-watch',[]), plot;
    for(const a of assets){const opt=el('option',null,a.name);opt.value=a.id;compare.append(opt);}
    const normalize=vals=>vals.map(n=>100*n/vals[0]);
    function plotChart(atEnd) {
      const other=getAsset(comparison), w=Math.max(230,Math.round(vis.clientWidth)), h=w<460?194:245, pad={l:61,r:13,t:14,b:29}, bottom=h-pad.b;
      const raw=series(selected,period), base=other?normalize(raw):raw;
      const second=other?normalize(series(other,period)):[];
      const all=[...base,...second], lo=Math.min(...all), hi=Math.max(...all), buffer=(hi-lo||1)*0.16;
      const yLow=lo-buffer, yHi=hi+buffer;
      const xx=i=>pad.l+(w-pad.r-pad.l)*i/(base.length-1);
      const yy=v=>pad.t+(bottom-pad.t)*(yHi-v)/(yHi-yLow);
      const path=vals=>vals.map((v,i)=>(i?'L':'M')+xx(i).toFixed(1)+','+yy(v).toFixed(1)).join(' ');
      const basePath=path(base), secondPath=other?path(second):'';
      const grids=Array.from({length:5},(_,i)=>{
        const y=pad.t+i*(bottom-pad.t)/4, val=yHi-i*(yHi-yLow)/4;
        return `<path class="grid" d="M${pad.l},${y}H${w-pad.r}"/><text class="svg-label" x="${pad.l-6}" y="${y+4}" text-anchor="end">${price(val)}</text>`;
      }).join('');
      vis.setAttribute('aria-label',`رسم أداء ${selected.name}${other?' مقارنةً بـ '+other.name:''} خلال فترة ${periods[period]}`);
      vis.innerHTML=`<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><linearGradient id="area-fill" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#ff5a1f" stop-opacity=".28"/><stop offset="100%" stop-color="#ff5a1f" stop-opacity=".015"/></linearGradient></defs>${grids}<path fill="url(#area-fill)" d="${basePath} L${xx(base.length-1)},${bottom} H${pad.l} Z"/><path class="plot-line" d="${basePath}" fill="none" stroke-width="2.4" stroke-linejoin="round"/>${other?`<path class="compare-line" d="${secondPath}" fill="none" stroke-width="2.3" stroke-linejoin="round"/>`:''}<path class="chart-cursor" id="chart-cursor"/><circle id="chart-dot" r="4" class="plot-line" fill="var(--plot-bg)" stroke-width="2"/><text class="svg-label" x="${pad.l}" y="${h-8}" text-anchor="start">بداية الفترة</text><text class="svg-label" x="${w-pad.r}" y="${h-8}" text-anchor="end">نهاية الفترة</text></svg>`;
      plot={base,second,other,xx,yy,bottom,pad,w};
      range.max=String(base.length-1);if(atEnd)range.value=range.max;
      readPoint();
    }
    function readPoint(){
      const i=Number(range.value), {xx,yy,base,second,other,pad,bottom}=plot;
      const x=xx(i);$('chart-cursor').setAttribute('d',`M${x},${pad.t}V${bottom}`);
      $('chart-dot').setAttribute('cx',x);$('chart-dot').setAttribute('cy',yy(base[i]));
      const out=$('chart-readout');
      const one=bdi(`${selected.name}: ${price(base[i])}`);one.style.color='var(--accent-text)';
      const two=other?bdi(`${other.name}: ${price(second[i])}`):null;
      if(two){two.style.color='var(--chart-compare,#4f93ed)';out.replaceChildren(one,' · ',two);}
      else out.replaceChildren(one,' '+selected.unit);
      range.setAttribute('aria-valuetext',out.textContent);
    }
    function setFav(id){
      fav=fav.includes(id)?fav.filter(x=>x!==id):[...fav,id];write('cf-watch',fav);
    }
    function header(){
      const n=$('chart-title');n.replaceChildren(bdi(selected.name));
      const delta=change(selected,period), other=getAsset(comparison);
      const stats=$('chart-stats');stats.replaceChildren(bdi(price(selected.close)),' '+selected.unit+' · ',bdi(arrow(delta)+' '+pct(delta),tone(delta)));
      if(other){const val=change(other,period);stats.append(' · ',bdi(other.name),' ',bdi(pct(val),tone(val)));}
      const star=$('chart-fav');star.setAttribute('aria-pressed',String(fav.includes(selected.id)));star.textContent=fav.includes(selected.id)?'★ في قائمة المتابعة':'☆ أضف لقائمة المتابعة';
      $('open-lab').href='lab.html?asset='+selected.id+'&period='+period+'#market-link';
      for(const o of compare.options)o.disabled=o.value===selected.id;
      compare.value=comparison;
      document.querySelectorAll('#periods button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period===period)));
    }
    function list(focusKey,focusType){
      const filter=$('asset-filter').value, sort=$('asset-sort').value, root=$('asset-list');
      const items=assets.filter(a=>filter==='all'||a.kind===filter||(filter==='fav'&&fav.includes(a.id)));
      if(sort==='top'||sort==='bottom')items.sort((a,b)=>(a.daily-b.daily)*(sort==='top'?-1:1));
      if(sort==='name')items.sort((a,b)=>a.name.localeCompare(b.name,'ar'));
      root.replaceChildren();let nextFocus;
      for(const a of items){
        const row=el('div','asset-row'),select=el('button','btn asset-picker'),star=el('button','btn star',fav.includes(a.id)?'★':'☆');
        select.type=star.type='button'; select.setAttribute('aria-pressed',String(a.id===selected.id));
        star.setAttribute('aria-pressed',String(fav.includes(a.id)));star.setAttribute('aria-label',(fav.includes(a.id)?'إزالة ':'إضافة ')+a.name+' من أو إلى قائمة المتابعة');
        const name=el('span','asset-name');name.append(bdi(a.name),el('small',null,a.desc));
        const value=el('span','asset-price');value.append(bdi(price(a.close)+' '+a.unit),bdi(arrow(a.daily)+' '+pct(a.daily),tone(a.daily)));
        select.append(name,value,spark(a)); row.append(select,star);root.append(row);
        select.addEventListener('click',()=>{selected=a;if(comparison===a.id)comparison='';header();plotChart(true);list(a.id,'select');$('chart-title').scrollIntoView({block:'nearest'});});
        star.addEventListener('click',()=>{setFav(a.id);header();list(a.id,'star');});
        if(focusKey===a.id)nextFocus=focusType==='star'?star:select;
      }
      if(!items.length)root.append(el('p','notice','قائمة المتابعة فارغة. اختر «كل الأصول» واضغط النجمة بجوار أصل لإضافته.'));
      if(focusKey)(nextFocus||$('asset-filter')).focus({preventScroll:true});
    }
    $('periods').addEventListener('click',e=>{const b=e.target.closest('button[data-period]');if(!b)return;period=b.dataset.period;header();plotChart(true);});
    $('chart-fav').addEventListener('click',()=>{setFav(selected.id);header();list();});
    compare.addEventListener('change',()=>{comparison=compare.value;header();plotChart(true);});
    $('asset-filter').addEventListener('change',()=>list());$('asset-sort').addEventListener('change',()=>list());
    range.addEventListener('input',readPoint);
    vis.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;const f=vis.getBoundingClientRect();const i=Math.round((e.clientX-f.left-plot.pad.l)/(plot.w-plot.pad.l-plot.pad.r)*(plot.base.length-1));range.value=String(Math.min(plot.base.length-1,Math.max(0,i)));readPoint();});
    header();plotChart(true);list();
    if(window.ResizeObserver) {
      let prev=vis.clientWidth;
      new ResizeObserver(()=>{const w=vis.clientWidth;if(w!==prev){prev=w;plotChart(false);}}).observe(vis);
    }
  }
  if('serviceWorker' in navigator && ['https:','http:'].includes(location.protocol)) {
    window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}),{once:true});
  }
})();
