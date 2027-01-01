import { legacyKit, looks, wardrobe, wearLook, wearPiece } from '../equipment/catalog.js';
import { hoodColor, maskColor, modelKey, setHoodColor, setMaskColor } from '../equipment/registry.js';
import { $, on, uiButton } from './dom.js';
import { gasMasks } from '../equipment/standard.js';

function createCloset(app) {
  let lookBtns = {},
    clothIds = {},
    dyes = {};
  const rainDyes=new Map();
  function showRainColors(){
    const kit=app.state.kit;
    $('rainOptions').hidden=kit.feet!=='rain';
    if(kit.feet!=='rain')return;
    $('rainCloseup').disabled=app.tools.viewScope()==='gear';
    for(const [color,button] of rainDyes)
      button.setAttribute('aria-pressed',String((kit.bootColor??kit.rubber).toLowerCase()===color));
  }
  function showLibrary() {
    let c = app.state.kit;
    showRainColors();
    const divator=modelKey('mask',c.mask)==='divator';
    $('divatorHint').hidden=!divator;
    const gas=gasMasks.includes(modelKey('mask',c.mask));
    $('gasHint').hidden=!gas;
    clothIds.air.options[0].textContent=divator?'自带呼吸阀':gas?(c.showCanister===false?'空侧口':'自带侧罐'):wardrobe.air[1].none;
    for (let [key, [label, values]] of Object.entries(wardrobe)) clothIds[key].value = c[key];
    for (let [key, b] of Object.entries(lookBtns)) b.classList.toggle('active', Object.keys(wardrobe).every((slot, i) => c[slot] === looks[key][i + 1]));
    for (let [id, el] of Object.entries(dyes)) el.value = id === 'rubber' ? hoodColor(app.state) : id === 'color' ? maskColor(app.state) : id==='suit' ? app.state.suit : c[id]??c.rubber;
  }
  function createLibrary() {
    for (let [id, t] of Object.entries(looks)) {
      let b = lookBtns[id] = uiButton('', () => {
        app.history.record();
        app.scope = 'both';
        wearLook(app.state, id);
        app.editing = app.hDrag = app.eDrag = false;
        app.camera.rebuild();
        app.camera.frame('all', 'iso');
      }, $('looks'), '');
      let pic = document.createElement('img');
      pic.src = app.covers[id] || lookIcon(id);
      pic.alt = '';
      let sp = document.createElement('span');
      sp.textContent = t[0];
      b.append(pic, sp);
    }
    const fallback={sakura:"单窗面镜",sas:"主二级头"};
    for (let [key, [title, values]] of Object.entries(wardrobe)) {
      let label = document.createElement('label');
      label.textContent = title;
      let select = clothIds[key] = document.createElement('select');
      select.setAttribute('aria-label', title);
      for (let [value, t] of Object.entries(values)) select.append(new Option(fallback[value] && !app.engine.stock[value] ? fallback[value] : t, value));
      select.onchange = () => {
        app.history.record();
        app.tools.turnOn();
        app.scope = 'both';
        let msg = wearPiece(app.state, key, select.value);
        if (msg) app.tools.note(msg);
        app.camera.rebuild();
        let cam = {
          upper: 'all',
          lower: 'full',
          head: 'head',
          mask: 'head',
          air: 'head',
          pack: 'pack',
          hands: 'full',
          feet: 'full'
        }[key];
        app.camera.frame(key === 'pack' && !app.tools.hasPack() ? 'all' : cam, 'iso');
      };
      label.append(select);
      $('slots').append(label);
    }
    for (let [key, n] of Object.entries({
      suit: '上装',
      pants: '下装',
      trim: '饰条',
      gloveColor: '手套',
      bootColor: '鞋靴',
      rubber: '头套',
      color: '面罩',
      equip: '潜水件',
      tank: '气瓶'
    })) {
      let l = document.createElement('label');
      l.textContent = n;
      let el = dyes[key] = document.createElement('input');
      el.type = 'color';
      el.title = n;
      el.setAttribute('aria-label',n+'颜色');
      el.onpointerdown = app.history.record;
      el.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')app.history.record()};
      el.oninput = () => {
        if(key==='rubber')setHoodColor(app.state,el.value);
        else if(key==='color')setMaskColor(app.state,el.value);
        else if(key==='suit')app.state.suit=el.value;
        else app.state.kit[key]=el.value;
        if(key==='suit')dyes.rubber.value=hoodColor(app.state);
        if(key==='bootColor')showRainColors();
        app.tools.requestBuild();
      };
      l.append(el);
      $('swatches').append(l);
    }
    for(const [name,color] of Object.entries({哑黑:'#212328',藏蓝:'#223752',猎绿:'#295d56',经典红:'#b9393e',琥珀黄:'#d69d18'})){
      const button=uiButton('',()=>{
        if(app.state.kit.feet!=='rain'||dyes.bootColor.value===color)return;
        app.history.record();
        dyes.bootColor.value=color;
        dyes.bootColor.oninput();
      },$('rainPalette'));
      button.title='雨靴 · '+name;
      button.setAttribute('aria-label',button.title);
      button.style.setProperty('--dye',color);
      rainDyes.set(color,button);
    }
  }
  on('rainCloseup',()=>app.camera.frame('full','iso','feet'));
  on('clearGear', () => {
    app.history.record();
    legacyKit(app.state, 'none');
    app.tools.turnOn();
    app.scope = 'both';
    app.state.grip = false;
    app.camera.rebuild();
    app.camera.frame('all', 'iso');
  });
  on('fitting', () => app.layout.openTab('gear'));
  on('tuneDivator',()=>app.layout.openTab('gear'));
  on('tuneGas',()=>app.layout.openTab('gear'));
  on('jumpOwned', () => $('shelf').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  }));
  on('addToStudio', () => {
    app.layout.openTab('addons');
    $('importFile').click();
  });
  function goShelf() {
    app.layout.openTab('library');
    $('shelf').scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }
  on('goLibrary', () => app.layout.openTab('library'));

  // Offline source builds use original line icons. Optional cover images are local only.
  function lookIcon(id) {
    const forms = {
      daily: 'M9 4l-7 4 3 5 3-2v10h9V11l3 2 3-5-7-4q-3 5-7 0',
      fit: 'M8 3q4 6 8 0l3 1-1 5 2 12H4L6 9 5 4Z M12 8v13',
      snorkel: 'M2 10q8-2 16 0v7h-4l-4-3-4 3H2z M15 20q6 0 6-5V3',
      dive: 'M9 6h6q3 0 3 4v10H6V10q0-4 3-4z M12 6V2h4 M6 12h12 M18 9q5 3 3 9',
      ocean: 'M3 10Q3 3 12 3t9 7v4l-6 7H9l-6-7z M3 12h18 M9 17q3-5 6 0',
      rescue: 'M10 4h4q6 0 7 6l-2 5H5l-2-5q1-6 7-6z M9 15v6h6v-6 M19 15l2 4',
      chemical: 'M4 21v-8l3-3V7a5 5 0 0 1 10 0v3l3 3v8z M9 6v4h6V6z M12 14v7',
      gloss: 'M10 3h4l7 3v9h-4V9l-2 4 2 8H7l2-8-2-4v6H3V6z M11 5l2 2-2 2'
    };
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -6 44 36"><rect width="44" height="36" x="-10" y="-6" fill="#e3efed"/><path fill="none" stroke-linejoin="round" stroke-linecap="round" stroke="#145661" stroke-width="1.5" d="' + (forms[id] || forms.daily) + '"/></svg>');
  }
  return {
    showLibrary,
    goShelf,
    createLibrary,
    lookBtns,
    clothIds
  };
}

export { createCloset };
