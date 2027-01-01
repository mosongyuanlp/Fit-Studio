import { $ } from '../editor/dom.js';
import { O, X, Y, colorRgb, compose, dot, max, min, mv, orient, round, world } from '../core/math.js';
import { defaultBackdrop, defaultLighting, lightDirection } from '../project/world.js';
import { cameraAxes } from './framing.js';

export function decodeBackdropEntry(entry, onReady) {
  if (!entry || entry.kind !== 'image') return Promise.resolve(null);
  if (entry.image) {
    onReady?.(entry.image);
    return Promise.resolve(entry.image);
  }
  if (typeof Image === 'undefined') return Promise.resolve(null);
  if (!entry.pending) {
    entry.pending = new Promise(resolve => {
      const url = URL.createObjectURL(new Blob([entry.bytes], { type: entry.mime }));
      const img = new Image();
      const finish = ok => {
        URL.revokeObjectURL(url);
        entry.pending = null;
        if (ok) entry.image = img;
        resolve(ok ? img : null);
      };
      img.onload = () => finish(true);
      img.onerror = () => finish(false);
      img.src = url;
    });
  }
  if (onReady) entry.pending.then(img => { if (img) onReady(img); });
  return entry.pending;
}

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
uniform vec3 keyDir,fillDir,rimDir,keyCol,fillCol,rimCol;
uniform float ambient;
uniform int useShadow;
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
 vec3 key=normalize(keyDir),rim=normalize(rimDir),fill=normalize(fillDir);
 float a=max(0.,dot(n,key)),b=max(0.,dot(n,fill)),c=max(0.,dot(n,rim));
 vec3 env=reflect(vec3(0.,0.,-1.),n);
 float f=pow(1.-n.z,3.);
 bool visor=glass==1 || glass==5;
 float r=rough;float l=(visor || useShadow==0)?1.:lit(a);float oc=.58+.42*l;
 a*=.18+.82*l;b*=.68+.32*l;
 vec3 kd=pow(col.rgb,vec3(2.2));
 vec3 dc=kd*(vec3(1.,.993,1.05)*ambient*oc+.096*(ambient/.3)*n.y+a*keyCol+b*fillCol+c*rimCol);
 // Normalize by studio intensities, retaining the RGB energy of each lamp
 // in highlights and reflected light. A disabled lamp contributes no tint.
 vec3 ks=keyCol/1.08,fs=fillCol/.34,rs=rimCol/.53;
 vec3 envScale=min(vec3(2.),vec3(.35*ambient/.3)+.45*ks+.1*fs+.1*rs);
 vec3 h=l*ks*shine(n,key,r)+.38*fs*shine(n,fill,r*.8)+.85*rs*shine(n,rim,.38);
 float strip=rect(env.xy-vec2(-.54,.36),vec2(.109,.42),r*.42)+.7*rect(env.xy-vec2(.54,.38),vec2(.055,.55),r*.35);
 float top=smoothstep(.52,.98,env.y);
 vec3 sp=mix(vec3(.068,.071,.075),kd,metal);
 vec3 light=dc*(1.-metal*.54)+sp*oc*((1.19-r)*(envScale*(.53*strip+.61*top)+1.56*h)+metal*(.08+.5*top)*envScale)+(f*.074+pow(c,5.)*.088)*rs;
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
  vec3 flLight=.65*envScale+.26*min(2.,ambient/.3)+.09*a*keyCol+.03*b*fillCol;
  light=pow(base,vec3(2.2))*flLight*(.62+.38*l)
    +vec3(.038*(1.-rough)+.13*metal*(.25+strip))*oc*envScale;
 }
 float opacity=col.a;
 if(visor){
  float hl=.50*rect(env.xy-vec2(-.61,.27),vec2(.05,.51),.052)+.24*rect(env.xy-vec2(-.45,.35),vec2(.019,.46),.033)+.22*rect(env.xy-vec2(.42,.46),vec2(.25,.062),.064)+.32*rect(env.xy-vec2(.81,.35),vec2(.04,.48),.035);
  hl*=mix(.22,1.,smoothstep(-.32,.2,env.z));hl+=.13*rect(env.xy-vec2(-.04,.64),vec2(.38,.11),.124);
  light=envScale*mix(vec3(.38,.43,.49),vec3(1.),clamp(hl*2.+f,0.,1.));
  if(glass==5)light=envScale*mix(kd*.68,vec3(1.),clamp(hl*1.8+f,0.,1.));
  opacity=clamp(col.a*(.59+hl*2.87+f*1.72+.16*env.y),.014,.95);
 }
 if(glass==3){light=mix(light,kd*envScale*vec3(1.0,.891,.88),.29);light+=.04*kd*envScale*vec3(.85,.24,.14);}
 if(glass==2)opacity+=.15*f;
 frag=vec4(pow(max(light,vec3(0.)),vec3(.4545)),opacity);
}`);
  const auxProg = program(`
