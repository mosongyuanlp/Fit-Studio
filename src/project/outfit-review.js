import { startProposal } from '../ai/proposals.js';
import { outfitLinks, outfitNotes } from '../ai/outfits.js';
import { createEngine } from '../core/engine.js';
import { wardrobe, wearPiece, fitAttachment } from '../equipment/catalog.js';
import { need } from '../io/mesh-reader.js';
import { MAX_ASSET_BYTES, verifyProps } from './limits.js';
import { activeActor } from './document.js';

export function alreadyWorn(extras,entry){
  const id=entry.rec?.id||entry.owned.gearId;
  return extras.find(o=>id?o.gearId===id:!o.gearId && o.label===entry.owned.name && o.anchor===entry.owned.anchor);
}

// Stage assets alongside the document. Neither the live UID allocator nor its
// history bank should observe a rejected choice, including a failed render.
export function outfitReview(app,index){
  const source=app.engine.store,start=source.uid;
  const ticket=startProposal(app.doc,'outfit-'+Date.now().toString(36));
  const current=()=>ticket.current(app.doc)&&source.uid===start;
  const decoded=new Map();
  let pending=null;
  function invalidate(){pending=null}
  function stage(kit,add){
    invalidate();
    need(current(),'项目已变化，请重新打开搭配建议');
    const copy=structuredClone(app.doc),s=activeActor(copy).state;
    const {issues}=outfitLinks(kit,s.kit);
    need(!issues.length,issues.join('。'));
    const changed=Object.keys(wardrobe).filter(k=>kit[k]!==s.kit[k]);
    for(const k of changed)wearPiece(s,k,kit[k]);
    need(Object.keys(wardrobe).every(k=>kit[k]===s.kit[k]),'配套变化，请重新选择');
    const store={bank:new Map(source.bank),uid:start};
    if(add.length){
      const ctx=createEngine(store,app.engine.stock);
      for(const key of add){
        const entry=index.extras.get(key);
        need(entry,'找不到这件挂件');
        need(!alreadyWorn(s.extras,entry),'同一挂件只能加装一次 · '+entry.name);
        const {rec,owned}=entry;
        if(!decoded.has(key))decoded.set(key,rec?app.extras.meshFor(rec):app.shelf.checkEntry(owned));
        const it=ctx.assets.addMesh(s,decoded.get(key),(rec||owned).anchor);
        if(rec)fitAttachment(s,it,rec);
        else app.shelf.fitOwned(s,it,owned);
      }
      verifyProps(s.extras.map(o=>store.bank.get(o.asset)));
      const refs=new Set(copy.actors.flatMap(a=>a.state.extras.map(o=>o.asset)));
      if(copy.world.backdrop.asset)refs.add(copy.world.backdrop.asset);
      let size=0;
      for(const key of refs)size+=store.bank.get(key).bytes.length;
      need(size<=MAX_ASSET_BYTES,'全场挂件与背景图超过 96 MB');
    }
    const notes=outfitNotes(app.doc,s,changed);
    const layer=app.session.previewActor(structuredClone(copy),store.bank);
    const count=changed.length+add.length;
    if(count)pending={store,s};
    return {layer,count,notes};
  }
  function accept(){
    need(current()&&pending,'请重新生成预览');
    const {store,s}=pending;
    app.history.record(false);
    for(const o of s.extras)source.bank.set(o.asset,store.bank.get(o.asset));
    source.uid=store.uid;
    app.state=s;
    app.history.prune();
    cancel();
  }
  function cancel(){ticket.cancel();invalidate();decoded.clear()}
  return {current,stage,invalidate,accept,cancel};
}
