import {NATURES,FUNCTIONS,SKILLS,draw,linkWords,verbUnit,anchor,expanded,isSecondBoundaryLocked,scoreVerbs,scoreLinks,resolveBounds,boundaryPairs,scoreNature,scoreFunction,maxScores,phasesFor,grade,gradeComment} from "./engine.js?v=20261227-targeted-feedback";
import {worksheetHTML,fitWorksheet} from "./worksheet.js?v=20261228-identite";
const $=id=>document.getElementById(id);
const ui=Object.fromEntries(["start-screen","exercise-screen","result-screen","start","load-status","home","phrase-progress","progress-fill","help","instruction","work-area","choices-left","choices-right","sentence","answer-extra","boundary-correction","correct-sentence","nature-correction","feedback","action","grade","grade-track","grade-fill","comment","skill-results","restart","help-dialog","leave-dialog"].map(id=>[id,$(id)]));
let corpus=[],labels={},functions={},session=null;
let loadError=false;
const allSkills=SKILLS.map(([key])=>key);
let activeSkills=[...allSkills];
const stepInputs=[...document.querySelectorAll('#step-options input')];
const fmt=n=>n.toLocaleString("fr-FR",{maximumFractionDigits:1});
function show(screen){
  for(const id of ["start-screen","exercise-screen","result-screen"])ui[id].hidden=id!==screen;
  $("home-tools").hidden=screen!=="start-screen";
}
async function load(){
  $("print-toggle").disabled=true;ui.start.disabled=true;ui.start.textContent="Démarrer";loadError=false;
  ui["load-status"].textContent="Chargement du corpus…";
  try{
    const fetchJSON=async path=>{const r=await fetch(path);if(!r.ok)throw Error(r.status);return r.json()};
    const meta=await fetchJSON("./data/index.json");
    const groups=await Promise.all(meta.fichiers.map(f=>fetchJSON("./data/"+f)));
    corpus=groups.flat();
    if(corpus.length!==500||new Set(corpus.map(p=>p.id)).size!==500)throw Error("Corpus incomplet");
    labels=meta.natures;functions=meta.fonctions;
    ui["load-status"].textContent="";ui.start.disabled=false;$("print-toggle").disabled=false;
  }catch(err){
    console.error(err);loadError=true;ui["load-status"].textContent="Le corpus n’a pas pu être chargé.";
    ui.start.textContent="Réessayer";ui.start.disabled=false;
  }
}
function current(){return session.phrases[session.index]}
function propById(id){return current().propositions.find(p=>p.id===id)}
function freshPhrase(){
  const p=current(),phases=phasesFor(p,session.skills);
  session.history.push({phrase:p.phrase,rows:[]});
  // Sans exercice de délimitation, on part des propositions de référence.
  Object.assign(session,{phases,phase:phases[0],corrected:false,selection:new Set(),none:false,firstBounds:new Set(),secondBounds:new Set(),
    bounds:{order:p.propositions.map(prop=>prop.id)},natureAnswers:{},choice:null});
}
function start(){
  if(loadError){load();return}
  if(!corpus.length)return;
  const level=Number(document.querySelector('input[name=level]:checked').value);
  const count=Number(document.querySelector('input[name=count]:checked').value);
  try{
    const skills=[...activeSkills];
    const functionsOnly=skills.length===1&&skills[0]==="functions";
    const phrases=draw(corpus,count,level,Math.random,functionsOnly);
    session={phrases,skills,index:0,history:[],scores:Object.fromEntries(SKILLS.map(([k])=>[k,0])),max:maxScores(phrases,skills)};
    freshPhrase();show("exercise-screen");render(true);
  }catch(err){
    console.error(err);ui["load-status"].textContent="Impossible de préparer cet exercice. Réessaie.";
  }
}
const instructions={
  verb:"Cliquez sur le ou les verbes conjugués.",
  link:"Cliquez sur le ou les mots de liaison.",
  bound1:"Pour commencer, cliquez sur le premier et le dernier mot d’une seule proposition.",
  bound2:"Cliquez sur le premier et le dernier mot de la seconde proposition.",
  nature1:"Quelle est la nature de la proposition surlignée ?",
  nature2:"Quelle est la nature de la proposition surlignée ?",
  function:"Quelle est la fonction de cette proposition ?"
};
function setPhase(phase){
  Object.assign(session,{phase,corrected:false,selection:new Set(),none:false,choice:null});
  render(true);
}
function toggleToken(index,keyboard=false){
  if(session.corrected||!["verb","link","bound1","bound2"].includes(session.phase))return;
  const i=anchor(current(),index,session.phase);
  if(session.phase==="bound2"&&isSecondBoundaryLocked(current(),session.firstBounds,index))return;
  if(session.selection.has(i))session.selection.delete(i);
  else session.selection.add(i);
  if(session.phase==="link")session.none=false;
  render(false);
  if(keyboard)ui.sentence.querySelector('[data-index="'+index+'"]')?.focus();
}
function toggleNone(){
  session.none=!session.none;session.selection.clear();render(false);$("none-link")?.focus();
}
// Les réponses sont conservées uniquement en mémoire, pour l'impression du bilan.
function tokenWords(p,ids){
  const wanted=new Set(ids),tokens=p.tokens.filter(t=>wanted.has(t.id));
  let out="",previous=null;
  for(const token of tokens){
    if(previous)out+=token.id===previous.id+1?p.phrase.slice(previous.fin,token.debut):" … ";
    out+=token.texte;previous=token;
  }
  return out||"Aucune réponse";
}
function selectedWords(p,selection,phase){
  return [...selection].sort((a,b)=>a-b).map(i=>tokenWords(p,expanded(p,new Set([i]),phase))).join(" ; ")||"Aucune réponse";
}
function rememberAnswer(title,answer,expected,score,max){
  session.history.at(-1).rows.push({title,answer,expected,score,max});
}
function scoreAndAdvance(){
  const p=current(),s=session,ph=s.phase;
  if(s.corrected){
    const next=s.phases[s.phases.indexOf(ph)+1];
    if(next)setPhase(next);else nextPhrase();
    return;
  }
  if(ph==="verb"){
    const points=scoreVerbs(p,s.selection);s.scores.verbs+=points;
    rememberAnswer("Verbes conjugués",selectedWords(p,s.selection,"verb"),p.verbes_conjugues.map(v=>tokenWords(p,v.mots)).join(" ; "),points,1);
    s.corrected=true;render(true);return
  }
  if(ph==="link"){
    if(!s.none&&!s.selection.size)return;
    const points=scoreLinks(p,s.selection,s.none),links=linkWords(p);s.scores.links+=points;
    rememberAnswer("Mots de liaison",s.none?"Aucun mot de liaison":selectedWords(p,s.selection,"link"),links.length?tokenWords(p,links):"Aucun mot de liaison",points,1);
    s.corrected=true;render(true);return;
  }
  if(ph==="bound1"){s.firstBounds=new Set(s.selection);setPhase("bound2");return}
  if(ph==="bound2"){
    s.secondBounds=new Set(s.selection);
    s.bounds=resolveBounds(p,s.firstBounds,s.secondBounds);s.scores.bounds+=s.bounds.score;
    [s.firstBounds,s.secondBounds].forEach((selection,i)=>{
      const prop=propById(s.bounds.order[i]),expected=boundaryPairs(p,prop).map(pair=>selectedWords(p,pair,"bound1")).join(" ou ");
      rememberAnswer("Délimitation, proposition "+(i+1),selectedWords(p,selection,"bound1"),expected,Number(s.bounds.correct[i]),1);
    });
    s.corrected=true;render(true);return;
  }
  if(ph==="nature1"||ph==="nature2"){
    if(!s.choice)return;
    const id=s.bounds.order[ph==="nature1"?0:1];
    const prop=propById(id),points=scoreNature(prop,s.choice);
    s.natureAnswers[id]=s.choice;s.scores.natures+=points;
    rememberAnswer("Nature : "+tokenWords(p,prop.mots),choiceLabel(s.choice,false),choiceLabel(prop.nature,false),points,1);
    if(ph==="nature1"){setPhase("nature2");return}
    s.corrected=true;render(true);return;
  }
  if(ph==="function"){
    if(!s.choice)return;
    const prop=p.propositions.find(x=>x.fonction),points=scoreFunction(prop,s.choice);s.scores.functions+=points;
    rememberAnswer("Fonction : "+tokenWords(p,prop.mots),choiceLabel(s.choice,true),choiceLabel(prop.fonction,true),points,1);
    s.corrected=true;render(true);
  }
}
function nextPhrase(){
  session.index++;
  if(session.index>=session.phrases.length){results();return}
  freshPhrase();render(true);
}
function choiceLabel(key,isFunction){
  return isFunction?functions[key]:labels[key];
}
function createChoice(key,isFunction){
  const b=document.createElement("button");
  b.type="button";b.className="choice-button";b.dataset.answer=key;b.textContent=choiceLabel(key,isFunction);
  b.setAttribute("aria-pressed",String(session.choice===key));
  b.disabled=session.corrected;
  if(isFunction&&session.corrected){
    const right=current().propositions.find(p=>p.fonction).fonction;
    if(key===right)b.classList.add("correct");
    else if(key===session.choice)b.classList.add("wrong");
  }
  b.addEventListener("click",()=>{session.choice=key;render(false);ui["work-area"].querySelector('[data-answer="'+key+'"]')?.focus()});
  return b;
}
function renderChoices(){
  const s=session,ph=s.phase;
  const isFunction=ph==="function",isNature=ph==="nature1"||ph==="nature2";
  const active=isFunction||(isNature&&!s.corrected);
  ui["work-area"].classList.toggle("with-choices",active);
  const left=ui["choices-left"],right=ui["choices-right"];
  left.hidden=right.hidden=!active;left.replaceChildren();right.replaceChildren();
  if(!active)return;
  const keys=isFunction?FUNCTIONS:NATURES;
  const middle=Math.ceil(keys.length/2);
  keys.forEach((key,i)=>(i<middle?left:right).append(createChoice(key,isFunction)));
}
/** Affichage fidèle aux offsets : mots élidés, ponctuation, espaces, groupes solidaires. */
function renderSentence(target,{interactive=false,verbMode="all",linkMode="all",turquoise=new Set(),pink=new Set(),good=new Set(),bad=new Set(),clauseColors=null,boundaryWords=null}={}){
  const p=current(),s=session,l=linkWords(p);
  const activeVerbs=p.verbes_conjugues.filter(v=>verbMode==="all"||(verbMode==="selected"&&s.selection.has(v.mots[0])));
  const solid=new Set(activeVerbs.flatMap(v=>v.mots));
  const dotted=new Set();
  for(const v of activeVerbs)for(let i=v.mots[0]+1;i<v.mots.at(-1);i++)if(!solid.has(i))dotted.add(i);
  if(verbMode==="selected")for(const i of s.selection)if(!solid.has(i))solid.add(i);
  const selectedLinks=linkMode==="selected"?expanded(p,s.selection,"link"):new Set();
  const framed=l.length>0&&(linkMode==="all"||selectedLinks.has(l[0]));
  const selectedColor=i=>turquoise.has(i)?"turquoise":pink.has(i)?"pink":"";
  const colorAt=i=>clauseColors?.get(i)??selectedColor(i);
  const frag=document.createDocumentFragment();
  let group=null,chunk=null,previous=null;
  function parent(){return group??frag}
  for(const t of p.tokens){
    const i=t.id;
    if(previous){
      const gap=p.phrase.slice(previous.fin,t.debut);
      if(gap){
        chunk=null;
        const space=document.createElement("span");space.className="space";space.textContent=gap;
        const a=colorAt(previous.id),b=colorAt(i);
        if(a&&a===b&&(clauseColors||((l.includes(previous.id)&&l.includes(i))))){
          space.classList.add(a);
          if(boundaryWords&&!(boundaryWords.has(previous.id)&&boundaryWords.has(i)&&l.includes(previous.id)&&l.includes(i)))space.classList.add("clause-interior");
        }
        if(good.has(previous.id)&&good.has(i))space.classList.add("good");
        if(bad.has(previous.id)&&bad.has(i))space.classList.add("bad");
        const bridge=activeVerbs.find(v=>v.mots[0]<=previous.id&&v.mots.at(-1)>=i);
        if(bridge){
          // Text decoration spans spaces too, with dotted lines through intervening words.
          space.classList.add(solid.has(previous.id)&&solid.has(i)?"verbe-solid":"verbe-dotted");
        }
        parent().append(space);
      }
    }
    if(framed&&i===l[0]){
      group=document.createElement("span");group.className="link-mark";frag.append(group);chunk=null;
    }
    if(!chunk){chunk=document.createElement("span");chunk.className="chunk";parent().append(chunk)}
    const el=document.createElement("span");
    el.textContent=t.texte;el.className=t.cliquable?"token":"punct";
    if(t.cliquable){
      el.dataset.index=i;
      const c=colorAt(i);if(c){
        el.classList.add(c);
        if(boundaryWords&&!boundaryWords.has(i))el.classList.add("clause-interior");
      }
      if(solid.has(i))el.classList.add("verbe-solid");
      else if(dotted.has(i))el.classList.add("verbe-dotted");
      // En phase liaison, même un mot erroné déjà souligné doit être encadré.
      if(selectedLinks.has(i)&&!l.includes(i))el.classList.add("link-mark");
      if(good.has(i))el.classList.add("good");
      if(bad.has(i))el.classList.add("bad");
      const locked=interactive&&s.phase==="bound2"&&isSecondBoundaryLocked(p,s.firstBounds,i);
      if(locked){
        el.title="Déjà sélectionné au premier passage";
        el.setAttribute("aria-disabled","true");
      }
      if(interactive&&!locked){
        el.setAttribute("role","button");el.tabIndex=0;
        el.setAttribute("aria-pressed",String(s.selection.has(anchor(p,i,s.phase))));
        el.addEventListener("click",()=>toggleToken(i,false));
        el.addEventListener("keydown",ev=>{
          if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();toggleToken(i,true)}
        });
      }
    }else if(dotted.has(i))el.classList.add("verbe-dotted");
    chunk.append(el);
    if(framed&&i===l.at(-1)){group=null;chunk=null}
    previous=t;
  }
  if(previous&&previous.fin<p.phrase.length)frag.append(document.createTextNode(p.phrase.slice(previous.fin)));
  target.replaceChildren(frag);
}
function colorsFor(ids){
  const m=new Map();
  ids.forEach((id,j)=>propById(id).mots.forEach(i=>m.set(i,j===0?"turquoise":"pink")));
  return m;
}
function boundaryWordsFor(ids){
  const p=current(),words=new Set();
  for(const id of ids){
    const prop=propById(id),first=prop.mots[0],last=prop.mots.at(-1);
    // Les bornes attendues gardent la couleur de sélection, y compris les groupes de liaison solidaires.
    for(const i of expanded(p,new Set([first,last]),"bound1"))if(prop.mots.includes(i))words.add(i);
  }
  return words;
}
function renderPhrase(){
  const p=current(),s=session,ph=s.phase,c=s.corrected;
  const verbIds=new Set(p.verbes_conjugues.flatMap(v=>v.mots));
  const liaison=new Set(linkWords(p));
  const clickable=!c&&["verb","link","bound1","bound2"].includes(ph);
  ui["answer-extra"].hidden=true;ui["answer-extra"].replaceChildren();
  ui["boundary-correction"].hidden=true;ui["nature-correction"].hidden=true;
  const options={interactive:clickable};
  if(ph==="verb"){
    options.verbMode=c?"all":"selected";options.linkMode="none";
    if(c){options.good=verbIds;options.bad=new Set([...expanded(p,s.selection,"verb")].filter(i=>!verbIds.has(i)))}
  }else if(ph==="link"){
    options.linkMode=c?"all":"selected";
    if(c){options.good=liaison;options.bad=new Set([...expanded(p,s.selection,"link")].filter(i=>!liaison.has(i)))}
    const none=document.createElement("button");none.type="button";none.id="none-link";none.className="none-button";
    none.textContent="Aucun mot de liaison";none.setAttribute("aria-pressed",String(s.none));none.disabled=c;
    if(c){if(!liaison.size)none.classList.add("correct");else if(s.none)none.classList.add("wrong")}
    none.addEventListener("click",toggleNone);
    ui["answer-extra"].hidden=false;ui["answer-extra"].append(none);
  }else if(ph==="bound1"||ph==="bound2"){
    options.turquoise=expanded(p,ph==="bound1"?s.selection:s.firstBounds,"bound1");
    if(ph==="bound2")options.pink=expanded(p,c?s.secondBounds:s.selection,"bound2");
    if(c){
      ui["boundary-correction"].hidden=false;
      renderSentence(ui["correct-sentence"],{clauseColors:colorsFor(s.bounds.order),boundaryWords:boundaryWordsFor(s.bounds.order)});
    }
  }else if(ph==="nature1"||ph==="nature2"){
    if(c){options.clauseColors=colorsFor(s.bounds.order);renderNatureCorrection()}
    else{
      const k=ph==="nature1"?0:1;
      options.clauseColors=new Map(propById(s.bounds.order[k]).mots.map(i=>[i,k===0?"turquoise":"pink"]));
    }
  }else if(ph==="function"){
    const sub=p.propositions.find(x=>x.fonction);
    options.clauseColors=new Map(sub.mots.map(i=>[i,s.bounds.order.indexOf(sub.id)===0?"turquoise":"pink"]));
  }
  renderSentence(ui.sentence,options);
}
function renderNatureCorrection(){
  const box=ui["nature-correction"];box.hidden=false;box.replaceChildren();
  session.bounds.order.forEach((id,j)=>{
    const prop=propById(id),answer=session.natureAnswers[id],correct=answer===prop.nature;
    const item=document.createElement("div");item.className="nature-item "+(j===0?"turquoise":"pink");
    const title=document.createElement("strong");title.className="correct-text";title.textContent=choiceLabel(prop.nature,false);
    item.append(title);
    const given=document.createElement("span");given.className="given "+(correct?"correct-text":"wrong-text");
    given.textContent=correct?"Bonne réponse !":"Ta réponse : "+choiceLabel(answer,false);
    item.append(given);box.append(item);
  });
}
function renderFeedback(){
  const s=session,p=current(),ph=s.phase;
  let message="";
  if(s.corrected){
    if(ph==="verb"){
      const correct=scoreVerbs(p,s.selection)===1;
      message=correct?"Bonne réponse !":"Les verbes conjugués sont surlignés en vert ; les mots incorrectement sélectionnés, en rouge.";
    }else if(ph==="link"){
      message=scoreLinks(p,s.selection,s.none)?"Bonne réponse !":p.introducteur?"Le mot de liaison est surligné en vert.":"Il n’y a aucun mot de liaison dans cette phrase.";
    }else if(ph==="bound2"){
      message=s.bounds.score===2?"Les deux propositions sont correctement délimitées !":s.bounds.score===1?"Une proposition est correctement délimitée.":"Incorrect. Observe la délimitation des deux propositions.";
    }else if(ph==="function"){
      const func=p.propositions.find(x=>x.fonction).fonction;
      message=s.choice===func?"Bonne réponse !":"La bonne réponse est : "+functions[func]+".";
    }
  }
  ui.feedback.textContent=message;
}
function render(focus){
  const s=session,ph=s.phase,c=s.corrected;
  ui["phrase-progress"].textContent="Phrase "+(s.index+1)+" / "+s.phrases.length;
  ui["progress-fill"].style.width=((s.index+1)/s.phrases.length*100)+"%";
  ui.help.hidden=ph!=="link";
  ui.instruction.textContent=c&&ph==="nature2"?"Correction":c&&ph==="bound2"?"Ta réponse":instructions[ph];
  renderChoices();renderPhrase();renderFeedback();
  ui.action.textContent=c||ph==="bound1"?"Suivant":"Valider";
  ui.action.disabled=!c&&((ph==="link"&&!s.selection.size&&!s.none)||(["nature1","nature2","function"].includes(ph)&&!s.choice));
  if(focus){
    if(c)ui.action.focus({preventScroll:true});
    else ui.instruction.focus({preventScroll:true});
  }
}
function meterColor(value){return value<5?"#b37447":value<10?"#ae8746":value<13?"#8e9255":value<16?"#588b70":"#398367"}
function studentIdentity(){return {name:$("student-name")?.value.trim()||"",schoolClass:$("student-class")?.value.trim()||""}}
function results(){
  const n=grade(session.scores,session.max);
  show("result-screen");
  const {name,schoolClass}=studentIdentity(),identity=$("result-identity");
  if(identity){identity.textContent=[name&&"Nom : "+name,schoolClass&&"Classe : "+schoolClass].filter(Boolean).join(" · ");identity.hidden=!identity.textContent;}
  ui.grade.replaceChildren(document.createTextNode(fmt(n)+" "));
  const denominator=document.createElement("span");denominator.textContent="/ 20";ui.grade.append(denominator);
  ui["grade-fill"].style.width=n/20*100+"%";ui["grade-fill"].style.background=meterColor(n);
  ui["grade-track"].setAttribute("aria-valuenow",n);
  const perfect=session.skills.every(key=>session.scores[key]===session.max[key]);
  ui.comment.textContent=gradeComment(n,perfect,session.skills);
  ui["skill-results"].replaceChildren();
  for(const [key,label] of SKILLS){
    if(!session.skills.includes(key))continue;
    const v=session.scores[key],max=session.max[key],item=document.createElement("div");
    item.className="skill-item";
    const line=document.createElement("div");line.className="skill-label";
    for(const text of [label,max?fmt(v)+" / "+fmt(max):"Non évalué"]){
      const span=document.createElement("span");span.textContent=text;line.append(span);
    }
    const track=document.createElement("div");track.className="skill-track";
    const fill=document.createElement("div");fill.className="skill-fill";
    fill.style.width=(max?v/max*100:0)+"%";fill.style.background=meterColor(max?v/max*20:0);
    track.append(fill);item.append(line,track);ui["skill-results"].append(item);
  }
  ui.restart.focus({preventScroll:true});
}
function home(){session=null;show("start-screen");ui.start.focus({preventScroll:true})}
ui.start.addEventListener("click",start);
ui.action.addEventListener("click",scoreAndAdvance);
ui.restart.addEventListener("click",home);
ui.home.addEventListener("click",e=>{
  e.preventDefault();
  if(session&&session.index<session.phrases.length&&!ui["exercise-screen"].hidden){ui["leave-dialog"].returnValue="cancel";ui["leave-dialog"].showModal()}
  else home();
});
ui["leave-dialog"].addEventListener("close",()=>{if(ui["leave-dialog"].returnValue==="leave")home()});
ui.help.addEventListener("click",()=>ui["help-dialog"].showModal());
for(const dialog of [ui["help-dialog"],ui["leave-dialog"]]){
  dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close("cancel")});
}
// Les paramètres ne sont appliqués qu’après validation.
function syncSteps(){
  const valid=stepInputs.some(input=>input.checked);
  $("settings-save").disabled=!valid;
  $("steps-message").classList.toggle("invalid",!valid);
}
$("settings-button").addEventListener("click",()=>{
  stepInputs.forEach(input=>input.checked=activeSkills.includes(input.value));
  syncSteps();$("settings-dialog").showModal();
});
stepInputs.forEach(input=>input.addEventListener("change",syncSteps));
for(const [id,checked] of [["steps-all",true],["steps-none",false]]){
  $(id).addEventListener("click",()=>{stepInputs.forEach(input=>input.checked=checked);syncSteps()});
}
$("settings-cancel").addEventListener("click",()=>$("settings-dialog").close());
$("settings-save").addEventListener("click",()=>{
  const selected=stepInputs.filter(input=>input.checked).map(input=>input.value);
  if(!selected.length)return;
  activeSkills=selected;$("settings-dialog").close();
});
$("settings-dialog").addEventListener("click",e=>{if(e.target===$("settings-dialog"))$("settings-dialog").close()});

