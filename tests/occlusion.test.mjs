import test from 'node:test';
import assert from 'node:assert/strict';
import { occlusionPass, subjectFilter, subjectCorners, gateView, wideScale, wideCamera, readOcclusion, occlusionIssues, occlusionSummary, occlusionScore, suggestAngle, occlusionParts, blockerNames, WIDE_LIMIT, gearFootprint } from '../src/ai/occlusion.js';
import { xf, deg } from '../src/core/math.js';
import { cameraAxes } from '../src/render/framing.js';
import { projection } from '../src/render/webgl.js';
import { shotPlans, composePlan } from '../src/ai/shot-plans.js';
import { triptychPlan, cardPlan, baseFigure, atlasPage, gearPlan } from '../src/render/prints.js';
import { inventory, ownerOf } from '../src/equipment/inventory.js';
import { newProject } from '../src/project/document.js';
import { createSession } from '../src/project/session.js';

const json=JSON.stringify;

// Build flat RGBA buffers from [r,g,b] pixel lists (any channel may be 0..255).
function frame(pixels){
  const out=new Uint8Array(pixels.length*4);
  pixels.forEach(([r,g,b],i)=>out.set([r,g,b,255],i*4));
  return out;
}
function stack(rows){
  return frame(rows.flatMap(([c,n])=>Array.from({length:n},()=>c)));
}
const P=[255,0,0],M=[255,255,0],D=[255,128,0],H=[0,0,255],A=[128,0,0],O=[0,0,128],G=[0,128,0],N=[0,0,0];

test('the unlit occlusion pass separates the active actor, head, mask, held props and three blocker kinds',()=>{
  const pass=occlusionPass('a');
  assert.equal(pass.kind,'id');
  const maskRoot={name:'Mask'},skullRoot={name:'Skull'},mask={name:'Face',up:maskRoot},hair={name:'HairLong',up:null};
  const layerA={actor:{id:'a'},model:{roots:{mask:maskRoot,skull:skullRoot}}};
  const layerB={actor:{id:'b'},model:{roots:{}}};
  assert.deepEqual(pass.colorFor({layer:layerA,n:{name:'Body',up:null}}),[1,0,0]);
  assert.deepEqual(pass.colorFor({layer:layerA,n:mask}),[1,1,0]);
  assert.deepEqual(pass.colorFor({layer:layerA,n:maskRoot}),[1,1,0]);
  assert.deepEqual(pass.colorFor({layer:layerA,n:{name:'Head',up:skullRoot}}),[1,.5,0]);
  assert.deepEqual(pass.colorFor({layer:layerA,n:{name:'Head',up:null}}),[1,.5,0]);
  assert.deepEqual(pass.colorFor({layer:layerA,n:hair}),[1,.5,0]);
  assert.deepEqual(pass.colorFor({layer:layerB,n:{name:'Body',up:null}}),[.5,0,0]);
  assert.deepEqual(pass.colorFor({layer:{object:{id:'o1',parent:{actor:'a',anchor:'Hand_L'}}},n:{}}),[0,0,1]);
  assert.deepEqual(pass.colorFor({layer:{object:{id:'o2',parent:null}},n:{}}),[0,0,.5]);
  assert.deepEqual(pass.colorFor({layer:{ground:{}},n:{}}),[0,.5,0]);
  const filter=subjectFilter('a');
  assert(filter({layer:{actor:{id:'a'}}}));
  assert(filter({layer:{object:{parent:{actor:'a'}}}}));
  assert(!filter({layer:{actor:{id:'b'}}}));
  assert(!filter({layer:{object:{parent:{actor:'b'}}}}));
  assert(!filter({layer:{object:{parent:null}}}));
  assert(!filter({layer:{ground:{}}}));
  assert.equal(pass.filter,undefined);
});

test('occlusion pixels are compared per blocker kind and out-of-frame uses the wide gate factor',()=>{
  // 10,000 pixels. Isolated: 400 mask, 300 head, 300 body, 100 held.
  const isolated=stack([[M,400],[D,300],[P,300],[H,100],[N,8900]]);
  // Visible: mask 200 shown, 100 hidden by an actor, 50 by an object, 50 by
  // the floor; head 250 shown, 50 hidden by an actor; body all shown; held shown.
  const visible=stack([[M,200],[A,100],[O,50],[G,50],[D,250],[A,50],[P,300],[H,100],[N,8900]]);
  // Wide gate k=2: area factor 4. Wide pixels: mask 1600, head-only 1316,
  // body 1225, held 25. Two-sigma margins: 80, 108, 70, 10.
  const wide=stack([[M,1600],[D,1316],[P,1225],[H,25],[N,5834]]);
  const parts=readOcclusion(visible,isolated,wide,4);
  assert.deepEqual(parts.mask.by,{actor:100,object:50,ground:50});
  assert.equal(parts.mask.hidden,200);assert.equal(parts.mask.shown,200);
  assert.equal(parts.mask.inFrame,400);
  assert.equal(parts.mask.total,(1600-80)*4);assert.equal(parts.mask.out,parts.mask.total-400);
  assert.equal(parts.mask.hiddenRatio,200/parts.mask.total);assert.equal(parts.mask.visibleRatio,200/parts.mask.total);
  assert.equal(parts.mask.outRatio,(parts.mask.total-400)/parts.mask.total);
  // The head includes the mask; the person includes both.
  assert.equal(parts.head.inFrame,700);assert.equal(parts.head.shown,450);assert.equal(parts.head.hidden,250);
  assert.deepEqual(parts.head.by,{actor:150,object:50,ground:50});
  assert.equal(parts.head.total,(2916-108)*4);
  assert.equal(parts.person.inFrame,1000);assert.equal(parts.person.shown,750);assert.equal(parts.person.hidden,250);
  assert.deepEqual(parts.person.by,{actor:150,object:50,ground:50});
  assert.equal(parts.person.total,Math.max(1000,(4141-2*Math.sqrt(4141))*4));
  assert.equal(parts.person.out,parts.person.total-1000);
  assert.deepEqual(parts.held.by,{actor:0,object:0,ground:0});
  assert.equal(parts.held.hidden,0);assert.equal(parts.held.shown,100);
  assert.equal(parts.held.total,100);assert.equal(parts.held.out,0);assert.equal(parts.held.visibleRatio,1);
  // Quantisation noise inside the two-sigma margin never reports a crop.
  const noisy=stack([[M,100],[N,9900]]);
  const flat=readOcclusion(isolated,isolated,noisy,4);
  assert.equal(flat.mask.total,400);assert.equal(flat.mask.out,0);assert.equal(flat.mask.visibleRatio,1);
  const loud=stack([[M,130],[N,9870]]);
  assert(readOcclusion(isolated,isolated,loud,4).mask.out>0);
  assert.throws(()=>readOcclusion(visible,isolated.slice(0,12),wide,4));
  assert.throws(()=>readOcclusion(visible,isolated,wide,0));
  assert.throws(()=>readOcclusion(visible,isolated,null,4));
});