layout(location=0) in vec3 pos;
uniform mat3 m,cam;
uniform vec3 center,trans,oblique;
uniform vec2 scale;
out float vz;
void main(){
 vec3 p=m*pos+trans;vec3 v=cam*(p-center);vz=v.z;
 float w=1.-v.z*oblique.z;gl_Position=vec4(v.xy*scale+oblique.xy*w,-v.z/20000.,w);
}`, `
in float vz;
uniform int mode,isGround;
uniform vec2 depthSpan;
uniform vec3 flatCol;
out vec4 frag;
void main(){
 if(isGround==1 && !gl_FrontFacing) discard;
 if(mode==1){
  float t=clamp((vz-depthSpan.y)/max(1.,depthSpan.x-depthSpan.y),0.,1.);
  frag=vec4(vec3((1.+254.*t)/255.),1.);
 }else frag=vec4(flatCol,1.);
}`);
  const screen = program(`
out vec2 uv;
void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=v;gl_Position=vec4(v*2.-1.,0.,1.);}
`, `
in vec2 uv;out vec4 frag;
uniform highp sampler2D scene,depth,bgTex;
uniform vec2 dim;uniform float span,bgOpacity,bgAspect,projZ,focusVz,dof; uniform bool transparent;
uniform vec3 bgTop,bgBottom;
uniform int rawPass,bgMode,bgFit,hasBg;
float z(vec2 p){return texture(depth,p).r;}
float viewZ(float d){
 float u=2.*d-1.;
 return -20000.*u/max(.0001,1.-20000.*projZ*u);
}
vec3 backdropAt(vec2 p){
 float asp=dim.x/max(1.,dim.y);
 vec2 v=(p-vec2(.49,.54))*vec2(asp*.77,1.);
 vec3 base=bgMode==1?bgTop:mix(bgTop,bgBottom,min(1.,dot(v,v)*1.52+.11*(1.-p.y)));
 if(bgMode==2 && hasBg==1){
  float rel=asp/max(.001,bgAspect);
  vec2 tuv=vec2(p.x,1.-p.y);
  if(bgFit==0){
   if(rel>1.)tuv.y=(tuv.y-.5)/rel+.5;
   else tuv.x=(tuv.x-.5)*rel+.5;
  }else{
   if(rel>1.)tuv.x=(tuv.x-.5)*rel+.5;
   else tuv.y=(tuv.y-.5)/rel+.5;
  }
  if(tuv.x>=0. && tuv.x<=1. && tuv.y>=0. && tuv.y<=1.){
   vec4 image=texture(bgTex,tuv);
   base=base*(1.-bgOpacity*image.a)+bgOpacity*image.rgb;
  }
 }
 return base;
}
vec4 tapColor(vec2 p,float ds){
 if(ds>.99999)return transparent?vec4(0.):vec4(backdropAt(p),1.);
 vec4 rgba=texture(scene,p);
 return transparent?rgba:vec4(rgba.rgb+backdropAt(p)*(1.-rgba.a),1.);
}
float cocOf(float vz,float maxR,float depthScale){
 // A face has depth: keep a narrow band around the focus plane sharp.
 return maxR*clamp(abs(vz-focusVz)/depthScale-.12,0.,1.);
}
void main(){
 float d=z(uv);
 if(rawPass==1){
  if(d>.99999){frag=transparent?vec4(0.):vec4(0.,0.,0.,1.);return;}
  frag=vec4(texture(scene,uv).rgb,1.);return;
 }
 vec3 bg=backdropAt(uv);
 vec4 base;
 if(d>.99999){
  base=transparent?vec4(0.):vec4(bg,1.);
 }else{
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
  base=transparent?vec4(c,rgba.a):vec4(c+bg*(1.-rgba.a),1.);
 }
 if(dof<=.001){frag=base;return;}
 float maxR=(dof/100.)*clamp(min(dim.x,dim.y)*.03,4.,36.);
 float depthScale=max(120.,span*.26);
 float vz0=d>.99999?-1e6:viewZ(d);
 float coc0=cocOf(vz0,maxR,depthScale);
 vec4 acc=base;
 float wSum=1.;
 // Keep the Vogel disk coherent across adjacent pixels. Independent random
 // rotations reintroduce high-frequency noise along defocused silhouettes.
 for(int i=0;i<24;i++){
  float fi=float(i)+.5;
  float rad=sqrt(fi/24.);
  float ang=fi*2.399963;
  float distPx=rad*maxR;
  vec2 p=clamp(uv+vec2(cos(ang),sin(ang))*distPx/dim,.5/dim,1.-.5/dim);
  float ds=z(p);
  float vzs=ds>.99999?-1e6:viewZ(ds);
  float radius=vzs>vz0+20.?cocOf(vzs,maxR,depthScale):coc0;
  float w=smoothstep(distPx-.8,distPx+.8,radius);
  if(w>.001){acc+=w*tapColor(p,ds);wSum+=w;}
 }
 frag=acc/wSum;
}`);
  // Uniform locations are specific to a linked program and its GL context.
  function bindings(program) {
    const locations=Object.create(null);
    return name=>{
      if(!(name in locations))locations[name]=gl.getUniformLocation(program,name);
      return locations[name];
    };
  }
  const su=bindings(lamps), mainUniform=bindings(prog), passUniform=bindings(auxProg), screenUniform=bindings(screen);
  const transforms=new Map();
  let buf = gl.createFramebuffer(),
    ct = gl.createTexture(),
    dt = gl.createTexture(),
    bgTex = gl.createTexture(),
    bgStamp = null,
    bgAspect = 1,
    hasBg = 0,
    envLighting = defaultLighting(),
    envBackdrop = defaultBackdrop(),
    envBasis = null,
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
  function resetBgTex() {
    gl.bindTexture(gl.TEXTURE_2D, bgTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (let k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (let k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    bgStamp = null;
    bgAspect = 1;
    hasBg = 0;
  }
  resetBgTex();
  function setEnvironment(worldData, resolveAsset = null, onReady = null, worldBasis = null) {
    if (!worldData) {
      envLighting = defaultLighting();
      envBackdrop = defaultBackdrop();
      envBasis = null;
      if (bgStamp !== null || hasBg) resetBgTex();
      return;
    }
    envLighting = worldData.lighting || defaultLighting();
    envBackdrop = worldData.backdrop || defaultBackdrop();
    envBasis = worldBasis || null;
    if (envBackdrop.mode === 'image' && envBackdrop.asset && resolveAsset) {
      const entry = resolveAsset(envBackdrop.asset);
      if (entry?.image) {
        if (bgStamp !== entry.image) {
          gl.bindTexture(gl.TEXTURE_2D, bgTex);
          // Filter premultiplied texels to avoid dark borders on transparent PNG/WebP.
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          try {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, entry.image);
          } finally {
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.bindTexture(gl.TEXTURE_2D, null);
          }
          bgStamp = entry.image;
        }
        bgAspect = (entry.image.naturalWidth || entry.width) / (entry.image.naturalHeight || entry.height);
        hasBg = 1;
      } else {
        hasBg = 0;
        const requested = envBackdrop.asset;
        if (entry && onReady) decodeBackdropEntry(entry, () => {
          if (envBackdrop===worldData.backdrop && envBackdrop.mode==='image' && envBackdrop.asset===requested) {
            setEnvironment(worldData, resolveAsset, null, envBasis);
            onReady();
          }
        });
      }
    } else if (bgStamp !== null || hasBg) {
      resetBgTex();
    }
  }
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
    transforms.clear();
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
    const fade=p=>p.layer.ghost?.38:p.mat.alpha;
    parts.sort((a, b) => (b.key == 'Visor' ? 0 : fade(b)) - (a.key == 'Visor' ? 0 : fade(a)));
  }
  function partWorld(p) {
    return compose(p.layer.transform, world(p.n));
  }
  function drawTransform(part) {
    // Camera motion leaves node poses untouched. Map drags replace a layer's
    // placement without uploading its meshes, so invalidate just that layer.
    const {layer,n}=part;
    let cache=transforms.get(layer);
    if(cache?.placement!==layer.transform){
      cache={placement:layer.transform,nodes:new Map()};
      transforms.set(layer,cache);
    }
    if(!cache.nodes.has(n)){
      const t=partWorld(part);
      cache.nodes.set(n,{matrix:t.r.flat(),p:t.p});
    }
    return cache.nodes.get(n);
  }
  function camera(state=viewState) {
    return cameraAxes(state);
  }
  function draw(W, H, state=viewState, transparent=false, pass=null, moving=false) {
    let dpr = min(2.5, (globalThis.devicePixelRatio || 1) * 1.7);
    if(moving && !W && !H)dpr=min(dpr,1.5,Math.sqrt(800000/max(1,cv.clientWidth*cv.clientHeight)));
    const w = W || round(cv.clientWidth * dpr),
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
    const L = envLighting;
    const cam = camera(state);
    const kRaw = lightDirection(L.yaw, L.pitch),
      fRaw = lightDirection(L.fillYaw, L.fillPitch),
      rRaw = lightDirection(L.rimYaw, L.rimPitch);
    let keyDir = kRaw, fillDir = fRaw, rimDir = rRaw, lt;
    if (L.space === 'world') {
      const toStage = v => envBasis ? mv(envBasis, v) : v;
      const toCam = v => [dot(cam[0], v), dot(cam[1], v), dot(cam[2], v)];
      const kStage = toStage(kRaw);
      keyDir = toCam(kStage);
      fillDir = toCam(toStage(fRaw));
      rimDir = toCam(toStage(rRaw));
      lt = orient(kStage, envBasis ? mv(envBasis, Y) : Y);
    } else {
      lt = orient(mv(cam, keyDir), cam[1]);
    }
    const lamp = X.map((_, i) => lt.map(c => c[i])).flat(),
      sSpan = max(210, span * 1.66),
      useShadow = L.shadows && L.key > 0.001;
    if (!pass && useShadow) {
      gl.viewport(0, 0, sres, sres);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shBuf);
      gl.useProgram(lamps);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform3fv(su('center'), target);
      gl.uniformMatrix3fv(su('lamp'), false, lamp);
      gl.uniform1f(su('span'), sSpan);
      for (let p of parts) {
        if (p.layer.ground || p.layer.ghost || p.mat.alpha < 1 || typeof showPart == "function" && !showPart(p)) continue;
        const t = drawTransform(p);
        gl.bindVertexArray(p.va);
        gl.uniformMatrix3fv(su('m'), false, t.matrix);
        gl.uniform3fv(su('trans'), t.p);
        gl.drawElements(gl.TRIANGLES, p.count, p.type, 0);
      }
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
    if (pass) {
      gl.useProgram(auxProg);
      const un = passUniform;
      gl.uniformMatrix3fv(un('cam'), false, cam[0].map((_, i) => cam.map(c => c[i])).flat());
      gl.uniform3fv(un('center'), target);
      gl.uniform2f(un('scale'), 2 * h / (w * span), 2 / span);
      gl.uniform3fv(un('oblique'), projection(state));
      gl.uniform1i(un('mode'), pass.kind === 'depth' ? 1 : 2);
      if (pass.kind === 'depth') gl.uniform2f(un('depthSpan'), pass.nearVz, pass.farVz);
      for (let p of parts) {
        if (typeof showPart == "function" && !showPart(p)) continue;
        // Optional per-pass filter (e.g. the isolated subject) without re-uploading.
        if (pass.filter && !pass.filter(p)) continue;
        const t = drawTransform(p);
        gl.bindVertexArray(p.va);
        gl.uniformMatrix3fv(un('m'), false, t.matrix);
        gl.uniform3fv(un('trans'), t.p);
        gl.uniform1i(un('isGround'), p.layer.ground ? 1 : 0);
        if (pass.kind !== 'depth') gl.uniform3fv(un('flatCol'), pass.kind === 'silhouette' ? [1, 1, 1] : pass.colorFor(p));
        gl.drawElements(gl.TRIANGLES, p.count, p.type, 0);
      }
    } else {
      gl.useProgram(prog);
      const un = mainUniform;
      gl.uniformMatrix3fv(un('cam'), false, cam[0].map((_, i) => cam.map(c => c[i])).flat());
      gl.uniform3fv(un('center'), target);
      gl.uniform2f(un('scale'), 2 * h / (w * span), 2 / span);
      gl.uniformMatrix3fv(un('lamp'), false, lamp);
      gl.uniform1f(un('span'), sSpan);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, shadow);
      gl.uniform1i(un('shadow'), 2);
      gl.uniform3fv(un('oblique'), projection(state));
      const lin = hex => colorRgb(hex).map(v => v ** 2.2);
      gl.uniform3fv(un('keyDir'), keyDir);
      gl.uniform3fv(un('fillDir'), fillDir);
      gl.uniform3fv(un('rimDir'), rimDir);
      gl.uniform3fv(un('keyCol'), lin(L.keyColor).map(v => v * L.key));
      gl.uniform3fv(un('fillCol'), lin(L.fillColor).map(v => v * L.fill));
      gl.uniform3fv(un('rimCol'), lin(L.rimColor).map(v => v * L.rim));
      gl.uniform1f(un('ambient'), L.ambient);
      gl.uniform1i(un('useShadow'), useShadow ? 1 : 0);
      let tr = false;
      for (let p of parts) {
        if (typeof showPart == "function" && !showPart(p)) continue;
        let m = p.mat,
          t = drawTransform(p),
          alpha = p.layer.ghost ? Math.min(m.alpha,.38) : m.alpha;
        if (!tr && alpha < 1) {
          gl.enable(gl.BLEND);
          gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          tr = true;
        }
        gl.bindVertexArray(p.va);
        gl.uniformMatrix3fv(un('m'), false, t.matrix);
        gl.uniform3fv(un('trans'), t.p);
        gl.uniform4fv(un('col'), [...colorRgb(m.c), alpha]);
        gl.uniform1f(un('rough'), m.rough);
        gl.uniform1f(un('metal'), m.metal);
        const g=p.layer.ground;
        if(g){
          gl.uniform1f(un('gridStep'),g.grid?g.step:0);
          gl.uniform3fv(un('minorLine'),colorRgb(g.minor));
          gl.uniform3fv(un('majorLine'),colorRgb(g.major));
        }
        gl.uniform1i(un('glass'), g ? 4 : p.key == 'Visor' ? (m.tinted?5:1) : p.key == 'SoftCup' ? 2 : p.key == 'PM_Skin' ? 3 : 0);
        gl.drawElements(gl.TRIANGLES, p.count, p.type, 0);
      }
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
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, bgTex);
    gl.uniform1i(screenUniform('scene'), 0);
    gl.uniform1i(screenUniform('depth'), 1);
    gl.uniform1i(screenUniform('bgTex'), 3);
    gl.uniform1f(screenUniform('span'), span);
    gl.uniform2f(screenUniform('dim'), w, h);
    gl.uniform1i(screenUniform('transparent'), transparent?1:0);
    gl.uniform1i(screenUniform('rawPass'), pass?1:0);
    gl.uniform3fv(screenUniform('bgTop'), colorRgb(envBackdrop.top));
    gl.uniform3fv(screenUniform('bgBottom'), colorRgb(envBackdrop.bottom));
    gl.uniform1i(screenUniform('bgMode'), envBackdrop.mode === 'solid' ? 1 : envBackdrop.mode === 'image' ? 2 : 0);
    gl.uniform1i(screenUniform('bgFit'), envBackdrop.fit === 'contain' ? 1 : 0);
    gl.uniform1f(screenUniform('bgOpacity'), envBackdrop.opacity);
    gl.uniform1f(screenUniform('bgAspect'), bgAspect);
    gl.uniform1i(screenUniform('hasBg'), hasBg);
    gl.uniform1f(screenUniform('projZ'), projection(state)[2]);
    gl.uniform1f(screenUniform('focusVz'), -(state.focus || 0));
    gl.uniform1f(screenUniform('dof'), state.dof || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if(W && (gl.drawingBufferWidth!==W || gl.drawingBufferHeight!==H || gl.getError()!==gl.NO_ERROR))
      throw Error('显卡无法完成本次出图，请减小分辨率后重试');
  }
  function setCamera(y, p, span, target) {
    viewState = {
      aspect:viewState.aspect || "auto", focal:viewState.focal || 0,
      ...(viewState.dof ? { dof: viewState.dof } : {}),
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
    drawMoving:()=>draw(0,0,viewState,false,null,true),
    get parts() {
      return parts;
    },
    partWorld,
    setCamera,
    setEnvironment,
    upload
  };
}

// 24 mm vertical film gate. span remains the target-plane height in mm.
export function projection(state) {
  const [x,y,z]=state.oblique || O;
  return [x,y,state.focal ? 12/(state.focal*state.span) : z];
}
export { createRenderer };