// Le tirage papier utilise le niveau choisi, mais les quatre consignes sont toujours les mêmes.
$("print-toggle").addEventListener("click",()=>{
  const options=$("print-options");
  if(options.hidden)$("print-count").value=document.querySelector('input[name=count]:checked').value;
  options.hidden=!options.hidden;$("print-toggle").setAttribute("aria-expanded",String(!options.hidden));
});
function printExercise(corrected){
  if(!corpus.length)return;
  try{
    const level=Number(document.querySelector('input[name=level]:checked').value);
    const phrases=draw(corpus,Number($("print-count").value),level);
    const w=window.open("","_blank");
    if(!w){alert("Autorisez les fenêtres surgissantes pour imprimer.");return}
    w.document.open();w.document.write(worksheetHTML(phrases,labels,corrected,studentIdentity()));w.document.close();
    // Les dimensions sont définies pour A4, puis contrôlées avant l'ouverture du dialogue.
    fitWorksheet(w.document);w.focus();w.print();
  }catch(err){
    console.error(err);ui["load-status"].textContent="Impossible de préparer le PDF. Réessaie.";
  }
}
function resultHTML(result,identity){
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const n=grade(result.scores,result.max),perfect=result.skills.every(key=>result.scores[key]===result.max[key]);
  const summary=SKILLS.filter(([k])=>result.skills.includes(k)).map(([k,label])=>`<tr><td>${esc(label)}</td><td>${result.max[k]?fmt(result.scores[k])+" / "+fmt(result.max[k]):"Non évalué"}</td></tr>`).join("");
  const details=result.history.map((item,i)=>`<section class="phrase"><h3>${i+1}. ${esc(item.phrase)}</h3>${item.rows.map(row=>`<div class="answer"><div class="row-title"><strong>${esc(row.title)}</strong><span>${fmt(row.score)} / ${fmt(row.max)}</span></div><div>Votre réponse : ${esc(row.answer)}</div><div>Réponse attendue : ${esc(row.expected)}</div></div>`).join("")}</section>`).join("");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Syntaxe — Résultats</title><style>
@page{size:A4;margin:13mm}*{box-sizing:border-box}body{font:10.5pt/1.4 Verdana,Arial,sans-serif;color:#222;margin:0}h1{text-align:center;font:700 22pt Georgia,serif;color:#393c66;margin:0 0 4mm}h2{font-size:13pt;color:#393c66;margin:5mm 0 2mm}h3{font-size:10.5pt;margin:0 0 2mm;color:#393c66;overflow-wrap:anywhere}.meta{border:1px solid #bbb;padding:2mm 3mm;display:flex;flex-wrap:wrap;gap:4mm;overflow-wrap:anywhere}.meta span{min-width:0}.grade{font-weight:bold;font-size:16pt;margin:4mm 0 1mm}.comment{margin:0 0 3mm}table{width:100%;border-collapse:collapse;break-inside:avoid}td{padding:1.6mm 2mm;border-bottom:1px solid #ddd}td:last-child{text-align:right;white-space:nowrap;font-weight:bold}.phrase{break-inside:avoid;border-top:1px solid #aaa;padding:3mm 0;overflow-wrap:anywhere}.answer{break-inside:avoid;padding:1mm 0;font-size:9.5pt}.row-title{display:flex;justify-content:space-between;gap:4mm}.row-title span{white-space:nowrap}footer{font-size:8pt;color:#555;margin-top:4mm}
</style></head><body><h1>Syntaxe — Résultats</h1><div class="meta"><span>Nom : ${esc(identity.name||"...............................")}</span><span>Classe : ${esc(identity.schoolClass||"..............")}</span><span>${result.phrases.length} phrases</span></div><p class="grade">Note : ${fmt(n)} / 20</p><p class="comment">${esc(gradeComment(n,perfect,result.skills))}</p><h2>Bilan par compétence</h2><table>${summary}</table><h2>Détail et corrigé</h2>${details}<footer>© Pierre Lemétayer – 2026</footer></body></html>`;
}
function printResult(){
  if(!session||session.index<session.phrases.length)return;
  const w=window.open("","_blank");
  if(!w){alert("Autorisez les fenêtres surgissantes pour imprimer.");return}
  w.document.open();w.document.write(resultHTML(session,studentIdentity()));w.document.close();
  w.focus();w.print();
}
$("print-result")?.addEventListener("click",printResult);
$("print-corrected").addEventListener("click",()=>printExercise(true));
$("print-exercise").addEventListener("click",()=>printExercise(false));
load();