test('diagnosis separates occlusion from cropping and only flags the parts a plan frames',()=>{
  const parts=()=>({
    person:{total:100,inFrame:100,shown:95,hidden:5,out:0,by:{actor:5,object:0,ground:0},visibleRatio:.95,hiddenRatio:.05,outRatio:0},
    mask:{total:100,inFrame:60,shown:48,hidden:12,out:40,by:{actor:9,object:3,ground:0},visibleRatio:.48,hiddenRatio:.12,outRatio:.40},
    head:{total:100,inFrame:60,shown:48,hidden:12,out:40,by:{actor:9,object:3,ground:0},visibleRatio:.48,hiddenRatio:.12,outRatio:.40},
    held:{total:0,inFrame:0,shown:0,hidden:0,out:0,by:{actor:0,object:0,ground:0},visibleRatio:0,hiddenRatio:0,outRatio:0}
  });
  const wide=occlusionSummary('wide',parts(),{mask:true,held:false});
  assert.equal(wide.level,'warn');
  assert.deepEqual(wide.issues.map(i=>i.part+':'+i.kind),['mask:out','mask:hidden']);
  assert.equal(wide.hidden,.12);assert.equal(wide.out,.40);
  // A close-up only frames the mask (or the bare head) and may crop the body.
  const detail=occlusionSummary('detail',parts(),{mask:true,held:false});
  assert.deepEqual(detail.issues.map(i=>i.part+':'+i.kind),['mask:out','mask:hidden']);
  assert.deepEqual(occlusionIssues('detail',parts(),{mask:false,held:false}).map(i=>i.part+':'+i.kind),['head:out','head:hidden']);
  // The body and held props are out of focus for a close-up.
  const body=parts();body.person.hidden=20;body.person.hiddenRatio=.2;body.person.shown=75;
  body.held={...body.person,total:100,out:100,outRatio:1,hidden:0,hiddenRatio:0,shown:0,visibleRatio:0};
  assert(occlusionIssues('detail',body,{mask:true,held:true}).every(i=>i.part==='mask'));
  // An action shot frames held props and the body, cropping the face on purpose.
  const action=occlusionIssues('action',body,{mask:true,held:true}).map(i=>i.part+':'+i.kind);
  assert(action.includes('held:out')&&action.includes('person:hidden'));
  assert(!action.some(i=>i.startsWith('mask'))&&!action.some(i=>i==='person:out'));
  // A top-down layout cannot see the face, but still checks people and props.
  assert.deepEqual(occlusionIssues('layout',parts(),{mask:true}).map(i=>i.part+':'+i.kind),[]);
  assert(occlusionIssues('layout',body,{mask:true,held:true}).some(i=>i.part==='person'&&i.kind==='hidden'));
  assert(occlusionIssues('layout',body,{mask:true,held:true}).some(i=>i.part==='held'&&i.kind==='out'));
  // Side and low plans frame the body; the face and props are not flagged.
  for(const id of ['profile','low']){
    assert.deepEqual(occlusionIssues(id,parts(),{mask:true,held:true}),[]);
    const out=parts();out.person.out=20;out.person.outRatio=.2;
    assert.deepEqual(occlusionIssues(id,out,{mask:true,held:true}).map(i=>i.part+':'+i.kind),['person:out']);
  }
  // The backpack close-up frames the pack, so the cropped body is not flagged.
  const pack=parts();pack.person.out=60;pack.person.outRatio=.6;
  assert.deepEqual(occlusionIssues('pack',pack,{mask:true,held:true}),[]);
  pack.person.hidden=20;pack.person.hiddenRatio=.2;
  assert.deepEqual(occlusionIssues('pack',pack,{mask:true,held:true}).map(i=>i.part+':'+i.kind),['person:hidden']);
  const cropped=parts();cropped.person.out=70;cropped.person.outRatio=.7;cropped.person.hidden=0;cropped.person.hiddenRatio=0;
  cropped.person.total=100;cropped.person.shown=30;cropped.mask.out=0;cropped.mask.outRatio=0;cropped.mask.hidden=0;cropped.mask.hiddenRatio=0;
  assert.deepEqual(occlusionIssues('detail',cropped,{mask:true}).map(i=>i.part+':'+i.kind),[]);
  assert.equal(occlusionSummary('detail',cropped,{mask:true}).level,'ok');
  const clean=parts();clean.mask.hidden=0;clean.mask.hiddenRatio=0;clean.person.hidden=0;clean.person.hiddenRatio=0;clean.mask.out=0;clean.mask.outRatio=0;
  assert.equal(occlusionSummary('wide',clean,{mask:true}).level,'ok');
  assert.equal(occlusionSummary('wide',clean,{mask:false,held:false}).level,'ok');
  // Tiny samples are ignored.
  const tiny=parts();tiny.mask.total=10;tiny.mask.hiddenRatio=1;tiny.mask.outRatio=1;tiny.person.hidden=0;tiny.person.hiddenRatio=0;
  assert.deepEqual(occlusionIssues('wide',tiny,{mask:true}),[]);
  assert.equal(occlusionScore('wide',null),Infinity);
  assert(occlusionScore('wide',cropped,{mask:true})>occlusionScore('detail',cropped,{mask:true}));
  assert.equal(occlusionParts.mask,'面罩');assert.equal(occlusionParts.head,'头部');assert.equal(blockerNames.actor,'另一人物');
});

test('shifted legacy cameras use the WebGL divisor and widen about the exported frame centre',()=>{
  const camera={yaw:0,pitch:0,span:1000,target:[0,0,0],oblique:[.25,-.1,.001],focal:0};
  const point=[200,0,500];
  const before=json(camera);
  for(const focal of [0,50]){
    const view={...camera,focal},[x,y,q]=projection(view);
    const p=gateView(view,1)(point);
    assert.equal(p.x,x+.4/(1-500*q));
    assert.equal(p.y,y);
    if(!focal)assert.equal(p.x,1.05,'point is past the right edge');
    const wide=wideCamera(view,2);
    assert.equal(projection(wide)[2],q);
    assert.deepEqual(gateView(wide,1)(point),{front:true,x:p.x/2,y:p.y/2});
  }
  assert.equal(json(camera),before);
});

