// Detection algorithm that runs inside a hidden WebView
// Uses Canvas API for pixel-level image processing

export const DETECTION_HTML = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; background: #000; overflow: hidden; }
    canvas { display: none; }
  </style>
</head>
<body>
<canvas id="mainCanvas"></canvas>
<canvas id="outCanvas"></canvas>
<canvas id="tmpCanvas"></canvas>
<script>
const OUTPUT_SIZE = 300;

// Listen for messages from React Native
document.addEventListener('message', onMessage);
window.addEventListener('message', onMessage);

function onMessage(event) {
  try {
    const data = JSON.parse(event.data);
    if (data.type === 'DETECT') {
      detectMarker(data.imageBase64, data.id);
    }
  } catch(e) {
    postResult(null, '', e.message);
  }
}

function postResult(marker, id, error) {
  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'RESULT', id, marker, error: error || null }));
}

function detectMarker(base64, id) {
  const img = new Image();
  img.onload = function() {
    try {
      const result = processImage(img);
      postResult(result, id);
    } catch(e) {
      postResult(null, id, e.message);
    }
  };
  img.onerror = function() { postResult(null, id, 'img load error'); };
  img.src = base64;
}

function processImage(img) {
  const MAX = 900;
  const scale = Math.min(MAX / img.width, MAX / img.height, 1);
  const W = Math.round(img.width * scale);
  const H = Math.round(img.height * scale);

  const canvas = document.getElementById('mainCanvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white'; ctx.fillRect(0,0,W,H);
  ctx.drawImage(img, 0, 0, W, H);

  const imgData = ctx.getImageData(0, 0, W, H);
  const pix = imgData.data;

  // Adaptive thresholding for better contrast
  const bin = new Uint8Array(W * H);
  let minG = 255, maxG = 0;
  const grays = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const g = (0.299*pix[i*4] + 0.587*pix[i*4+1] + 0.114*pix[i*4+2]);
    grays[i] = g;
    if (g < minG) minG = g; if (g > maxG) maxG = g;
  }
  const thresh = minG + (maxG - minG) * 0.45;
  const tempBin = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    tempBin[i] = grays[i] < thresh ? 1 : 0;
  }

  // Simple 3x3 Dilation to bridge dotted lines
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const idx = y * W + x;
      if (tempBin[idx] === 1 || 
          tempBin[idx-1] === 1 || tempBin[idx+1] === 1 ||
          tempBin[idx-W] === 1 || tempBin[idx+W] === 1) {
        bin[idx] = 1;
      }
    }
  }

  const result = findBestSquare(bin, W, H);
  if (!result) return null;

  const outCanvas = document.getElementById('outCanvas');
  outCanvas.width = OUTPUT_SIZE; outCanvas.height = OUTPUT_SIZE;
  const outCtx = outCanvas.getContext('2d');
  
  warpPerspective(pix, W, H, result.corners, outCtx);

  if (!validateWarpedMarker(outCtx)) return null;

  const rotation = findOrientationAngle(outCtx);
  if (rotation === null) return null;

  if (rotation !== 0) {
    const tmp = document.getElementById('tmpCanvas');
    tmp.width = OUTPUT_SIZE; tmp.height = OUTPUT_SIZE;
    const tCtx = tmp.getContext('2d');
    tCtx.translate(OUTPUT_SIZE/2, OUTPUT_SIZE/2);
    tCtx.rotate(rotation * Math.PI / 180);
    tCtx.drawImage(outCanvas, -OUTPUT_SIZE/2, -OUTPUT_SIZE/2);
    outCtx.clearRect(0,0,OUTPUT_SIZE,OUTPUT_SIZE);
    outCtx.drawImage(tmp, 0, 0);
  }

  return outCanvas.toDataURL('image/jpeg', 0.85);
}

function findBestSquare(bin, W, H) {
  const visited = new Uint8Array(W * H);
  let best = null;
  let bestScore = 0;

  for (let y = 10; y < H-10; y++) {
    for (let x = 10; x < W-10; x++) {
      const idx = y * W + x;
      if (bin[idx] === 1 && !visited[idx]) {
        const comp = bfsFill(bin, visited, W, H, x, y);
        if (comp.size < 300 || comp.size > 250000) continue;
        
        const bw = comp.maxX - comp.minX + 1;
        const bh = comp.maxY - comp.minY + 1;
        const ar = bw / bh;
        if (ar < 0.4 || ar > 2.5) continue;
        
        const fillRatio = comp.size / (bw * bh);
        if (fillRatio < 0.05 || fillRatio > 0.8) continue;

        const score = comp.size;
        if (score > bestScore) {
          bestScore = score;
          best = comp;
        }
      }
    }
  }
  return best;
}

