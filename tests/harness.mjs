// UI contract fixture. This deliberately doesn't pretend to be a browser or GPU.
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';

export function loadUI(htmlPath, context = new Proxy({}, {get:()=>()=>1}), hash='', timing={}) {
  const html = fs.readFileSync(htmlPath,'utf8');
  const markup=html.split('<script type="application/json"')[0];
  const script=html.split('<script>\n').at(-1).split('</script>')[0];
  const byId={}, buttons=[], events={}, downloads=[], files=new Map(), blobs=new Map();
  class LocalURL extends URL {
    static createObjectURL(blob){const url='blob:fixture/'+blobs.size;blobs.set(url,blob);return url}
    static revokeObjectURL(url){blobs.delete(url)}
  }
  class Element {
    constructor(tag) {
      this.tagName=tag;
      this.dataset={}; this.style={setProperty(){}};
      this.classList={toggle(){},add(){},remove(){}};
      this.children=[]; this.attributes={};
      this.clientWidth=954;this.clientHeight=850;this.value='';this.checked=false;
    }
    addEventListener(k,f){events[k]=f}
    append(...kids){this.children.push(...kids);for(const k of kids)if(k.id)byId[k.id]=k}
    replaceChildren(...kids){this.children=[];this.append(...kids)}
    setAttribute(k,v){this.attributes[k]=v}
    get childElementCount(){return this.children.length}
    get options(){return this.children.flatMap(x=>x.tagName==='optgroup'?x.children:[x])}
    scrollIntoView(){}
    getContext(kind){return typeof context==='function'?context(this,kind):context}
    click(){if(this.tagName==='a'){downloads.push(this.download);files.set(this.download,blobs.get(this.href));return}
      assert.equal(typeof this.onclick,'function',this.id||'Button');this.onclick({target:this})}
  }
  class Option extends Element {
    constructor(t,x){super('option');this.textContent=t;this.value=x}
  }
  for (const m of markup.matchAll(/<(\w+)\s+([^>]+)>/g)) {
    const el=new Element(m[1]), fields=m[2];
    const id=fields.match(/(?:^|\s)id=['"]?([^ '">]+)/);
    if(id){assert(!byId[id[1]],'Duplicate id '+id[1]);el.id=id[1];byId[el.id]=el}
    for(const data of fields.matchAll(/data-(\w+)=['"]?([^'"> ]+)/g)){
      el.dataset[data[1]]=data[2];buttons.push(el)
    }
    el.checked=/\bchecked\b/.test(fields);
  }
  byId.localPack={textContent:html.split('id="localPack">')[1].split('</script>')[0]};
  const $=id=>byId[id]||null;
  const document={getElementById:$,querySelector:()=>null,
    createElement:t=>new Element(t),addEventListener(){},
    querySelectorAll:q=>buttons.filter(b=>q.slice(6,-1) in b.dataset)};
  const host=vm.createContext({
    document, location:{hash}, window:{addEventListener(){}}, console, Blob, URL:LocalURL, Option, atob,btoa,
    TextDecoder, TextEncoder, performance, structuredClone, AbortController,
    requestAnimationFrame:timing.requestAnimationFrame || (f=>f()),
    setTimeout:timing.setTimeout || (()=>{}),clearTimeout:timing.clearTimeout || (()=>{}),
    devicePixelRatio:timing.devicePixelRatio || 1,matchMedia:timing.matchMedia,
    prompt:(_,d)=>d, confirm:()=>true
  });
  const patched=script.replace('startEditor(readLocalPack());','globalThis.editor = startEditor(readLocalPack());');
  vm.runInContext(patched,host,{filename:'offline.bundle.js'});
  const click=(k,v)=>buttons.find(x=>x.dataset[k]===v).click();
  return {app:host.editor, $, click, downloads, files, events};
}