test('the wider isolated gate keeps the same eye and perspective divisor for both projection types',()=>{
  for(const focal of [0,24,50,135]){
    const camera={yaw:.5,pitch:.2,roll:.1,span:1200,target:[120,900,-40],focal,aspect:'4:5'};
    const k=2.5,wide=wideCamera(camera,k);
    assert.equal(wide.span,1200*k);
    assert.equal(wide.focal,focal?focal/k:0);
    assert.equal(wide.yaw,camera.yaw);assert.equal(wide.pitch,camera.pitch);assert.deepEqual(wide.target,camera.target);
    const a=projection(camera),b=projection(wide);
    assert.equal(b[2],a[2]);
    const view=gateView(camera,.8),wideView=gateView(wide,.8);
    const p=[420,1500,260];
    const n=view(p),wn=wideView(p);
    assert(Math.abs(wn.x-n.x/k)<1e-9 && Math.abs(wn.y-n.y/k)<1e-9);
  }
  // Matches the shader formula used by the renderer.
  const camera={yaw:-.7,pitch:.33,roll:0,span:1500,target:[10,800,20],focal:50};
  const [x,y,z]=cameraAxes(camera),p=[300,1300,-200],ratio=1.5;
  const d=p.map((v,i)=>v-camera.target[i]);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const w=1-dot(d,z)*projection(camera)[2];
  const ndc=gateView(camera,ratio)(p);
  assert(Math.abs(ndc.x-dot(d,x)*2/(ratio*camera.span*w))<1e-9);
  assert(Math.abs(ndc.y-dot(d,y)*2/(camera.span*w))<1e-9);
  assert.equal(gateView(camera,ratio)([10,800,20]).x,0);
  assert.equal(gateView(camera,ratio)([10,800,20]).y,0);
  assert.throws(()=>gateView(camera,0));
});

test('the wide factor covers the subject envelope and caps extreme or behind-camera cases',()=>{
  const camera={yaw:0,pitch:0,roll:0,span:1000,target:[0,0,0],focal:50};
  const inside=[[-100,-100,-100],[100,100,100]];
  assert.equal(wideScale(inside,camera,1),1.08);
  const edge=[[500,0,0]];
  assert.equal(wideScale(edge,camera,1),1.08);
  const far=[[800,0,0]];
  assert.equal(wideScale(far,camera,1),800*2/1000*1.06);
  assert.equal(wideScale([[0,0,5000]],camera,1),WIDE_LIMIT);
  assert.equal(wideScale([],camera,1),1.08);
  const corners=subjectCorners([
    {actor:{id:'a'},transform:xf(),model:{nodes:[{name:'Body',t:xf(),data:{Body:{v:new Float32Array([-50,0,-20,50,1800,20])}}}]}},
    {actor:{id:'b'},transform:xf(),model:{nodes:[{name:'Body',t:xf(),data:{Body:{v:new Float32Array([-900,0,-900,900,10,900])}}}]}},
    {object:{id:'o',parent:{actor:'a'}},transform:xf([400,0,0]),model:{nodes:[{name:'Box',t:xf(),data:{Box:{v:new Float32Array([-10,0,-10,10,20,10])}}}]}}
  ],'a');
  assert.equal(corners.length,16);
  const actor=corners.filter(p=>Math.abs(p[0])<300);
  assert.equal(actor.length,8);
  assert(actor.some(p=>Math.abs(p[0]-50)<1e-6)&&actor.some(p=>Math.abs(p[0]+50)<1e-6));
  assert(corners.some(p=>Math.abs(p[0]-400)<1e-6)===false && corners.some(p=>Math.abs(p[0]-410)<1e-6));
  assert.equal(subjectCorners([],'a').length,0);
});

test('angle suggestions only accept nearby turns that measurably reduce the badness',()=>{
  const plan={id:'detail',name:'面罩特写',reason:'',points:[[-100,1600,0],[100,1600,0],[-100,1750,0],[100,1750,0]],
    obstacles:[],yaw:.3,pitch:.1,focal:85,aspect:'4:5'};
  const clean={person:{total:900,inFrame:900,shown:900,hidden:0,out:0,by:{actor:0,object:0,ground:0},visibleRatio:1,hiddenRatio:0,outRatio:0},
    mask:{total:200,inFrame:200,shown:200,hidden:0,out:0,by:{actor:0,object:0,ground:0},visibleRatio:1,hiddenRatio:0,outRatio:0},
    held:{total:0,inFrame:0,shown:0,hidden:0,out:0,by:{actor:0,object:0,ground:0},visibleRatio:0,hiddenRatio:0,outRatio:0}};
  const blocked={...clean,mask:{...clean.mask,shown:100,hidden:100,hiddenRatio:.5,visibleRatio:.5,by:{actor:100,object:0,ground:0}}};
  const flags={mask:true,held:false};
  assert.equal(suggestAngle(plan,{},()=>clean,flags),null);
  const seen=[];
  const better=composePlan(plan,{turn:15}).camera;
  const found=suggestAngle(plan,{},camera=>{
    seen.push(camera.yaw);
    return Math.abs(camera.yaw-better.yaw)<1e-6?clean:blocked;
  },flags);
  assert(found);
  assert.equal(found.key,'turn');assert.equal(found.delta,15);
  assert(Math.abs(found.options.turn-15)<1e-9);
  assert(seen.length>1);
  // Turning the other way is worse; a trial that crops the mask is not accepted.
  const cropped={...clean,mask:{...clean.mask,shown:20,out:180,outRatio:.9,visibleRatio:.1}};
  assert.equal(suggestAngle(plan,{},()=>cropped,flags),null);
  // Tilt suggestions respect the pitch bounds.
  const high={...plan,pitch:80*deg};
  assert.equal(suggestAngle(high,{},camera=>camera.pitch<high.pitch-1e-6?clean:blocked,flags)?.delta,-10);
  assert.equal(suggestAngle(high,{tilt:10},()=>blocked,flags),null);
  assert.throws(()=>suggestAngle(plan,{},null,flags));
});

test('plans on real scenes still frame every point and the occlusion pass matches layer types',()=>{
  const session=createSession(),doc=newProject();
  const layers=session.layers(doc,true);
  const plans=shotPlans(layers,doc.active);
  assert.equal(plans.length,4);
  const corners=subjectCorners(layers,doc.active);
  assert(corners.length>=8);
  const {camera}=composePlan(plans[1]);
  const view=gateView(camera,4/5);
  // The detail plan frames the head envelope; the body corners may exceed it.
  for(const p of plans[1].points){
    const ndc=view(p);
    assert(ndc.front && Math.abs(ndc.x)<1 && Math.abs(ndc.y)<1);
  }
  const k=wideScale(corners,camera,4/5);
  assert(k>=1.08 && k<=WIDE_LIMIT);
  const pass=occlusionPass(doc.active);
  const layer=layers[0];
  const colors=new Set(layer.model.nodes.slice(0,6).map(n=>json(pass.colorFor({layer,n,key:Object.keys(n.data)[0]}))));
  assert([...colors].every(c=>c==='[1,0,0]'||c==='[1,1,0]'||c==='[1,0.5,0]'));
});

// --- Director integration: synthetic offscreen pixels through the UI contract ---
import { loadUI } from './harness.mjs';

