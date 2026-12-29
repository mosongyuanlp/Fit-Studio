// Only injected into Browser_Check.html, run in a disposable scene.
(async function verifyBrowser() {
  const lab=document.getElementById('lab');
  const text=['Fit Studio  /  离线自检'];
  function log(s){text.push(s);lab.textContent=text.join('\n')}
  function requireOK(condition,label){if(!condition)throw Error(label);log('✓  '+label)}
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const click=s=>document.querySelector(s).click();
  try{
    const app=window.fitLab;
    requireOK(app,'编辑器启动与着色器编译');
    const canvas=app.renderer.cv;
    const gl=canvas.getContext('webgl2');
    requireOK(gl && !gl.isContextLost(),'WebGL 2 上下文');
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
    requireOK(app.renderer.parts.some(p=>p.layer.kind==='ground'),'独立默认地面');
    document.getElementById('cameraName').value='自检机位';
    click('#cameraAdd');
    const originalYaw=app.renderer.viewState.yaw;
    app.renderer.viewState.yaw=1.3;
    click('#cameraApply');
    requireOK(app.renderer.viewState.yaw===originalYaw,'命名机位保存与切换');
    const cameraBefore=JSON.stringify(app.renderer.viewState);
    app.renderer.draw(480,360,{clean:true,transparent:true,ground:false});
    gl.readPixels(0,0,480,360,gl.RGBA,gl.UNSIGNED_BYTE,buf);
    let transparent=0;
    for(let i=3;i<buf.length;i+=4)if(buf[i]===0)transparent++;
    requireOK(transparent>100,'透明 PNG 背景');
    requireOK(JSON.stringify(app.renderer.viewState)===cameraBefore,'导出不改变机位');
    const clearPng=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    requireOK(clearPng?.size>900,'透明 PNG 编码');
    app.camera.repaint();
    const file=app.session.save(app.doc,{group:true,camera:app.renderer.viewState});
    const restored=app.session.load(JSON.parse(JSON.stringify(file)));
    requireOK(restored.group && restored.doc.actors.length===2 && restored.doc.active===app.doc.active,'项目重载');
    app.doc=restored.doc;
    app.camera.rebuild();
    app.camera.frame('scene','front');
    lab.style.background='#065d52';
    log('基础检查通过。实际下载和个人库持久化请另测。');
  }catch(error){
    lab.style.background='#853f29';
    log('检查停止　'+error.message);
    log('请记录浏览器版本及控制台首条错误。');
  }
  const close=document.createElement('button');
  close.textContent='关闭报告';
  close.style.cssText='display:block;margin-top:10px;color:#16353b';
  close.onclick=()=>lab.remove();
  lab.append(close);
})();
