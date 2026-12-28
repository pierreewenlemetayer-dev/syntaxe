import {linkWords} from "./engine.js?v=20261227-print-steps";

const esc=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/** Les numéros des crochets identifient les deux propositions, même enchâssées. */
export function annotatedSentence(p){
  const starts=new Map(),ends=new Map();
  p.propositions.forEach((prop,i)=>{
    const first=prop.mots[0],last=prop.mots.at(-1),number=i+1;
    starts.set(first,'<span class="bracket">[</span>');
    ends.set(last,'<span class="bracket">]</span><sup>'+number+'</sup>');
  });
  const links=linkWords(p);
  const solid=new Set(p.verbes_conjugues.flatMap(v=>v.mots)),dotted=new Set();
  for(const v of p.verbes_conjugues)
    for(let i=v.mots[0]+1;i<v.mots.at(-1);i++)if(!solid.has(i))dotted.add(i);
  const kind=i=>solid.has(i)?"verb":dotted.has(i)?"verb dotted":"";
  const mark=(text,cls)=>cls?'<span class="'+cls+'">'+esc(text)+'</span>':esc(text);
  let html="",offset=0,previous=null;
  for(const token of p.tokens){
    const i=token.id,gap=p.phrase.slice(offset,token.debut);
    // Souligne aussi les espaces du groupe verbal ; les éléments intercalés sont pointillés.
    const bridge=previous!==null&&p.verbes_conjugues.some(v=>v.mots[0]<=previous&&v.mots.at(-1)>=i);
    html+=mark(gap,bridge?(solid.has(previous)&&solid.has(i)?"verb":"verb dotted"):"");
    html+=starts.get(i)??"";
    if(i===links[0])html+='<span class="circled">';
    html+=mark(token.texte,kind(i));
    if(i===links.at(-1))html+='</span>';
    html+=ends.get(i)??"";
    previous=i;offset=token.fin;
  }
  return html+esc(p.phrase.slice(offset));
}
export function worksheetHTML(phrases,labels,corrected,identity={}){
  const field=value=>value?'<span class="filled-identity">'+esc(value)+'</span>':'<span class="write-line"></span>';
  const count=phrases.length;
  const rows=answers=>'<ol class="rows">'+phrases.map(p=>{
    const sentence=answers?annotatedSentence(p):esc(p.phrase);
    const natures=answers?'<div class="natures">'+p.propositions.map((prop,i)=>'<strong>'+(i+1)+'.</strong> '+esc(labels[prop.nature].replace(/^Proposition /,""))).join(' &nbsp;·&nbsp; ')+'</div>':'';
    return '<li><div class="row-content"><div class="phrase">'+sentence+'</div>'+natures+'</div></li>';
  }).join('')+'</ol>';
  const sheet=(answers)=>'<section class="sheet '+(answers?'answers':'exercise')+' count-'+count+'"><h1>Syntaxe'+(answers?' — Corrigé':'')+'</h1>'+
    (answers?'':'<div class="student-info"><div class="student-name">Nom : '+field(identity.name)+'</div><div class="student-class">Classe : '+field(identity.schoolClass)+'</div></div><p class="instruction">Soulignez les verbes conjugués, entourez les mots de liaison, mettez les propositions entre crochets et donnez leur nature.</p>')+
    rows(answers)+'<footer>© Pierre Lemétayer – 2026</footer></section>';
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Syntaxe — Exercice</title><style>
@page {size:A4 portrait;margin:12mm}
* {box-sizing:border-box}
html,body {margin:0;padding:0}
body {font:11.5pt Verdana,Arial,sans-serif;color:#222}
.sheet {width:186mm;height:272mm;break-inside:avoid;display:flex;flex-direction:column;margin:0 auto;--sheet-font:11.5pt;font-size:var(--sheet-font)}
.sheet + .sheet {break-before:page}
h1 {font:700 19pt Georgia,serif;text-align:center;color:#393c66;margin:0 0 3mm}
.student-info {display:flex;flex:none;gap:8mm;border:1px solid #555;padding:2mm 3mm;margin:0 0 3mm;font-size:10.5pt;line-height:1.3}
.student-info > div {display:flex;align-items:baseline;gap:2mm;min-width:0}
.student-name {flex:3}
.student-class {flex:1}
.write-line {flex:1;align-self:stretch;border-bottom:1px solid #555}
.filled-identity {min-width:0;overflow-wrap:anywhere}
.instruction {font-weight:bold;font-size:11pt;line-height:1.4;margin:0 0 4mm;text-align:justify}
.rows {margin:0;padding-left:9mm;list-style:decimal;font-size:inherit;line-height:1.35}
.rows li {padding-left:1mm;break-inside:avoid}
.exercise .rows li {padding-bottom:7mm}
.exercise.count-10 .rows li {padding-bottom:6mm}
.count-20 .rows {flex:1;display:flex;flex-direction:column;justify-content:space-between}
.exercise.count-20 .rows li {flex:1 0 auto;padding-bottom:2mm}
.answers {--sheet-font:10.5pt}
.answers .rows li {padding-bottom:2.5mm}
.answers.count-20 .rows li {flex:none;padding-bottom:1mm}
.answers .natures {font-size:.90em;color:#333;line-height:1.2;margin-top:.4mm}
.bracket {font-weight:bold}
sup {font-size:.68em;line-height:0;vertical-align:super;font-weight:bold}
.verb {text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:2px;text-decoration-skip-ink:none}
.dotted {text-decoration-style:dotted}
.circled {display:inline-block;white-space:nowrap;line-height:1.15;border:1px solid currentColor;border-radius:999px;padding:0 .15em}
footer {flex:none;font-size:8pt;margin-top:auto;padding-top:2mm;color:#555;text-align:right}
@media screen {body {background:#eee}.sheet {background:white;padding:0;box-shadow:0 0 8px #0002;margin:8mm auto}}
@media print {.sheet {max-width:none}}
</style></head><body>${sheet(false)}${corrected?sheet(true):""}</body></html>`;
}
/** Réduit seulement la police de la feuille qui manquerait de place. */
export function fitWorksheet(doc){
  for(const sheet of doc.querySelectorAll(".sheet")){
    const rows=sheet.querySelector(".rows"),footer=sheet.querySelector("footer");
    let font=sheet.classList.contains("answers")?10.5:11.5;
    for(let i=0;i<20;i++){
      const items=[...rows.children];
      const last=items.at(-1),contentFits=items.every(item=>item.firstElementChild.getBoundingClientRect().bottom<=item.getBoundingClientRect().bottom+.5);
      if(contentFits&&last.getBoundingClientRect().bottom<=footer.getBoundingClientRect().top+.5&&
         footer.getBoundingClientRect().bottom<=sheet.getBoundingClientRect().bottom+.5)break;
      font-=.15;sheet.style.setProperty("--sheet-font",font+"pt");
    }
  }
}
