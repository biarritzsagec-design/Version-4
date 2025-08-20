// ===== Sagec Plan Élec — V3 UX+ (Fix 5) =====
const canvas = document.getElementById('planCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = false;

// UI refs
const fileInput = document.getElementById('fileInput');
const logoInput = document.getElementById('logoInput');
const numeroLogement = document.getElementById('numeroLogement');
const nomResidence = document.getElementById('nomResidence');
const pdfControls = document.getElementById('pdfControls');
const prevPageBtn = document.getElementById('prevPage');
const nextPageBtn = document.getElementById('nextPage');
const pageInfo = document.getElementById('pageInfo');
const starter = document.getElementById('starter');

// Rightbar tools
const toolMask = document.getElementById('toolMask');
const toolAdd = document.getElementById('toolAdd');
const toolCircuit = document.getElementById('toolCircuit');
const finishCircuitBtn = document.getElementById('finishCircuit');
const toolMeasure = document.getElementById('toolMeasure');
const toolPan = document.getElementById('toolPan');
const toolMove = document.getElementById('toolMove');
const toolUndo = document.getElementById('toolUndo');
const toolDownload = document.getElementById('toolDownload');

// Palette & panels
const palette = document.getElementById('palette');
const closePalette = document.getElementById('closePalette');
const heightPicker = document.getElementById('heightPicker');
const heightCmInput = document.getElementById('heightCm');
const confirmHeight = document.getElementById('confirmHeight');
const maskPanel = document.getElementById('maskPanel');
const maskSizeInput = document.getElementById('maskSize');

// Scale / Calibration
const scaleInput = document.getElementById('scaleInput');
const calibrateBtn = document.getElementById('calibrateBtn');

// Elements buttons
function eltButtons(){ return Array.from(document.querySelectorAll('.elt')); }

// Symbols
const SYMBOLS = {
  'prise_standard':      { glyph: '⭘',  defaultHeight: 30,  name: 'Prise 16A' },
  'prise_etanche':       { glyph: '💧🔌', defaultHeight: 30,  name: 'Prise étanche' },
  'prise_rj45':          { glyph: '⌗',  defaultHeight: 110, name: 'Prise RJ45' },
  'prise_tv':            { glyph: '⌁',  defaultHeight: 110, name: 'Prise TV' },
  'prise_micro_onde':    { glyph: '🍲', defaultHeight: 110, name: 'Prise Micro-ondes' },
  'prise_four':          { glyph: '🔥', defaultHeight: 30,  name: 'Prise Four' },
  'prise_frigo':         { glyph: '🧊', defaultHeight: 110, name: 'Prise Frigo' },
  'prise_mal':           { glyph: '🧺', defaultHeight: 110, name: 'Prise MAL' },
  'prise_lave_vaisselle':{ glyph: '🍽️', defaultHeight: 110, name: 'Prise LV' },
  'seche_linge':         { glyph: '🌀', defaultHeight: 110, name: 'Sèche‑linge' },
  'seche_serviette':     { glyph: '♨️', defaultHeight: 120, name: 'Sèche‑serviette' },
  'robinet_puisage':     { glyph: '🚰', defaultHeight: 50,  name: 'Robinet de puisage' },
  'interrupteur':        { glyph: '⎋',  defaultHeight: 110, name: 'Interrupteur' },
  'lampe':               { glyph: '☼',  defaultHeight: null, name: 'Point lumineux' },
};

// ===== State =====
let baseImage = null;
let baseW = 1600, baseH = 900;
let pdfDoc = null, currentPage = 1, totalPages = 0;

let items = [];    // {id,x,y,type,status,heightCm}
let circuits = []; // {color, points:[{x,y}]}
let currentCircuit = null;

let masks = [];    // {x,y,size}

let measures = [];     // {id,a:{x,y},b:{x,y}}
let currentMeasure = null;
let selectedMeasureId = null;

let mode = 'pan';
let zoom = 1, offsetX = 0, offsetY = 0;
let isMouseDown = false, isPanning = false, isMasking = false;
let panStart = {x:0,y:0};
let rafId = null;

let draggingItemId = null;
let dragDelta = {x:0,y:0};

let cmPerPx = 1; // base ratio
scaleInput.value = cmPerPx;

// Logo
let logoImage = null;

// Undo/Redo
let undoStack = [], redoStack = [];
function snapshot(){
  undoStack.push(JSON.parse(JSON.stringify({items, circuits, masks, measures, zoom, offsetX, offsetY, currentPage, cmPerPx})));
  if (undoStack.length>200) undoStack.shift();
  redoStack = [];
}
function undo(){ if(!undoStack.length) return;
  redoStack.push(JSON.parse(JSON.stringify({items, circuits, masks, measures, zoom, offsetX, offsetY, currentPage, cmPerPx})));
  const prev = undoStack.pop(); ({items, circuits, masks, measures, zoom, offsetX, offsetY, currentPage, cmPerPx} = prev);
  scaleInput.value = cmPerPx;
  if (pdfDoc) renderPDFPage(currentPage, false).then(requestDraw); else requestDraw();
}

// ===== Rendering =====
function resizeCanvas(){
  const rect = document.getElementById('canvasWrap').getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(800, Math.floor(rect.width)) * dpr;
  canvas.height = Math.max(600, Math.floor(rect.height)) * dpr;
  canvas.style.width = Math.max(800, Math.floor(rect.width)) + 'px';
  canvas.style.height = Math.max(600, Math.floor(rect.height)) + 'px';
  ctx.setTransform(1,0,0,1,0,0);
  ctx.scale(dpr, dpr);
  ctx.imageSmoothingEnabled = false;
  requestDraw();
}
window.addEventListener('resize', throttle(resizeCanvas, 60));

function requestDraw(){
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(draw);
}

function draw(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.save(); ctx.translate(offsetX, offsetY); ctx.scale(zoom, zoom);
  ctx.imageSmoothingEnabled = false;

  if (baseImage) { 
    ctx.drawImage(baseImage, 0,0, baseW, baseH);
    if (starter) starter.style.display = 'none';
  } else { 
    ctx.fillStyle='#fff'; ctx.fillRect(0,0,baseW,baseH); drawGrid(40);
    if (starter) starter.style.display = 'flex';
  }

  // Masques
  for (const m of masks){
    ctx.fillStyle = '#fff';
    const s = (m.size||60);
    ctx.fillRect(m.x - s/2, m.y - s/2, s, s);
  }

  // Circuits
  for (const c of circuits){
    ctx.strokeStyle = c.color || '#0a7cff'; ctx.lineWidth = 2;
    const pts = c.points; if (!pts?.length) continue;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }

  // Mesures
  for (const m of measures){ drawMeasure(m, m.id === selectedMeasureId); }
  if (currentMeasure){ drawMeasure(currentMeasure, false, true); }

  // Items
  ctx.textAlign='center';
  for (const it of items){
    const spec = SYMBOLS[it.type] || {glyph:'?', name: it.type};
    const color = it.status==='remove' ? '#ef4444' : '#22c55e';
    ctx.fillStyle=color; ctx.beginPath(); ctx.arc(it.x,it.y,12,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#0f172a'; ctx.font='13px system-ui, Arial';
    ctx.fillText(spec.glyph, it.x, it.y+4);
    ctx.fillStyle='#0f172a'; ctx.font='12px system-ui, Arial';
    ctx.fillText(spec.name||it.type, it.x, it.y+20);
    if (it.type!=='lampe' && it.heightCm!=null){
      ctx.fillStyle='#64748b'; ctx.font='11px system-ui, Arial';
      ctx.fillText(`${it.heightCm} cm`, it.x, it.y+34);
    }
  }
  ctx.textAlign='start';

  // current circuit preview
  if (currentCircuit){
    const pts = currentCircuit.points;
    if (pts.length){
      ctx.strokeStyle = currentCircuit.color || '#0a7cff'; ctx.lineWidth = 2; ctx.setLineDash([6,4]);
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i].x, pts[i].y);
      if (lastMouse) ctx.lineTo(lastMouse.world.x, lastMouse.world.y);
      ctx.stroke(); ctx.setLineDash([]);
    }
  }

  // Logo en haut à gauche (dans le canvas)
  if (logoImage){
    const maxW = 180, maxH = 80;
    const ratio = Math.min(maxW / logoImage.width, maxH / logoImage.height, 1);
    const w = logoImage.width * ratio, h = logoImage.height * ratio;
    ctx.drawImage(logoImage, 10, 10, w, h);
  }

  ctx.restore();
  if (pdfDoc) pageInfo.textContent = `${currentPage} / ${totalPages}`;
  rafId = null;
}