function fixture(hash='',timing={}){
  function context(canvas,kind){
    if(kind==='2d'){
      const ctx={drawImage(){},getImageData:(x,y,w,h)=>({data:canvas.__pixels||new Uint8Array(w*h*4)})};
      return new Proxy(ctx,{get:(t,k)=>k in t?t[k]:()=>1});
    }
    const gl={canvas,NO_ERROR:0,getError:()=>0,
      get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}};
    return new Proxy(gl,{get:(t,k)=>k in t?t[k]:()=>1});
  }
  return loadUI(process.env.STUDIO_HTML||'dist/FitStudio_V5.html',context,hash,timing);
}
const wrap=a=>((a+180)%360+360)%360-180;

// Scripted pixels: the wide candidate loses half its mask to another actor at
// the default yaw, the detail candidate is cropped by half, and turning the
// wide candidate by 15 degrees clears the blocker.
function syntheticStudio(app){
  const plans=shotPlans(app.stageLayers,app.doc.active,app.tools.showPart);
  const base=composePlan(plans[0]).camera;
  let last=null,released=0;
  const F=[255,255,0],P=[255,0,0],A=[128,0,0];
  function fill(canvas,rows){
    const n=canvas.width*canvas.height,data=new Uint8Array(n*4);
    let i=0;
    for(const [color,count] of rows)for(let k=0;k<count&&i<n;k++,i++)data.set([color[0],color[1],color[2],255],i*4);
    canvas.__pixels=data;
  }
  return {
    base,get released(){return released},
    blocked:view=>Math.abs(view.yaw-base.yaw)<.1,
    draw(view,canvas,px,ratio,pass){
      const w=Math.max(1,Math.round(px*Math.min(1,ratio))),h=Math.max(1,Math.round(px/Math.max(1,ratio)));
      canvas.width=w;canvas.height=h;
      if(!pass)return;
      const n=w*h,isDetail=v=>v.focal===85&&v.aspect==='4:5';
      if(!pass.filter){
        last={span:view.span,w,h,detail:isDetail(view)};
        const maskFrac=last.detail?.12:.06,personFrac=.5;
        const mask=Math.round(maskFrac*n),person=Math.round(personFrac*n),hidden=this.blocked(view)?Math.floor(mask/2):0;
        fill(canvas,[[A,hidden],[F,mask-hidden],[P,person]]);
        return;
      }
      const maskFrac=last.detail?.12:.06,personFrac=.5;
      if(view.span>last.span*1.05){
        const k=view.span/last.span,extra=last.detail?2:1,area=(w/last.w)**2,base=last.w*last.h*area*extra/(k*k);
        fill(canvas,[[F,Math.round(maskFrac*base)],[P,Math.round(personFrac*base)]]);
        return;
      }
      fill(canvas,[[F,Math.round(maskFrac*n)],[P,Math.round(personFrac*n)]]);
    },
    release(){released++}
  };
}

test('the director reports hidden and cropped parts, suggests a nearby angle and keeps the project untouched',()=>{
  const {app,$}=fixture();
  const studio=syntheticStudio(app);
  app.compose.prints.shotStudio=()=>studio;
  const snap=()=>json([app.doc,app.renderer.viewState,app.history.historyList,app.session.assetStats()]);
  const before=snap();
  const flag=i=>$('directorChoices').children[i].children[1].children.at(-1);
  const rows=()=>$('directorOcclusionRows').children.map(li=>li.children[1]);
  const nums=text=>[...text.matchAll(/(\d+)%/g)].map(m=>Number(m[1]));
  const near=(values,expected,tol=2)=>{assert.equal(values.length,expected.length);values.forEach((v,i)=>assert(Math.abs(v-expected[i])<=tol,v+' vs '+expected[i]));};
  $('directorOpen').click();
  assert.equal($('directorOcclusion').hidden,false);
  assert.equal($('directorChoices').children.length,4);
  assert.equal(flag(0).textContent,'面罩被挡 50%');assert.equal(flag(0).className,'directorFlag warn');
  assert.match(flag(1).textContent,/^面罩出框 \d+%$/);assert.equal(flag(1).className,'directorFlag warn');
  assert.equal(flag(2).textContent,'遮挡 0% · 出框 0%');
  near(nums(rows()[0]),[50,50,0],0);
  near(nums(rows()[1]),[50,50,0],0);
  near(nums(rows()[2]),[95,5,0],1);
  assert.match($('directorOcclusionNote').textContent,/^面罩被另一人物遮挡 50%。建议水平角 \+15°，预计被挡 0%、出框 0%。$/);
  assert.equal($('directorAngleFix').hidden,false);
  assert.equal($('directorAngleFix').textContent,'采用建议角度：水平角 +15°');
  assert.equal(snap(),before);
  // Applying the suggestion moves only the preview controls.
  const yaw=Number($('directorYaw').value);
  $('directorAngleFix').click();
  assert.equal(Number($('directorYaw').value),wrap(yaw+15));
  assert.equal($('directorOcclusionNote').textContent,'主体在画面内，未见明显遮挡。');
  assert.equal($('directorAngleFix').hidden,true);
  assert.equal(flag(0).textContent,'遮挡 0% · 出框 0%');
  assert.equal(snap(),before);
  // The close-up reports the crop separately and never flags the body crop.
  $('directorChoices').children[1].click();
  assert.equal($('directorOcclusion').hidden,false);
  // Visible counts include the part inside the frame; the cropped half is out.
  near(nums(rows()[0]),[50,0,50],2);
  near(nums(rows()[1]),[50,0,50],2);
  assert.match($('directorOcclusionNote').textContent,/^面罩有 \d+% 超出画幅。附近角度未能改善，可换一个候选机位。$/);
  assert.equal($('directorAngleFix').hidden,true);
  // Comparing with the current camera hides the candidate's panel.
  $('directorOriginal').click();assert.equal($('directorOcclusion').hidden,true);
  $('directorProposed').click();assert.equal($('directorOcclusion').hidden,false);
  // Dragging a slider shows the numbers at once; releasing it settles a suggestion.
  $('directorChoices').children[0].click();
  $('directorReset').click();
  assert.equal($('directorAngleFix').hidden,false);
  $('directorYaw').value=String(Math.round(studio.base.yaw/deg));$('directorYaw').oninput();
  assert.equal($('directorOcclusionNote').textContent,'面罩被另一人物遮挡 50%。松开滑块后可给出角度建议。');
  assert.equal($('directorAngleFix').hidden,true);
  $('directorYaw').onchange();
  assert.equal($('directorAngleFix').hidden,false);
  const settled=Number($('directorYaw').value);
  $('directorAngleFix').click();
  assert.equal(Number($('directorYaw').value),wrap(settled+15));
  // Adopting after the fix is still one undo step.
  $('directorApply').click();
  assert.equal(app.doc.shots.length,1);
  assert(Math.abs(app.doc.shots[0].camera.yaw-wrap(settled+15)*deg)<1e-9);
  assert.equal(studio.released,1);
  assert.equal(app.history.historyList.length,1);
  $('undo').click();
  assert.equal(snap(),before);
});

