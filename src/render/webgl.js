import { $ } from '../editor/dom.js';
import { O, X, add, colorRgb, compose, cos, cross, max, min, mul, mv, orient, round, sin, sub, world } from '../core/math.js';

function createRenderer(showPart, cv=$('cv')) {
  const gl = cv.getContext('webgl2', {
      antialias: true,
      preserveDrawingBuffer: true,
      alpha: true, premultipliedAlpha: true
    });
  if (!gl) {
    $('notice').textContent = '请在 Chrome 或 Edge 中打开下载的 HTML，并启用 WebGL 2 和硬件加速。';
    throw Error('WebGL 2 unavailable');
  }
  const shader = (type, src) => {
    let sh = gl.createShader(type);
    gl.shaderSource(sh, '#version 300 es\nprecision highp float;\n' + src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  function program(v, f) {
    let p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, v));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, f));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return p;
  }
  const lamps = program(`
layout(location=0) in vec3 pos;uniform mat3 m,lamp;uniform vec3 trans,center;uniform float span;
void main(){
 vec3 p=lamp*(m*pos+trans-center);
 gl_Position=vec4(p.xy*2./span,-p.z/20000.,1.);
}`, `void main(){}`);
  let shadow = gl.createTexture(),
    shBuf = gl.createFramebuffer(),
    sres = 1536;
  gl.bindFramebuffer(gl.FRAMEBUFFER, shBuf);
  putTex(shadow, true, sres, sres);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const prog = program(`
layout(location=0) in vec3 pos;layout(location=1) in vec3 n;
uniform mat3 m,cam;
uniform vec3 center,trans;
uniform vec2 scale; uniform vec3 oblique;
out vec3 nor,world,view; out vec2 surface;
void main(){
 vec3 p=m*pos+trans;vec3 v=cam*(p-center);world=p;view=v;surface=pos.xz;
 float w=1.-v.z*oblique.z;gl_Position=vec4(v.xy*scale+oblique.xy*w,-v.z/20000.,w);
 nor=cam*transpose(inverse(m))*n;
}`, `
in vec3 nor,world,view; in vec2 surface;
uniform float gridStep;
uniform vec3 majorLine, minorLine;
float lineMask(vec2 uv,float size){
 vec2 px=max(fwidth(uv),vec2(.000001));
 vec2 d=abs(fract(uv+.5)-.5)/px;
 vec2 a=(1.-smoothstep(vec2(.0),vec2(size),d))*(1.-smoothstep(vec2(.10),vec2(.48),px));
 return max(a.x,a.y);
}
uniform mat3 lamp;
uniform vec3 center;
uniform float span;
uniform highp sampler2D shadow;
uniform vec4 col;uniform float rough,metal;uniform int glass;
out vec4 frag;
float lit(float d){
 vec3 q=lamp*(world-center);vec2 v=q.xy/span+.5;
 if(any(greaterThan(abs(v-.5),vec2(.496))))return 1.;
 float phase=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))))*6.283;
 vec2 s=vec2(cos(phase),sin(phase));float acc=0.,dz=.5-q.z/40000.;
 for(int i=0;i<14;i++){
   s=mat2(-.737,.675,-.675,-.737)*s;
   float rad=(float(i)+.36)/14.;
   float dd=(dz-texture(shadow,v+s*.0039*rad).x)*40000./span;
   float b=.00074+.00124*(1.-d)+.0048*rad*(1.-d);
   acc+=smoothstep(b,b+.00161,dd);
 }
 return 1.-acc/14.;
}
float shine(vec3 n,vec3 l,float r){float x=clamp(dot(n,normalize(normalize(l)+vec3(0,0,1))),0.,1.);return pow(x,3.5/(.004+r*r));}
float rect(vec2 p,vec2 s,float b){vec2 a=smoothstep(s,s+vec2(b),abs(p));return (1.-a.x)*(1.-a.y);}
void main(){
 vec3 n=normalize(nor);if(n.z<0.)n=-n;
 vec3 key=normalize(vec3(-.65,.9,.7)),rim=normalize(vec3(.71,.5,-.25)),fill=normalize(vec3(.64,.09,.65));
 float a=max(0.,dot(n,key)),b=max(0.,dot(n,fill)),c=max(0.,dot(n,rim));
 vec3 env=reflect(vec3(0.,0.,-1.),n);
 float f=pow(1.-n.z,3.);
 float r=rough;float l=glass==1?1.:lit(a);float oc=.58+.42*l;
 a*=.18+.82*l;b*=.68+.32*l;
 vec3 kd=pow(col.rgb,vec3(2.2));
 vec3 dc=kd*(vec3(.30,.298,.315)*oc+.096*n.y+a*vec3(1.08,.984,.922)+b*vec3(.26,.281,.34)+c*.53);
 float h=l*shine(n,key,r)+.38*shine(n,fill,r*.8)+.85*shine(n,rim,.38);
 float strip=rect(env.xy-vec2(-.54,.36),vec2(.109,.42),r*.42)+.7*rect(env.xy-vec2(.54,.38),vec2(.055,.55),r*.35);
 float top=smoothstep(.52,.98,env.y);
 vec3 sp=mix(vec3(.068,.071,.075),kd,metal);
 vec3 light=dc*(1.-metal*.54)+sp*oc*((1.19-r)*(.53*strip+.61*top+1.56*h)+metal*(.08+.5*top))+(f*.074+pow(c,5.)*.088)*vec3(.82,.9,1.);
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))))-.5;
 light*=1.+grain*r*.105;
 if(glass==4){
  if(!gl_FrontFacing) discard;
  vec3 base=col.rgb;
  if(gridStep>0.){
   vec2 coord=surface/gridStep;
   base=mix(base,minorLine,lineMask(coord,1.35));
   base=mix(base,majorLine,lineMask(coord/5.,1.95));
  }
  light=pow(base,vec3(2.2))*(.91+.09*a)*(.62+.38*l)
    +vec3(.038*(1.-rough)+.13*metal*(.25+strip))*oc;
 }
 float opacity=col.a;
 if(glass==1){
  float hl=.50*rect(env.xy-vec2(-.61,.27),vec2(.05,.51),.052)+.24*rect(env.xy-vec2(-.45,.35),vec2(.019,.46),.033)+.22*rect(env.xy-vec2(.42,.46),vec2(.25,.062),.064)+.32*rect(env.xy-vec2(.81,.35),vec2(.04,.48),.035);
  hl*=mix(.22,1.,smoothstep(-.32,.2,env.z));hl+=.13*rect(env.xy-vec2(-.04,.64),vec2(.38,.11),.124);
  light=mix(vec3(.38,.43,.49),vec3(1.),clamp(hl*2.+f,0.,1.));
  opacity=clamp(col.a*(.59+hl*2.87+f*1.72+.16*env.y),.014,.95);
 }
 if(glass==3){light=mix(light,kd*vec3(1.0,.891,.88),.29);light+=.04*kd*vec3(.85,.24,.14);}
 if(glass==2)opacity+=.15*f;
 frag=vec4(pow(max(light,vec3(0.)),vec3(.4545)),opacity);
}`);
  const screen = program(`
out vec2 uv;
void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=v;gl_Position=vec4(v*2.-1.,0.,1.);}
`, `
in vec2 uv;out vec4 frag;
uniform highp sampler2D scene,depth;
uniform vec2 dim;uniform float span; uniform bool transparent;
float z(vec2 p){return texture(depth,p).r;}
void main(){
 float d=z(uv);float asp=dim.x/dim.y;
 vec2 v=(uv-vec2(.49,.54))*vec2(asp*.77,1.);
 vec3 bg=mix(vec3(.977,.982,.987),vec3(.793,.834,.874),min(1.,dot(v,v)*1.52+.11*(1.-uv.y)));
 if(d>.99999){frag=transparent?vec4(0.):vec4(bg,1.);return;}
 vec4 rgba=texture(scene,uv);
 vec3 c=rgba.rgb;
 float oc=0.;float angle=fract(sin(dot(floor(gl_FragCoord.xy),vec2(18.237,33.234)))*12975.3)*6.2832;
 vec2 p=vec2(cos(angle),sin(angle));float range=clamp(span*.045,8.,32.);
 for(int i=0;i<18;i++){
  p=mat2(-.737,.675,-.675,-.737)*p;
  float dist=(float(i)+.8)/18.;
  float dd=(d-z(uv+p*dist*range*dim.y/(dim*span)))*40000.;
  oc+=smoothstep(.16,.94,dd/(dist*range))*(1.-smoothstep(.16,1.2,dd/range));
 }
 c*=1.-oc*.043;
 frag=transparent?vec4(c,rgba.a):vec4(c+bg*(1.-rgba.a),1.);
}`);
  let buf = gl.createFramebuffer(),
    ct = gl.createTexture(),
    dt = gl.createTexture(),
    bw = 0,
    bh = 0,
    parts = [],
    triCount = 0,
    viewState = {
      yaw: 0,
      pitch: 0,
      span: 340,
      target: O
    };
  function putTex(tex, depth, w, h) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, depth ? gl.DEPTH_COMPONENT24 : gl.RGBA8, w, h, 0, depth ? gl.DEPTH_COMPONENT : gl.RGBA, depth ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE, null);
    for (let k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (let k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, depth ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  }
  function upload(layers, include=null) {
    // Reuse immutable mesh buffers across joint edits and rigid moves. Live
    // matrices and materials are refreshed even on a cache hit. Each WebGL
    // context owns only the buffers from its most recent upload.
    const prior=new Map();
    for(const p of parts){
      if(!prior.has(p.mesh))prior.set(p.mesh,[]);
      prior.get(p.mesh).push(p);
    }
    parts = [];
    triCount = 0;
    for (const layer of layers) for (let n of layer.model.nodes) for (let [key, a] of Object.entries(n.data)) {
      if (include && !include({layer,n,key})) continue;
      const mat=layer.model.mats[key], reused=prior.get(a)?.pop();
      if(reused){
        parts.push({...reused,n,key,mat,layer});
        triCount+=a.i.length/3;
        continue;
      }
      let va = gl.createVertexArray(),
        b = [];
      gl.bindVertexArray(va);
      [a.v, a.n, a.i].forEach((data, i) => {
        let k = i == 2 ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER;
        let bf = gl.createBuffer();
        b.push(bf);
        gl.bindBuffer(k, bf);
        gl.bufferData(k, data, gl.STATIC_DRAW);
        if (i !== 2) {
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0);
        }
      });
      triCount += a.i.length / 3;
      parts.push({
        mesh:a,
        layer,
        va,
        b,
        n,
        key,
        count: a.i.length,
        type: a.i.BYTES_PER_ELEMENT === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT,
        mat
      });
    }
    gl.bindVertexArray(null);
    for(const group of prior.values())for(const p of group){
      gl.deleteVertexArray(p.va);
      p.b.forEach(x=>gl.deleteBuffer(x));
    }
    parts.sort((a, b) => (b.key == 'Visor' ? 0 : b.mat.alpha) - (a.key == 'Visor' ? 0 : a.mat.alpha));
  }
  function partWorld(p) {
    return compose(p.layer.transform, world(p.n));
  }
  function camera(state=viewState) {
    let {
      yaw: y,
      pitch: p
    } = state;
    let z = [cos(p) * sin(y), sin(p), cos(y) * cos(p)],
      x = [cos(y), 0, -sin(y)];
    let a = state.roll || 0,
      r = cross(z, x);
    return [add(mul(x, cos(a)), mul(r, sin(a))), sub(mul(r, cos(a)), mul(x, sin(a))), z];
  }
  function draw(W, H, state=viewState, transparent=false) {
    let dpr = min(2.5, (devicePixelRatio || 1) * 1.7),
      w = W || round(cv.clientWidth * dpr),
      h = H || round(cv.clientHeight * dpr);
    if (!w || !h) return;
    if (cv.width != w || cv.height != h) {
      cv.width = w;
      cv.height = h;
    }
    let {
      target,
      span
    } = state;
    let cam = camera(state),
      lt = orient(mv(cam, [-.65, .9, .7]), cam[1]),
      lamp = X.map((_, i) => lt.map(c => c[i])).flat(),
      sSpan = max(210, span * 1.66);
    gl.viewport(0, 0, sres, sres);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shBuf);
    gl.useProgram(lamps);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    let su = k => gl.getUniformLocation(lamps, k);
    gl.uniform3fv(su('center'), target);
    gl.uniformMatrix3fv(su('lamp'), false, lamp);
    gl.uniform1f(su('span'), sSpan);
    for (let p of parts) {
      if (p.layer.ground || p.mat.alpha < 1 || typeof showPart == "function" && !showPart(p)) continue;
      const t = partWorld(p);
      gl.bindVertexArray(p.va);
      gl.uniformMatrix3fv(su('m'), false, t.r.flat());
      gl.uniform3fv(su('trans'), t.p);
      gl.drawElements(gl.TRIANGLES, p.count, p.type, 0);
    }
    gl.viewport(0, 0, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buf);
    if (bw != w || bh != h) {
      putTex(ct, false, w, h);
      putTex(dt, true, w, h);
      bw = w;
      bh = h;
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog);
    let un = k => gl.getUniformLocation(prog, k);
    gl.uniformMatrix3fv(un('cam'), false, cam[0].map((_, i) => cam.map(c => c[i])).flat());
    gl.uniform3fv(un('center'), target);
    gl.uniform2f(un('scale'), 2 * h / (w * span), 2 / span);
    gl.uniformMatrix3fv(un('lamp'), false, lamp);
    gl.uniform1f(un('span'), sSpan);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, shadow);
    gl.uniform1i(un('shadow'), 2);
    gl.uniform3fv(un('oblique'), projection(state));
    let tr = false;
    for (let p of parts) {
      if (typeof showPart == "function" && !showPart(p)) continue;
      let m = p.mat,
        t = partWorld(p);
      if (!tr && m.alpha < 1) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        tr = true;
      }
      gl.bindVertexArray(p.va);
      gl.uniformMatrix3fv(un('m'), false, t.r.flat());
      gl.uniform3fv(un('trans'), t.p);
      gl.uniform4fv(un('col'), [...colorRgb(m.c), m.alpha]);
      gl.uniform1f(un('rough'), m.rough);
      gl.uniform1f(un('metal'), m.metal);
      const g=p.layer.ground;
      if(g){
        gl.uniform1f(un('gridStep'),g.grid?g.step:0);
        gl.uniform3fv(un('minorLine'),colorRgb(g.minor));
        gl.uniform3fv(un('majorLine'),colorRgb(g.major));
      }
      gl.uniform1i(un('glass'), g ? 4 : p.key == 'Visor' ? 1 : p.key == 'SoftCup' ? 2 : p.key == 'PM_Skin' ? 3 : 0);
      gl.drawElements(gl.TRIANGLES, p.count, p.type, 0);
    }
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    gl.useProgram(screen);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, ct);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, dt);
    gl.uniform1i(gl.getUniformLocation(screen, 'scene'), 0);
    gl.uniform1i(gl.getUniformLocation(screen, 'depth'), 1);
    gl.uniform1f(gl.getUniformLocation(screen, 'span'), span);
    gl.uniform2f(gl.getUniformLocation(screen, 'dim'), w, h);
    gl.uniform1i(gl.getUniformLocation(screen, 'transparent'), transparent?1:0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if(W && (gl.drawingBufferWidth!==W || gl.drawingBufferHeight!==H || gl.getError()!==gl.NO_ERROR))
      throw Error('显卡无法完成本次出图，请减小分辨率后重试');
  }
  function setCamera(y, p, span, target) {
    viewState = {
      aspect:viewState.aspect || "auto", focal:viewState.focal || 0,
      yaw: y,
      pitch: p,
      span,
      target
    };
  }
  return {
    get viewState() {
      return viewState;
    },
    camera,
    cv,
    draw,
    get parts() {
      return parts;
    },
    partWorld,
    setCamera,
    upload
  };
}

// 24 mm vertical film gate. span remains the target-plane height in mm.
export function projection(state) {
  const [x,y,z]=state.oblique || O;
  return [x,y,state.focal ? 12/(state.focal*state.span) : z];
}
export { createRenderer };