function drawGrid(step=40){
  ctx.strokeStyle='#eef2f7'; ctx.lineWidth=1;
  for(let x=0;x<baseW;x+=step){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,baseH); ctx.stroke(); }
  for(let y=0;y<baseH;y+=step){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(baseW,y); ctx.stroke(); }
}

function drawMeasure(m, selected=false, preview=false){
  const a = m.a, b = m.b;
  ctx.save();
  ctx.strokeStyle = selected ? '#f59e0b' : (preview ? '#64748b' : '#111827');
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  const dx = b.x - a.x, dy = b.y - a.y;
  const distPx = Math.hypot(dx, dy);
  const distCm = distPx * cmPerPx;
  const mid = { x:(a.x+b.x)/2, y:(a.y+b.y)/2 };
  ctx.fillStyle = '#111827';
  ctx.font = '12px system-ui, Arial'; ctx.textAlign='center';
  ctx.fillText(`${distCm.toFixed(1)} cm`, mid.x, mid.y - 6);
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath(); ctx.arc(a.x, a.y, 3, 0, Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, Math.PI*2); ctx.fill();
  ctx.restore();
}

// ===== PDF/Image handling =====
fileInput.addEventListener('change', async (e)=>{
  const file = e.target.files?.[0];
  if(!file) return;
  snapshot();

  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (isPdf) {
    if (!window.pdfjsLib){
      alert("PDF non disponible : ajoutez les fichiers PDF.js dans /libs/pdfjs/ ou convertissez votre plan en image.");
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      try {
        const dpr = Math.max(1, window.devicePixelRatio || 1);
        const scale = Math.min(6, Math.max(2.5, dpr * 2.5));
        pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
        totalPages = pdfDoc.numPages; currentPage = 1;
        pdfControls.style.display = 'inline-flex';
        await renderPDFPage(currentPage, true, scale);
      } catch (err) {
        console.warn('Échec worker, fallback sans worker:', err);
        pdfjsLib.disableWorker = true;
        const dpr = Math.max(1, window.devicePixelRatio || 1);
        const scale = Math.min(6, Math.max(2.5, dpr * 2.5));
        pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
        totalPages = pdfDoc.numPages; currentPage = 1;
        pdfControls.style.display = 'inline-flex';
        await renderPDFPage(currentPage, true, scale);
      }
    } catch (err) {
      alert("PDF non lisible. Essayez d'exporter en PNG/JPG.\\nDétail: " + err.message);
      console.error(err);
    }
  } else {
    pdfDoc = null; pdfControls.style.display = 'none';
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = ()=>{
      baseImage = img;
      baseW = img.naturalWidth; baseH = img.naturalHeight;
      fitToScreen(); requestDraw();
    };
    img.src = url;
  }
});

