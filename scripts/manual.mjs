// Small offline handbook compiler. Only author-controlled Markdown is bundled.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const version=JSON.parse(read('package.json')).version;
const groups=[
  ['开始使用',['README.md','docs/USER_GUIDE.md','docs/SUMMARY.md']],
  ['接手项目',['docs/HANDOFF.md','docs/PROGRESS.md','docs/DEVELOPMENT.md','docs/EQUIPMENT_STANDARD.md','docs/EXTENDING.md']],
  ['技术资料',['assets/README.md','docs/ARCHITECTURE.md','docs/IMPLEMENTATION.md','docs/FORMAT.md','docs/TESTING.md']],
  ['后续计划',['docs/ROADMAP.md','docs/REQUIREMENTS.md','docs/AI.md','docs/RELEASE.md']],
  ['协作记录',['AGENTS.md','CONTRIBUTING.md','CHANGELOG.md','LICENSE']]
];
const files=groups.flatMap(g=>g[1]);
const id=f=>f==='assets/README.md'?'assets':f.split('/').pop().split('.')[0].toLowerCase();
if(new Set(files.map(id)).size!==files.length)throw Error('Duplicate handbook slug');
for(const rel of ['','docs/'])for(const f of fs.readdirSync(path.join(root,rel))){
  if(f.endsWith('.md') && !files.includes(rel+f))throw Error('Add to manual index: '+rel+f);
}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function compile(file) {
  if (file === 'LICENSE') {
    return {title:'MIT License',file,slug:id(file),heads:[],
      html:'<div class="code"><pre>'+esc(read(file).trimEnd())+'</pre></div>'};
  }
  const lines=read(file).trim().split('\n');
  const title=lines.shift().replace(/^# /,'');
  let html='', i=0,heads=[];
  const inline=s=>esc(s).replace(/`([^`]+)`/g,'<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_,label,href)=>{
      const repo='https://github.com/mosongyuanlp/Fit-Studio/';
      if (href===repo+'archive/refs/heads/main.zip') return '<a href="'+href+'">'+label+'</a>';
      const f=path.posix.normalize(path.posix.join(path.posix.dirname(file),href));
      // Keep the handbook portable in the root, dist/ and as a standalone copy.
      if (file==='assets/README.md' && !files.includes(f) && /^(src|examples|assets)\/[a-zA-Z0-9_.\/-]+$/.test(f)
          && !f.includes('..') && fs.existsSync(path.join(root,f))) return '<code>'+label+' · '+f+'</code>';
      if(!files.includes(f))throw Error('Broken link in '+file+': '+href);
      return '<a href="#'+id(f)+'">'+label+'</a>';
    });
  while(i<lines.length){
    const line=lines[i++];if(!line.trim())continue;
    if(file==='README.md' && line.startsWith('!['))continue;
    if(line.startsWith('```')){
      const lang=esc(line.slice(3)),code=[];
      while(i<lines.length && lines[i]!=='```')code.push(lines[i++]);
      if(i>=lines.length)throw Error('Unclosed code block: '+file);
      i++;
      html+='<div class="code"><div class="line"><span>'+lang+'</span><button class="copy">复制代码</button></div><pre><code>'+esc(code.join('\n'))+'</code></pre></div>';
    } else if(line.startsWith('|')){
      const rows=[line];
      while(i<lines.length && lines[i].startsWith('|'))rows.push(lines[i++]);
      const cells=r=>r.slice(1,-1).split('|').map(x=>inline(x.trim()));
      const row=(r,tag)=>'<tr>'+cells(r).map(x=>'<'+tag+'>'+x+'</'+tag+'>').join('')+'</tr>';
      const count=cells(rows[0]).length;
      if(rows.some(r=>cells(r).length!==count))throw Error('Uneven table: '+file);
      html+='<div class="table"><table><thead>'+row(rows[0],'th')+'</thead><tbody>'+rows.slice(2).map(r=>row(r,'td')).join('')+'</tbody></table></div>';
    } else if(/^## /.test(line)){
      const label=inline(line.slice(3)),anchor=id(file)+'-'+(heads.length+1);
      heads.push('<a href="#'+anchor+'">'+label+'</a>');
      html+='<h2 id="'+anchor+'">'+label+'</h2>';
    } else if(/^(- |\d+\. )/.test(line)){
      const ordered=/^\d/.test(line), tag=ordered?'ol':'ul',re=ordered?/^\d+\. /:/^- /;
      const items=[line];while(i<lines.length && re.test(lines[i]))items.push(lines[i++]);
      html+='<'+tag+'>'+items.map(x=>'<li>'+inline(x.replace(re,''))+'</li>').join('')+'</'+tag+'>';
    } else html+='<p>'+inline(line)+'</p>';
  }
  return {title,html,heads,file,slug:id(file)};
}
const pages=files.map(compile);
const label=p=>p.slug==='readme'?'README · 快速开始':p.title.split(' · ')[0];
const nav=groups.map(([name,list])=>'<div class="group"><h3>'+name+'</h3>'+list.map(f=>{
  const i=files.indexOf(f),p=pages[i];
  return '<a class="entry" href="#'+p.slug+'"><b>'+String(i+1).padStart(2,'0')+'</b>'+esc(label(p))+'</a>';
}).join('')+'</div>').join('');
const turn=(p,s)=>p?'<a href="#'+p.slug+'">'+s+esc(label(p))+'</a>':'<span></span>';
const pagesHtml=pages.map((p,i)=>'<article id="'+p.slug+'"><div class="eyebrow">'+esc(p.file)+'　 /　'+(i+1)+' of '+pages.length+'</div><h1>'+esc(p.title)+'</h1><div class="outline">'+p.heads.join('')+'</div>'+p.html+'<footer>'+turn(pages[i-1],'← ')+turn(pages[i+1],'下一篇　')+'</footer></article>').join('');
const doc=read('web/manual.html').replaceAll('@@VERSION@@',version)
  .replace('@@NAV@@',()=>nav).replace('@@PAGES@@',()=>pagesHtml);
new Script(doc.split('<script>').at(-1).split('</script>')[0]);
for(const a of doc.matchAll(/href="#([^"]+)"/g)){
  if(!doc.includes('id="'+a[1]+'"'))throw Error('Missing destination: '+a[1]);
}
const dest=path.join(root,'dist/FitStudio_V5_Manual.html');
fs.mkdirSync(path.dirname(dest),{recursive:true});
fs.writeFileSync(dest,doc);
console.log(pages.length+' chapters · handbook links checked · '+path.basename(dest));
