/** Liquid metal: light sliding over a polished surface, in the colour of whatever's lit. One small canvas, moved into the panel, card, doorway or page that needs it. Without WebGL the plain fades underneath show instead. */
const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;varying vec2 v;uniform float t,ar,calm,big;uniform vec3 c,hi,rim;
void main(){
  vec2 q=vec2(v.x*ar,v.y)*big+vec2(3.1,1.7);
  // Folding the surface over itself is what makes the highlights stretch and pinch.
  q+=.62*sin(q.yx*1.35+vec2(t*.23,-t*.19)+vec2(0.,1.9));
  q+=.34*sin(q.yx*2.3+vec2(-t*.17,t*.27)+vec2(2.4,.6));
  q+=.15*sin(q.yx*4.1+vec2(t*.21,t*.13)+vec2(1.1,4.2));
  // An even ramp, so no one tone takes over.
  float h=acos(-sin(q.x*1.7+q.y*2.4))/3.14159;
  // Where there's writing on top (the name top left, the sign bottom right) it never drops into the dark.
  float ink=max(smoothstep(.62,.25,distance(v,vec2(.2,.82))),smoothstep(.66,.3,distance(v,vec2(.72,.3))));
  float low=calm<.5?0.:calm<1.5?mix(.06,.34,ink):mix(.24,.36,smoothstep(1.,.3,distance(v,vec2(.25,.6))));
  h=mix(low,1.,h);
  vec3 deep=c*vec3(.16,.09,.14);
  vec3 k=mix(deep,c,smoothstep(.02,.33,h));
  k=mix(k,mix(c,hi,.8),smoothstep(.46,.68,h));
  k=mix(k,rim,smoothstep(.67,.755,h)*.9);
  k=mix(k,vec3(1.,.985,.96),smoothstep(.75,.82,h)*.95);
  // Past the highlight it falls away fast. That hard edge is the shine.
  k=mix(k,hi,smoothstep(.85,.9,h)*.85);
  k=mix(k,c,smoothstep(.9,1.,h)*.8);
  gl_FragColor=vec4(k,1.);
}`;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const still = matchMedia('(prefers-reduced-motion:reduce)');
let canvas, gl, at = {}, look, loop = 0, last = 0;

function begin() {
  canvas = document.createElement('canvas'); canvas.className = 'metal'; canvas.setAttribute('aria-hidden', 'true');
  gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
  if (!gl) return;
  const run = gl.createProgram();
  for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(run, s); }
  gl.linkProgram(run); if (!gl.getProgramParameter(run, gl.LINK_STATUS)) { gl = null; return; }
  gl.useProgram(run); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(run, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  for (const u of ['t', 'ar', 'calm', 'big', 'c', 'hi', 'rim']) at[u] = gl.getUniformLocation(run, u);
  canvas.addEventListener('webglcontextlost', () => { canvas.remove(); gl = null; });
}
function draw(now) {
  loop = 0; if (!gl || !canvas.isConnected) return;
  // It's all soft shapes, so a small picture stretched up looks the same and costs a phone very little.
  if (now - last > 32 || !last) {
    last = now; const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, k = Math.min(1, 560 / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); }
    gl.uniform1f(at.t, still.matches ? 9 : 9 + now / 1000); gl.uniform1f(at.ar, w / h); gl.uniform1f(at.calm, look.calm); gl.uniform1f(at.big, look.big);
    gl.uniform3fv(at.c, rgb(look.c)); gl.uniform3fv(at.hi, rgb(look.hi)); gl.uniform3fv(at.rim, rgb(look.rim)); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  if (!still.matches) loop = requestAnimationFrame(draw);
}
/** calm is how light it stays so black writing can be read on it: 0 not at all, 1 a panel, 2 a whole page. */
export function pour(host, [c, hi, rim], { calm = 1, big = 1.25 } = {}) {
  if (!canvas) begin(); if (!gl || !host) return;
  look = { c, hi, rim, calm, big }; if (canvas.parentElement !== host) host.prepend(canvas);
  last = 0; if (!loop) loop = requestAnimationFrame(draw);
}