test('a stale document or closed dialog clears the occlusion panel without leaking measurements',()=>{
  const {app,$}=fixture();
  const studio=syntheticStudio(app);
  app.compose.prints.shotStudio=()=>studio;
  const before=json(app.doc),title=app.doc.title;
  $('directorOpen').click();
  assert.equal($('directorOcclusion').hidden,false);
  app.doc.title='变化';
  app.director.sync();
  assert.equal($('directorOcclusion').hidden,true);
  assert.equal($('directorAngleFix').hidden,true);
  assert.match($('directorStatus').textContent,/已变化/);
  $('directorClose').click();
  assert.equal($('directorOcclusion').hidden,true);
  assert.equal($('directorOcclusionNote').textContent,'');
  app.doc.title=title;
  assert.equal(json(app.doc),before);
});

// --- Export hint rules and print-panel integration ---
import { exportIssues, describeIssue, blockerOf } from '../src/ai/occlusion.js';

test('export hints flag any blocked part, a cropped face, and whole-scene crops only',()=>{
  const base=()=>({
    person:{total:400,inFrame:400,shown:380,hidden:20,out:0,by:{actor:20,object:0,ground:0},visibleRatio:.95,hiddenRatio:.05,outRatio:0},
    mask:{total:100,inFrame:100,shown:100,hidden:0,out:0,by:{actor:0,object:0,ground:0},visibleRatio:1,hiddenRatio:0,outRatio:0},
    head:{total:150,inFrame:150,shown:150,hidden:0,out:0,by:{actor:0,object:0,ground:0},visibleRatio:1,hiddenRatio:0,outRatio:0},
    held:{total:80,inFrame:80,shown:80,hidden:0,out:0,by:{actor:0,object:0,ground:0},visibleRatio:1,hiddenRatio:0,outRatio:0}
  });
  assert.deepEqual(exportIssues(base(),{mask:true,held:true},false),[]);
  // A blocked mask names the blocker in the description.
  const blocked=base();blocked.mask.shown=40;blocked.mask.hidden=60;blocked.mask.hiddenRatio=.6;blocked.mask.by={actor:0,object:60,ground:0};
  const issues=exportIssues(blocked,{mask:true,held:true},false);
  assert.deepEqual(issues.map(i=>i.part+':'+i.kind),['mask:hidden']);
  assert.equal(blockerOf(blocked.mask),'object');
  assert.equal(describeIssue(issues[0],blocked.mask),'面罩被场景物件遮挡 60%');
  // A cropped face is reported; a cropped body or prop only for whole-scene exports.
  const cropped=base();cropped.mask.out=30;cropped.mask.outRatio=.3;
  cropped.person.out=200;cropped.person.outRatio=.5;cropped.person.total=400;
  cropped.held.out=40;cropped.held.outRatio=.5;
  assert.deepEqual(exportIssues(cropped,{mask:true,held:true},false).map(i=>i.part+':'+i.kind),['mask:out']);
  assert.deepEqual(exportIssues(cropped,{mask:true,held:true},true).map(i=>i.part+':'+i.kind).sort(),['held:out','mask:out','person:out']);
  // Without a mask the bare head is the face; held-only crops are ignored alone.
  const bare=base();bare.head.out=20;bare.head.outRatio=.2;
  assert.deepEqual(exportIssues(bare,{mask:false,held:false},false).map(i=>i.part+':'+i.kind),['head:out']);
  assert.deepEqual(exportIssues(cropped,{mask:false,held:false},false).map(i=>i.part+':'+i.kind),[]);
  assert.deepEqual(exportIssues(cropped,{mask:false,held:false},true).map(i=>i.part+':'+i.kind),['person:out']);
  assert.equal(describeIssue({part:'head',kind:'out',ratio:.2},bare.head),'头部有 20% 超出画幅');
  // Tiny samples are ignored and empty input is safe.
  const tiny=base();tiny.mask.total=12;tiny.mask.hiddenRatio=1;tiny.mask.hidden=12;tiny.mask.shown=0;
  assert.deepEqual(exportIssues(tiny,{mask:true,held:true},false),[]);
  assert.deepEqual(exportIssues(null,{mask:true}),[]);
});

// Scripted pixels: the first actor's mask is half hidden while the camera keeps
// its initial yaw; turning away clears it. Other actors are never blocked.
function printStudio(app){
  const yaw0=app.renderer.viewState.yaw,first=app.doc.actors[0].id;
  let last=null,released=0,draws=0;
  const F=[255,255,0],P=[255,0,0],A=[128,0,0];
  function fill(canvas,rows){
    const n=canvas.width*canvas.height,data=new Uint8Array(n*4);
    let i=0;
    for(const [color,count] of rows)for(let k=0;k<count&&i<n;k++,i++)data.set([color[0],color[1],color[2],255],i*4);
    canvas.__pixels=data;
  }
  const activeOf=pass=>{
    for(const id of app.doc.actors.map(a=>a.id))if(pass.colorFor({layer:{actor:{id}},n:{name:'Body'}})[0]>=.9)return id;
    return '';
  };
  return {
    get released(){return released},get draws(){return draws},
    blocked:(view,active)=>active===first&&Math.abs(view.yaw-yaw0)<.05,
    draw(view,canvas,px,ratio,pass){
      draws++;
      const w=Math.max(1,Math.round(px*Math.min(1,ratio))),h=Math.max(1,Math.round(px/Math.max(1,ratio)));
      canvas.width=w;canvas.height=h;
      if(!pass)return;
      const n=w*h,active=activeOf(pass),maskFrac=.06,personFrac=.5;
      if(!pass.filter){
        last={span:view.span,w,h};
        const mask=Math.round(maskFrac*n),person=Math.round(personFrac*n),hidden=this.blocked(view,active)?Math.floor(mask/2):0;
        fill(canvas,[[A,hidden],[F,mask-hidden],[P,person]]);
        return;
      }
      if(view.span>last.span*1.05){
        const k=view.span/last.span,area=(w/last.w)**2,base=last.w*last.h*area/(k*k);
        fill(canvas,[[F,Math.round(maskFrac*base)],[P,Math.round(personFrac*base)]]);
        return;
      }
      fill(canvas,[[F,Math.round(maskFrac*n)],[P,Math.round(personFrac*n)]]);
    },
    release(){released++}
  };
}