async function renderPDFPage(pageNum, resetView=true, scale=3){
  const page = await pdfDoc.getPage(pageNum);
  const viewport = page.getViewport({ scale });
  baseW = viewport.width; baseH = viewport.height;
  const off = document.createElement('canvas');
  off.width = baseW; off.height = baseH;
  const offCtx = off.getContext('2d', { alpha:false });
  offCtx.imageSmoothingEnabled = false;
  await page.render({ canvasContext: offCtx, viewport }).promise;
  const img = new Image();
  return new Promise((resolve)=>{
    img.onload = ()=>{
      baseImage = img;
      if (resetView) fitToScreen();
      requestDraw(); resolve();
    };
    img.src = off.toDataURL('image/png');
  });
}
prevPageBtn?.addEventListener('click', async ()=>{
  if(!pdfDoc || currentPage<=1) return;
  snapshot(); currentPage--;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const scale = Math.min(6, Math.max(2.5, dpr * 2.5));
  await renderPDFPage(currentPage, false, scale);
});
nextPageBtn?.addEventListener('click', async ()=>{
  if(!pdfDoc || currentPage>=totalPages) return;
  snapshot(); currentPage++;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const scale = Math.min(6, Math.max(2.5, dpr * 2.5));
  await renderPDFPage(currentPage, false, scale);
});

