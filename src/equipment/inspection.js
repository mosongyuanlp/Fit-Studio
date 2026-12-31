// Artistic separation distances in each part's local millimetres.
export const inspectionParts={
  grille:['传声格栅',60,48],
  valve:['排气阀罩',60,47],
  port:['侧口组件',90,70],
  lid:['调节器前盖',60,46]
};

export function setSeparation(s,values){
  const out={};
  if(['bare','filter','scba','loose'].includes(s.mode)){
    for(const [key,[,limit]] of Object.entries(inspectionParts)){
      if(key==='lid' && !['scba','loose'].includes(s.mode))continue;
      const n=values?.[key];
      if(Number.isFinite(n) && n>0)out[key]=Math.min(limit,n);
    }
  }
  if(Object.keys(out).length)s.separation=out;
  else delete s.separation;
}

export function spreadParts(s){
  setSeparation(s,Object.fromEntries(Object.entries(inspectionParts).map(([key,[,,gap]])=>[key,gap])));
}