test('the print pane shows occlusion rows, updates when the camera settles and releases its studio',()=>{
  const {app,$,click}=fixture();
  const studio=printStudio(app);
  app.compose.prints.shotStudio=()=>studio;
  const snap=()=>json([app.doc,app.history.historyList,app.session.assetStats()]);
  const before=snap(),yaw0=app.renderer.viewState.yaw;
  const text=li=>li.children.length?li.children.map(c=>c.textContent||c).join(' '):li.textContent;
  const rows=()=>$('printOcclusionRows').children.map(text);
  const nums=row=>[...row.matchAll(/(\d+)%/g)].map(m=>Number(m[1]));
  app.compose.open('prints');
  assert.equal($('printOcclusion').hidden,false);
  assert.equal($('printOcclusionRows').children.length,3);
  const maskRow=nums(rows()[0]);
  assert.deepEqual(maskRow,[50,50,0]);
  assert.equal($('printOcclusionRows').children[0].className,'warn');
  assert.equal($('printOcclusionNote').textContent,'面罩被另一人物遮挡 50%。另有 1 项。可到「摄影机位 → 构图建议」换角度。');
  assert(studio.released>=1,'studio should be released after each check');
  assert.equal(snap(),before);
  // Dragging the camera does not measure; settling does.
  const draws=studio.draws;
  app.camera.repaint(true);
  assert.equal(studio.draws,draws);
  app.renderer.viewState.yaw+=1;
  app.camera.repaint();
  assert(studio.draws>draws);
  assert.equal($('printOcclusionNote').textContent,'主体在画面内，未见明显遮挡。');
  assert.equal($('printOcclusionRows').children.length,3);
  assert.deepEqual(nums(rows()[0]),[100,0,0]);
  assert.equal(snap(),before);
  // Whole-scene range lists only actors with issues.
  click('spawn','copy');
  app.renderer.viewState.yaw=yaw0;
  $('printRange').value='scene';$('printRange').onchange();
  assert.equal($('printOcclusion').hidden,false);
  const sceneRows=rows();
  assert.equal(sceneRows.length,2);
  assert.match(sceneRows[0],/^角色 1 · 面罩被另一人物遮挡 50%$/);
  assert.match(sceneRows[1],/^角色 1 · 头部被另一人物遮挡 50%$/);
  assert.equal($('printOcclusionNote').textContent,'整场有遮挡或出框，可到「摄影机位 → 构图建议」换角度。');
  // Sheet modes keep a hint that follows the isolated export cameras.
  app.compose.prints.sheetStudio=()=>sheetStudio();
  $('printMode').value='triptych';$('printMode').onchange();
  assert.equal($('printOcclusion').hidden,false);
  assert.equal($('printOcclusionRows').children.length,3);
  assert.equal($('printOcclusionNote').textContent,'三视图各方向主体完整，未见明显遮挡。');
  $('printMode').value='list';$('printMode').onchange();
  assert.equal($('printOcclusion').hidden,true);
  $('printMode').value='shot';$('printMode').onchange();
  assert.equal($('printOcclusion').hidden,false);
  // Closing the panel clears the hint and leaves the project untouched.
  app.compose.close();
  assert.equal($('printOcclusion').hidden,true);
  assert.equal($('printOcclusionNote').textContent,'');
  assert.equal(app.doc.actors.length,2);
  assert.equal(app.history.historyList.length,1);
});

test('the print hint survives missing pixels and never leaks a failed check',()=>{
  const {app,$}=fixture();
  let released=0;
  app.compose.prints.shotStudio=()=>({draw(){},release(){released++}});
  app.compose.open('prints');
  assert.equal($('printOcclusion').hidden,true);
  assert(released>=1,'a studio without pixels must still be released');
  const afterOpen=released;
  app.compose.prints.shotStudio=()=>({draw(){throw Error('显卡失败')},release(){released++}});
  app.camera.repaint();
  assert.equal($('printOcclusion').hidden,true);
  assert(released>afterOpen,'a failed draw must still release its studio');
  assert.equal(app.history.historyList.length,0);
});

import { subjectEnvelope } from '../src/ai/occlusion.js';

test('export occlusion flags off-frame, behind-camera, tiny subjects and empty scopes instead of falsely reporting clear',()=>{
  const zero={total:0,inFrame:0,shown:0,hidden:0,out:0,by:{actor:0,object:0,ground:0},visibleRatio:0,hiddenRatio:0,outRatio:0};
  const emptyParts={person:{...zero},mask:{...zero},head:{...zero},held:{...zero}};
  const cam={yaw:0,pitch:0,roll:0,span:2090,target:[0,900,0],focal:0};
  const farCorners=[5940,6040].flatMap(x=>[0,1800].flatMap(y=>[-100,100].map(z=>[x,y,z])));
  const farEnv=subjectEnvelope(farCorners,cam,1);
  assert.equal(farEnv.outside,true);
  assert.equal(farEnv.behind,false);
  const farIssues=exportIssues(emptyParts,{},true,farEnv);
  assert.equal(farIssues[0].part,'person');
  assert.equal(farIssues[0].kind,'out');
  assert.equal(farIssues[0].ratio,1);
  assert.equal(describeIssue(farIssues[0],emptyParts.person),'人物有 100% 超出画幅');

  // Empty corners (no visible geometry in export range).
  const noEnv=subjectEnvelope([],cam,1);
  assert.equal(noEnv.empty,true);
  assert.equal(exportIssues(emptyParts,{},false,noEnv)[0].kind,'empty');
  assert.equal(describeIssue({part:'person',kind:'empty'},emptyParts.person),'当前导出范围没有可见模型');

  // Behind a perspective camera.
  const persp={yaw:0,pitch:0,roll:0,span:1000,target:[0,900,0],focal:24};
  const behindCorners=[-50,50].flatMap(x=>[850,950].flatMap(y=>[3000,3100].map(z=>[x,y,z])));
  const behindEnv=subjectEnvelope(behindCorners,persp,1);
  assert.equal(behindEnv.behind,true);
  const behindIssues=exportIssues(emptyParts,{},false,behindEnv);
  assert.equal(behindIssues[0].kind,'behind');
  assert.equal(describeIssue(behindIssues[0],emptyParts.person),'人物位于镜头后方，未进入画幅');

  // Inside the gate but too small to measure reliably (< 24 pixels).
  const tinyParts={...emptyParts,person:{...zero,total:10,inFrame:10,shown:10,visibleRatio:1}};
  const inEnv=subjectEnvelope([[-50,850,-50],[50,950,50]],{...cam,span:36000},1);
  assert.equal(inEnv.outside,false);
  assert.equal(inEnv.behind,false);
  const tinyIssues=exportIssues(tinyParts,{},false,inEnv);
  assert.equal(tinyIssues[0].kind,'tiny');
  assert.equal(describeIssue(tinyIssues[0],tinyParts.person),'人物在画面中占比过小，无法判断遮挡');
});

