/* ─── DNA LOADER ─────────────────────────────── */
(function(){
  const canvas = document.getElementById('loader-canvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  let angle = 0;

  const COLORS = ['#C8924A','#096e3f','#0562a8','#b60b0b'];

  function drawLoaderDNA() {
    ctx.clearRect(0, 0, W, H);
    const steps = 18;
    const freq  = (Math.PI * 2) / steps;

    for (let i = 0; i < steps; i++) {
      const t    = i / steps;
      const y    = t * H;
      const sinA =  Math.sin(i * freq + angle);
      const sinB = -Math.sin(i * freq + angle);
      const xA   = W / 2 + sinA * 18;
      const xB   = W / 2 + sinB * 18;
      const col  = COLORS[Math.floor(t * COLORS.length)];
      const size = 2.5 + Math.abs(sinA) * 1.5;

      /* dot A */
      ctx.beginPath();
      ctx.arc(xA, y, size, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.55 + Math.abs(sinA) * 0.45;
      ctx.fill();

      /* dot B */
      ctx.beginPath();
      ctx.arc(xB, y, size, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.55 + Math.abs(sinB) * 0.45;
      ctx.fill();

      /* rung connecting A and B */
      if (i % 3 === 0) {
        ctx.beginPath();
        ctx.moveTo(xA, y); ctx.lineTo(xB, y);
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.2;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;
    angle += 0.07;
    requestAnimationFrame(drawLoaderDNA);
  }

  drawLoaderDNA();

  /* ── Esconde após a página carregar ── */
  window.addEventListener('load', () => {
    setTimeout(() => {
      document.getElementById('dna-loader').classList.add('hide');
    }, 1000); /* 👈 tempo em ms antes de sumir */
  });
})();


/* ═══════════════════════════════════════════════════════
   DNA ANIMATION — exact match to reference image
   4 color zones: brown → green → blue → red
   Large overlapping spheres + white triangles + particle network
   Diagonal top-left → bottom-right, scroll-driven reveal
   ═══════════════════════════════════════════════════════ */

const trilhaCanvas = document.getElementById('trilha-dna');
const trilhaCtx    = trilhaCanvas ? trilhaCanvas.getContext('2d') : null;
let   trilhaProgress = 0;
let   tick           = 0;
let   scene          = null;

/* ─── Color zones matching reference image ─── */
const ZONES = [
  { id:'brown', r:155, g: 80, b: 20 },
  { id:'green', r: 45, g: 90, b: 50 },
  { id:'blue',  r: 30, g: 60, b:130 },
  { id:'red',   r:145, g: 30, b: 30 },
];

function zCol(zi, alpha) {
  const c = ZONES[zi % ZONES.length];
  return alpha !== undefined ? `rgba(${c.r},${c.g},${c.b},${alpha})` : c;
}

/* ─── seeded rng (stable layout) ─── */
let _seed = 1337;
function rnd()  { _seed = (_seed * 16807) % 2147483647; return (_seed-1)/2147483646; }
function rseed(s){ _seed = s; }

/* ─── Draw hollow triangle ─── */
function dTri(ctx, x, y, sz, rot, color, lw=0.9) {
  ctx.save(); ctx.translate(x,y); ctx.rotate(rot);
  ctx.beginPath();
  for(let i=0;i<3;i++){
    const a=(i/3)*Math.PI*2 - Math.PI/2;
    i===0 ? ctx.moveTo(Math.cos(a)*sz, Math.sin(a)*sz)
           : ctx.lineTo(Math.cos(a)*sz, Math.sin(a)*sz);
  }
  ctx.closePath();
  ctx.strokeStyle=color; ctx.lineWidth=lw; ctx.stroke();
  ctx.restore();
}

/* ─── Draw one glowing sphere ─── */
function dSphere(ctx, x, y, r, col, alpha) {
  if(alpha <= 0) return;

  /* soft outer aura */
  const aura = ctx.createRadialGradient(x,y,r*0.5,x,y,r*2.2);
  aura.addColorStop(0, `rgba(${col.r},${col.g},${col.b},${alpha*0.18})`);
  aura.addColorStop(1, `rgba(${col.r},${col.g},${col.b},0)`);
  ctx.beginPath(); ctx.arc(x,y,r*2.2,0,Math.PI*2);
  ctx.fillStyle=aura; ctx.fill();

  /* main body gradient — dark outside, bright inside-top */
  const body = ctx.createRadialGradient(x-r*0.28,y-r*0.28,r*0.05, x,y,r);
  const br = Math.min(col.r+55,255), bg = Math.min(col.g+45,255), bb = Math.min(col.b+40,255);
  const dr = Math.max(col.r-45,0),  dg = Math.max(col.g-35,0),   db = Math.max(col.b-25,0);
  body.addColorStop(0,   `rgba(${br},${bg},${bb},${alpha*0.95})`);
  body.addColorStop(0.45,`rgba(${col.r},${col.g},${col.b},${alpha*0.9})`);
  body.addColorStop(1,   `rgba(${dr},${dg},${db},${alpha*0.6})`);
  ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle=body; ctx.fill();

  /* specular highlight */
  const spec = ctx.createRadialGradient(x-r*0.32,y-r*0.35,0, x-r*0.2,y-r*0.25,r*0.55);
  spec.addColorStop(0, `rgba(255,255,255,${alpha*0.55})`);
  spec.addColorStop(1, `rgba(255,255,255,0)`);
  ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle=spec; ctx.fill();
}

/* ─── Build entire scene once per canvas size ─── */
function buildScene(W, H) {
  rseed(9876);

  /* Axis: top-left → bottom-right (matching image orientation)
     start: W*0.12, H*0.04   end: W*0.62, H*0.97               */
  const ax0=W*0.1, ay0=H*0.04;
  const ax1=W*0.4, ay1=H*0.97;
  const totalLen = Math.hypot(ax1-ax0, ay1-ay0);
  const dirX=(ax1-ax0)/totalLen, dirY=(ay1-ay0)/totalLen;
  const perpX=-dirY, perpY=dirX;

  const spheres=[], particles=[], netLines=[], triList=[], sparkles=[];

  /* ─── 4 zone clusters along the axis ─── */
  ZONES.forEach((col, zi) => {
    const zt      = zi / (ZONES.length-1);          /* 0..1 */
    const baseD   = zt * totalLen;

    /* 4–6 overlapping spheres per zone */
    const sCount = 4 + Math.floor(rnd()*3);
    for(let si=0; si<sCount; si++){
      const along  = baseD + (rnd()-0.5)*totalLen*0.13;
      const across = (rnd()-0.5)*80;
      const d      = Math.max(8, Math.min(totalLen-8, along));
      const px     = ax0 + dirX*d + perpX*across;
      const py     = ay0 + dirY*d + perpY*across;
      const radius = 26 + rnd()*58;   /* 26–84 px */
      const t      = d/totalLen;

      spheres.push({ x:px, y:py, r:radius, col, zi, zt:t, revealAt: t });

      /* sparkles inside this sphere */
      const sc = 8 + Math.floor(rnd()*14);
      for(let k=0; k<sc; k++){
        const a2=rnd()*Math.PI*2, d2=rnd()*radius*0.78;
        sparkles.push({
          x: px+Math.cos(a2)*d2, y: py+Math.sin(a2)*d2,
          r: rnd()*2+0.4, revealAt: t, phase: rnd()*Math.PI*2
        });
      }
    }

    /* ─── Particle cloud around each zone ─── */
    const pCount = 80 + Math.floor(rnd()*70);
    const zonePts = [];
    for(let pi=0; pi<pCount; pi++){
      const ang    = rnd()*Math.PI*2;
      const spread = 90 + rnd()*180;
      const along  = baseD + (rnd()-0.5)*totalLen*0.22;
      const d      = Math.max(0, Math.min(totalLen, along));
      const cx     = ax0 + dirX*d;
      const cy     = ay0 + dirY*d;
      const px     = cx + Math.cos(ang)*spread*(zi%2===0?1:0.9);
      const py     = cy + Math.sin(ang)*spread*0.7;
      const pt     = { x:px, y:py, r:rnd()*3+0.4, col,
                       vx:(rnd()-0.5)*0.28, vy:(rnd()-0.5)*0.28,
                       revealAt: Math.max(0, d/totalLen-0.04) };
      particles.push(pt);
      zonePts.push(pt);
    }

    /* ─── Network lines inside zone particles ─── */
    for(let i=0; i<zonePts.length; i++){
      for(let j=i+1; j<zonePts.length; j++){
        const dx=zonePts[j].x-zonePts[i].x, dy=zonePts[j].y-zonePts[i].y;
        const dd=Math.hypot(dx,dy);
        if(dd<75 && rnd()>0.52){
          netLines.push({
            x1:zonePts[i].x, y1:zonePts[i].y,
            x2:zonePts[j].x, y2:zonePts[j].y,
            col,
            revealAt: Math.max(zonePts[i].revealAt, zonePts[j].revealAt)
          });
        }
      }
    }

    /* ─── Triangles in + around zone ─── */
    const tCount = 18 + Math.floor(rnd()*14);
    for(let ti=0; ti<tCount; ti++){
      const along  = baseD + (rnd()-0.5)*totalLen*0.18;
      const across = (rnd()-0.5)*200;
      const d      = Math.max(0, Math.min(totalLen, along));
      triList.push({
        x: ax0+dirX*d+perpX*across+(rnd()-0.5)*40,
        y: ay0+dirY*d+perpY*across+(rnd()-0.5)*40,
        sz: rnd()*13+4,
        rot: rnd()*Math.PI*2, rotV:(rnd()-0.5)*0.014,
        col, white: rnd()>0.4,   /* white triangles inside spheres */
        revealAt: Math.max(0, d/totalLen-0.03)
      });
    }
  });

  /* ─── Helix strands — two sinusoidal curves along the full axis ─── */
  const helixPts = [];
  const hSteps   = Math.round(totalLen / 2.5);
  for(let i = 0; i <= hSteps; i++){
    const t   = i / hSteps;
    const d   = t * totalLen;
    const cx  = ax0 + dirX * d;
    const cy  = ay0 + dirY * d;
    const amp  = 72;
    const freq = 0.022;
    const sinA = Math.sin(d * freq + tick * 0.6);
    const sinB = Math.sin(d * freq + Math.PI + tick * 0.6);
    const zi   = Math.min(ZONES.length-1, Math.floor(t*(ZONES.length-1)+0.5));
    const col  = ZONES[zi];
    helixPts.push({
      xA: cx + perpX*sinA*amp, yA: cy + perpY*sinA*amp,
      xB: cx + perpX*sinB*amp, yB: cy + perpY*sinB*amp,
      isRung: (i % Math.round(18/2.5) === 0),
      col, t, revealAt: t
    });
  }

  return { spheres, particles, netLines, triList, sparkles, helixPts,
           ax0, ay0, ax1, ay1, totalLen, dirX, dirY, perpX, perpY };
}

/* ─── fade helper ─── */
function fade(revealAt, range=0.05) {
  return Math.max(0, Math.min(1, (trilhaProgress - revealAt) / range));
}

/* ═══════════════════ MAIN DRAW ═══════════════════ */
function drawTrilhaDNA(progress) {
  if(!trilhaCtx || !trilhaCanvas) return;
  const W=trilhaCanvas.width, H=trilhaCanvas.height;
  trilhaCtx.clearRect(0,0,W,H);
  tick += 0.016;
  const waveOffset = Math.sin(tick * 1.5) * 6;

  if(!scene || scene._w!==W || scene._h!==H){
    scene=buildScene(W,H); scene._w=W; scene._h=H;
  }
  const {spheres, particles, netLines, triList, sparkles, helixPts}=scene;

  /* 1 — network constellation lines */
  netLines.forEach(ln=>{
    const f=fade(ln.revealAt, 0.04); if(f<=0) return;
    trilhaCtx.beginPath();
    trilhaCtx.moveTo(ln.x1,ln.y1); trilhaCtx.lineTo(ln.x2,ln.y2);
    trilhaCtx.strokeStyle=`rgba(${ln.col.r},${ln.col.g},${ln.col.b},${f*0.3})`;
    trilhaCtx.lineWidth=0.6; trilhaCtx.stroke();
  });

  /* 2 — drifting particles */
  particles.forEach(p=>{
    const f=fade(p.revealAt, 0.045); if(f<=0) return;
    p.x+=p.vx; p.y+=p.vy;
    trilhaCtx.beginPath(); trilhaCtx.arc(p.x,p.y,p.r,0,Math.PI*2);
    trilhaCtx.fillStyle=`rgba(${p.col.r},${p.col.g},${p.col.b},${f*0.78})`;
    trilhaCtx.fill();
  });

  /* 3 — triangles (colored + white) */
  triList.forEach(tr=>{
    const f=fade(tr.revealAt, 0.05); if(f<=0) return;
    tr.rot+=tr.rotV;
    const color = tr.white
      ? `rgba(255,255,255,${f*0.58})`
      : `rgba(${tr.col.r},${tr.col.g},${tr.col.b},${f*0.5})`;
    dTri(trilhaCtx, tr.x, tr.y, tr.sz, tr.rot, color);
  });

  /* 4 — sphere clusters (render back-to-front by radius desc) */
  const visible = spheres.filter(sp=>fade(sp.revealAt,0.07)>0);
  visible.sort((a,b)=>b.r-a.r);
  visible.forEach(sp=>{
    const f=fade(sp.revealAt,0.07);
    dSphere(trilhaCtx, sp.x, sp.y, sp.r, sp.col, f);
  });

  /* 5 — white triangles INSIDE spheres */
  visible.forEach(sp=>{
    const f=fade(sp.revealAt,0.07); if(f<=0) return;
    const cnt=3;
    for(let i=0;i<cnt;i++){
      const a=tick*0.45*(i%2===0?1:-1)+(i/cnt)*Math.PI*2;
      const od=sp.r*0.32;
      dTri(trilhaCtx,
        sp.x+Math.cos(a)*od, sp.y+Math.sin(a)*od,
        sp.r*0.2, a*0.5, `rgba(255,255,255,${f*0.6})`, 0.8);
    }
  });

  /* 6 — sparkles (twinkling) */
  sparkles.forEach(sk=>{
    const f=fade(sk.revealAt,0.08); if(f<=0) return;
    const tw=0.35+0.65*Math.abs(Math.sin(tick*2.8+sk.phase));
    trilhaCtx.beginPath(); trilhaCtx.arc(sk.x,sk.y,sk.r,0,Math.PI*2);
    trilhaCtx.fillStyle=`rgba(255,255,255,${f*tw*0.82})`; trilhaCtx.fill();
  });

  /* 1b — DNA helix strands (drawn IN FRONT of spheres) */
  for(let i = 1; i < helixPts.length; i++){
    const p0 = helixPts[i-1], p1 = helixPts[i];
    const depth = Math.sin(p1.t * Math.PI * 6 + tick * 0.8);
    const depthScale = 0.6 + (depth + 1) * 0.2;
    const f  = Math.max(0, Math.min(1, (trilhaProgress - p1.revealAt) / 0.04));
    if(f <= 0) continue;
    const c  = p1.col;

    /* Strand A — bright */
    trilhaCtx.beginPath();
    trilhaCtx.moveTo(p0.xA, p0.yA);
    trilhaCtx.lineTo(p1.xA, p1.yA);
    trilhaCtx.strokeStyle = `rgba(${c.r},${c.g},${c.b},${f * 0.55})`;
    trilhaCtx.lineWidth = 3.5 * depthScale;
    trilhaCtx.stroke();
    /* Strand A glow */
    trilhaCtx.beginPath();
    trilhaCtx.moveTo(p0.xA, p0.yA);
    trilhaCtx.lineTo(p1.xA, p1.yA);
    trilhaCtx.strokeStyle = `rgba(${c.r},${c.g},${c.b},${f * 0.12})`;
    trilhaCtx.lineWidth   = 12;
    trilhaCtx.stroke();

    /* Strand B — slightly dimmer */
    trilhaCtx.beginPath();
    trilhaCtx.moveTo(p0.xB, p0.yB);
    trilhaCtx.lineTo(p1.xB, p1.yB);
    trilhaCtx.strokeStyle = `rgba(${c.r},${c.g},${c.b},${f * 0.38})`;
    trilhaCtx.lineWidth = 2.8 * depthScale;
    trilhaCtx.stroke();
    /* Strand B glow */
    trilhaCtx.beginPath();
    trilhaCtx.moveTo(p0.xB, p0.yB);
    trilhaCtx.lineTo(p1.xB, p1.yB);
    trilhaCtx.strokeStyle = `rgba(${c.r},${c.g},${c.b},${f * 0.08})`;
    trilhaCtx.lineWidth   = 10;
    trilhaCtx.stroke();

    /* Rungs connecting the two strands */
    if(p1.isRung){
      const tipFd = Math.min(1, (trilhaProgress - p1.revealAt) / 0.035);
      trilhaCtx.beginPath();
      trilhaCtx.moveTo(p1.xA, p1.yA);
      trilhaCtx.lineTo(p1.xB, p1.yB);
      trilhaCtx.strokeStyle = `rgba(${c.r},${c.g},${c.b},${tipFd * 0.38})`;
      trilhaCtx.lineWidth   = 1.8;
      trilhaCtx.stroke();
      /* node dots */
      [p1.xA,p1.xB].forEach((nx,ki)=>{
        const ny = ki===0 ? p1.yA : p1.yB;
        const ng = trilhaCtx.createRadialGradient(nx,ny,0,nx,ny,10);
        ng.addColorStop(0,  `rgba(${c.r},${c.g},${c.b},${tipFd*0.85})`);
        ng.addColorStop(1,  `rgba(${c.r},${c.g},${c.b},0)`);
        trilhaCtx.beginPath(); trilhaCtx.arc(nx,ny,10,0,Math.PI*2);
        trilhaCtx.fillStyle=ng; trilhaCtx.fill();
        trilhaCtx.beginPath(); trilhaCtx.arc(nx,ny,4,0,Math.PI*2);
        trilhaCtx.fillStyle=`rgba(${c.r},${c.g},${c.b},${tipFd*0.9})`;
        trilhaCtx.fill();
      });
    }
  }


  /* 7 — glowing TIP: pulsing halo + orbiting elements on frontmost sphere */
  if(progress>0.01 && visible.length>0){
    /* pick sphere closest to current progress */
    let tip=visible[0];
    let best=999;
    visible.forEach(sp=>{
      const diff=Math.abs(sp.zt-progress);
      if(diff<best){ best=diff; tip=sp; }
    });

    const tc=tip.col;
    const pulse=0.55+0.45*Math.sin(tick*3.2);
    const hR=tip.r*(2.0+0.3*pulse);

    /* expanding halo */
    const halo=trilhaCtx.createRadialGradient(tip.x,tip.y,tip.r*0.5,tip.x,tip.y,hR);
    halo.addColorStop(0,  `rgba(${tc.r},${tc.g},${tc.b},${0.4*pulse})`);
    halo.addColorStop(0.6,`rgba(${tc.r},${tc.g},${tc.b},${0.12*pulse})`);
    halo.addColorStop(1,  `rgba(${tc.r},${tc.g},${tc.b},0)`);
    trilhaCtx.beginPath(); trilhaCtx.arc(tip.x,tip.y,hR,0,Math.PI*2);
    trilhaCtx.fillStyle=halo; trilhaCtx.fill();

    /* orbiting dots */
    for(let i=0;i<8;i++){
      const a=tick*1.3+(i/8)*Math.PI*2;
      const or=tip.r*1.15+Math.sin(tick*2+i)*tip.r*0.12;
      trilhaCtx.beginPath();
      trilhaCtx.arc(tip.x+Math.cos(a)*or, tip.y+Math.sin(a)*or*0.65, 2.8, 0, Math.PI*2);
      trilhaCtx.fillStyle=`rgba(${tc.r},${tc.g},${tc.b},0.9)`; trilhaCtx.fill();
    }
    /* orbiting triangles */
    for(let i=0;i<4;i++){
      const a=-tick*0.85+(i/4)*Math.PI*2;
      const or=tip.r*1.35+Math.sin(tick+i)*tip.r*0.08;
      dTri(trilhaCtx,
        tip.x+Math.cos(a)*or, tip.y+Math.sin(a)*or*0.62,
        tip.r*0.16, a, `rgba(255,255,255,0.65)`, 1);
    }
  }
}

/* ─── Reveal trilha text items ─── */
function updateTrilhaItems(progress) {
  document.querySelectorAll('.trilha-item').forEach(item=>{
    const t=parseFloat(item.dataset.threshold)||0;
    item.classList.toggle('visible', progress>=t);
  });
}

/* ─── Smooth loop ─── */
function animateTrilha() {

  if (trilhaProgress < 1) {
    trilhaProgress += 0.005; // velocidade do crescimento
  }

  drawTrilhaDNA(trilhaProgress);
  updateTrilhaItems(trilhaProgress);

  requestAnimationFrame(animateTrilha);
}

function resizeTrilhaCanvas(){
  if(!trilhaCanvas) return;
  trilhaCanvas.width  = window.innerWidth;
  trilhaCanvas.height = window.innerHeight;
}
resizeTrilhaCanvas();
animateTrilha();


/* ═══════════════════ NAVIGATION ═══════════════════ */
function showPage(page){

  // remove active de todas as páginas
  document.querySelectorAll('.page').forEach(p=>{
    p.classList.remove('active');
  });

  // ativa somente a página escolhida
  const selected = document.getElementById('page-'+page);
  if(selected){
    selected.classList.add('active');
  }

  // atualiza menu
  document.querySelectorAll('.nav-links a').forEach(a=>{
    a.classList.toggle('active', a.dataset.page===page);
  });

  // controla o canvas FORA do forEach
  const canvas = document.getElementById('trilha-dna');
  if(canvas){
    canvas.style.display = page === 'home' ? 'block' : 'none';
  }

  window.scrollTo({top:0,behavior:'smooth'});

  if(page==='home'){
    trilhaProgress=0;
    scene=null;
    drawTrilhaDNA(0);
    updateTrilhaItems(0);
  }

  setTimeout(()=>{
    observeElements();
  },120);
}

const navToggle=document.getElementById('navToggle');
const navLinks =document.getElementById('navLinks');
navToggle.addEventListener('click',()=>navLinks.classList.toggle('open'));
function closeNav(){ navLinks.classList.remove('open'); }

window.addEventListener('scroll',()=>{
  document.getElementById('navbar').classList.toggle('scrolled',window.scrollY>60);
},{passive:true});

function observeElements(){
  const els=document.querySelectorAll('.fade-up:not(.visible)');
  const io=new IntersectionObserver(entries=>{
    entries.forEach(e=>{ if(e.isIntersecting){e.target.classList.add('visible');io.unobserve(e.target);} });
  },{threshold:0.12});
  els.forEach(el=>io.observe(el));
}
observeElements();

