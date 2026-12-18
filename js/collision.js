/* Scene geometry: walkable floor, desk occluders, seats and pathfinding.
   All coordinates are pixels of the original 1672x941 chamber image. */
window.KG = window.KG || {};
(function (KG) {
  const W = 1672, H = 941, mx = p => p.map(([x, y]) => [W - x, y]);

  // The floor a character's feet may touch.
  const WALK = [
    [140,418],[250,418],[250,510],[294,552],[350,582],[370,592],[430,599],[484,592],[510,570],[625,543],
    [757,508],[774,500],[774,404],[898,404],[898,500],[915,508],[1047,543],[1165,566],[1222,551],[1290,546],
    [1362,538],[1402,514],[1422,480],[1422,418],[1532,418],[1532,478],[1627,562],[1627,590],[1272,648],[1248,652],
    [1248,738],[1280,782],[1322,792],[1322,812],[1356,878],[1400,892],[1400,908],[1424,935],[1288,935],[1288,925],
    [1266,830],[1231,812],[1211,730],[1188,712],[1170,668],[836,672],[502,668],[484,712],[461,730],[441,812],
    [406,830],[384,925],[384,935],[248,935],[272,908],[272,892],[316,878],[350,812],[350,792],[392,782],
    [424,738],[424,652],[400,648],[45,590],[45,562],[140,478]
  ];
  const BLOCK = [[[774,572],[899,572],[899,612],[774,612]]];

  // Pieces of the background re-drawn over characters. `z` is the depth line.
  const backDesk = [[330,399],[356,404],[377,391],[420,378],[480,366],[540,357],[600,350],[697,343],[735,343],[735,430],[330,470]];
  const frontDesk = [[353,424],[360,436],[372,448],[400,458],[440,460],[478,449],[497,430],[500,424],[540,418],[600,409],[660,403],[749,397],[749,500],[620,532],[505,555],[470,580],[430,586],[380,580],[352,566]];
  const frontDeskR = mx([[500,424],[540,418],[600,409],[660,403],[749,397],[749,500],[620,532],[505,552],[470,540],[470,428]]);
  const row1 = [[18,553],[55,553],[300,598],[305,596],[401,611],[401,617],[416,620],[421,626],[421,735],[388,777],[376,775],[0,700],[0,610],[18,596]];
  const row2 = [[0,645],[30,650],[190,680],[343,701],[347,708],[347,805],[340,838],[312,877],[296,877],[0,790]];
  const row3 = [[0,750],[180,782],[256,794],[258,822],[267,826],[268,897],[250,925],[250,941],[0,941]];
  const row4 = [[0,885],[60,893],[138,908],[153,930],[153,941],[0,941]];
  const OCC = [
    { z: 300, p: [[697,293],[796,293],[796,281],[878,281],[878,293],[976,293],[976,345],[697,345]] },
    { z: 310, p: backDesk }, { z: 310, p: mx(backDesk) },
    { z: 330, p: frontDesk }, { z: 330, p: frontDeskR },
    { z: 606, p: [[778,448],[790,445],[805,444],[809,428],[822,411],[834,411],[837,421],[826,429],[816,444],[893,446],[895,486],[886,491],[887,588],[894,594],[894,608],[780,608],[780,594],[788,588],[787,491],[778,484]] },
    { z: 682, p: row1 }, { z: 682, p: mx(row1) }, { z: 792, p: row2 }, { z: 792, p: mx(row2) },
    { z: 892, p: row3 }, { z: 892, p: mx(row3) }, { z: 999, p: row4 }, { z: 999, p: mx(row4) },
    { z: 702, p: [[505,634],[600,638],[763,643],[763,634],[962,634],[962,643],[1072,638],[1166,634],[1168,680],[1183,713],[487,713],[503,680]] },
    { z: 806, p: [[465,714],[520,717],[700,726],[836,728],[972,726],[1152,717],[1207,714],[1209,748],[1225,800],[1223,815],[447,815],[446,800],[463,748]] },
    { z: 926, p: [[411,811],[520,818],[700,826],[836,828],[972,826],[1152,818],[1261,811],[1262,848],[1284,905],[1284,941],[387,941],[387,905],[409,848]] }
  ];

  // Seats: bench seats face the hall, "back" seats are seen from behind.
  const bl = [[358,400,0],[415,382,0],[478,366,0],[542,357,0],[608,350,0],[673,344,0]];
  const fl = [[500,424,1],[568,413,1],[634,405,1]];
  const SEATS = { bench: [], back: [] };
  for (const s of bl.concat(fl)) { SEATS.bench.push(s); SEATS.bench.push([W - s[0], s[1], s[2]]); }
  SEATS.bench.push([972, 400, 1], [695, 293, 2], [977, 293, 2]);
  [560, 668, 1004, 1112].forEach(x => SEATS.back.push([x, 724, 760]));
  [520, 705, 967, 1150].forEach(x => SEATS.back.push([x, 824, 870]));
  [[95, 668, 735], [255, 694, 735], [1577, 668, 735], [1417, 694, 735], [160, 782, 840], [1512, 782, 840]].forEach(s => SEATS.back.push(s));

  const inside = (poly, x, y) => {
    let r = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [a, b] = poly[i], [c, d] = poly[j];
      if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) r = !r;
    }
    return r;
  };

  // Walk mask at 4px, navigation grid at 16px.
  const MS = 4, MW = Math.ceil(W / MS), MH = Math.ceil(H / MS), mask = new Uint8Array(MW * MH);
  const G = 16, GW = Math.ceil(W / G), GH = Math.ceil(H / G), nav = new Uint8Array(GW * GH);
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
    const x = i * MS + 2, y = j * MS + 2;
    mask[j * MW + i] = inside(WALK, x, y) && !BLOCK.some(b => inside(b, x, y)) ? 1 : 0;
  }
  const point = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[((y / MS) | 0) * MW + ((x / MS) | 0)] === 1;
  const R = 13;
  const free = (x, y) => point(x, y) && point(x - R, y) && point(x + R, y) && point(x, y - 5) && point(x, y + 5);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) nav[j * GW + i] = free(i * G + 8, j * G + 8) ? 1 : 0;

  const nearestCell = (x, y) => {
    const cx = Math.min(GW - 1, Math.max(0, (x / G) | 0)), cy = Math.min(GH - 1, Math.max(0, (y / G) | 0));
    if (nav[cy * GW + cx]) return cy * GW + cx;
    let best = -1, bd = 1e9;
    for (let r = 1; r < 8 && best < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const X = cx + i, Y = cy + j;
      if (X < 0 || Y < 0 || X >= GW || Y >= GH || !nav[Y * GW + X]) continue;
      const d = Math.hypot(X * G + 8 - x, Y * G + 8 - y);
      if (d < bd) { bd = d; best = Y * GW + X; }
    }
    return best;
  };
  const queue = new Int32Array(GW * GH);
  // Breadth-first distance field to a point; `into` is reused to avoid garbage.
  function field(x, y, into) {
    const f = into || new Uint16Array(GW * GH); f.fill(65535);
    const s = nearestCell(x, y); if (s < 0) return f;
    let a = 0, b = 0; queue[b++] = s; f[s] = 0;
    while (a < b) {
      const k = queue[a++], i = k % GW, d = f[k] + 1;
      if (i > 0 && nav[k - 1] && f[k - 1] > d) { f[k - 1] = d; queue[b++] = k - 1; }
      if (i < GW - 1 && nav[k + 1] && f[k + 1] > d) { f[k + 1] = d; queue[b++] = k + 1; }
      if (k >= GW && nav[k - GW] && f[k - GW] > d) { f[k - GW] = d; queue[b++] = k - GW; }
      if (k + GW < nav.length && nav[k + GW] && f[k + GW] > d) { f[k + GW] = d; queue[b++] = k + GW; }
    }
    return f;
  }
  // Direction that descends a field, written to `out`. Returns remaining distance in px.
  function steer(f, x, y, out) {
    const c = nearestCell(x, y); if (c < 0) { out.x = out.y = 0; return 0; }
    const cx = c % GW, cy = (c / GW) | 0; let best = f[c], bx = cx, by = cy;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const X = cx + i, Y = cy + j; if (X < 0 || Y < 0 || X >= GW || Y >= GH) continue;
      const v = f[Y * GW + X];
      if (v < best && sight(x, y, X * G + 8, Y * G + 8)) { best = v; bx = X; by = Y; }
    }
    const dx = bx * G + 8 - x, dy = by * G + 8 - y, l = Math.hypot(dx, dy) || 1;
    out.x = dx / l; out.y = dy / l; return f[c] === 65535 ? 9999 : f[c] * G;
  }
  function sight(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 10);
    for (let i = 1; i <= n; i++) if (!point(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
  // Move with wall sliding. Returns true if the body moved.
  function move(e, dx, dy) {
    const ox = e.x, oy = e.y;
    if (free(e.x + dx, e.y + dy)) { e.x += dx; e.y += dy; }
    else if (free(e.x + dx, e.y)) e.x += dx;
    else if (free(e.x, e.y + dy)) e.y += dy;
    else if (dx && free(e.x + dx, e.y + Math.abs(dx))) { e.x += dx * .6; e.y += Math.abs(dx) * .6; }
    else if (dx && free(e.x + dx, e.y - Math.abs(dx))) { e.x += dx * .6; e.y -= Math.abs(dx) * .6; }
    if (!free(e.x, e.y)) { const c = nearestCell(e.x, e.y); if (c >= 0 && !free(ox, oy)) { e.x += ((c % GW) * G + 8 - e.x) * .2; e.y += (((c / GW) | 0) * G + 8 - e.y) * .2; } else { e.x = ox; e.y = oy; } }
    return Math.abs(e.x - ox) + Math.abs(e.y - oy) > .05;
  }
  function randomSpot() { for (;;) { const i = (Math.random() * nav.length) | 0; if (nav[i]) return { x: (i % GW) * G + 8, y: ((i / GW) | 0) * G + 8 }; } }

  const DOORS = [{ x: 226, y: 426 }, { x: W - 226, y: 426 }];

  function buildOccluders(bg) {
    return OCC.map(o => {
      const xs = o.p.map(p => p[0]), ys = o.p.map(p => p[1]);
      const x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)), w = Math.min(W, Math.max(...xs)) - x, h = Math.min(H, Math.max(...ys)) - y;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      g.beginPath(); o.p.forEach(([a, b], i) => i ? g.lineTo(a - x, b - y) : g.moveTo(a - x, b - y)); g.closePath(); g.clip();
      g.drawImage(bg, x, y, w, h, 0, 0, w, h);
      return { z: o.z, x, y, c };
    });
  }
  KG.map = { W, H, WALK, BLOCK, OCC, SEATS, DOORS, free, point, field, steer, sight, move, randomSpot, buildOccluders, cells: GW * GH };
})(window.KG);