test('export occlusion matches export filters for single-actor and floor toggle',()=>{
  const {app,$,click}=fixture();
  click('spawn','copy');
  const seen=[];
  app.compose.prints.shotStudio=cfg=>{
    seen.push({range:cfg?.range,floor:cfg?.floor});
    const hasFloor=cfg?.floor!==false;
    const isScene=cfg?.range==='scene';
    return {
      layers:app.stageLayers.filter(l=>(hasFloor||!l.ground)&&(isScene||l.ground||l.actor?.id===app.doc.active)),
      draw(view,canvas,px,ratio,pass){
        const w=Math.max(1,Math.round(px*Math.min(1,ratio))),h=Math.max(1,Math.round(px/Math.max(1,ratio)));
        canvas.width=w;canvas.height=h;
        const n=w*h,data=new Uint8Array(n*4);
        const hidden=!pass?.filter&&hasFloor?300:0;
        let i=0;
        for(const [c,count] of [[G,hidden],[P,1000-hidden]])for(let k=0;k<count&&i<n;k++,i++)data.set([c[0],c[1],c[2],255],i*4);
        canvas.__pixels=data;
      },
      release(){}
    };
  };
  app.compose.open('prints');
  $('printRange').value='actor';$('printRange').onchange();
  assert.equal(seen.at(-1).range,'actor');
  assert.equal(seen.at(-1).floor,true);
  assert.match($('printOcclusionNote').textContent,/地面遮挡 30%/);
  $('useFloor').checked=false;$('useFloor').onchange();
  assert.equal(seen.at(-1).floor,false);
  assert.equal($('printOcclusionNote').textContent,'主体在画面内，未见明显遮挡。');
  $('printMode').value='passes';$('printMode').onchange();
  assert.equal(seen.at(-1).floor,false);
  $('printMode').value='depth';$('printMode').onchange();
  assert.equal($('printOcclusion').hidden,false);
  $('printMode').value='idmap';$('printMode').onchange();
  assert.equal($('printOcclusion').hidden,false);
});

function sheetStudio(cropYaw=null){
  let released=0,draws=0,last=null;
  const F=[255,255,0],P=[255,0,0];
  function fill(canvas,rows){
    const n=canvas.width*canvas.height,data=new Uint8Array(n*4);
    let i=0;
    for(const [color,count] of rows)for(let k=0;k<count&&i<n;k++,i++)data.set([color[0],color[1],color[2],255],i*4);
    canvas.__pixels=data;
  }
  return {
    get released(){return released},get draws(){return draws},
    draw(view,canvas,px,ratio,pass){
      draws++;
      const w=Math.max(1,Math.round(px*Math.min(1,ratio))),h=Math.max(1,Math.round(px/Math.max(1,ratio)));
      canvas.width=w;canvas.height=h;
      if(!pass)return;
      const n=w*h,mask=Math.round(.08*n),person=Math.round(.55*n);
      const cropped=cropYaw!=null&&Math.abs(view.yaw-cropYaw)<.05;
      if(!pass.filter){
        last={span:view.span,w,h};
        fill(canvas,[[F,mask],[P,cropped?Math.floor(person/2):person]]);
        return;
      }
      if(view.span>last.span*1.05){
        const k=view.span/last.span,area=(w/last.w)**2,base=last.w*last.h*area/(k*k);
        fill(canvas,[[F,Math.round(.08*base)],[P,Math.round(.55*base)]]);
        return;
      }
      fill(canvas,[[F,mask],[P,cropped?Math.floor(person/2):person]]);
    },
    release(){released++}
  };
}

test('triptych and card hints follow isolated sheet cameras and flag a cropped direction',()=>{
  const {app,$}=fixture();
  const studio=sheetStudio(Math.PI/2);
  const seen=[];
  app.compose.prints.sheetStudio=(layers,include)=>{seen.push({layers,include});return studio};
  const before=json([app.doc,app.history.historyList,app.renderer.viewState]);
  app.compose.open('prints');
  $('printMode').value='triptych';$('printMode').onchange();
  assert.equal($('printOcclusion').hidden,false);
  assert.equal($('printOcclusionRows').children.length,3);
  assert.match($('printOcclusionRows').children[0].textContent,/^正面 · /);
  assert.match($('printOcclusionRows').children[1].textContent,/^右视 · /);
  assert.equal($('printOcclusionRows').children[1].className,'warn');
  assert.match($('printOcclusionNote').textContent,/三视图有方向被挡或出框/);
  assert.equal(studio.released,1,'all three directions share one upload');
  assert.equal(studio.draws,6,'each direction needs only the regular and wider isolated gates');
  assert.equal(seen[0].layers.length,1);
  assert.equal(seen[0].layers[0].actor.id,app.doc.active);
  assert.equal(json([app.doc,app.history.historyList,app.renderer.viewState]),before);
  app.compose.syncView();
  assert.equal(seen.length,1,'moving the main camera does not change isolated sheets');
  $('costume').value='base';$('costume').onchange();
  assert.equal($('printOcclusion').hidden,false);
  assert.equal(studio.released,2);
  $('printMode').value='card';$('printMode').onchange();
  assert.equal(studio.released,4,'card releases once per row');
  assert.equal($('printOcclusionRows').children.length,6);
  assert.match($('printOcclusionRows').children[0].textContent,/^基础体型 · 正面/);
  assert.match($('printOcclusionRows').children[3].textContent,/^当前穿戴 · 正面/);
  assert.match($('printOcclusionNote').textContent,/人物卡/);
  $('printMode').value='list';$('printMode').onchange();
  assert.equal($('printOcclusion').hidden,true);
});

test('equipment silhouettes distinguish empty, thin, edge-touching and well-framed views in output pixels',()=>{
  const data=new Uint8Array(40*20*4);
  const read=(scale=1)=>gearFootprint(data,40,20,40*scale,20*scale);
  assert.match(read().issue,/未检出/);
  for(let y=2;y<18;y++)data[(40*y+10)*4]=255;
  assert.match(read().issue,/过小/);
  assert.deepEqual(read(4),{issue:'',width:4,height:64});
  for(let y=2;y<18;y++)for(let x=10;x<32;x++)data[(40*y+x)*4]=255;
  assert.deepEqual(read(3),{issue:'',width:66,height:48});
  data[(40*9+39)*4]=255;
  assert.match(read().issue,/贴边/);
  assert.throws(()=>gearFootprint(undefined,40,20,40,20));
});

function gearStudio(app){
  const log={layers:[],uploads:[],draws:[],released:0,fail:false};
  const prints=app.compose.prints,dressed=prints.dressedLayer;
  prints.dressedLayer=a=>{log.layers.push(a.id);return dressed(a)};
  prints.sheetStudio=([layer],include)=>{
    const owners=new Set();
    for(const n of layer.model.nodes)for(const key of Object.keys(n.data)){
      if(include({n,key,layer}))owners.add(ownerOf(n,key));
    }
    log.uploads.push([layer.actor.id,...owners]);
    return {
      draw(view,canvas,px,ratio,pass){
        if(log.fail)throw Error('simulated device failure');
        log.draws.push([view,px,ratio,pass.kind]);
        canvas.width=64;canvas.height=64;
        const data=new Uint8Array(64*64*4);
        if(view.yaw!==Math.PI/2)for(let y=12;y<52;y++)for(let x=16;x<48;x++)data[(y*64+x)*4]=255;
        canvas.__pixels=data;
      },
      release(){log.released++}
    };
  };
  return log;
}

