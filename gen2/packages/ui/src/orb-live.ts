// The orb, alive. It moves as something living does, not as something turned: its edge is a skin that ripples, its six colours are pigments that wander and
// run into one another, and it breathes, in quicker than out and with a rest after. No two waves in it have lengths that fit, so it never repeats.
// It wakes from how ui.css draws it at rest, which is what's seen until this is here, and wherever it can't be: nothing waits for it, or needs it.
const CORNERS = 'attribute vec2 a;varying vec2 p;void main(){p=a*1.3;gl_Position=vec4(a,0.,1.);}';
// t: seconds it's been awake. px: a pixel. big: 0 for the one in the dock, too small for a glow. c: its colours
const ORB = `precision highp float;varying vec2 p;uniform float t,px,big;uniform vec3 c[6];
float hash(vec2 q){q=fract(q*vec2(123.34,456.21));q+=dot(q,q+45.32);return fract(q.x*q.y);}
float noise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y)*2.-1.;}
vec2 flow(vec2 q,float s){return vec2(noise(q+vec2(s,3.7)),noise(q+vec2(11.3,-s)));}
float wave(float x,float s){return .6*sin(x)+.4*sin(x*1.618+s);}
float breath(float s){s=fract(s/5.6);return s<.34?smoothstep(0.,.34,s):1.-smoothstep(.36,.88,s);}
void main(){
  // the skin follows the breath a little after what's in it
  float air=breath(t),skin=breath(max(t-.22,0.)),a=atan(p.y,p.x),r=length(p),wake=smoothstep(0.,2.5,t);
  float edge=mix(1.+.015*cos(4.*a-1.74)+.005*cos(3.*a+2.93),.958+.02*cos(2.*a+1.57+wave(t*.31,1.))+.017*cos(3.*a+.6+1.3*wave(t*.23,2.))+.014*sin(4.*a-t*.37+wave(t*.4,0.))+.007*sin(5.*a+t*.53)
    +.013*noise(vec2(cos(a),sin(a))*1.4+t*.21)+.046*skin+.012*air*cos(2.*a-t*.19),wake);
  float d=r/edge;
  // what's in it: six pigments, each on a way of its own, in something that's never quite still
  vec2 q=p/(1.+.05*air);q+=wake*.17*flow(q*1.15,t*.13)+wake*.06*flow(q*2.6+4.,t*.21);
  float turn=wake*(.9*wave(t*.093,0.)+.35*wave(t*.21,2.)-.36)+.55*wake*sin(t*.17)*(r-.5);
  vec3 col=vec3(0.);float sum=0.;
  for(int i=0;i<6;i++){float k=float(i),b=3.6652+k*1.0472+turn+wake*.24*wave(t*(.19+.031*k),k*2.1),m=.66+wake*.13*wave(t*(.27-.017*k),k*1.7);
    vec2 e=q-vec2(sin(b),cos(b))*m;float w=exp(-dot(e,e)*(6.4+wake*1.1*wave(t*.33,k*1.3)));col+=c[i]*w;sum+=w;}
  col/=sum;
  // light: round its edge, going out through it with each breath, and the two places it falls
  col=mix(col,vec3(1.),big*(.3*smoothstep(.62,1.06,d)*smoothstep(.62,1.06,d)+.05*air*exp(-pow((d-.25-.7*air)*3.,2.))));
  vec2 lean=wake*.025*vec2(wave(t*.41,1.),wave(t*.37,3.))+.02*vec2(-air,air);
  float one=length((p-vec2(-.32,.4)-lean)*vec2(1.,1.+.12*wake*wave(t*.29,0.))),two=length(p-vec2(.36,-.16)+lean);
  col=mix(col,vec3(1.),exp(-one*one*19.)*(.92+.08*air));col=mix(col,vec3(1.,.985,.914),exp(-two*two*25.)*(.86+.1*air));
  // (a grain too fine to see, so that no step shows between one shade and the next)
  float cover=1.-smoothstep(1.-px*1.2,1.+px*1.2,d);col=pow(clamp(col,0.,1.),vec3(1./2.2))+(hash(gl_FragCoord.xy)-.5)/255.;gl_FragColor=vec4(col*cover,cover);}`;

/** How it's drawn on this canvas at a moment, or nothing where there's no graphics chip to do it: that would be a lot of work for the rest of the device. */
function brush(on: HTMLCanvasElement, of: HTMLElement): ((t: number) => void) | undefined {
  const gl = on.getContext('webgl', { antialias: false, failIfMajorPerformanceCaveat: true, powerPreference: 'low-power' }), made = gl?.createProgram(); if (!gl || !made) return;
  for (const [kind, text] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, ORB]] as const) { const s = gl.createShader(kind); if (!s) return; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(made, s); }
  gl.bindAttribLocation(made, 0, 'a'); gl.linkProgram(made); if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return;
  gl.useProgram(made); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = (n: string) => gl.getUniformLocation(made, n), look = getComputedStyle(of), t = at('t'), px = at('px');
  gl.uniform3fv(at('c'), [1, 2, 3, 4, 5, 6].flatMap((n) => { const c = look.getPropertyValue(`--orb-${n}`).trim(); return [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2); })); gl.uniform1f(at('big'), of.dataset.size ? 1 : 0);
  return (now) => {
    const w = Math.round(on.clientWidth * Math.max(2, devicePixelRatio)); if (w !== on.width) { on.width = on.height = w; gl.viewport(0, 0, w, w); gl.uniform1f(px, 2.6 / w); }
    gl.uniform1f(t, now); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
/** Wakes it, for as long as it's on the page and has data-awake. It quickens while it has data-busy, and rests while it can't be seen. */
export function live(orb: HTMLElement | null): void {
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); if (!orb?.isConnected || !orb.dataset.awake || orb.firstChild || calm.matches) return;
  const on = document.createElement('canvas'); orb.appendChild(on); const draw = brush(on, orb); if (!draw) { on.remove(); return; } let frame = 0, last = 0, t = 0, rate = 1;
  const stop = () => { cancelAnimationFrame(frame); seen.disconnect(); calm.removeEventListener('change', stop); delete orb.dataset.live; on.remove(); on.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext(); };
  const step = (now: number) => {
    if (!orb.dataset.awake) { stop(); return; }
    // (it comes to a new pace over half a second or so. Time it wasn't seen in doesn't count)
    const s = Math.max(0, Math.min((now - last) / 1000, .05)); last = now; rate += ((orb.dataset.busy ? 3 : 1) - rate) * s * 3; t += s * rate; draw(t); orb.dataset.live = ''; frame = requestAnimationFrame(step);
  };
  const seen = new IntersectionObserver((all) => { cancelAnimationFrame(frame); if (!orb.isConnected) stop(); else if (all.at(-1)?.isIntersecting) { last = performance.now(); frame = requestAnimationFrame(step); } });
  on.addEventListener('webglcontextlost', stop); calm.addEventListener('change', stop); seen.observe(orb);
}
