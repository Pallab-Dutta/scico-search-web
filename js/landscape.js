/* Knowledge Landscape: the redesigned Topic Map (developer accounts first; results.html decides who sees it).
   Same topic_map data as the Topic Map (points, clusters, gaps, grid, peaks, query), drawn in the owner's
   reference style (MAZE/hypothesis_landscape_minimal_cutive_static.svg, in the page's own font; as in the video's
   DensityMap.tsx): grey density on paper, grey iso-lines computed here by marching squares on the bilinear
   field, so the lines sit exactly on the shading. Each closed ring belongs to the one cluster whose peak it
   holds (rings holding several peaks belong to none), which links topics and regions both ways.
   Plain JS + inline SVG, no dependencies.

   window.KnowledgeLandscape.render(host, tm, {lookup(point) -> paper|null, onGap(i)}) */
(function () {
  const QRED = "#e0352b";   // the query pin: location-pin red (owner, 2026-12-15)
  // Christmas look (owner, 2026-12-21). Who sees it is a site switch (admin.html "Christmas map": admins only |
  // everyone | off), applied by results.html through KnowledgeLandscape.setXmas(on); ?xmas=1 / ?xmas=0 force it.
  // The map is the night look of the Christmas Eve video: a black sky, papers as white snowflakes, the contour
  // lines and topic edges as strings of warm-white bulbs, authors as glowing Christmas trees (no name bauble for
  // now; the name is on hover and click), the query as a Santa hat, research gaps as snowmen.
  const XQ = (() => { try { const q = new URLSearchParams(location.search).get("xmas"); return q === "1" || q === "0" ? q === "1" : null; } catch (_) { return null; } })();
  // Temporary (owner, 2026-12-22): users can turn it off with the "Christmas look" tick box (remembered in
  // this browser), and it ends by itself on 27 Dec 2026, local time (?xmas=1 still previews it after that).
  const XMAS_END = new Date(2026, 11, 27);
  const xmasSeason = () => new Date() < XMAS_END;
  const xmasOff = () => { try { return localStorage.getItem("eratost_xmas_off") === "1"; } catch (_) { return false; } };
  let XSITE = false;                                       // the site switch says this user gets the Christmas map
  let XMAS = XQ === true;
  const INK = "#0b0b0b", NIGHT = "#05070c", BULB = "#ffe9b8", WIRE = "#3a2e1c", HL = "#ffd27a";
  let PAPER, RULE, GREY, UNCL, COLORS;
  // Christmas palette (owner, 2026-12-21: "earthy, more like Christmas"): topics in cranberry, pine, gold, plum,
  // spruce and cinnamon; the page around the map in snow white and earth brown.
  function palette() {
    PAPER = XMAS ? "#fbfaf6" : "#fbf7ef"; RULE = XMAS ? "#e4ddd2" : "#e3e2de";
    GREY = XMAS ? "#5b4330" : "#52514e"; UNCL = XMAS ? "#a89c8e" : "#a3a29b";
    COLORS = XMAS ? ["#b8262f", "#1f7a4a", "#c9962b", "#7a3e5a", "#2f6f73", "#9a5b2c"]
                  : ["#2a78d6", "#eb6834", "#1baf7a", "#7E6BA8", "#C98A3E", "#4C9AA6"];
  }
  palette();
  function setXmas(on) {                                   // call before render(); a ?xmas= override wins
    XSITE = !!on;
    const v = XQ != null ? XQ : XSITE && xmasSeason() && !xmasOff();
    if (v === XMAS) return;
    XMAS = v; palette();
    const s = document.getElementById("kl-css"); if (s) s.remove();   // re-injected in the new colours
    if (window.KnowledgeLandscape) window.KnowledgeLandscape.COLORS = COLORS;
  }
  // A six-armed snowflake in a 0..1 box (a paper's fill pattern on the night map).
  const FLAKE = Array.from({ length: 6 }, (_, k) => {
    const a = k * Math.PI / 3, P = (r, d) => `${(0.5 + r * Math.cos(a + d)).toFixed(3)} ${(0.5 + r * Math.sin(a + d)).toFixed(3)}`;
    return `M.5 .5L${P(0.46, 0)}M${P(0.28, 0)}L${P(0.38, 0.5)}M${P(0.28, 0)}L${P(0.38, -0.5)}`;
  }).join("");
  // Christmas markers (owner, 2026-12-21): the query pin becomes a Santa hat (its base ring still marks the
  // spot), a research gap becomes a snowman (inside the same dashed ring).
  const HAT = `<path d="M-9,-10 C-8,-20 -2,-27 6,-27 C10,-27 13,-24 12,-20 C9,-23 6,-22 4.5,-18 C3.5,-15 4.5,-12 8,-10 Z" fill="#d42a2a" stroke="#8e1b1b" stroke-width=".8" stroke-linejoin="round"/>` +
    `<rect x="-10.5" y="-10.5" width="21" height="5.5" rx="2.75" fill="#fff" stroke="#cfc8bd" stroke-width=".8"/><circle cx="12" cy="-19.5" r="3.3" fill="#fff" stroke="#cfc8bd" stroke-width=".8"/>`;
  const SNOWMAN = `<circle cy="6" r="7.5" fill="#fff" stroke="${INK}" stroke-width="1.4"/><circle cy="-6.5" r="5.5" fill="#fff" stroke="${INK}" stroke-width="1.4"/>` +
    `<rect x="-5" y="-2.2" width="10" height="2.6" rx="1.2" fill="#b8262f"/><rect x="2" y="-1" width="2.6" height="5" rx="1" fill="#b8262f"/>` +
    `<rect x="-5.8" y="-12.6" width="11.6" height="1.8" rx=".6" fill="${INK}"/><rect x="-3.8" y="-17.2" width="7.6" height="5" rx=".8" fill="${INK}"/>` +
    `<circle cx="-1.9" cy="-7.4" r=".85" fill="${INK}"/><circle cx="1.9" cy="-7.4" r=".85" fill="${INK}"/><path d="M0,-5.9 L4.8,-5.1 L0,-4.4 Z" fill="#e8822a"/>` +
    `<circle cy="4" r=".95" fill="${INK}"/><circle cy="8" r=".95" fill="${INK}"/>`;
  const NAMERS = [["", "Auto (Qwen first)"], ["qwen/qwen3.8-27b", "qwen3.8-27b"], ["openai/gpt-oss-20b", "gpt-oss-20b"], ["openai/gpt-oss-120b", "gpt-oss-120b"]];
  const LEVELS = 6, MAXA = 0.62, N = 200, V = 600;          // V: the map's SVG units (square)
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
  const clamp01 = v => Math.max(0, Math.min(1, v));

  function injectCSS() {
    if (document.getElementById("kl-css")) return;
    const s = document.createElement("style");
    s.id = "kl-css";
    s.textContent = `
.kl{color:${INK};padding-top:16px;--kl-paper:${PAPER};--kl-rule:${RULE};--kl-grey:${GREY}}
.kl *{box-sizing:border-box}
.kl-h{font-size:1.15rem;margin:16px 0 14px;text-align:center}
.kl-mode{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px 0;margin:0 0 12px;font-size:.78rem;color:${GREY}}
.kl-mode select{font:inherit;margin-left:8px;padding:2px 4px;border:1.5px solid ${RULE};border-radius:6px;background:#fff}
.kl-mode span{margin-right:8px}
.kl-mode button{font:inherit;color:${GREY};background:#fff;border:1.5px solid ${RULE};padding:3px 12px;cursor:pointer}
.kl-mode button:first-of-type{border-radius:6px 0 0 6px}.kl-mode button:last-of-type{border-radius:0 6px 6px 0;border-left:0}
.kl-mode button[aria-pressed="true"]{background:${INK};border-color:${INK};color:#fff}
.kl-mode .kl-site{margin-left:14px}.kl-mode .kl-site b{color:${INK};font-weight:600}
.kl-mode button.kl-apply{margin-left:10px;border-radius:6px;border:1.5px solid ${INK};color:${INK};font-weight:600}
.kl-mode button.kl-apply:hover{background:${INK};color:#fff}
/* Owner's sketch (v2): legend box | map + topic/gap rows | funnel + detail panel; hovered paper below;
   a clicked group's papers listed under it all. Nothing scrolls inside; nothing shows until it is needed. */
/* Wide screens: the landscape uses up to 1160px of the page (centred on the results column, never past the main
   area: 100cqi = the .main container's width, set in results.html), so the topic/gap rows have room. */
@media(min-width:761px){.kl{width:min(1160px,calc(100cqi - 56px));max-width:none;position:relative;left:50%;transform:translateX(-50%)}}
.kl-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1.2fr) 28px minmax(0,1.05fr);
  grid-template-areas:"legend . . ." "map list conn panel" "paper paper . .";column-gap:0;row-gap:12px;align-items:start}
.kl-map{grid-area:map;position:relative;aspect-ratio:1/1;background:${XMAS ? NIGHT : PAPER};border-radius:8px;width:calc(100% - 14px)}
.kl-map svg{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:manipulation}
/* Admin: zoom + author pins (2026-12-15). Strokes keep their screen width when zoomed; markers keep their size. */
.kl-map.zoomable svg :is(path,line,rect,polyline,polygon):not(.kl-gap *,.kl-q *,.kl-au *){vector-effect:non-scaling-stroke}
.kl-map.zoomable svg.pan{cursor:grabbing!important}
.kl-zc{position:absolute;top:8px;right:8px;display:flex;flex-direction:column;gap:4px;align-items:flex-end;z-index:2}
.kl-zc .zb{display:flex;flex-direction:column;border:1.5px solid ${RULE};border-radius:6px;background:#fff;overflow:hidden}
.kl-zc .zb button{width:28px;height:26px;border:0;background:#fff;font:600 15px/1 system-ui;color:${INK};cursor:pointer}
.kl-zc .zb button+button{border-top:1px solid ${RULE}}
.kl-zc .zb button:hover{background:#f1f3f5}.kl-zc .zb button:disabled{color:#bbb;cursor:default;background:#fff}
.kl-legend .act{flex:0 1 auto;display:flex;flex-direction:column;justify-content:center;align-items:stretch;gap:5px;border-left:1.5px solid ${RULE};padding:6px 10px}
.kl-legend.wrapped .act{flex:1 1 100%;flex-direction:row;flex-wrap:wrap;border-left:0;border-top:1.5px solid ${RULE}}
.kl-legend.wrapped .qry{border-radius:0}
.kl-legend .act label{display:flex;align-items:center;gap:5px;font:500 12px system-ui;color:${INK};cursor:pointer;white-space:nowrap}
.kl-legend .act .kl-hd{font:600 12px system-ui;color:${INK};background:#fff;border:1.5px solid ${RULE};border-radius:6px;padding:3px 8px;cursor:pointer;white-space:nowrap;text-align:left}
.kl-legend .act .kl-hd:hover{border-color:${INK}}.kl-legend .act .kl-hd:disabled{color:#999;cursor:progress}
.kl-zc label{display:flex;align-items:center;gap:5px;font:500 12px system-ui;color:${INK};background:rgba(255,255,255,.92);border:1.5px solid ${RULE};border-radius:6px;padding:3px 7px;cursor:pointer;white-space:nowrap}
.kl-zc .kl-hd{font:600 12px system-ui;color:${INK};background:#fff;border:1.5px solid ${RULE};border-radius:6px;padding:4px 8px;cursor:pointer}
.kl-zc .kl-hd:hover{border-color:${INK}}.kl-zc .kl-hd:disabled{color:#999;cursor:progress}
.kl-zc .zl{font:500 11px system-ui;color:#666;background:rgba(255,255,255,.85);border-radius:4px;padding:1px 5px}
.kl-au{cursor:pointer;outline:none}.kl-au:focus-visible .ph{stroke:${INK};stroke-width:3}
.kl-au .pb{transition:transform .12s}.kl-au:hover .pb,.kl-au.on .pb{transform:scale(1.18)}
.kl-au.on .ph{stroke:${XMAS ? HL : INK};stroke-width:2.5}
.kl-paper .au-l{margin:4px 0 0;padding-left:16px;font-size:12.5px}.kl-paper .au-l li{margin:2px 0}
.kl-pt{cursor:pointer;transition:opacity .15s}
.kl-reg path{transition:fill-opacity .2s}
.kl-outer{transition:stroke-width .2s,stroke-opacity .2s}
.kl-gap{cursor:pointer}
.kl-gap .ring,.kl-gap .dia{transform-box:fill-box;transform-origin:center;transition:transform .15s}
.kl-gap:hover .dia{transform:rotate(45deg) scale(1.2)}
.kl-gap .sm{transform-box:fill-box;transform-origin:center;transition:transform .15s}.kl-gap:hover .sm,.kl-gap.on .sm{transform:scale(1.2)}
.kl-gap.on .ring{animation:klring 1s ease-in-out infinite}
@keyframes klring{0%,100%{transform:scale(1)}50%{transform:scale(1.22)}}
.kl-bulb-a{animation:kltw 2.8s ease-in-out infinite}.kl-bulb-b{animation:kltw 2.8s ease-in-out -1.4s infinite}
@keyframes kltw{0%,100%{opacity:1}50%{opacity:.3}}
.kl-gap.on .dia{fill:${INK}}
.kl-q{cursor:pointer}
.kl-q .pinb{transition:transform .15s}
.kl-q.on .pinb{transform:scale(1.6)}
/* The rows are centred on the MAP's centre (placeList in render, via margin-top): a list taller than the map rises
   beside the legend (negative margin, which also keeps the map's row from growing), never above the legend's top. */
.kl-list{grid-area:list;display:flex;flex-direction:column;gap:6px;align-self:start}
.kl-row{flex:0 0 auto;border:1.5px solid ${RULE};border-radius:8px;background:#fff;transition:border-color .15s,background .15s,transform .15s}
.kl-row:hover,.kl-row.on{transform:scale(1.02)}
.kl-row>button{display:flex;align-items:center;gap:9px;width:100%;font:inherit;color:inherit;background:transparent;border:0;padding:8px 10px;cursor:pointer;text-align:left;border-radius:8px}
.kl-row>button:focus-visible{outline:2px solid ${INK};outline-offset:1px}
.kl-row .nm{flex:1;min-width:0;font-size:.9rem;line-height:1.25}
.kl-row .chev{font-family:'Material Symbols Outlined';font-size:20px;color:${GREY};transition:transform .2s;flex:0 0 auto}
.kl-row.on{border-color:var(--col);background:var(--tint)}
.kl-row.on .chev{transform:rotate(-90deg)}
.kl-row.flash{animation:klflash 1.5s ease}
@keyframes klflash{0%,100%{box-shadow:none}22%{box-shadow:0 0 0 3px ${INK}}}
.kl-ring{width:14px;height:14px;border-radius:50%;flex:0 0 14px;border:2.5px solid var(--col);background:var(--tint)}
.kl-body{display:none;padding:2px 12px 10px;font-size:.84rem;line-height:1.45}
.kl-body h4{display:none}
.kl-none{font-size:.8rem;color:${GREY};padding:4px 2px}
.kl-paper{grid-area:paper;border:1.5px solid ${RULE};border-radius:8px;background:${PAPER};padding:9px 12px;font-size:.82rem;line-height:1.4;min-height:78px;visibility:hidden}
.kl-paper.show{visibility:visible}
.kl-paper .t{font-size:.88rem;color:${INK}}
.kl-paper .t a,.kl-panel a,.kl-body a,.kl-plist a{color:${INK};text-decoration:underline;text-decoration-color:${RULE};text-underline-offset:3px}
.kl-paper .t a:hover,.kl-panel a:hover,.kl-body a:hover,.kl-plist a:hover{text-decoration-color:${INK}}
.kl-paper .m,.kl-plist .m{color:${GREY};margin-top:2px}
.kl-cl{display:flex;flex-wrap:wrap;align-items:center;gap:3px 12px;margin-top:3px;color:${GREY}}
.kl-cl>span{display:inline-flex;align-items:center;gap:5px}
.kl-dot{width:9px;height:9px;border-radius:50%;flex:0 0 9px;display:inline-block}
.kl-conn{grid-area:conn;position:relative;align-self:stretch}
.kl-conn svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.kl-side{grid-area:panel;min-height:0}
.kl-panel{border:1.5px solid ${INK};border-radius:8px;background:#fff;padding:12px 14px;font-size:.84rem;line-height:1.45;visibility:hidden}
.kl-panel.show{visibility:visible}
.kl-panel h4,.kl-body h4{font-size:1rem;margin:0 0 6px;padding-bottom:6px;border-bottom:1.5px solid ${INK};line-height:1.3}
.kl-panel .kl-sub,.kl-body .kl-sub{color:${GREY};margin:0 0 8px}
.kl-panel .kl-lab,.kl-body .kl-lab{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:${GREY};margin:10px 0 4px}
.kl-grp{display:flex;align-items:baseline;gap:8px;width:100%;font:inherit;color:inherit;text-align:left;background:transparent;border:0;border-bottom:1px dashed ${RULE};padding:5px 4px;cursor:pointer;border-radius:4px;transition:background .15s,transform .15s}
.kl-grp:hover,.kl-grp.on{background:#f3efe6;transform:scale(1.02)}
.kl-grp.on{box-shadow:inset 3px 0 0 var(--col)}
.kl-grp .nm{flex:1}
.kl-grp .n{font-size:.75rem;color:${GREY};white-space:nowrap}
.kl-grp[disabled]{cursor:default;opacity:.55}
.kl-legend{grid-area:legend;display:flex;flex-wrap:wrap;align-items:stretch;border:1.5px solid ${RULE};border-radius:8px;background:#fff;font-size:.8rem;color:${GREY};width:calc(100% - 14px)}   /* as wide as the map */
.kl-legend>div{padding:8px 12px}
.kl-legend .den{flex:1.3 1 150px;border-right:1.5px solid ${RULE}}
.kl-legend .qry{flex:1 1 120px;min-width:0;cursor:default;border-radius:0 7px 7px 0;transition:background .15s}
.kl-legend .qry.on{background:#f1ece1;box-shadow:inset 0 0 0 1.5px ${INK}}
.kl-legend b{display:block;font-weight:600;color:${INK};font-size:.82rem;margin-bottom:5px}
.kl-steps{display:flex;align-items:center;gap:4px}
.kl-steps i{display:inline-block;flex:1;height:11px;border:1px solid ${RULE}}
.kl-legend .ends{display:flex;justify-content:space-between;margin-top:2px}
.kl-legend .q{color:${INK};font-style:italic}
.kl-plist{margin-top:22px;border-top:1.5px solid ${RULE};padding-top:12px}
.kl-plist h3{font-size:1rem;margin:0 0 8px;display:flex;align-items:center;gap:8px}
.kl-plist h3 .x{margin-left:auto;font:inherit;font-size:.8rem;color:${GREY};background:none;border:1px solid ${RULE};border-radius:6px;padding:2px 9px;cursor:pointer}
.kl-plist .it{padding:9px 2px;border-bottom:1px dashed ${RULE};font-size:.85rem;line-height:1.4}
.kl-plist .it .t{font-size:.92rem}
.kl-plist .it.on{background:#f6f3ec}
@media(max-width:760px){
  .kl-grid{grid-template-columns:1fr;grid-template-areas:"legend" "map" "paper" "list";row-gap:12px}
  .kl-map{width:100%}.kl-legend{width:100%}
  .kl-conn,.kl-side{display:none}
  .kl-paper{display:none}.kl-paper.show{display:block}
  .kl-row:hover,.kl-row.on{transform:none}
  .kl-list{margin-top:0!important}
  .kl-row.on .kl-body{display:block}.kl-row.on .chev{transform:rotate(180deg)}
}
@media(prefers-reduced-motion:reduce){.kl-gap.on .ring,.kl-row.flash,.kl-bulb-a,.kl-bulb-b{animation:none}}`;
    document.head.appendChild(s);
  }

  const colorOf = (cid, known) => (known.has(cid) ? COLORS[((cid % COLORS.length) + COLORS.length) % COLORS.length] : UNCL);
  function tint(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }

  // Bilinear sample of grid[row=y][col=x] (values 0..1) at map coords x, y in [0,1] (as drawFieldContour).
  function sampler(grid) {
    const G = grid.length;
    return (x, y) => {
      const gx = clamp01(x) * (G - 1), gy = clamp01(y) * (G - 1);
      const c0 = Math.floor(gx), r0 = Math.floor(gy), c1 = Math.min(G - 1, c0 + 1), r1 = Math.min(G - 1, r0 + 1), fx = gx - c0, fy = gy - r0;
      return (grid[r0][c0] * (1 - fx) + grid[r0][c1] * fx) * (1 - fy) + (grid[r1][c0] * (1 - fx) + grid[r1][c1] * fx) * fy;
    };
  }

  // The density field as an image: paper blended with grey at alpha t * 0.62 (darker = denser).
  // The density shading as a PNG: the whole map (480 px) or, for an HD export, the region [vx, vx + vw] x
  // [vy, vy + vw] (map units) at S px.
  function fieldURL(f, S = 480, vx = 0, vy = 0, vw = V) {
    const cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const cx = cv.getContext("2d"), img = cx.createImageData(S, S), d = img.data;
    const hx = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)), P = hx(PAPER), Gc = hx(GREY);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const a = clamp01(f((vx + (x / (S - 1)) * vw) / V, (vy + (y / (S - 1)) * vw) / V)) * MAXA, i = (y * S + x) * 4;
      d[i] = P[0] + (Gc[0] - P[0]) * a; d[i + 1] = P[1] + (Gc[1] - P[1]) * a; d[i + 2] = P[2] + (Gc[2] - P[2]) * a; d[i + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    return cv.toDataURL("image/png");
  }

  // Marching squares on an (N+1)^2 sampling of the field, padded by one ring of zeros just outside the map,
  // so every iso-line closes (the padded edge runs outside the frame and is clipped). Returns closed rings.
  function contours(f) {
    const m = N + 3, Vv = new Float32Array(m * m), X = c => (c - 1) / N;
    for (let r = 1; r < m - 1; r++) for (let c = 1; c < m - 1; c++) Vv[r * m + c] = f(X(c), X(r));
    const out = [];
    for (let li = 1; li < LEVELS; li++) {
      const L = li / LEVELS, pts = new Map(), segs = [];
      const pt = (key, ra, ca, rb, cb) => {           // the crossing on the edge (ra,ca)-(rb,cb)
        if (!pts.has(key)) {
          const a = Vv[ra * m + ca], b = Vv[rb * m + cb], t = (L - a) / ((b - a) || 1e-12);
          pts.set(key, [X(ca + (cb - ca) * t), X(ra + (rb - ra) * t)]);
        }
        return key;
      };
      for (let r = 0; r < m - 1; r++) for (let c = 0; c < m - 1; c++) {
        const tl = Vv[r * m + c], tr = Vv[r * m + c + 1], br = Vv[(r + 1) * m + c + 1], bl = Vv[(r + 1) * m + c];
        const k = (tl >= L ? 8 : 0) | (tr >= L ? 4 : 0) | (br >= L ? 2 : 0) | (bl >= L ? 1 : 0);
        if (k === 0 || k === 15) continue;
        const T = () => pt(2 * (r * m + c), r, c, r, c + 1), B = () => pt(2 * ((r + 1) * m + c), r + 1, c, r + 1, c + 1);
        const Lf = () => pt(2 * (r * m + c) + 1, r, c, r + 1, c), R = () => pt(2 * (r * m + c + 1) + 1, r, c + 1, r + 1, c + 1);
        const mid = (tl + tr + br + bl) / 4 >= L;
        switch (k) {
          case 1: case 14: segs.push([Lf(), B()]); break;
          case 2: case 13: segs.push([B(), R()]); break;
          case 3: case 12: segs.push([Lf(), R()]); break;
          case 4: case 11: segs.push([T(), R()]); break;
          case 6: case 9: segs.push([T(), B()]); break;
          case 7: case 8: segs.push([Lf(), T()]); break;
          case 5: if (mid) { segs.push([Lf(), T()]); segs.push([B(), R()]); } else { segs.push([T(), R()]); segs.push([Lf(), B()]); } break;
          case 10: if (mid) { segs.push([T(), R()]); segs.push([Lf(), B()]); } else { segs.push([Lf(), T()]); segs.push([B(), R()]); } break;
        }
      }
      // Chain the segments through their shared edge crossings into rings.
      const at = new Map();
      segs.forEach((s, i) => s.forEach(e => { const l = at.get(e); if (l) l.push(i); else at.set(e, [i]); }));
      const used = new Uint8Array(segs.length);
      for (let i = 0; i < segs.length; i++) {
        if (used[i]) continue;
        used[i] = 1;
        const chain = [segs[i][0], segs[i][1]];
        for (;;) {
          const tail = chain[chain.length - 1], nx = (at.get(tail) || []).find(j => !used[j]);
          if (nx == null) break;
          used[nx] = 1;
          chain.push(segs[nx][0] === tail ? segs[nx][1] : segs[nx][0]);
        }
        if (chain.length < 6) continue;
        const closed = chain[0] === chain[chain.length - 1];
        const P = chain.map(e => pts.get(e));
        out.push({ level: li, closed, pts: P.length > 400 ? P.filter((_, j) => j % Math.ceil(P.length / 400) === 0) : P });
      }
    }
    return out;
  }

  function inside(pts, x, y) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  const pathD = (pts, closed) => pts.map(([x, y], i) => (i ? "L" : "M") + (x * V).toFixed(1) + "," + (y * V).toFixed(1)).join("") + (closed ? "Z" : "");

  function render(host, tm, opts) {
    opts = opts || {};
    const QLAB = esc(opts.queryLabel || "your query");      // the report page says "your paper"
    injectCSS();
    // Developer toggle: "new" = topics by contour + sub-areas as the topic's smaller hills (backend subareas);
    // "old" = the Topic Map's own mechanism (topic = nearest density peak; sub-areas = the backend's core /
    // emerging / frontier bands). The UI is the same either way.
    // siteMode: what everyone without the toggle sees (admins set it with "Use for everyone").
    const siteMode = opts.siteMode === "new" ? "new" : "old";
    let mode = opts.mode;
    if (!mode && opts.devToggle) { try { mode = localStorage.getItem("eratost_kl_mode"); } catch (_) {} }
    mode = mode === "new" || mode === "old" ? mode : siteMode;
    const OLD = mode === "old";
    const clusters = tm.clusters || [], points = tm.points || [];
    // A gap repeated under the same name at (almost) the same spot is one gap: maps made before the backend
    // merged one valley's saddles (engine._find_valleys, 2026-12-16) can hold it twice.
    const gaps = (tm.gaps || []).filter((g, i, all) => !all.slice(0, i).some(h =>
      String(h.label || "") === String(g.label || "") && Math.hypot((h.x || 0) - (g.x || 0), (h.y || 0) - (g.y || 0)) < 0.06));
    const known = new Set(clusters.map(c => c.id));
    const grid = tm.grid && tm.grid.length > 1 ? tm.grid : null;
    const f = grid ? sampler(grid) : () => 0;

    // Each cluster's peak: the backend peak nearest its centroid (each peak used once), else the centroid.
    const peaks = (tm.peaks || []).filter(p => Array.isArray(p) && p.length >= 2).map(p => [+p[0], +p[1]]);
    const peakOf = {}, taken = new Set();
    clusters.forEach(c => {
      const mine = points.filter(p => p.cluster === c.id);
      if (!mine.length) return;
      const cx = mine.reduce((s, p) => s + p.x, 0) / mine.length, cy = mine.reduce((s, p) => s + p.y, 0) / mine.length;
      let best = -1, bd = Infinity;
      peaks.forEach((p, i) => { const d = Math.hypot(p[0] - cx, p[1] - cy); if (!taken.has(i) && d < bd) { bd = d; best = i; } });
      if (best >= 0) { taken.add(best); peakOf[c.id] = peaks[best]; } else peakOf[c.id] = [cx, cy];
    });
    const rings = grid ? contours(f) : [];
    rings.forEach(r => {
      const ids = r.closed ? Object.keys(peakOf).map(Number).filter(id => inside(r.pts, peakOf[id][0], peakOf[id][1])) : [];
      r.cluster = ids.length === 1 ? ids[0] : -1;      // a ring around several topics belongs to none
    });
    const outer = {};                                    // the cluster's outermost own ring (hit-test + dashed edge)
    rings.forEach(r => { if (r.cluster >= 0 && (!outer[r.cluster] || r.level < outer[r.cluster].level)) outer[r.cluster] = r; });

    // ---- topic membership ----
    // A topic's papers are those INSIDE its outermost own contour. (A topic with no closed contour of its own
    // keeps the backend's assignment.) Every other paper gets a share of each topic: its likelihood under that
    // topic's papers (Gaussian kernel, the backend's bandwidth 0.09), normalised; its colour mixes the topic
    // colours by those shares.
    // inC: the topic whose contour a paper is inside (where it sits on the map). It sets the dot colours and the
    // likelihood shares in both modes; in "new" mode it is also the paper's topic, in "old" the topic is its
    // nearest peak (the Topic Map's rule), so only membership changes between the modes, not the picture.
    const H = 0.09, inC = points.map(p => {
      for (const id in outer) if (inside(outer[id].pts, p.x, p.y)) return +id;
      return outer[p.cluster] || !known.has(p.cluster) ? null : p.cluster;
    });
    const home = OLD ? points.map(p => (known.has(p.cluster) ? p.cluster : null)) : inC;
    const members = {};
    clusters.forEach(c => { members[c.id] = []; });
    points.forEach((p, i) => { if (inC[i] != null) members[inC[i]].push(p); });
    const share = points.map((p, i) => {
      if (inC[i] != null) return { [inC[i]]: 1 };
      const w = {};
      let tot = 0;
      clusters.forEach(c => {
        let v = 0;
        members[c.id].forEach(m => { v += Math.exp(-((m.x - p.x) ** 2 + (m.y - p.y) ** 2) / (2 * H * H)); });
        w[c.id] = v; tot += v;
      });
      if (tot < 1e-9) {                                   // far from every topic's papers: by distance to the peaks
        tot = 0;
        clusters.forEach(c => { const k = peakOf[c.id]; const v = k ? 1 / (1e-4 + (k[0] - p.x) ** 2 + (k[1] - p.y) ** 2) : 0; w[c.id] = v; tot += v; });
      }
      if (!(tot > 0)) return {};
      for (const k in w) w[k] /= tot;
      return w;
    });
    const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    const mixColour = w => {
      const ks = Object.keys(w).filter(k => w[k] > 0);
      if (!ks.length) return UNCL;
      const m = [0, 0, 0];
      ks.forEach(k => rgb(colorOf(+k, known)).forEach((v, j) => { m[j] += v * w[k]; }));
      return "#" + m.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
    };
    // affil: the topic a paper counts for. Inside a contour: that topic. Outside every contour: the backend's topic
    // for it (nearest topic peak), the same one its sub-area was built in, so topic and sub-area always agree.
    // (Its colour still mixes the topics by likelihood share.)
    const nearby = {};                                     // outside papers whose largest share is this topic
    clusters.forEach(c => { nearby[c.id] = 0; });
    const affil = share.map((w, i) => {
      if (home[i] != null) return home[i];
      const top = known.has(points[i].cluster) ? String(points[i].cluster) : Object.keys(w).sort((a, b) => w[b] - w[a])[0];
      if (top == null || nearby[top] == null) return null;
      nearby[top]++;
      return +top;
    });

    // ---- markup ----
    const gridLines = [1, 2, 3, 4].map(i => { const v = (i / 5) * V; return `<line x1="${v}" y1="0" x2="${v}" y2="${V}"/><line x1="0" y1="${v}" x2="${V}" y2="${v}"/>`; }).join("");
    const regions = clusters.map(c => {
      const own = rings.filter(r => r.cluster === c.id);
      if (!own.length) return "";
      const col = colorOf(c.id, known);
      return `<g class="kl-reg" data-c="${c.id}">` + own.map(r => `<path d="${pathD(r.pts, true)}" fill="${col}" fill-opacity="${XMAS ? ".16" : ".08"}"/>`).join("") + `</g>`;
    }).join("");
    // Night: each contour is a dark wire with warm-white bulbs (round dots of a dashed line), in two sets that
    // twinkle in turn.
    const bulbs = d => `<path d="${d}" fill="none" stroke="${WIRE}" stroke-width="1"/>` +
      `<path class="kl-bulb-a" d="${d}" fill="none" stroke="${BULB}" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="0 22"/>` +
      `<path class="kl-bulb-b" d="${d}" fill="none" stroke="${BULB}" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="0 22" stroke-dashoffset="11"/>`;
    const lines = rings.map(r => XMAS ? bulbs(pathD(r.pts, r.closed)) : `<path d="${pathD(r.pts, r.closed)}" fill="none" stroke="${GREY}" stroke-opacity="${(0.28 + 0.09 * (r.level - 1)).toFixed(2)}" stroke-width="1.5"/>`).join("");
    const outers = Object.keys(outer).map(id => XMAS
      ? `<path class="kl-outer" data-c="${id}" d="${pathD(outer[id].pts, true)}" fill="none" stroke="${BULB}" stroke-opacity=".9" stroke-width="3" stroke-linecap="round" stroke-dasharray="0 9"/>`
      : `<path class="kl-outer" data-c="${id}" d="${pathD(outer[id].pts, true)}" fill="none" stroke="${colorOf(+id, known)}" stroke-opacity=".75" stroke-width="2" stroke-dasharray="9 7"/>`).join("");
    // Night: a paper is a white snowflake (a fill pattern, so hover, highlight and zoom work as for dots).
    const UIDX = Math.random().toString(36).slice(2, 7), RS = XMAS ? 1.35 : 1;   // RS: snowflakes a bit larger than dots
    const dots = points.map((p, i) => {
      const op = (0.78 + 0.22 * clamp01(p.score || 0)).toFixed(2);
      const fill = inC[i] != null ? colorOf(home[i] != null ? home[i] : inC[i], known) : mixColour(share[i]);
      return `<circle class="kl-pt" data-i="${i}" data-c="${home[i] != null ? home[i] : -1}" cx="${(clamp01(p.x) * V).toFixed(1)}" cy="${(clamp01(p.y) * V).toFixed(1)}" r="${5 * RS}" fill="${XMAS ? `url(#klf${UIDX})` : fill}" data-k="${fill}" fill-opacity="${op}" stroke="${XMAS ? "none" : PAPER}" stroke-width="2"><title>${esc(p.title)}</title></circle>`;
    }).join("");
    const gapMarks = gaps.map((g, gi) => {
      const x = clamp01(g.x) * V, y = clamp01(g.y) * V, lab = String(g.label || "Research gap");
      return `<g class="kl-gap" data-g="${gi}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" tabindex="0" role="button" aria-label="${esc("Research gap: " + lab)}">` +
        `<circle class="ring" r="${XMAS ? 23 : 17}" fill="none" stroke="${XMAS ? "#fff" : INK}" stroke-width="2" stroke-dasharray="4 7"/>` +
        (XMAS ? `<g transform="scale(1.45)"><g class="sm" filter="url(#klw${UIDX})">${SNOWMAN}</g></g>` : `<rect class="dia" x="-7" y="-7" width="14" height="14" transform="rotate(45)" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>`) +
        `<circle r="${XMAS ? 26 : 20}" fill="transparent"/>` +
        `<title>${esc(lab)}</title></g>`;
    }).join("");
    const q = tm.query || {}, qx = clamp01(q.x != null ? q.x : 0.5) * V, qy = clamp01(q.y != null ? q.y : 0.5) * V;
    const PIN = "M0,-4 C-1.5,-7.5 -9,-10 -9,-18 A9,9 0 1 1 9,-18 C9,-10 1.5,-7.5 0,-4 Z";   // the tip stops above the ring
    // Pins stand in a small ring that marks the spot (owner, 2026-12-15: the bare tip read as a dot)
    // (the ring is hollow: a paper dot under a pin stays visible inside it; owner: never hide a paper for a pin)
    const ring = (col, rx, w = 1.8) => `<ellipse class="rg" rx="${rx}" ry="${(rx * 0.42).toFixed(2)}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
    const star = `<g class="kl-q" transform="translate(${qx.toFixed(1)} ${qy.toFixed(1)})">${ring(QRED, 8)}<g class="pinb" transform="scale(1.3)"${XMAS ? ` filter="url(#klw${UIDX})"` : ""}>` +
      (XMAS ? HAT : `<path d="${PIN}" fill="${QRED}" stroke="${PAPER}" stroke-width="1.5"/><circle cy="-18" r="3.6" fill="${PAPER}"/>`) + `</g><title>${QLAB}</title></g>`;
    const uid = "kl" + Math.random().toString(36).slice(2, 8);
    // ---- admin: author pins + zoom (owner, 2026-12-15) ----
    // Each pin = a principal investigator of the map's relevant papers, at the relevance-weighted mean of their
    // papers' positions (backend pipeline.author_pins). No photo source yet: an initials avatar (a.photo if given).
    // Pins = the Experts tab's ranked authors (backend pipeline.author_pins); ticking the box with no experts yet
    // runs the Experts step (opts.onFindAuthors) and draws them.
    const ZOOM = !!opts.zoom, HD = opts.hd === undefined ? ZOOM : !!opts.hd, AUON = !!opts.authorPins, pins = (typeof opts.authorPins === "function" ? opts.authorPins() : opts.authorPins) || [];
    const expertsRun = typeof opts.expertsRun === "function" ? opts.expertsRun() : !!opts.expertsRun;
    let showAu = false;
    if (AUON) { try { showAu = localStorage.getItem("eratost_kl_authors") === "1"; } catch (_) {} }
    const AUC = XMAS ? ["#b8262f", "#c9962b", "#7a3e5a", "#2f6f73", "#9a5b2c", "#1f5f8b", "#a8324f", "#6b7d2a"] : ["#3b5b92", "#8a4f7d", "#2f7d6d", "#a0612b", "#5d6b2f", "#7a3b3b", "#4b4f9e", "#2e6f8e"];
    const initials = n => String(n || "?").split(/[\s.-]+/).filter(Boolean).map(w => w[0]).filter(ch => /\p{L}/u.test(ch)).slice(0, 1)
      .concat(String(n || "").split(/\s+/).filter(Boolean).slice(-1).map(w => w[0] || "")).join("").toUpperCase().slice(0, 2) || "?";
    const hashCol = str => { let h = 0; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return AUC[h % AUC.length]; };
    const APIN = "M0,-5 C-2,-10 -13,-14 -13,-26 A13,13 0 1 1 13,-26 C13,-14 2,-10 0,-5 Z";
    const auHTML = pins.map((a, k) => {
      const x = (clamp01(a.x) * V).toFixed(1), y = (clamp01(a.y) * V).toFixed(1), t = `translate(${x} ${y})`, col = hashCol(a.id || a.name);
      const face = a.photo
        ? `<clipPath id="${uid}a${k}"><circle cy="-26" r="10.5"/></clipPath><image href="${esc(a.photo)}" x="-10.5" y="-36.5" width="21" height="21" clip-path="url(#${uid}a${k})" preserveAspectRatio="xMidYMid slice"/>`
        : `<circle cy="-26" r="10.5" fill="${col}"/><text y="-22.3" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" font-family="system-ui,sans-serif">${esc(initials(a.name))}</text>`;
      if (XMAS) {
        const TREE = "M0,-44 L7,-32 L3.5,-32 L11,-21 L6.5,-21 L15,-9 L-15,-9 L-6.5,-21 L-11,-21 L-3.5,-32 L-7,-32 Z";
        const STAR = "M0,-50.5 L1.6,-47.2 L5.2,-46.8 L2.5,-44.4 L3.2,-40.8 L0,-42.6 L-3.2,-40.8 L-2.5,-44.4 L-5.2,-46.8 L-1.6,-47.2 Z";
        // (owner, 2026-12-21: no name bauble on the trees for now; the name shows on hover and click)
        return `<g class="kl-au kl-tree" data-a="${k}" data-t="${t}" transform="${t}" tabindex="0" role="button" aria-label="${esc("Author: " + a.name)}">` +
          `<line class="lk" x1="0" y1="0" x2="0" y2="0" stroke="#fff" stroke-opacity=".7" stroke-width="1" stroke-dasharray="2 2"/>` +
          `<g class="off">${ring(col, 9)}<g class="pb" filter="url(#klt${UIDX})"><rect x="-2.6" y="-9.5" width="5.2" height="5" fill="#7a4a26"/>` +
          `<path class="ph" d="${TREE}" fill="#2e7d46" stroke="#fff6cf" stroke-width="1.6" stroke-linejoin="round"/>` +
          `<circle cx="-8.5" cy="-12" r="1.7" fill="#e0352b"/><circle cx="9" cy="-13" r="1.7" fill="#f2c14e"/><circle cx="-3" cy="-35" r="1.4" fill="#f2c14e"/><circle cx="3.5" cy="-31.5" r="1.4" fill="#e0352b"/>` +
          `<path d="${STAR}" fill="#f2c14e" stroke="#b8860b" stroke-width=".6"/></g></g>` +
          `<title>${esc("#" + a.rank + " " + a.name + (a.institution ? " · " + a.institution : "") + " · fit " + a.fit + "%")}</title></g>`;
      }
      return `<g class="kl-au" data-a="${k}" data-t="${t}" transform="${t}" tabindex="0" role="button" aria-label="${esc("Author: " + a.name)}">` +
        `<line class="lk" x1="0" y1="0" x2="0" y2="0" stroke="${INK}" stroke-width="1" stroke-dasharray="2 2"/>` +
        `<g class="off">${ring(col, 9)}<g class="pb"><path class="ph" d="${APIN}" fill="#fff" stroke="${col}" stroke-width="2"/>${face}</g></g>` +
        `<title>${esc("#" + a.rank + " " + a.name + (a.institution ? " · " + a.institution : "") + " · fit " + a.fit + "%")}</title></g>`;
    }).join("");
    const auLabel = pins.length ? (XMAS ? `Show authors as Christmas trees (${pins.length})` : `Show authors' pins (${pins.length})`) : expertsRun ? "Authors' pins: no expert on this map" : "Show authors' pins (finds the experts first)";
    const MDX = typeof opts.paperDetails === "function";   // literature .md export (needs the papers' details)
    // Tools (owner, 2026-12-16): the tick box and downloads sit in the legend row, right of "your query"; the zoom
    // buttons stay on the map.
    const XTOG = XQ == null && XSITE && xmasSeason();       // the user's own on/off for the Christmas look
    const actHTML = AUON || MDX || HD || XTOG ? `<div class="act">` +
      (XTOG ? `<label title="The Christmas look of the map, until 26 December. Untick for the usual map (remembered in this browser)."><input type="checkbox" class="kl-xmaschk"${XMAS ? " checked" : ""}> <span>Christmas look</span></label>` : "") +
      (AUON ? `<label title="The Experts tab's ranked authors, each placed at the mean position of their papers in this search and of their relevant lab papers (placed among their 5 nearest search papers)"><input type="checkbox" class="kl-auchk"${showAu && pins.length ? " checked" : ""}${expertsRun && !pins.length ? " disabled" : ""}> <span>${auLabel}</span></label>` : "") +
      (MDX ? `<button type="button" class="kl-hd kl-md" title="Download the map as a Markdown literature survey: topics > sub-areas > papers (authors, venue, link, citations, relevance, results, abstract), then the research gaps. Made to hand to another AI session.">Literature .md ⤓</button>` : "") +
      (HD ? `<button type="button" class="kl-hd" title="Save this view as a high-resolution PNG, with the topic and gap blocks beside it (what you see: zoom, pins, highlight)">HD image ⤓</button>` : "") +
      `</div>` : "";
    const zcHTML = ZOOM ? `<div class="kl-zc">` +
      (ZOOM ? `<div class="zb"><button type="button" data-z="in" title="Zoom in (or scroll on the map)">+</button><button type="button" data-z="out" title="Zoom out">−</button><button type="button" data-z="reset" title="Whole map">⟲</button></div><span class="zl" hidden></span>` : "") +
      `</div>` : "";

    const swatches = Array.from({ length: 7 }, (_, i) => `<i style="background:${tint(GREY, (0.05 + (i / 6) * (MAXA - 0.05)).toFixed(3))}"></i>`).join("");
    const themeOf = cid => { const c = clusters.find(x => x.id === cid); return c ? (c.theme || ("Topic " + (c.id + 1))) : "a topic"; };
    const GAPC = GREY;                                       // gaps use grey where topics use their colour
    // Sub-areas come from the backend (engine._sub_areas): each topic's smaller density hills, every paper joined
    // to the hill it shares the most likelihood with, named by the LLM. A paper's "sub" is its sub-area's index in
    // its topic ("cluster"); a topic with one coherent group (or an older map) has none.
    // In "old" mode they are the backend's density bands (engine._threshold_bands): each paper's density among
    // ALL papers (Gaussian, bandwidth 0.09, relative to the densest paper anywhere): core >= 0.60, emerging
    // >= 0.30, else frontier, named by the LLM. subDefs / subOf hide which mechanism is in use.
    const REGNAME = { core: "most-studied", emerging: "emerging", frontier: "least-studied" };
    const pden = OLD ? points.map(p => points.reduce((s, q) => s + Math.exp(-((q.x - p.x) ** 2 + (q.y - p.y) ** 2) / (2 * H * H)), 0)) : [];
    const pmax = Math.max(1e-12, ...pden);
    const regime = i => (pden[i] / pmax >= 0.6 ? "core" : pden[i] / pmax >= 0.3 ? "emerging" : "frontier");
    const subDefs = c => OLD ? (c.bands || []).map(b => ({ label: b.label || b.regime, maturity: REGNAME[b.regime] || "", regime: b.regime }))
                             : (c.subareas || []).map(sa => ({ label: sa.label, maturity: sa.maturity || "" }));
    const subOf = i => {
      const p = points[i];
      if (!OLD) return p.sub != null ? p.sub : null;
      const c = clusters.find(x => x.id === p.cluster), j = c ? (c.bands || []).findIndex(b => b.regime === regime(i)) : -1;
      return j >= 0 ? j : null;
    };
    const subName = i => { const p = points[i], c = clusters.find(x => x.id === p.cluster), j = subOf(i), sa = c && j != null && subDefs(c)[j]; return sa ? sa.label : null; };
    const byScore = idx => idx.slice().sort((a, b) => (points[b].score || 0) - (points[a].score || 0));
    const topicIdx = cid => byScore(points.map((_, i) => i).filter(i => affil[i] === cid));   // inside + just outside
    const gapIdx = gi => byScore((gaps[gi].examples || []).filter(t => idxByTitle.has(t)).map(t => idxByTitle.get(t)));
    const idxByTitle = new Map(points.map((p, i) => [p.title || "", i]));
    // Groups of papers a viewer can highlight (hover) or pin (click): a topic, one of its sub-areas, a gap's nearby work.
    const groups = {};
    clusters.forEach(c => {
      groups["t:" + c.id] = { key: "t:" + c.id, row: "t:" + c.id, col: colorOf(c.id, known), label: themeOf(c.id), idx: null };
      subDefs(c).forEach((sa, si) => {
        groups[`b:${c.id}:${si}`] = { key: `b:${c.id}:${si}`, row: "t:" + c.id, col: colorOf(c.id, known), label: `${themeOf(c.id)} · ${sa.label}`, name: sa.label, maturity: sa.maturity || "", cid: c.id, sub: si, idx: null };
      });
    });
    gaps.forEach((g, gi) => { groups["g:" + gi] = { key: "g:" + gi, row: "g:" + gi, col: GAPC, label: `Near the gap: ${g.label || "research gap"}`, idx: null }; });
    const groupIdx = k => {
      const G = groups[k];
      if (!G) return [];
      if (!G.idx) G.idx = k[0] === "t" ? topicIdx(+k.slice(2)) : k[0] === "g" ? gapIdx(+k.slice(2)) : byScore(points.map((_, i) => i).filter(i => points[i].cluster === G.cid && subOf(i) === G.sub));
      return G.idx;
    };
    // One row per topic, then one per gap ("t:<id>" / "g:<i>").
    const items = clusters.map(c => ({ key: "t:" + c.id, kind: "t", id: c.id, col: colorOf(c.id, known), name: themeOf(c.id) }))
      .concat(gaps.map((g, gi) => ({ key: "g:" + gi, kind: "g", id: gi, col: GAPC, name: String(g.label || "Research gap") })));
    const rowsHTML = items.map(it =>
      `<div class="kl-row" data-k="${it.key}"${it.kind === "g" ? ` id="gapcard-${it.id}"` : ""} style="--col:${it.col};--tint:${tint(it.col, it.kind === "g" ? 0.1 : 0.12)}">` +
      `<button type="button" aria-expanded="false">` +
      (it.kind === "t" ? `<span class="kl-ring"></span>`
        : XMAS ? `<svg width="14" height="22" viewBox="-9 -18 18 32" style="flex:0 0 14px">${SNOWMAN}</svg>`
        : `<svg width="14" height="14" viewBox="-7 -7 14 14" style="flex:0 0 14px"><rect x="-4.2" y="-4.2" width="8.4" height="8.4" transform="rotate(45)" fill="${PAPER}" stroke="${INK}" stroke-width="2"/></svg>`) +
      `<span class="nm">${esc(it.kind === "g" ? "Gap: " + it.name : it.name)}</span><span class="chev" aria-hidden="true">expand_more</span></button>` +
      `<div class="kl-body"></div></div>`).join("");
    const qText = String(opts.queryText || "").trim();

    const toggle = opts.devToggle ? `<div class="kl-mode" role="group" aria-label="How topics and sub-areas are found (developer)"><span>Sub-areas</span>` +
      `<button type="button" data-m="new" aria-pressed="${!OLD}" title="Topics by contour; sub-areas = each topic's smaller hills">New</button>` +
      `<button type="button" data-m="old" aria-pressed="${OLD}" title="As the Topic Map: topics by nearest peak; sub-areas = core / emerging / frontier density bands">Old</button>` +
      `<span class="kl-site">Everyone sees: <b>${siteMode === "new" ? "New" : "Old"}</b></span>` +
      (mode !== siteMode && opts.onSiteMode ? `<button type="button" class="kl-apply">Use ${OLD ? "Old" : "New"} for everyone</button>` : "") +
      // Compare naming models on this same map: re-run only the names with the chosen model.
      (opts.onRename ? `<span class="kl-site">Names by <b>${esc(tm.named_by || "unknown")}</b>` + (() => {
        const ni = tm.naming_info || {};   // how the names were made: prompt version, abstracts used, rounds
        if (!ni.prompt) return " · older naming (before 2026-11-26)";
        const kw = (ni.keyword_topics || []).length;
        return ` · prompt ${esc(ni.prompt)} · ${ni.abstracts || 0} abstracts` + (ni.rounds > 1 ? ` · ${ni.rounds} rounds` : "") +
          (kw ? ` · <span style="color:#a23f3f">${kw} topic(s) on keyword names</span>` : "") +
          (ni.at ? ` · ${new Date(ni.at * 1000).toLocaleString()}` : "");
      })() + `</span>` +
        `<select class="kl-namer" aria-label="Model for naming">` + NAMERS.map(([v, t]) => `<option value="${v}">${t}</option>`).join("") + `</select>` +
        `<button type="button" class="kl-apply kl-rename">Rename</button>` : "") + `</div>` +
      // Projection: compare PCA, t-SNE + UMAP, ScaleMAP, t-SNE → ScaleMAP and t-SNE → densMAP on this search (each built once, then kept).
      (opts.onProjection ? (() => {
        const PN = { pca: "PCA", tsne_umap: "t-SNE + UMAP", scalemap: "ScaleMAP", tsne_scalemap: "t-SNE → ScaleMAP", tsne_densmap: "t-SNE → densMAP" };
        const ran = tm.method || "pca", asked = PN[ran] ? ran : (tm.projection || "pca");   // the button = what ran
        const cached = opts.projectionsCached || [];   // saved versions, "projection|text|embedding model"
        const isCached = (p, t) => cached.some(k => k === p + "|" + t || k.startsWith(p + "|" + t + "|"));
        const TN = { title: "Title only", title_abstract: "Title + abstract", abstract: "Abstract only", title_results: "Title + results" };
        const text = tm.map_text || (opts.mapVariant || {}).map_text || "title_abstract";
        const tip = (p, t) => (p === asked && t === text) ? "This map" : isCached(p, t) ? "Saved: switches at once"
          : "Builds this search's map once (about a minute)" + (t !== "title" ? "; abstracts an older search lacks are fetched from OpenAlex" : "");
        const nAbs = tm.abstracts_used, nPts = (tm.points || []).length;
        return `<div class="kl-mode kl-proj" role="group" aria-label="Map text (admin)"><span>Map text</span>` +
          ["title", "title_abstract", "abstract", "title_results"].map(t => `<button type="button" data-p="${asked}" data-t="${t}" aria-pressed="${text === t}" title="${tip(asked, t)}">${TN[t]}</button>`).join("") +
          `<span class="kl-site">${text !== "title" && nAbs != null ? `<b>${nAbs}</b> of ${nPts} papers placed by ${{ abstract: "abstract alone", title_results: "title + their abstract's result sentences" }[text] || "title + abstract"} (the rest by title)` : text === "title" ? "every paper placed by its title" : "older map: papers with a saved abstract used it"}` +
          ` · users get <b>${esc(TN[opts.userMapText] || "Title only")}</b>` +
          ` · embedded with <b>${tm.embed_model === "gemini" ? "gemini-embedding-001" : "bge-large"}</b>` +
          (tm.embed_fallback ? ` <span style="color:#a23f3f" title="${esc(tm.embed_fallback)}">(Gemini failed)</span>` : "") +
          `</span></div>` +
          `<div class="kl-mode kl-proj" role="group" aria-label="Map projection (admin)"><span>Projection</span>` +
          Object.keys(PN).map(p => `<button type="button" data-p="${p}" data-t="${text}" aria-pressed="${asked === p}" title="${tip(p, text)}">${PN[p]}</button>`).join("") +
          `<span class="kl-site">This map ran <b>${esc(PN[ran] || ran)}</b>` +
          (PN[tm.projection] && tm.projection !== "pca" && ran !== tm.projection ? ` <span style="color:#a23f3f">(${esc(PN[tm.projection])} unavailable on the server)</span>` : "") +
          ` · users get <b>${esc(PN[opts.userProjection] || "PCA")}</b></span><span class="kl-site kl-pnote"></span></div>`;
      })() : "") : "";
    host.innerHTML = `<div class="kl">${toggle}<div class="kl-grid">` +   // no heading: the tab already says it
      `<div class="kl-legend"><div class="den"><b>Knowledge density</b><span class="kl-steps">${swatches}</span><div class="ends"><span>low</span><span>high</span></div></div>` +
      `<div class="qry"><b style="display:flex;align-items:center;gap:6px">${XMAS ? `<svg width="17" height="18" viewBox="-12 -29 28 33">${ring(QRED, 8, 1.5)}${HAT}</svg>` : `<svg width="13" height="17" viewBox="-11 -28 22 32">${ring(QRED, 8, 1.5)}<path d="${PIN}" fill="${QRED}"/><circle cy="-18" r="3.6" fill="${PAPER}"/></svg>`}${QLAB}</b>` +
      `<div class="q">${qText ? esc(qText) : "the pin on the map"}</div></div>${actHTML}</div>` +
      `<div class="kl-map"><svg viewBox="-2 -2 ${V + 4} ${V + 4}" role="img" aria-label="Knowledge landscape: ${points.length} papers in ${clusters.length} topics">` +
      `<defs><clipPath id="${uid}"><rect x="0" y="0" width="${V}" height="${V}" rx="6"/></clipPath>` +
      (XMAS ? `<pattern id="klf${UIDX}" width="1" height="1" patternContentUnits="objectBoundingBox"><path d="${FLAKE}" fill="none" stroke="#fff" stroke-width=".1" stroke-linecap="round"/><circle cx=".5" cy=".5" r=".07" fill="#fff"/></pattern>` +
        `<filter id="klg${UIDX}" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` +
        `<filter id="klt${UIDX}" x="-60%" y="-40%" width="220%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="2.4" flood-color="#ffd65a" flood-opacity=".9"/></filter>` +
        `<filter id="klw${UIDX}" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="0" stdDeviation="2" flood-color="#fff" flood-opacity=".6"/></filter>` : "") + `</defs>` +
      `<g clip-path="url(#${uid})"><rect class="kl-bg" width="${V}" height="${V}" fill="${XMAS ? NIGHT : PAPER}"/>` +
      (grid && !XMAS ? `<image href="${fieldURL(f)}" x="0" y="0" width="${V}" height="${V}" preserveAspectRatio="none" pointer-events="none"/>` : "") +
      (XMAS ? "" : `<g stroke="${RULE}" stroke-width="1" pointer-events="none">${gridLines}</g>`) +
      `<g pointer-events="none">${regions}${XMAS ? `<g filter="url(#klg${UIDX})">${lines}${outers}</g>` : lines + outers}</g>${dots}<g class="kl-top" pointer-events="none"></g>${gapMarks}${star}<g class="kl-aus"${showAu ? "" : ' style="display:none"'}>${auHTML}</g></g>` +
      `<rect width="${V}" height="${V}" rx="6" fill="none" stroke="${XMAS ? "#1c2230" : RULE}" stroke-width="1.5" pointer-events="none"/></svg>${zcHTML}</div>` +
      `<div class="kl-list">${rowsHTML}` + (gaps.length ? "" : `<div class="kl-none">No prominent gap between topics: coverage is fairly uniform.</div>`) + `</div>` +
      `<div class="kl-conn"><svg preserveAspectRatio="none"><path/></svg></div>` +
      `<div class="kl-side"><div class="kl-panel"></div></div>` +
      `<div class="kl-paper" aria-live="polite"></div>` +
      `</div><div class="kl-plist" hidden></div></div>`;

    // ---- interactions ----
    const root = host.querySelector(".kl"), svg = root.querySelector(".kl-map svg"), paperBox = root.querySelector(".kl-paper");
    const mapEl0 = root.querySelector(".kl-map");
    const panel = root.querySelector(".kl-panel"), conn = root.querySelector(".kl-conn"), connPath = conn.querySelector("path");
    const plist = root.querySelector(".kl-plist"), qBox = root.querySelector(".kl-legend .qry"), qPin = svg.querySelector(".kl-q");
    const mobile = () => window.matchMedia && window.matchMedia("(max-width:760px)").matches;
    // hk / pk: hovered / pinned row ("t:<id>" or "g:<i>"); hg / pg: hovered / pinned paper group (a topic,
    // a sub-area "b:<topic>:<band>", or a gap's nearby work); hp / pp: hovered / pinned paper.
    const st = { hk: null, pk: null, hg: null, pg: null, hp: null, pp: null, ha: null, pa: null };   // ha / pa: hovered / pinned author
    const $$ = sel => Array.from(root.querySelectorAll(sel));
    const active = () => (st.hk != null ? st.hk : st.pk);
    const parse = k => (k == null ? [null, null] : [k[0], +k.slice(2)]);

    function authorHTML(k) {
      const a = pins[k], facts = ["#" + a.rank + " expert", "fit " + a.fit + "%", a.institution, a.h_index != null ? "h-index " + a.h_index : "", a.citations != null ? a.citations + " citations" : ""].filter(Boolean);
      const li = (t, url, year) => `<li>${url && /^https?:\/\//i.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t)}${year ? ` <span style="color:#777">(${esc(year)})</span>` : ""}</li>`;
      const own = (a.points || []).map(i => { const d = (opts.lookup && opts.lookup(points[i])) || {}; return li(d.title || points[i].title || "Untitled", d.link, d.year); }).join("");
      const lab = (a.lab || []).map(r => li(r.title, "", r.year)).join("");
      return `<div class="t">${a.id ? `<a href="https://openalex.org/${esc(a.id)}" target="_blank" rel="noopener">${esc(a.name)}</a>` : esc(a.name)}</div>` +
        `<div class="m">${facts.map(esc).join(" · ")}${a.spread ? " · spread " + Math.round(a.spread * 100) + "% of the map" : ""}</div>` +
        (own ? `<div class="m" style="margin-top:6px"><b>In this search</b> (highlighted)</div><ol class="au-l">${own}</ol>` : "") +
        (lab ? `<div class="m" style="margin-top:6px"><b>Relevant lab papers</b> (placed among their nearest papers here)</div><ol class="au-l">${lab}</ol>` : "");
    }
    function metaOf(i) {
      const p = points[i], d = (opts.lookup && opts.lookup(p)) || {};
      const url = d.link || d.url || (d.doi ? "https://doi.org/" + String(d.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//, "") : "");
      const title = esc(d.title || p.title || "Untitled");
      const raw = String(d.authors || ""), au = raw.split(/\s*,\s*/).filter(x => x && !/^(\.\.\.|…|et al\.?)$/i.test(x));
      const more = au.length > 3 || /\.\.\.|…|et al/i.test(raw);           // the stored list may already be shortened
      const authors = au.slice(0, 3).join(", ") + (more && au.length ? " et al." : "");
      const meta = [authors, d.year, d.publisher || d.venue].filter(x => x != null && String(x).trim()).map(esc).join(" · ");
      const w = share[i], parts = Object.keys(w).filter(k => w[k] >= 0.1).sort((a, b) => w[b] - w[a]);
      const sn = subName(i) ? " · " + esc(subName(i)) : "";
      const sharesTxt = parts.length > 1 ? `<span>shares: ` + parts.map(k => `<span class="kl-dot" style="background:${colorOf(+k, known)}"></span> ${Math.round(100 * w[k])}%`).join(" · ") + `</span>` : "";
      const where = home[i] != null
        ? `<div class="kl-cl"><span><span class="kl-dot" style="background:${colorOf(home[i], known)}"></span>${esc(themeOf(home[i]))}${sn}</span>` +
          (OLD && inC[i] == null ? `<span>outside the contours</span>${sharesTxt}` : "") + `</div>`
        : affil[i] != null
          ? `<div class="kl-cl"><span>Outside the contour of</span><span><span class="kl-dot" style="background:${colorOf(affil[i], known)}"></span>${esc(themeOf(affil[i]))}${sn}</span>${sharesTxt}</div>`
          : `<div class="kl-cl"><span><span class="kl-dot" style="background:${UNCL}"></span>Not in a named topic</span></div>`;
      return `<div class="t">${url && /^https?:\/\//i.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener">${title}</a>` : title}</div>` +
        (meta ? `<div class="m">${meta}</div>` : "") + where;
    }
    const grpBtn = (k, name) => {
      const n = groupIdx(k).length, G = groups[k];
      return `<button type="button" class="kl-grp" data-g="${k}" style="--col:${G.col}"${n ? "" : " disabled"}><span class="nm">${esc(name)}</span><span class="n">${n} paper${n === 1 ? "" : "s"}</span></button>`;
    };
    function detailHTML(k) {
      const [kind, id] = parse(k);
      if (kind === "t") {
        const c = clusters.find(x => x.id === id), n = members[id].length, nb = nearby[id];
        const subs = subDefs(c).map((sa, si) => grpBtn(`b:${id}:${si}`, sa.label + (sa.maturity ? ` (${sa.maturity})` : ""))).join("");
        return `<h4>${esc(themeOf(id))}</h4><div class="kl-sub">${n} paper${n === 1 ? "" : "s"}${OLD ? " (nearest topic peak)" : " inside its contour"}${nb ? ` · ${nb} nearby` : ""}` +
          (outer[id] ? "" : " · no closed contour of its own") + `</div>` +
          (subs ? `<div class="kl-lab">Sub-areas</div>${subs}` : (!OLD && "subareas" in c ? `<div class="kl-sub" style="margin-top:8px">One coherent group: no distinct sub-areas.</div>` : ""));
      }
      if (kind === "g") {
        const g = gaps[id], bt = (g.between || []).filter(x => known.has(x));
        return `<h4>${esc(g.label || "Research gap")}</h4>` +
          (bt.length === 2 ? `<div class="kl-sub">A low-density valley between <span class="kl-dot" style="background:${colorOf(bt[0], known)}"></span> ${esc(themeOf(bt[0]))} and <span class="kl-dot" style="background:${colorOf(bt[1], known)}"></span> ${esc(themeOf(bt[1]))}.</div>` : `<div class="kl-sub">A low-density valley between studied topics.</div>`) +
          (groupIdx(k).length ? `<div class="kl-lab">Nearby work</div>${grpBtn(k, "Papers nearest the gap")}` : "");
      }
      return "";
    }
    // The funnel from the extended row to the panel, filled with the row's colour (grey for a gap).
    function drawConn(k) {
      const row = k && root.querySelector(`.kl-row[data-k="${k}"]`);
      if (!row || mobile()) { connPath.setAttribute("d", ""); return; }
      const cb = conn.getBoundingClientRect(), rb = row.getBoundingClientRect(), pb = panel.getBoundingClientRect();
      const W = cb.width, H = cb.height, y0 = rb.top - cb.top + 2, y1 = rb.bottom - cb.top - 2, p0 = pb.top - cb.top + 2, p1 = pb.bottom - cb.top - 2;
      conn.querySelector("svg").setAttribute("viewBox", `0 0 ${W} ${H}`);
      connPath.setAttribute("d", `M0,${y0} C${W * 0.6},${y0} ${W * 0.4},${p0} ${W},${p0} L${W},${p1} C${W * 0.4},${p1} ${W * 0.6},${y1} 0,${y1} Z`);
      connPath.setAttribute("fill", tint(parse(k)[0] === "g" ? GAPC : row.style.getPropertyValue("--col").trim(), 0.28));
    }
    function listHTML(k) {                                  // a pinned group's papers, under the whole UI
      const idx = groupIdx(k), G = groups[k];
      return `<h3><span class="kl-dot" style="background:${G.col}"></span>${esc(G.label)} · ${idx.length} paper${idx.length === 1 ? "" : "s"}` +
        `<button type="button" class="x">Clear</button></h3>` + idx.map(i => `<div class="it" data-i="${i}">${metaOf(i)}</div>`).join("");
    }

    let shownKey, shownList;
    function apply() {
      const k = active(), [kind, id] = parse(k), c = kind === "t" ? id : null, g = kind === "g" ? id : null;
      const gk = st.hg != null ? st.hg : st.pg, gset = gk ? new Set(groupIdx(gk)) : null;
      $$(".kl-reg").forEach(r => {
        const on = c != null && +r.dataset.c === c;
        r.querySelectorAll("path").forEach(p => p.setAttribute("fill-opacity", on ? (gk && gk[0] === "b" ? ".22" : ".4") : XMAS ? ".16" : ".08"));
      });
      $$(".kl-outer").forEach(o => { const on = c != null && +o.dataset.c === c; o.setAttribute("stroke-width", XMAS ? (on ? "4.6" : "3") : on ? "3.5" : "2"); o.setAttribute("stroke-opacity", on ? "1" : XMAS ? ".9" : ".75"); });
      $$(".kl-gap").forEach(m => m.classList.toggle("on", g != null && +m.dataset.g === g));
      $$(".kl-row").forEach(r => { const on = r.dataset.k === k; r.classList.toggle("on", on); r.querySelector("button").setAttribute("aria-expanded", on ? "true" : "false"); });
      const pi = st.hp != null ? st.hp : st.pp;
      const ak = st.ha != null ? st.ha : st.pa, auSet = ak != null && pins[ak] ? new Set(pins[ak].points || []) : null;
      $$(".kl-au").forEach(m => m.classList.toggle("on", +m.dataset.a === ak));
      $$(".kl-pt").forEach(el => {
        const i = +el.dataset.i, big = i === st.hp || i === st.pp;
        let op = "";
        if (gset && gk[0] !== "t") op = gset.has(i) || big ? "" : "0.22";          // a sub-area or a gap's papers
        else if (c != null && !big && +el.dataset.c !== c) op = (0.3 + 0.7 * (+el.dataset.c < 0 ? (share[i][c] || 0) : 0)).toFixed(2);
        el.style.opacity = op;
        const ring = gset && gk[0] !== "t" && gset.has(i);
        const au = auSet && auSet.has(i);
        if (auSet && !au && !big) el.style.opacity = "0.15";
        el.setAttribute("r", ((big ? 7 : ring || au ? 6 : 5) * RS * inv()).toFixed(2));
        el.setAttribute("stroke", big || ring || au ? (XMAS ? HL : INK) : XMAS ? "none" : PAPER);   // snowflake: a gold ring when marked
        el.setAttribute("stroke-width", ((i === st.pp ? 2.5 : big ? 1.8 : ring ? 1.4 : 2) * inv()).toFixed(3));
      });
      // The hovered / pinned dot is drawn again on a top layer (pointer-events none) instead of moving its element
      // to the front: moving an element under the pointer mid-click makes some browsers drop the click.
      svg.querySelector(".kl-top").innerHTML = [...new Set([st.pp, st.hp].filter(x => x != null))].map(x => {
        const el = svg.querySelector(`.kl-pt[data-i="${x}"]`);
        return el ? `<circle cx="${el.getAttribute("cx")}" cy="${el.getAttribute("cy")}" r="${(7 * RS * inv()).toFixed(2)}" fill="${el.getAttribute("fill")}" stroke="${XMAS ? HL : INK}" stroke-width="${((x === st.pp ? 2.5 : 1.8) * inv()).toFixed(3)}"/>` : "";
      }).join("");
      // The hovered (or pinned) paper, only while there is one.
      paperBox.classList.toggle("show", pi != null || auSet != null);
      paperBox.innerHTML = pi != null ? metaOf(pi) : auSet ? authorHTML(ak) : "";
      // The detail panel, only while a row is extended.
      if (k !== shownKey) {
        shownKey = k;
        $$(".kl-body").forEach(b => { b.innerHTML = ""; });
        panel.classList.toggle("show", k != null);
        panel.innerHTML = "";
        if (k != null) {
          const html = detailHTML(k), row = root.querySelector(`.kl-row[data-k="${k}"]`);
          if (mobile()) { if (row) row.querySelector(".kl-body").innerHTML = html; }
          else { panel.style.borderColor = kind === "g" ? INK : row.style.getPropertyValue("--col"); panel.innerHTML = html; }
        }
      }
      $$(".kl-grp").forEach(b => b.classList.toggle("on", b.dataset.g === gk));
      drawConn(k);
      // A pinned group (a clicked topic, sub-area or gap) lists its papers below.
      const lk = st.pg || (st.pk && groups[st.pk] ? st.pk : null);
      if (lk !== shownList) { shownList = lk; plist.hidden = !lk || !groupIdx(lk).length; plist.innerHTML = plist.hidden ? "" : listHTML(lk); }
      plist.querySelectorAll(".it").forEach(e => e.classList.toggle("on", +e.dataset.i === pi));
    }

    // Rows centred on the map's centre (desktop); a list taller than the map may rise beside the legend.
    const listEl = root.querySelector(".kl-list"), mapEl = root.querySelector(".kl-map"), legEl = root.querySelector(".kl-legend");
    function placeList() {
      if (mobile()) { listEl.style.marginTop = ""; return; }
      const rise = mapEl.getBoundingClientRect().top - legEl.getBoundingClientRect().top;   // room beside the legend
      listEl.style.marginTop = Math.round(Math.max(-rise, (mapEl.offsetHeight - listEl.offsetHeight) / 2)) + "px";
    }
    placeList();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (root.isConnected) { placeList(); drawConn(active()); } });

    // Leaving a row, region or marker clears the hover a moment later, so the pointer can cross the funnel
    // into the panel (to use its sub-areas) without the panel closing.
    let leaveT = null;
    const hoverKey = k => { clearTimeout(leaveT); if (st.hk !== k) { st.hk = k; apply(); } };
    const leaveKey = () => { clearTimeout(leaveT); leaveT = setTimeout(() => { if (st.hk != null || st.hg != null) { st.hk = null; st.hg = null; apply(); } }, 220); };
    const pinKey = k => { const off = st.pk === k; st.pk = off ? null : k; st.pg = null; st.hk = st.pk; apply(); };
    const clearAll = () => { st.pk = null; st.pg = null; st.pp = null; st.hk = null; st.hg = null; st.pa = null; st.ha = null; apply(); };

    const view = { x: -2, y: -2, w: V + 4 };               // the SVG viewBox (zoom); square
    const inv = () => view.w / (V + 4);                     // 1 = whole map; markers are scaled by it to keep their size
    const toMap = e => {
      const r = svg.getBoundingClientRect(), s = view.w / r.width;
      return [(view.x + (e.clientX - r.left) * s) / V, (view.y + (e.clientY - r.top) * s) / V];
    };
    const regionAt = (x, y) => { for (const id in outer) if (inside(outer[id].pts, x, y)) return +id; return null; };
    let mapKey = null;                                     // the region/marker the pointer is over on the map
    const qOn = on => { qPin.classList.toggle("on", on); qBox.classList.toggle("on", on); };

    // Papers: hover shows a paper while the pointer is on it; a click pins it (clicking it again keeps it pinned, so a
    // double-click can't release it); a click outside the landscape, on empty map space, or Esc releases it.
    svg.addEventListener("mouseover", e => {
      const pt = e.target.closest(".kl-pt"); if (pt) { st.hp = +pt.dataset.i; apply(); }
      const am = e.target.closest(".kl-au"); if (am && st.ha !== +am.dataset.a) { st.ha = +am.dataset.a; apply(); }
    });
    svg.addEventListener("mouseout", e => {
      const am = e.target.closest(".kl-au");
      if (am && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".kl-au") === am)) { st.ha = null; apply(); }
    });
    svg.addEventListener("mouseout", e => { const pt = e.target.closest(".kl-pt"); if (pt && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".kl-pt") === pt)) { st.hp = null; apply(); } });
    // Regions (hit-test on each topic's outermost own ring), gap markers and the query pin
    svg.addEventListener("mousemove", e => {
      qOn(!!e.target.closest(".kl-q"));
      if (e.target.closest(".kl-pt,.kl-q,.kl-au")) return;
      const m = e.target.closest(".kl-gap");
      let k = null;
      if (m) k = "g:" + m.dataset.g;
      else { const [x, y] = toMap(e), c = regionAt(x, y); if (c != null) k = "t:" + c; }
      svg.style.cursor = k ? "pointer" : "";
      if (k !== mapKey) { mapKey = k; if (k) hoverKey(k); else leaveKey(); }
    });
    svg.addEventListener("mouseleave", () => { mapKey = null; st.hp = null; svg.style.cursor = ""; qOn(false); leaveKey(); apply(); });
    // Pin on PRESS: pressing on a dot pins its paper at once, and the click that follows (whatever element the
    // browser reports it on) can't release it or pin a topic instead.
    let pressedDot = false, drag = null, panned = false;
    // ---- zoom (admin): scroll on the map or the +/− buttons; drag to pan when zoomed in ----
    const MINW = (V + 4) / 16, zl = root.querySelector(".kl-zc .zl");
    function setView() {
      view.w = Math.min(V + 4, Math.max(MINW, view.w));
      view.x = Math.min(V + 2 - view.w, Math.max(-2, view.x));
      view.y = Math.min(V + 2 - view.w, Math.max(-2, view.y));
      svg.setAttribute("viewBox", `${view.x.toFixed(2)} ${view.y.toFixed(2)} ${view.w.toFixed(2)} ${view.w.toFixed(2)}`);
      const z = inv();
      svg.querySelectorAll(".kl-gap,.kl-q,.kl-au").forEach(el => {
        if (!el.dataset.t) el.dataset.t = el.getAttribute("transform");
        el.setAttribute("transform", `${el.dataset.t} scale(${z.toFixed(4)})`);
      });
      fanPins();
      if (zl) { zl.hidden = z > 0.999; zl.textContent = (1 / z).toFixed(1) + "×"; }
      const zb = root.querySelectorAll(".kl-zc .zb button");
      if (zb.length) { zb[0].disabled = view.w <= MINW + 0.01; zb[1].disabled = zb[2].disabled = z > 0.999; }
      apply();
    }
    // Pins closer than a pin's width on screen fan out around their spot (a dashed line points to it); they
    // separate on their own as the map is zoomed in.
    function fanPins() {
      const els = $$(".kl-au"), z = inv(), P = els.map(el => ({ el, x: clamp01(pins[+el.dataset.a].x) * V / z, y: clamp01(pins[+el.dataset.a].y) * V / z }));
      const used = new Set();
      P.forEach((p, i) => {
        if (used.has(i)) return;
        const grp = [i]; used.add(i);
        P.forEach((q, j) => { if (!used.has(j) && Math.hypot(q.x - p.x, q.y - p.y) < 24) { grp.push(j); used.add(j); } });
        const R = grp.length > 1 ? 14 + 5 * grp.length : 0;
        grp.forEach((j, n) => {
          const ang = -Math.PI / 2 + (2 * Math.PI * n) / grp.length, dx = R * Math.cos(ang), dy = R ? R * Math.sin(ang) + 8 : 0;
          P[j].el.querySelector(".off").setAttribute("transform", `translate(${dx.toFixed(1)} ${dy.toFixed(1)})`);
          const ln = P[j].el.querySelector(".lk"); ln.setAttribute("x2", dx.toFixed(1)); ln.setAttribute("y2", dy.toFixed(1));
        });
      });
    }
    function zoomAt(f, cx, cy) {                             // f > 1 zooms in, keeping (cx, cy) (client px) still
      const r = svg.getBoundingClientRect(), s = view.w / r.width;
      const ux = view.x + (cx - r.left) * s, uy = view.y + (cy - r.top) * s, w = Math.min(V + 4, Math.max(MINW, view.w / f));
      view.x = ux - (cx - r.left) * (w / r.width); view.y = uy - (cy - r.top) * (w / r.width); view.w = w; setView();
    }
    if (ZOOM) {
      mapEl0.classList.add("zoomable");
      svg.addEventListener("wheel", e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0018)), e.clientX, e.clientY); }, { passive: false });
      root.querySelectorAll(".kl-zc .zb button").forEach(b => b.addEventListener("click", e => {
        e.stopPropagation();
        const r = svg.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        if (b.dataset.z === "reset") { view.x = -2; view.y = -2; view.w = V + 4; setView(); } else zoomAt(b.dataset.z === "in" ? 1.6 : 1 / 1.6, cx, cy);
      }));
      if (host.__klPan) { window.removeEventListener("pointermove", host.__klPan); window.removeEventListener("pointerup", host.__klPanEnd); }
      host.__klPan = e => {
        if (!drag) return;
        const r = svg.getBoundingClientRect(), s = view.w / r.width, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true; svg.classList.add("pan");
        view.x = drag.vx - dx * s; view.y = drag.vy - dy * s; setView();
      };
      host.__klPanEnd = () => { if (drag && drag.moved) panned = true; drag = null; svg.classList.remove("pan"); };
      window.addEventListener("pointermove", host.__klPan);
      window.addEventListener("pointerup", host.__klPanEnd);
    }
    // ---- HD image (admin): the map as seen + the topic / gap blocks + query + legend, one PNG ----
    const ERA_MARK = `<circle cx="306" cy="396" r="181.6" fill="#fff" stroke="#D1D1D1" stroke-width="20"/>` +
      `<path d="M152.0 299.8A181.6 181.6 0 0 0 209.8 550.0 M209.8 550.0A181.6 181.6 0 0 0 460.0 492.2" fill="none" stroke="#6E7A82" stroke-width="20"/>` +
      `<path d="M482.9 355.1A181.6 181.6 0 0 1 460.0 492.2" fill="none" stroke="#6E7A82" stroke-width="20"/>` +
      `<g transform="rotate(-58.0 306 396)"><line x1="306" y1="396" x2="567.4" y2="396" stroke="#1E2A31" stroke-width="10" stroke-linecap="round"/><polygon fill="#1E2A31" points="561.6,415.9 596.2,396 561.6,376.1"/></g>` +
      `<g transform="rotate(32.0 306 396)"><line x1="306" y1="396" x2="490.9" y2="211.1" stroke="#BA5757" stroke-width="10" stroke-linecap="round"/><polygon fill="#BA5757" points="500.8,229.4 511.2,190.8 472.6,201.2"/></g>` +
      `<circle cx="306" cy="396" r="43.7" fill="#BA5757"/>`;   // = web/favicon.svg
    async function exportPNG(scale = 2) {
      const MAP = 1200, PAD = 48, COLW = 560, GAP = 44, W = PAD * 2 + MAP + GAP + COLW;
      const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
      const ctx = document.createElement("canvas").getContext("2d");
      const wrap = (t, px, w, weight = 500) => {
        ctx.font = `${weight} ${px}px ${FONT}`;
        const out = []; let line = "";
        String(t).split(/\s+/).forEach(word => { const tr = line ? line + " " + word : word; if (ctx.measureText(tr).width > w && line) { out.push(line); line = word; } else line = tr; });
        if (line) out.push(line); return out;
      };
      const X = t => esc(t);
      // header: the query
      const qLines = qText ? wrap(qText, 30, W - PAD * 2 - 340, 600) : [];
      let y = PAD;
      let head = `<text x="${PAD}" y="${y + 18}" font-family="${FONT}" font-size="18" font-weight="600" fill="#6b6a66" letter-spacing="1.5">KNOWLEDGE LANDSCAPE</text>`;
      y += 30;
      qLines.forEach((l, i) => { head += `<text x="${PAD}" y="${y + 32 + i * 38}" font-family="${FONT}" font-size="30" font-weight="600" fill="${INK}">${X(l)}</text>`; });
      y += qLines.length * 38 + 26;
      const mapY = y;
      // the map: a copy of the live SVG (current zoom, pins, highlight), the shading re-rendered at full size
      const clone = svg.cloneNode(true);
      clone.removeAttribute("style"); clone.removeAttribute("class");
      const vb = clone.getAttribute("viewBox").split(/\s+/).map(Number);
      const img = clone.querySelector('image[preserveAspectRatio="none"]');
      if (img && grid) { img.setAttribute("href", fieldURL(f, Math.round(MAP * scale), vb[0], vb[1], vb[2])); img.setAttribute("x", vb[0]); img.setAttribute("y", vb[1]); img.setAttribute("width", vb[2]); img.setAttribute("height", vb[2]); }
      // Lines with a fixed on-screen width (contours, grid) keep the same width relative to the map as on the page.
      if (ZOOM) {
        const k = MAP / (svg.getBoundingClientRect().width || MAP), live = svg.querySelectorAll("path,line,rect,polyline,polygon");
        clone.querySelectorAll("path,line,rect,polyline,polygon").forEach((el, n) => {
          if (el.closest(".kl-gap,.kl-q,.kl-au") || !live[n]) return;
          const cs = getComputedStyle(live[n]);
          if (cs.vectorEffect !== "non-scaling-stroke") return;
          el.setAttribute("vector-effect", "non-scaling-stroke");
          el.setAttribute("stroke-width", ((parseFloat(cs.strokeWidth) || 1) * k).toFixed(2));
          if (cs.strokeDasharray && cs.strokeDasharray !== "none")
            el.setAttribute("stroke-dasharray", cs.strokeDasharray.split(/[\s,]+/).map(v => ((parseFloat(v) || 0) * k).toFixed(1)).join(" "));
        });
      }
      clone.querySelectorAll("title").forEach(t => t.remove());
      clone.setAttribute("x", PAD); clone.setAttribute("y", mapY); clone.setAttribute("width", MAP); clone.setAttribute("height", MAP);
      const mapSVG = new XMLSerializer().serializeToString(clone);
      // the blocks: one per topic / gap, as on the page
      const cx0 = PAD + MAP + GAP, TW = COLW - 74;
      const blocks = items.map(it => ({ it, lines: wrap(it.kind === "g" ? "Gap: " + it.name : it.name, 24, TW, 500) }));
      const hOf = b => b.lines.length * 30 + 30, total = blocks.reduce((s, b) => s + hOf(b) + 14, -14);
      let by = mapY + Math.max(0, (MAP - total) / 2), rows = "";
      // the Eratost mark (web/favicon.svg) in the empty space above the blocks, when there is room
      const room = by - mapY;
      if (room > 160) {
        const L = Math.min(300, room - 60), lx = cx0 + (COLW - L) / 2, lyy = mapY + (room - L) / 2;
        rows += `<svg x="${lx}" y="${lyy}" width="${L}" height="${L}" viewBox="6 96 600 600">${ERA_MARK}</svg>`;
      }
      const ak = active();
      blocks.forEach(b => {
        const h = hOf(b), on = ak === b.it.key, col = b.it.col;
        rows += `<rect x="${cx0}" y="${by}" width="${COLW}" height="${h}" rx="12" fill="${on ? tint(col, b.it.kind === "g" ? 0.1 : 0.12) : "#fff"}" stroke="${on ? col : RULE}" stroke-width="${on ? 3 : 2}"/>`;
        const my = by + h / 2;
        rows += b.it.kind === "t"
          ? `<circle cx="${cx0 + 32}" cy="${my}" r="9" fill="none" stroke="${col}" stroke-width="3.5"/>`
          : XMAS ? `<g transform="translate(${cx0 + 32} ${my}) scale(1.3)">${SNOWMAN}</g>`
          : `<rect x="${cx0 + 32 - 6.5}" y="${my - 6.5}" width="13" height="13" transform="rotate(45 ${cx0 + 32} ${my})" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>`;
        b.lines.forEach((l, i) => { rows += `<text x="${cx0 + 56}" y="${by + 15 + 23 + i * 30}" font-family="${FONT}" font-size="24" font-weight="500" fill="${INK}">${X(l)}</text>`; });
        by += h + 14;
      });
      // legend: under the blocks in the right column; credit: top right
      let ly = by + 56, leg = "";                          // legend text = the blocks' text size (24)
      leg += `<text x="${cx0}" y="${ly + 22}" font-family="${FONT}" font-size="24" font-weight="600" fill="${INK}">Knowledge density</text>`;
      ly += 42;
      for (let i = 0; i < 7; i++) leg += `<rect x="${cx0 + i * 56}" y="${ly}" width="50" height="24" rx="4" fill="${tint(GREY, (0.05 + (i / 6) * (MAXA - 0.05)).toFixed(3))}" stroke="${RULE}" stroke-width="1"/>`;
      leg += `<text x="${cx0}" y="${ly + 52}" font-family="${FONT}" font-size="24" fill="#6b6a66">low</text><text x="${cx0 + 6 * 56 + 50}" y="${ly + 52}" text-anchor="end" font-family="${FONT}" font-size="24" fill="#6b6a66">high</text>`;
      ly += 124;
      leg += `<g transform="translate(${cx0 + 14} ${ly + 30}) scale(1.6)">${ring(QRED, 8, 1.5)}${XMAS ? HAT : `<path d="${PIN}" fill="${QRED}"/><circle cy="-18" r="3.6" fill="${PAPER}"/>`}</g><text x="${cx0 + 46}" y="${ly + 10}" font-family="${FONT}" font-size="24" fill="${INK}">${QLAB}</text>`;
      ly += 66;
      if (showAu && pins.length) {
        leg += `<g transform="translate(${cx0 + 14} ${ly + 34}) scale(1)">${ring(GREY, 9)}<path d="${APIN}" fill="#fff" stroke="${GREY}" stroke-width="2"/><circle cy="-26" r="10.5" fill="${GREY}"/></g><text x="${cx0 + 46}" y="${ly + 17}" font-family="${FONT}" font-size="24" fill="${INK}">expert (Experts ranking)</text>`;
        ly += 66;
      }
      by = ly;
      leg += `<a href="https://search.scicoagent.com" target="_blank"><text x="${W - PAD}" y="${PAD + 30}" text-anchor="end" font-family="${FONT}" font-size="34" font-weight="700" fill="${INK}">Eratost</text>` +
        `<text x="${W - PAD}" y="${PAD + 62}" text-anchor="end" font-family="${FONT}" font-size="22" fill="#4a4945">search.scicoagent.com</text></a>`;
      const H = Math.max(mapY + MAP, by) + PAD;
      const doc = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
        `<rect width="${W}" height="${H}" fill="#fff"/>${head}${mapSVG}${rows}${leg}</svg>`;
      const url = URL.createObjectURL(new Blob([doc], { type: "image/svg+xml;charset=utf-8" }));
      try {
        const im = new Image();
        await new Promise((ok, bad) => { im.onload = ok; im.onerror = () => bad(new Error("the image could not be drawn")); im.src = url; });
        const cv = document.createElement("canvas"); cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
        const c2 = cv.getContext("2d"); c2.imageSmoothingQuality = "high"; c2.drawImage(im, 0, 0, cv.width, cv.height);
        const blob = await new Promise(ok => cv.toBlob(ok, "image/png"));
        const a = document.createElement("a"), slug = (qText || "landscape").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
        a.href = URL.createObjectURL(blob); a.download = `eratost-landscape-${slug || "map"}.png`;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        return { width: cv.width, height: cv.height };
      } finally { URL.revokeObjectURL(url); }
    }
    // ---- literature .md export (owner, 2026-12-16): the map's hierarchy as a survey another AI session can read.
    // Each paper is written once, under its topic (inside the contour, or just outside it: the topic it counts
    // for, as on the page) and its sub-area, with an ID [Pn]; the gaps cite those IDs.
    async function exportMD() {
      const det = (await opts.paperDetails()) || {};
      // Abstracts carry publisher markup: APS writes math as $\ensuremath{\Delta}{V}_{b}$, which KaTeX and most
      // Markdown viewers reject ("Undefined control sequence"), and some sources keep JATS/HTML tags. \ensuremath{x}
      // becomes x (valid LaTeX inside $...$), tags are dropped (owner, 2026-12-16).
      const unmark = t => { let x = String(t == null ? "" : t), prev;
        do { prev = x; x = x.replace(/\\ensuremath\s*\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g, "$1"); } while (x !== prev);
        return x.replace(/\\ensuremath\b\s*/g, "").replace(/<\/?[a-z][\w:.-]*(\s[^<>]*)?\/?>/gi, ""); };
      const one = t => unmark(t).replace(/\s+/g, " ").trim();
      const ids = new Map();
      const rid = i => { if (!ids.has(i)) ids.set(i, "P" + (ids.size + 1)); return ids.get(i); };
      const info = i => { const p = points[i], d = det[String(p.pid)] || {}, L = (opts.lookup && opts.lookup(p)) || {};
        return { title: one(d.title || L.title || p.title), year: one(d.year || L.year), authors: one(d.authors || L.authors),
          pis: (d.pis || []).map(one).filter(Boolean), venue: one(d.venue || L.publisher), link: one(d.link || L.link),
          cites: d.citations != null ? d.citations : L.citation_count, rel: d.relevance != null ? d.relevance : L.ai_score,
          abstract: one(d.abstract), results: one(d.results) }; };
      const paper = (i, lvl, note) => {
        const x = info(i), L = [`${"#".repeat(lvl)} [${rid(i)}] ${x.title || "Untitled"}${x.year ? ` (${x.year})` : ""}`, ""];
        if (x.authors) L.push(`- **Authors:** ${x.authors}`);
        if (x.pis.length) L.push(`- **Principal investigator${x.pis.length > 1 ? "s" : ""}:** ${x.pis.join("; ")}`);
        if (x.venue) L.push(`- **Venue:** ${x.venue}`);
        if (x.link) L.push(`- **Link:** ${x.link}`);
        const nums = [x.cites != null && x.cites !== "" ? `**Citations:** ${x.cites}` : "", x.rel != null && x.rel !== "" ? `**Relevance to the question:** ${(+x.rel).toFixed(2)}` : ""].filter(Boolean);
        if (nums.length) L.push(`- ${nums.join(" · ")}`);
        if (note) L.push(`- **Position:** ${note}`);
        L.push("");
        if (x.results) L.push(`**Results:** ${x.results}`, "");
        if (x.abstract) L.push(`**Abstract:** ${x.abstract}`, "");
        if (!x.results && !x.abstract) L.push("_No abstract available._", "");
        return L.join("\n");
      };
      const TXT = { title: "titles", title_abstract: "titles + abstracts", abstract: "abstracts", title_results: "titles + the abstracts' result sentences" };
      const mt = tm.map_text || (opts.mapVariant || {}).map_text;
      const day = new Date().toLocaleDateString("en-CA");   // YYYY-MM-DD, local
      const topicList = clusters.map(c => {
        const idx = topicIdx(c.id), subs = subDefs(c).map((sa, si) => ({ sa, si, idx: [] })), rest = [];
        idx.forEach(i => { const j = points[i].cluster === c.id ? subOf(i) : null; (j != null && subs[j] ? subs[j].idx : rest).push(i); });
        return { c, idx, subs: subs.filter(s => s.idx.length), rest };
      }).filter(t => t.idx.length);
      const loose = byScore(points.map((_, i) => i).filter(i => affil[i] == null));
      const out = [`# Literature survey: ${qText || "Knowledge Landscape"}`, "",
        `> Exported from the Eratost Knowledge Landscape (https://search.scicoagent.com) on ${day}. ` +
        `${points.length} papers on the map, ${topicList.length} topic${topicList.length === 1 ? "" : "s"}, ${gaps.length} research gap${gaps.length === 1 ? "" : "s"}.` +
        (mt ? ` The map places papers by their ${TXT[mt] || mt}.` : ""), "",
        "## How to read this file", "",
        "- **Topics** are dense regions of the map: papers that sit close are about similar things. **Sub-areas** are the smaller groups inside a topic; their maturity (most-studied / emerging / least-studied) is how dense that part of the map is.",
        "- Every paper appears once, under its topic and sub-area, with an ID like [P1]. Papers marked *just outside the contour* lie outside the topic's outline but count for it.",
        "- **Relevance to the question** is a 0-1 score of how directly the paper addresses the question above. **Results** are the sentences of the abstract that state the paper's findings.",
        "- **Research gaps** are low-density valleys between topics: little published work there. Each gap lists its nearest papers by ID.", "",
        "## Contents", ""];
      topicList.forEach((t, k) => {
        out.push(`${k + 1}. ${themeOf(t.c.id)} (${t.idx.length} paper${t.idx.length === 1 ? "" : "s"})`);
        t.subs.forEach(s => out.push(`   - ${s.sa.label}${s.sa.maturity ? ` (${s.sa.maturity})` : ""}: ${s.idx.length} paper${s.idx.length === 1 ? "" : "s"}`));
      });
      if (gaps.length) out.push(`${topicList.length + 1}. Research gaps (${gaps.length})`);
      if (loose.length) out.push(`${topicList.length + (gaps.length ? 2 : 1)}. Papers not in a named topic (${loose.length})`);
      out.push("");
      const note = i => (inC[i] == null && affil[i] != null ? "just outside the topic's contour" : "");
      topicList.forEach((t, k) => {
        const inside = t.idx.filter(i => inC[i] != null).length;
        out.push(`## Topic ${k + 1}: ${themeOf(t.c.id)}`, "", `${inside} paper${inside === 1 ? "" : "s"} inside its contour, ${t.idx.length - inside} just outside.` +
          (t.subs.length ? ` Sub-areas: ${t.subs.map(s => s.sa.label).join("; ")}.` : ""), "");
        t.subs.forEach((s, m) => {
          out.push(`### ${k + 1}.${m + 1} ${s.sa.label}${s.sa.maturity ? ` (${s.sa.maturity})` : ""}`, "");
          s.idx.forEach(i => out.push(paper(i, 4, note(i))));
        });
        if (t.rest.length) {
          if (t.subs.length) out.push(`### ${k + 1}.${t.subs.length + 1} Other papers in this topic`, "");
          t.rest.forEach(i => out.push(paper(i, t.subs.length ? 4 : 3, note(i))));
        }
      });
      if (loose.length) { out.push("## Papers not in a named topic", ""); loose.forEach(i => out.push(paper(i, 3, ""))); }
      if (gaps.length) {
        out.push("## Research gaps", "");
        gaps.forEach((g, gi) => {
          const bt = (g.between || []).filter(x => known.has(x)), near = gapIdx(gi);
          out.push(`### Gap ${gi + 1}: ${one(g.label || "Research gap")}`, "",
            bt.length === 2 ? `A low-density valley between **${themeOf(bt[0])}** and **${themeOf(bt[1])}**.` : "A low-density valley between studied topics.", "");
          if (near.length) { out.push("Nearest papers:", ""); near.forEach(i => out.push(`- [${rid(i)}] ${info(i).title}${info(i).year ? ` (${info(i).year})` : ""}`)); out.push(""); }
        });
      }
      const blob = new Blob([out.join("\n")], { type: "text/markdown;charset=utf-8" });
      const a = document.createElement("a"), slug = (qText || "landscape").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
      a.href = URL.createObjectURL(blob); a.download = `eratost-literature-${slug || "map"}.md`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    const actEl = legEl && legEl.querySelector(".act");
    if (actEl) {
      const fit = () => { legEl.classList.remove("wrapped"); if (actEl.offsetTop > legEl.firstElementChild.offsetTop + 4) legEl.classList.add("wrapped"); };
      fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(legEl);
    }
    const mdBtn = root.querySelector(".kl-legend .kl-md");
    if (mdBtn) mdBtn.addEventListener("click", async e => {
      e.stopPropagation(); mdBtn.disabled = true; const t = mdBtn.textContent; mdBtn.textContent = "Writing…";
      try { await exportMD(); } catch (err) { alert("Could not write the file: " + (err.message || err)); }
      mdBtn.disabled = false; mdBtn.textContent = t;
    });
    const hdBtn = root.querySelector(".kl-legend .kl-hd:not(.kl-md)");
    if (hdBtn) hdBtn.addEventListener("click", async e => {
      e.stopPropagation(); hdBtn.disabled = true; const t = hdBtn.textContent; hdBtn.textContent = "Rendering…";
      try { await exportPNG(2); } catch (err) { alert("Could not save the image: " + (err.message || err)); }
      hdBtn.disabled = false; hdBtn.textContent = t;
    });
    const xChk = root.querySelector(".kl-xmaschk");
    if (xChk) xChk.addEventListener("change", () => {
      try { localStorage.setItem("eratost_xmas_off", xChk.checked ? "0" : "1"); } catch (_) {}
      setXmas(XSITE);
      render(host, tm, Object.assign({}, opts, { mode }));
    });
    const auChk = root.querySelector(".kl-auchk");
    if (auChk) auChk.addEventListener("change", async () => {
      if (auChk.checked && !pins.length && !expertsRun && opts.onFindAuthors) {
        const lab = auChk.parentNode.querySelector("span"); auChk.disabled = true;
        try {
          await opts.onFindAuthors(msg => { lab.textContent = msg.length > 60 ? msg.slice(0, 57) + "…" : msg; });
          try { localStorage.setItem("eratost_kl_authors", "1"); } catch (_) {}
          render(host, tm, Object.assign({}, opts, { mode }));
        } catch (err) { lab.textContent = "Could not find the experts: " + (err.message || err); auChk.checked = false; auChk.disabled = false; }
        return;
      }
      showAu = auChk.checked;
      try { localStorage.setItem("eratost_kl_authors", showAu ? "1" : "0"); } catch (_) {}
      svg.querySelector(".kl-aus").style.display = showAu ? "" : "none";
      if (!showAu) { st.pa = null; st.ha = null; }
      else if (!pins.length) return;
      setView();
    });
    $$(".kl-au").forEach(m => m.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); const k = +m.dataset.a; st.pa = st.pa === k ? null : k; apply(); } }));
    svg.addEventListener("pointerdown", e => {
      if (ZOOM && view.w < V + 4 - 0.5 && e.button === 0 && !e.target.closest(".kl-pt,.kl-au,.kl-gap,.kl-q")) {
        drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
      }
      const pt = e.target.closest(".kl-pt");
      pressedDot = !!pt;
      if (pt) { st.pp = +pt.dataset.i; st.hp = null; apply(); }
    });
    svg.addEventListener("click", e => {
      if (panned) { panned = false; return; }                 // the end of a drag is not a click
      const am = e.target.closest(".kl-au");
      if (am) { const k = +am.dataset.a; st.pa = st.pa === k ? null : k; st.pp = null; apply(); return; }
      const pt = e.target.closest(".kl-pt"), m = e.target.closest(".kl-gap");
      if (pressedDot || pt) { pressedDot = false; if (pt) { st.pp = +pt.dataset.i; st.hp = null; apply(); } return; }
      if (m) { pinKey("g:" + m.dataset.g); return; }
      if (e.target.closest(".kl-q")) return;
      const [x, y] = toMap(e), c = regionAt(x, y);
      if (c != null) pinKey("t:" + c); else clearAll();
    });
    qBox.addEventListener("mouseenter", () => qOn(true));
    qBox.addEventListener("mouseleave", () => qOn(false));
    $$(".kl-gap").forEach(m => {
      const k = "g:" + m.dataset.g;
      m.addEventListener("focus", () => hoverKey(k));
      m.addEventListener("blur", leaveKey);
      m.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pinKey(k); } });
    });
    // Rows: hover or focus extends; click pins (click again to fold)
    $$(".kl-row").forEach(r => {
      const k = r.dataset.k, b = r.querySelector("button");
      r.addEventListener("mouseenter", () => hoverKey(k));
      r.addEventListener("mouseleave", leaveKey);
      b.addEventListener("focus", () => hoverKey(k));
      b.addEventListener("blur", leaveKey);
      b.addEventListener("click", () => pinKey(k));
    });
    // The panel keeps the row extended while the pointer is on it; its sub-areas highlight their papers.
    const side = root.querySelector(".kl-side");
    [side, conn].forEach(el => { el.addEventListener("mouseenter", () => clearTimeout(leaveT)); el.addEventListener("mouseleave", leaveKey); });
    root.addEventListener("mouseover", e => {
      const b = e.target.closest && e.target.closest(".kl-grp"); if (b && st.hg !== b.dataset.g) { st.hg = b.dataset.g; apply(); }
      const it = e.target.closest && e.target.closest(".kl-plist .it"); if (it && st.hp !== +it.dataset.i) { st.hp = +it.dataset.i; apply(); }
    });
    root.addEventListener("mouseout", e => {
      const b = e.target.closest && e.target.closest(".kl-grp");
      if (b && !(e.relatedTarget && b.contains(e.relatedTarget))) { st.hg = null; apply(); }
      const it = e.target.closest && e.target.closest(".kl-plist .it");
      if (it && !(e.relatedTarget && it.contains(e.relatedTarget))) { st.hp = null; apply(); }
    });
    root.addEventListener("click", e => {
      const b = e.target.closest && e.target.closest(".kl-grp");
      if (b) {                                              // pin a sub-area (or a gap's nearby work) with its topic/gap row
        const gk = b.dataset.g, row = groups[gk].row;
        st.pg = st.pg === gk ? null : gk; st.pk = row; st.hk = row; apply(); return;
      }
      if (e.target.closest && e.target.closest(".kl-plist .x")) { clearAll(); return; }
    });
    const ren = root.querySelector(".kl-mode .kl-rename");
    if (ren) ren.addEventListener("click", async () => {
      const m = root.querySelector(".kl-mode .kl-namer").value;
      ren.disabled = true; ren.textContent = "Renaming…";
      let note = root.querySelector(".kl-mode .kl-rnote");
      if (!note) { note = document.createElement("span"); note.className = "kl-site kl-rnote"; ren.after(note); }
      note.style.color = ""; note.textContent = "";
      try { const t2 = await opts.onRename(m, msg => { note.textContent = msg; }); render(host, t2 || tm, Object.assign({}, opts, { mode })); }
      catch (e) { ren.disabled = false; ren.textContent = "Rename"; note.style.color = "#a23f3f"; note.textContent = "Rename failed: " + ((e && e.message) || "error"); }
    });
    const apply1 = root.querySelector(".kl-mode .kl-apply:not(.kl-rename)");
    if (apply1) apply1.addEventListener("click", async () => {
      if (!window.confirm(`Show every user the ${OLD ? "Old" : "New"} way of finding topics and sub-areas?`)) return;
      apply1.disabled = true; apply1.textContent = "Saving…";
      try { await opts.onSiteMode(mode); render(host, tm, Object.assign({}, opts, { mode, siteMode: mode })); }
      catch (e) { apply1.disabled = false; apply1.textContent = "Could not save, try again"; }
    });
    root.querySelectorAll(".kl-proj button[data-p]").forEach(b => b.addEventListener("click", async () => {
      if (b.getAttribute("aria-pressed") === "true") return;
      const note = root.querySelector(".kl-proj .kl-pnote");
      root.querySelectorAll(".kl-proj button").forEach(x => { x.disabled = true; });
      note.style.color = ""; note.textContent = "Switching…";
      try { const r = await opts.onProjection(b.dataset.p, b.dataset.t, msg => { note.textContent = msg; });
        render(host, (r && r.tm) || tm, Object.assign({}, opts, { mode }, r ? { projectionsCached: r.cached, mapVariant: r.variant } : {})); }
      catch (e) { root.querySelectorAll(".kl-proj button").forEach(x => { x.disabled = false; }); note.style.color = "#a23f3f"; note.textContent = "Switch failed: " + ((e && e.message) || "error"); }
    }));
    root.querySelectorAll(".kl-mode button[data-m]").forEach(b => b.addEventListener("click", () => {
      const m = b.dataset.m;
      try { localStorage.setItem("eratost_kl_mode", m); } catch (_) {}
      render(host, tm, Object.assign({}, opts, { mode: m }));
    }));
    // A click anywhere outside the landscape releases what is pinned.
    if (host.__klDoc) document.removeEventListener("click", host.__klDoc);
    host.__klDoc = e => { if (root.isConnected && !root.contains(e.target) && (st.pk != null || st.pg != null || st.pp != null)) clearAll(); };
    document.addEventListener("click", host.__klDoc);
    if (host.__klResize) window.removeEventListener("resize", host.__klResize);
    host.__klResize = () => { if (root.isConnected) { placeList(); shownKey = undefined; apply(); } };
    window.addEventListener("resize", host.__klResize);
    // Esc releases everything too.
    if (host.__klKey) document.removeEventListener("keydown", host.__klKey);
    host.__klKey = e => { if (e.key === "Escape" && root.isConnected) clearAll(); };
    document.addEventListener("keydown", host.__klKey);
    if (ZOOM || pins.length) setView(); else apply();
  }

  // A click on a gap elsewhere extends that gap's row.
  function flashGap(i) {
    const el = document.getElementById("gapcard-" + i);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }

  window.KnowledgeLandscape = { render, flashGap, contours, COLORS, setXmas };
})();