test('single gear checks follow selection, page layout and view order, release on failure and leave no old warnings',()=>{
  const {app,$}=fixture('#shots'),log=gearStudio(app);
  const snap=()=>json([app.doc,app.renderer.viewState,app.session.assetStats(),app.history.historyList]);
  const initial=snap(),prints=app.compose.prints;
  const change=(id,value)=>{$(id).value=value;$(id).onchange()};
  const lines=()=>$('printOcclusionRows').children;
  app.compose.open('prints');
  change('printMode','item');
  assert.equal(lines().length,1);assert.match(lines()[0].textContent,/透视 · 约 .*px/);
  assert.equal(log.draws[0][0].focal,50);
  const row=inventory(app.doc).find(r=>r.slot==='mask');
  change('printItem',row.id);
  assert.deepEqual(log.uploads.at(-1),[app.doc.active,'mask']);
  assert($('printOcclusionNote').textContent.includes(row.name));
  change('printMode','itemViews');
  assert.equal(lines().length,3);
  assert.equal(lines()[1].className,'warn');
  assert.match(lines()[1].textContent,/右视 · 未检出轮廓/);
  change('view2','front');
  assert.equal(lines().length,0);assert.match($('printOcclusionNote').textContent,/重复/);
  change('view2','top');change('paging','split');
  assert.match(lines()[1].textContent,/俯视/);
  const plan=gearPlan(prints.dressedLayer(app.doc.actors.find(a=>a.id===app.doc.active)),row,prints.options());
  assert.equal(json(log.draws.slice(-3).map(d=>d[0])),json(plan.views));
  assert.equal(log.draws.at(-1)[2],plan.ratio);
  const draws=log.draws.length;
  app.compose.syncView();assert.equal(log.draws.length,draws);
  log.fail=true;prints.refreshOcclusion();
  assert.equal(lines().length,0);
  assert.match($('printOcclusionNote').textContent,/无法检查/);
  assert.equal(log.released,log.uploads.length);
  change('printMode','list');assert($('printOcclusion').hidden);
  assert.equal(snap(),initial);
});

test('scene atlas checks the first wearer once per item, preserves inventory order and uses the last page scale',()=>{
  const {app,$}=fixture('#shots');
  app.compose.open('prints');
  $('printMode').value='atlas';$('printMode').onchange();
  const before=json([app.doc,app.renderer.viewState,app.history.historyList]);
  assert.equal($('printOcclusionRows').children.length,inventory(app.doc).length);
  const log=gearStudio(app);
  $('px').value=640;
  $('printRange').value='scene';$('printRange').onchange();
  const rows=inventory(app.doc,true),lines=$('printOcclusionRows').children;
  assert.equal(rows.length,13);assert.equal(lines.length,rows.length);
  assert.equal(log.layers.length,2);
  assert.equal(log.uploads.length,rows.length);
  assert.equal(log.released,rows.length);
  assert.equal(log.draws.length,4*rows.length);
  assert(log.draws.every(d=>d[3]==='silhouette'));
  const wanted=rows.map(r=>[r.uses[0].actor,r.uses[0].owner]);
  assert.equal(json(log.uploads.sort()),json(wanted.sort()));
  for(const [i,row] of rows.entries()){
    assert(lines[i].textContent.startsWith('第 '+(i<8?1:2)+' 页 · '+row.name));
    assert.match(lines[i].textContent,/右视 未检出轮廓/);
  }
  const first=atlasPage(640,13,0),last=atlasPage(640,13,8);
  assert.equal(first.h,640);assert.equal(last.w,640);
  assert.equal(log.draws[0][1],Math.round(first.tw));
  assert.equal(log.draws.at(-1)[1],Math.round(last.tw));
  assert.equal(json([app.doc,app.renderer.viewState,app.history.historyList]),before);
});

test('atlas yields between equipment items and discards stale work on range changes, JSON or close',()=>{
  const queue=[];
  const {app,$}=fixture('#shots',{requestAnimationFrame:fn=>queue.push(fn)});
  const frame=()=>queue.splice(0).forEach(fn=>fn());
  const log=gearStudio(app);
  const change=(id,value)=>{$(id).value=value;$(id).onchange()};
  app.compose.open('prints');
  change('printMode','atlas');
  frame();
  assert.match($('printOcclusionNote').textContent,/0 \/ 7 件/);
  frame();
  assert.equal(log.released,1);
  assert.equal(log.draws.length,4);
  change('printRange','scene');
  frame();
  assert.match($('printOcclusionNote').textContent,/0 \/ 13 件/);
  assert.equal(log.released,1,'the old job cannot draw another item');
  frame();
  assert.equal(log.released,2);
  change('printMode','list');
  frame();
  assert.equal(log.released,2);
  assert.equal($('printOcclusion').hidden,true);
  change('printMode','atlas');frame();frame();
  app.compose.close();frame();
  assert.equal(log.released,3);
  assert.equal($('printOcclusionNote').textContent,'');
  assert.equal($('printOcclusion').attributes['aria-busy'],'false');
  assert.equal(queue.length,0);
});

test('director computes angle suggestions when change fires before rAF or a select control changes',()=>{
  const {app,$}=fixture();
  const studio=syntheticStudio(app);
  app.compose.prints.shotStudio=()=>studio;
  $('directorOpen').click();
  $('directorChoices').children[0].click();
  $('directorReset').click();
  const baseYaw=Math.round(studio.base.yaw/deg);
  // Keyboard / fast release: oninput + onchange fire synchronously before the next rAF.
  $('directorYaw').value=String(baseYaw);
  $('directorYaw').oninput();
  $('directorYaw').onchange();
  assert.equal($('directorAngleFix').hidden,false,'keyboard/fast change must settle an angle suggestion');
  assert.match($('directorOcclusionNote').textContent,/建议水平角 \+15°/);
  // Select change (lens): must settle automatically without a slider mouseup.
  $('directorLens').value='35';
  $('directorLens').onchange();
  assert.equal($('directorAngleFix').hidden,false,'lens select change must settle an angle suggestion');
  assert.match($('directorOcclusionNote').textContent,/建议水平角 \+15°/);
});

test('triptych and card plans keep the same orthographic cameras the exporter uses',()=>{
  const session=createSession(), doc=newProject(), actor=doc.actors[0];
  const worn=session.isolated(actor,{...actor.state,guide:true,tape:false,separateParts:true});
  const raw=session.isolated(actor,baseFigure(actor.state));
  const plan=triptychPlan(worn,p=>!p.n.measure,{mode:'triptych',px:2200,views:['front','right','back'],split:false,labels:true});
  assert.equal(plan.views.length,3);
  assert.deepEqual(plan.views.map(v=>[v.yaw,v.pitch,v.focal]),[[0,0,0],[Math.PI/2,0,0],[Math.PI,0,0]]);
  assert.equal(plan.views[0].span,plan.views[2].span);
  const card=cardPlan(raw,worn,{px:2200});
  assert.equal(card.rows.length,2);
  assert.equal(card.rows[0].views.length,3);
  assert.equal(card.rows[1].views[0].span,card.span);
});