// Logo handling
logoInput.addEventListener('change', async (e)=>{
  const f = e.target.files?.[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  const img = new Image();
  img.onload = ()=>{ logoImage = img; requestDraw(); };
  img.src = url;
});

function fitToScreen(){
  const rect = document.getElementById('canvasWrap').getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(800, Math.floor(rect.width));
  const h = Math.max(600, Math.floor(rect.height));
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.setTransform(1,0,0,1,0,0);
  ctx.scale(dpr, dpr);
  const z = Math.min(w / baseW, h / baseH) * 0.98;
  zoom = z;
  offsetX = (w - baseW * zoom) / 2;
  offsetY = (h - baseH * zoom) / 2;
}

// ===== Interactions =====
canvas.addEventListener('contextmenu', e=>e.preventDefault());
let lastMouse = null;

canvas.addEventListener('mousedown', (e)=>{
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
  isMouseDown = true;

  if (mode === 'pan' || e.button===2){
    isPanning = true;
    panStart = {x: sx - offsetX, y: sy - offsetY};
    canvas.style.cursor = 'grab';
    return;
  }

  if (mode === 'mask'){
    snapshot();
    const w = screenToWorld(sx, sy);
    masks.push({ x: w.x, y: w.y, size: Number(maskSizeInput.value) || 60 });
    requestDraw();
    return;
  }

  if (mode === 'add'){
    if (!selectedAddType) return;
    snapshot();
    const w = screenToWorld(sx, sy);
    const t = selectedAddType;
    const hDefault = SYMBOLS[t]?.defaultHeight;
    const h = (t==='lampe') ? null : Number(heightCmInput.value || hDefault || 30);
    items.push({ id: uid(), x: w.x, y: w.y, type: t, status: 'new', heightCm: h });
    requestDraw();
    return;
  }

  if (mode === 'move'){
    const hit = pickItemScreen(sx, sy);
    if (hit){
      snapshot();
      draggingItemId = hit.id;
      const scr = worldToScreen(hit.x, hit.y);
      dragDelta = { x: sx - scr.x, y: sy - scr.y };
    }
    return;
  }

  if (mode === 'circuit'){
    const w = screenToWorld(sx, sy);
    if (!currentCircuit) { snapshot(); currentCircuit = { color: '#0a7cff', points: [w] }; }
    else { currentCircuit.points.push(w); requestDraw(); }
    updateFinishCircuitBtn();
    return;
  }

  if (mode === 'measure'){
    const w = screenToWorld(sx, sy);
    if (!currentMeasure){ snapshot(); currentMeasure = { id: uid(), a: w, b: w }; }
    else { currentMeasure.b = w; measures.push(currentMeasure); currentMeasure = null; requestDraw(); }
    return;
  }

  if (isCalibrating){
    const w = screenToWorld(sx, sy);
    calibrationClicks.push(w);
    if (calibrationClicks.length===2){
      const a = calibrationClicks[0], b = calibrationClicks[1];
      const distPx = Math.hypot(b.x - a.x, b.y - a.y);
      const val = prompt("Distance réelle (cm) entre ces 2 points ?");
      const cm = Number(val);
      if (cm>0 && distPx>0){
        cmPerPx = cm / distPx;
        scaleInput.value = cmPerPx.toFixed(3);
        requestDraw();
      }
      isCalibrating = false; calibrationClicks = [];
    }
    return;
  }
});

canvas.addEventListener('mousemove', (e)=>{
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
  lastMouse = { screen:{x:sx,y:sy}, world: screenToWorld(sx, sy) };

  if (isPanning && isMouseDown){
    offsetX = sx - panStart.x; offsetY = sy - panStart.y;
    requestDraw(); return;
  }
  if (draggingItemId && isMouseDown && mode==='move'){
    const w = screenToWorld(sx - dragDelta.x, sy - dragDelta.y);
    const it = items.find(i=>i.id===draggingItemId);
    if (it){ it.x = w.x; it.y = w.y; requestDraw(); }
    return;
  }
  if (isMouseDown && mode==='mask'){
    const w = screenToWorld(sx, sy);
    masks.push({ x: w.x, y: w.y, size: Number(maskSizeInput.value) || 60 });
    requestDraw(); return;
  }
  if (currentMeasure){
    currentMeasure.b = screenToWorld(sx, sy);
    requestDraw();
  } else {
    requestDraw();
  }
});

['mouseup','mouseleave'].forEach(ev=>canvas.addEventListener(ev, ()=>{
  isMouseDown = false; isPanning = false;
  draggingItemId = null;
  canvas.style.cursor = 'crosshair';
}));

// Keyboard shortcuts
window.addEventListener('keydown', (e)=>{
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z'){ e.preventDefault(); undo(); }
  if (mode==='circuit'){
    if (e.key==='Enter' && currentCircuit && currentCircuit.points.length>1){ finalizeCircuit(); }
    if (e.key==='Escape'){ currentCircuit = null; updateFinishCircuitBtn(); requestDraw(); }
    if (e.key==='Backspace' && currentCircuit && currentCircuit.points.length>0){
      currentCircuit.points.pop(); requestDraw();
    }
  }
  if (mode==='measure' && selectedMeasureId && e.key==='Delete'){
    snapshot();
    measures = measures.filter(m=>m.id !== selectedMeasureId);
    selectedMeasureId = null; requestDraw();
  }
});

// ===== Tools logic =====
let selectedAddType = null;

toolMask.addEventListener('click', ()=>{
  mode = 'mask';
  palette.classList.add('hidden');
  maskPanel.classList.remove('hidden');
  finishCircuitBtn.style.display = 'none';
  highlight(toolMask);
});

toolAdd.addEventListener('click', ()=>{
  mode = 'add';
  palette.classList.remove('hidden');
  maskPanel.classList.add('hidden');
  heightPicker.classList.add('hidden');
  selectedAddType = null;
  finishCircuitBtn.style.display = 'none';
  highlight(toolAdd);
});

eltButtons().forEach(btn => btn.addEventListener('click', ()=>{
  selectedAddType = btn.dataset.type;
  if (selectedAddType === 'lampe'){
    heightPicker.classList.add('hidden');
  } else {
    heightCmInput.value = SYMBOLS[selectedAddType]?.defaultHeight ?? 30;
    heightPicker.classList.remove('hidden');
  }
}));
confirmHeight.addEventListener('click', ()=> heightPicker.classList.add('hidden'));
document.getElementById('closePalette').addEventListener('click', ()=> palette.classList.add('hidden'));

toolCircuit.addEventListener('click', ()=>{
  mode = 'circuit';
  palette.classList.add('hidden');
  maskPanel.classList.add('hidden');
  updateFinishCircuitBtn();
  highlight(toolCircuit);
});
function updateFinishCircuitBtn(){
  finishCircuitBtn.style.display = (mode==='circuit' && currentCircuit && currentCircuit.points.length>1) ? 'block' : 'none';
}
function finalizeCircuit(){
  if (currentCircuit && currentCircuit.points.length>1){
    circuits.push(currentCircuit); currentCircuit=null; requestDraw(); updateFinishCircuitBtn();
  }
}
finishCircuitBtn.addEventListener('click', finalizeCircuit);

toolMeasure.addEventListener('click', ()=>{
  mode = 'measure';
  currentMeasure = null;
  palette.classList.add('hidden');
  maskPanel.classList.add('hidden');
  finishCircuitBtn.style.display = 'none';
  highlight(toolMeasure);
});

toolPan.addEventListener('click', ()=>{
  mode = 'pan';
  palette.classList.add('hidden');
  maskPanel.classList.add('hidden');
  finishCircuitBtn.style.display = 'none';
  highlight(toolPan);
});

toolMove.addEventListener('click', ()=>{
  mode = 'move';
  palette.classList.add('hidden');
  maskPanel.classList.add('hidden');
  finishCircuitBtn.style.display = 'none';
  highlight(toolMove);
});

toolUndo.addEventListener('click', ()=> undo());
toolDownload.addEventListener('click', ()=> exportHD());

function highlight(btn){
  [toolMask,toolAdd,toolCircuit,toolMeasure,toolPan,toolMove].forEach(b=>b.classList.remove('primary'));
  btn.classList.add('primary');
}

// ===== Scale / Calibration =====
let isCalibrating = false;
let calibrationClicks = [];
scaleInput.addEventListener('change', ()=>{
  const v = Number(scaleInput.value);
  if (v>0){ cmPerPx = v; requestDraw(); }
});
calibrateBtn.addEventListener('click', ()=>{
  isCalibrating = true; calibrationClicks = [];
  alert('Calibrage : cliquez deux points sur le plan correspondant à une distance connue, puis saisissez cette distance en cm.');
});

// ===== Picking helpers =====
function screenToWorld(sx, sy){ return { x:(sx - offsetX)/zoom, y:(sy - offsetY)/zoom }; }
function worldToScreen(wx, wy){ return { x: wx*zoom + offsetX, y: wy*zoom + offsetY }; }
function pickItemScreen(sx, sy){
  const w = screenToWorld(sx, sy);
  for (let i=items.length-1;i>=0;i--){
    const it=items[i];
    if (Math.hypot(w.x - it.x, w.y - it.y) <= 14/zoom) return it;
  }
  return null;
}
function uid(){ return (crypto.randomUUID ? crypto.randomUUID() : ('id-'+Math.random().toString(36).slice(2))); }
function throttle(fn, ms){
  let last=0, timer;
  return (...args)=>{
    const now = performance.now();
    if (now - last >= ms){ last = now; fn(...args); }
    else { clearTimeout(timer); timer = setTimeout(()=>{ last = performance.now(); fn(...args); }, ms-(now-last)); }
  };
}

// ===== Export HD =====
function exportHD(){
  if (!baseW || !baseH) { alert("Importe d'abord un plan."); return; }
  const out = document.createElement('canvas');
  out.width = baseW; out.height = baseH;
  const ox = out.getContext('2d', { alpha:false });
  ox.imageSmoothingEnabled = false;

  if (baseImage) ox.drawImage(baseImage, 0,0, baseW, baseH);
  else { ox.fillStyle='#fff'; ox.fillRect(0,0,baseW,baseH); }

  for (const m of masks){
    ox.fillStyle = '#fff';
    const s = (m.size||60);
    ox.fillRect(m.x - s/2, m.y - s/2, s, s);
  }

  for (const c of circuits){
    ox.strokeStyle = c.color || '#0a7cff'; ox.lineWidth = 2;
    const pts = c.points; if (!pts?.length) continue;
    ox.beginPath(); ox.moveTo(pts[0].x, pts[0].y);
    for(let i=1;i<pts.length;i++) ox.lineTo(pts[i].x, pts[i].y);
    ox.stroke();
  }

  // Mesures
  ox.strokeStyle = '#111827'; ox.lineWidth = 2; ox.font='12px system-ui, Arial'; ox.fillStyle='#111827'; ox.textAlign='center';
  for (const m of measures){
    ox.beginPath(); ox.moveTo(m.a.x, m.a.y); ox.lineTo(m.b.x, m.b.y); ox.stroke();
    const mid = { x:(m.a.x+m.b.x)/2, y:(m.a.y+m.b.y)/2 };
    const distCm = Math.hypot(m.b.x-m.a.x, m.b.y-m.a.y) * cmPerPx;
    ox.fillText(`${distCm.toFixed(1)} cm`, mid.x, mid.y - 6);
  }
  ox.textAlign='start';

  // Items
  ox.textAlign='center';
  for (const it of items){
    const spec = SYMBOLS[it.type] || {glyph:'?', name: it.type};
    const color = it.status==='remove' ? '#ef4444' : '#22c55e';
    ox.fillStyle=color; ox.beginPath(); ox.arc(it.x,it.y,12,0,Math.PI*2); ox.fill();
    ox.fillStyle='#0f172a'; ox.font='13px system-ui, Arial';
    ox.fillText(spec.glyph, it.x, it.y+4);
    ox.fillStyle='#0f172a'; ox.font='12px system-ui, Arial';
    ox.fillText(spec.name||it.type, it.x, it.y+20);
    if (it.type!=='lampe' && it.heightCm!=null){
      ox.fillStyle='#64748b'; ox.font='11px system-ui, Arial';
      ox.fillText(`${it.heightCm} cm`, it.x, it.y+34);
    }
  }
  ox.textAlign='start';

  // Cartouche + logo
  ox.fillStyle='rgba(0,0,0,.75)';
  const boxW = 520, boxH = 90;
  ox.fillRect(baseW - boxW - 20, baseH - boxH - 20, boxW, boxH);
  ox.fillStyle='#fff'; ox.font = '18px system-ui, Arial';
  ox.fillText(`Résidence : ${nomResidence.value||'-'}`, baseW - boxW + 100, baseH - boxH + 26);
  ox.fillText(`Logement : ${numeroLogement.value||'-'}`, baseW - boxW + 100, baseH - boxH + 54);

  if (logoImage){
    const maxW = 80, maxH = 70;
    const ratio = Math.min(maxW / logoImage.width, maxH / logoImage.height, 1);
    const w = logoImage.width * ratio, h = logoImage.height * ratio;
    ox.drawImage(logoImage, baseW - boxW - 20 + 10, baseH - boxH - 20 + 10, w, h);
  }

  const a = document.createElement('a');
  a.download = `plan_${(numeroLogement.value||'N_A')}_${(nomResidence.value||'Residence')}_HD.png`;
  a.href = out.toDataURL('image/png');
  a.click();
}

// Init
resizeCanvas();
requestDraw();