function bfsFill(bin, visited, W, H, sx, sy) {
  const q = [sy * W + sx];
  visited[sy * W + sx] = 1;
  let minX = sx, maxX = sx, minY = sy, maxY = sy;
  let sumX = 0, sumY = 0, size = 0;
  const pixels = [];

  while (q.length > 0) {
    const idx = q.pop();
    const cx = idx % W, cy = (idx / W) | 0;
    size++;
    sumX += cx; sumY += cy;
    pixels.push(idx);
    
    if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;

    for (const step of [-1, 1, -W, W]) {
      const nidx = idx + step;
      if (nidx < 0 || nidx >= W*H) continue;
      const nx = nidx % W;
      if (step === 1 && nx === 0) continue;
      if (step === -1 && nx === W-1) continue;
      if (bin[nidx] === 1 && !visited[nidx]) {
        visited[nidx] = 1;
        q.push(nidx);
      }
    }
    if (size > 200000) break;
  }

  // Find 4 corners: farthest from centroid in each quadrant
  const midX = sumX / size, midY = sumY / size;
  let d0=0, d1=0, d2=0, d3=0;
  let c0={x:minX,y:minY}, c1={x:maxX,y:minY}, c2={x:maxX,y:maxY}, c3={x:minX,y:maxY};

  for(let i=0; i<pixels.length; i+=2) { // sample for speed
    const idx = pixels[i];
    const px = idx%W, py=(idx/W)|0;
    const dx = px - midX, dy = py - midY;
    const distSq = dx*dx + dy*dy;
    if (dx <= 0 && dy <= 0) { if(distSq > d0) { d0=distSq; c0={x:px, y:py}; } }
    else if (dx > 0 && dy <= 0) { if(distSq > d1) { d1=distSq; c1={x:px, y:py}; } }
    else if (dx > 0 && dy > 0) { if(distSq > d2) { d2=distSq; c2={x:px, y:py}; } }
    else { if(distSq > d3) { d3=distSq; c3={x:px, y:py}; } }
  }

  return { size, minX, maxX, minY, maxY, corners: [c0, c1, c2, c3] };
}

function warpPerspective(pix, W, H, corners, outCtx) {
  const [tl, tr, br, bl] = corners;
  const dx1 = tr.x - br.x; const dx2 = bl.x - br.x;
  const dx3 = tl.x - tr.x + br.x - bl.x;
  const dy1 = tr.y - br.y; const dy2 = bl.y - br.y;
  const dy3 = tl.y - tr.y + br.y - bl.y;
  const det = dx1*dy2 - dx2*dy1;
  if (Math.abs(det) < 0.01) return;

  const a13 = (dx3*dy2 - dx2*dy3) / det;
  const a23 = (dx1*dy3 - dx3*dy1) / det;
  const a11 = tr.x - tl.x + a13*tr.x; const a21 = bl.x - tl.x + a23*bl.x; const a31 = tl.x;
  const a12 = tr.y - tl.y + a13*tr.y; const a22 = bl.y - tl.y + a23*bl.y; const a32 = tl.y;

  const dstData = outCtx.createImageData(OUTPUT_SIZE, OUTPUT_SIZE);
  const dstPix = dstData.data;
  
  for (let y = 0; y < OUTPUT_SIZE; y++) {
    const v = y / (OUTPUT_SIZE - 1);
    for (let x = 0; x < OUTPUT_SIZE; x++) {
      const u = x / (OUTPUT_SIZE - 1);
      const den = a13*u + a23*v + 1;
      const sx = Math.floor((a11*u + a21*v + a31) / den);
      const sy = Math.floor((a12*u + a22*v + a32) / den);
      const dstIdx = (y * OUTPUT_SIZE + x) * 4;
      if (sx >= 0 && sx < W && sy >= 0 && sy < H) {
        const srcIdx = (sy * W + sx) * 4;
        dstPix[dstIdx] = pix[srcIdx]; dstPix[dstIdx+1] = pix[srcIdx+1];
        dstPix[dstIdx+2] = pix[srcIdx+2]; dstPix[dstIdx+3] = 255;
      } else {
        dstPix[dstIdx+3] = 0;
      }
    }
  }
  outCtx.putImageData(dstData, 0, 0);
}

function validateWarpedMarker(ctx) {
  const S = OUTPUT_SIZE;
  const data = ctx.getImageData(0, 0, S, S).data;
  const bw = Math.round(S * 0.1);
  let black=0, bTotal=0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      const gray = (0.299*data[idx] + 0.587*data[idx+1] + 0.114*data[idx+2]);
      if (x < bw || x >= S-bw || y < bw || y >= S-bw) {
        bTotal++; if (gray < 140) black++;
      }
    }
  }
  return (black / bTotal > 0.5);
}

function findOrientationAngle(ctx) {
  const S = OUTPUT_SIZE;
  const data = ctx.getImageData(0, 0, S, S).data;
  const m = Math.round(S * 0.12);
  const rs = Math.round(S * 0.28);
  const check = (xs, ys) => {
    let c = 0;
    for (let y = ys; y < ys + rs; y++) {
      for (let x = xs; x < xs + rs; x++) {
        const idx = (y * S + x) * 4;
        if ((0.299*data[idx] + 0.587*data[idx+1] + 0.114*data[idx+2]) < 130) c++;
      }
    }
    return c;
  };
  const counts = [
    check(m, m), check(S-m-rs, m), 
    check(S-m-rs, S-m-rs), check(m, S-m-rs)
  ];
  const max = Math.max(...counts);
  if (max < 100) return null;
  return { 0: 0, 1: -90, 2: 180, 3: 90 }[counts.indexOf(max)];
}
</script>
</body>
</html>
`;
