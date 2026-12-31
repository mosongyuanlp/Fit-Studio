// Only injected into Browser_Check.html, run in a disposable scene.
(async function verifyBrowser() {
  const $=id=>document.getElementById(id);
  const lab=$('lab'), app=window.fitLab;
  const practice=$('labPractice');
  $('sidebar').prepend(practice);
  lab.showModal();
  function status(state,text){$('labState').dataset.state=state;$('labState').textContent=text}
  function log(s){$('labLog').textContent+=s+'\n'}
  function requireOK(condition,label){if(!condition)throw Error(label);log('✓  '+label)}
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const click=s=>document.querySelector(s).click();
  $('labClose').onclick=()=>lab.close();
  $('labReturn').onclick=()=>lab.showModal();
  lab.onclose=()=>{practice.hidden=false;$('sidebar').scrollTop=0;window.scrollTo(0,0)};
  lab.oncancel=e=>{if($('labRun').disabled)e.preventDefault()};
  try{
    requireOK(app,'编辑器启动与着色器编译');
    const canvas=app.renderer.cv;
    const gl=canvas.getContext('webgl2');
    requireOK(gl && !gl.isContextLost(),'WebGL 2 上下文');
    const debug=gl.getExtension('WEBGL_debug_renderer_info');
    $('labHardware').textContent=(debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'浏览器未公开渲染器名称')+
      '\n窗口 '+innerWidth+' × '+innerHeight+'　像素比 '+devicePixelRatio+'　设备触点 '+navigator.maxTouchPoints;
    await frame();
    click('[data-tab=figure]');
    click('[data-neck="-22"]');
    requireOK(app.engine.roots.fit.neckProfile.delta===-22,'短颈预设写入几何');
    click('#undo');
    requireOK(app.state.shape.neckDelta===-12,'撤销恢复默认颈长');
    click('[data-tab=scene]');
    click('[data-spawn=M]');
    await frame();
    requireOK(app.layers.length===2 && app.layers[0].model!==app.layers[1].model,'双人独立图层');
    app.renderer.draw(480,360);
    const buf=new Uint8Array(480*360*4);
    gl.readPixels(0,0,480,360,gl.RGBA,gl.UNSIGNED_BYTE,buf);
    requireOK(gl.getError()===gl.NO_ERROR,'绘制与读取画布');
    let dark=0;
    for(let i=0;i<buf.length;i+=4)if(buf[i]+buf[i+1]+buf[i+2]<485)dark++;
    requireOK(dark>120 && dark<165000,'画面包含可见前景与背景');
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    requireOK(png?.size>900,'PNG 编码');
    const file=app.session.save(app.doc,{group:true,camera:app.renderer.viewState});
    const restored=app.session.load(JSON.parse(JSON.stringify(file)));
    requireOK(restored.group && restored.doc.actors.length===2 && restored.doc.active===app.doc.active,'项目重载');
    app.doc=restored.doc;
    app.camera.rebuild();
    app.camera.frame('scene','front');
    status('ok','基础通过');
    const sample=app.session.save(app.doc,{group:true,camera:app.renderer.viewState});
    $('labActions').hidden=false;
    $('labRun').onclick=async()=>{
      for(const id of ['labRun','labTouch','labClose'])$(id).disabled=true;
      status('busy','四人测试中');
      $('labResult').textContent='请保持页面可见，正在对比同一组视角…';
      try{
        await frame();
        app.saves.openProject(sample,false);
        const r=await measureFour(app);
        $('labResult').textContent=`四人 · ${Math.round(r.triangles).toLocaleString()} 个三角面\n`+
          `完整预览 ${r.fullSize}　${r.full.medianMs} ms\n拖动提速 ${r.movingSize}　${r.moving.medianMs} ms\n`+
          '各取 8 次绘制及像素读回耗时的中位数。数值越低越快，不代表实际帧率。';
        status('ok','四人测试完成');
      }catch(error){
        $('labResult').textContent=error.message;
        status('error','四人检查失败');
      }finally{
        for(const id of ['labRun','labTouch','labClose'])$(id).disabled=false;
      }
    };
    // Only trusted touch input that actually changes the view/pose can
    // complete these steps. Mouse input and scripted events do not count.
    const fingers=new Set(), passed=new Set();
    const labels=['单指拖空白处旋转','双指张合缩放','拖动关节点摆姿'];
    const stage=$('stage');
    let start;
    function report(){
      $('labTouchCount').textContent=`触屏实测 ${passed.size} / 3`;
      $('labSteps').textContent=labels.map((v,i)=>(passed.has(i)?'✓  ':'○  ')+v).join('\n');
    }
    $('labTouch').onclick=()=>{
      app.saves.openProject(sample,false);
      app.compose.close();
      app.joints.show(true);
      fingers.clear();passed.clear();report();
      lab.close();
    };
    stage.addEventListener('pointerdown',e=>{
      if(!e.isTrusted || e.pointerType!=='touch' || !$('labSteps').textContent || lab.open)return;
      if(e.target!==canvas && !e.target.dataset.joint)return;
      const {yaw,pitch,span}=app.renderer.viewState;
      if(!fingers.size)start={yaw,pitch,span,joint:e.target.dataset.joint,pose:JSON.stringify(app.state.joints)};
      fingers.add(e.pointerId);
      if(fingers.size===2)start.span=span;
    },true);
    stage.addEventListener('pointermove',e=>{
      if(!e.isTrusted || !fingers.has(e.pointerId))return;
      const {yaw,pitch,span}=app.renderer.viewState;
      const n=passed.size;
      if(fingers.size===2 && Math.abs(span/start.span-1)>.05)passed.add(1);
      if(fingers.size===1 && !start.joint && Math.hypot(yaw-start.yaw,pitch-start.pitch)>.05)passed.add(0);
      if(start.joint && start.pose!==JSON.stringify(app.state.joints))passed.add(2);
      if(n!==passed.size)report();
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])
      stage.addEventListener(event,e=>fingers.delete(e.pointerId));
    window.addEventListener('blur',()=>fingers.clear());
  }catch(error){
    status('error','基础检查失败');
    log('检查停止　'+error.message);
    log('请记录浏览器版本及控制台首条错误。');
  }
})();
