import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {SKILLS,phasesFor,draw,anchor,expanded,linkWords,isSecondBoundaryLocked,scoreVerbs,scoreLinks,boundaryPairs,matchBounds,resolveBounds,scoreNature,scoreFunction,maxScores,grade,gradeComment} from "../engine.js";
import {annotatedSentence,worksheetHTML} from "../worksheet.js";
const labels=JSON.parse(readFileSync(new URL("../data/index.json",import.meta.url))).natures;
const all=Array.from({length:5},(_,i)=>JSON.parse(readFileSync(new URL("../data/corpus-"+(i+1)+".json",import.meta.url)))).flat();
const find=n=>all.find(p=>p.id===String(n).padStart(3,"0"));
const text=(p,ids)=>ids.map(i=>p.tokens[i].texte).join(" ");
const counts=(arr,key)=>arr.reduce((o,x)=>(o[x[key]]=(o[x[key]]||0)+1,o),{});
test("500 entrées et chaque réponse de référence donne le maximum",()=>{
  assert.equal(all.length,500);
  assert.equal(new Set(all.map(p=>p.id)).size,500);
  for(const p of all){
    assert.equal(scoreVerbs(p,new Set(p.verbes_conjugues.map(v=>v.mots.at(-1)))),1,p.id);
    const l=linkWords(p);
    assert.equal(scoreLinks(p,new Set(l.slice(-1)),!l.length),1,p.id);
    const pairs=p.propositions.map(x=>boundaryPairs(p,x)[0]);
    assert.equal(resolveBounds(p,...pairs).score,2,p.id);
    assert.equal(resolveBounds(p,...pairs.reverse()).score,2,p.id);
    assert.equal(resolveBounds(p,pairs[0],pairs[0]).score,1,p.id);
    for(const prop of p.propositions){
      assert.equal(scoreNature(prop,prop.nature),1);
      if(prop.fonction)assert.equal(scoreFunction(prop,prop.fonction),1);
    }
    const p0=p.propositions[0],p1=p.propositions[1];
    const mixed=new Set([p0.mots[0],p1.mots.at(-1)]);
    assert.equal(matchBounds(p,mixed,p0)||matchBounds(p,mixed,p1),false,p.id);
  }
});
test("tirages : 1200 exercices, taille, niveaux et constructions exacts",()=>{
  for(const n of [5,10,20])for(const l of [0,1,2,3])for(let i=0;i<100;i++){
    const d=draw(all,n,l);assert.equal(d.length,n);
    assert.equal(new Set(d.map(x=>x.id)).size,n);
    const types=counts(d,"construction"),levels=counts(d,"niveau");
    for(const k of ["relative","completive","circonstancielle","interrogative"])assert.equal(types[k],n/5);
    assert.equal((types.juxtaposition||0)+(types.coordination||0),n/5);
    if(n>5)for(const k of ["juxtaposition","coordination"])assert.equal(types[k],n/10);
    if(l)assert.deepEqual(levels,{[l]:n});
    else assert.ok(Math.max(...Object.values(levels))-Math.min(...Object.values(levels))<=1&&Object.keys(levels).length===3);
  }
});
test("groupes interrogatifs et relatifs, sans la suite nominale",()=>{
  for(const [id,expected] of [[20,"À condition que"],[500,"à quelle"],[497,"combien"],[325,"à partir de quelle"],[400,"au bout de combien"],[375,"dans lequel"],[285,"près duquel"],[499,"par où"],[74,"ce qui"],[485,"à laquelle"]]){
    const p=find(id);assert.equal(text(p,linkWords(p)),expected,String(id));
    for(const i of linkWords(p))assert.equal(scoreLinks(p,new Set([i]),false),1);
  }
});
test("groupes verbaux et erreurs : 0 / 0,5 / 1",()=>{
  const p=find(3);const [v,w]=p.verbes_conjugues;
  assert.equal(anchor(p,v.mots[0],"verb"),anchor(p,v.mots.at(-1),"verb"));
  assert.equal(scoreVerbs(p,new Set(v.mots)),.5);
  assert.equal(scoreVerbs(p,new Set([v.mots[0],w.mots[0],0])),.5);
  assert.equal(scoreVerbs(p,new Set([v.mots[0],0,1])),0);
  assert.equal(scoreVerbs(p,new Set()),0);
  assert.equal(scoreVerbs(p,new Set([v.mots[0],w.mots[0]])),1);
  assert.notEqual(anchor(p,v.mots[0],"bound1"),anchor(p,v.mots.at(-1),"bound1"));
});
test("liaison, réponse exclusive et absence de liaison",()=>{
  const p=find(500),l=linkWords(p);
  assert.equal(scoreLinks(p,new Set([l[0],l[1]]),false),1);
  assert.equal(scoreLinks(p,new Set([l[0],l.at(-1)+1]),false),0);
  const x=find(1);
  assert.equal(scoreLinks(x,new Set(),true),1);
  assert.equal(scoreLinks(x,new Set(),false),0);
  assert.equal(scoreLinks(x,new Set([1]),true),0);
});
test("bornes, groupes solidaires, tolérance et enchâssement",()=>{
  for(const id of [500,497,20,485,29,285]){
    const p=find(id),l=linkWords(p);
    const sub=p.propositions.find(x=>x.fonction)||p.propositions[1];
    const end=sub.mots.at(-1);
    for(const x of l)assert.ok(matchBounds(p,new Set([x,end]),sub),String(id));
    assert.ok(matchBounds(p,new Set([l.at(-1)+1,end]),sub),String(id));
    assert.equal(matchBounds(p,new Set([l[0],l.at(-1)+1,end]),sub),false);
  }
  const p=find(7);
  const [main,sub]=p.propositions;
  assert.deepEqual(main.segments.map(x=>x.mots),[[0,1],[7,8,9]]);
  assert.ok(matchBounds(p,new Set([9,0]),main));
  assert.ok(matchBounds(p,new Set([6,2]),sub));
  assert.equal(resolveBounds(p,new Set([2,6]),new Set([0,9])).score,2);
});
test("barème normalisé, aucune perte inter-passes",()=>{
  const m=maxScores(draw(all,10,0));assert.deepEqual(m,{verbs:10,links:10,bounds:20,natures:20,functions:8});
  assert.equal(grade(m,m),20);
  assert.equal(grade({...m,verbs:9.5},m),20);
  assert.equal(grade({verbs:0,links:0,bounds:0,natures:0,functions:0},m),0);
  assert.match(gradeComment(20),/sans faute/);
});
test("appartenance grammaticale : seuls les coordonnants restent hors proposition",()=>{
  for(const p of all){
    const words=p.tokens.filter(t=>t.cliquable).map(t=>t.id);
    const assigned=new Set(p.propositions.flatMap(pr=>pr.mots));
    const omitted=words.filter(i=>!assigned.has(i));
    const l=linkWords(p);
    if(p.construction==="coordination"){
      assert.deepEqual(omitted,l,p.id);
      for(const pr of p.propositions){
        assert.ok(l.every(i=>!pr.mots.includes(i)),p.id);
      }
    }else{
      assert.deepEqual(omitted,[],p.id);
      if(l.length){
        const sub=p.propositions.find(pr=>pr.nature.startsWith("subordonnee_"));
        assert.ok(sub && l.every(i=>sub.mots.includes(i)),p.id);
      }
    }
  }
});
test("une liaison peut être une borne initiale, jamais une borne finale",()=>{
  for(const p of all){
    const l=linkWords(p);
    if(!l.length)continue;
    const [a,b]=p.propositions;
    for(const pr of [a,b]){
      const last=pr.mots.at(-1);
      assert.ok(!l.includes(last),p.id);
      for(const pair of boundaryPairs(p,pr))assert.ok(pair.has(last),p.id);
    }
    if(p.construction==="coordination"){
      for(const i of l){
        assert.equal(matchBounds(p,new Set([a.mots[0],i]),a),false,p.id);
        assert.equal(matchBounds(p,new Set([a.mots[0],i]),b),false,p.id);
        assert.equal(matchBounds(p,new Set([i,b.mots.at(-1)]),b),true,p.id);
        assert.equal(matchBounds(p,new Set([b.mots[0],b.mots.at(-1)]),b),true,p.id);
      }
    }
  }
});

test("les choix de la première proposition sont verrouillés au second passage",()=>{
  for(const p of all){
    const words=p.tokens.filter(t=>t.cliquable).map(t=>t.id);
    // Même si l'élève a sélectionné quatre bornes, chacune reste verrouillée.
    const allBounds=new Set(p.propositions.flatMap(pr=>[pr.mots[0],pr.mots.at(-1)]).map(i=>anchor(p,i,"bound1")));
    for(const i of words)assert.equal(isSecondBoundaryLocked(p,allBounds,i),allBounds.has(anchor(p,i,"bound2")),p.id);
    // Une locution est verrouillée en entier, quel que soit le mot cliqué.
    const l=linkWords(p);
    if(l.length){
      const first=new Set([anchor(p,l.at(-1),"bound1")]);
      for(const i of l)assert.ok(isSecondBoundaryLocked(p,first,i),p.id);
      for(const i of words.filter(i=>!l.includes(i)))assert.ok(!isSecondBoundaryLocked(p,first,i),p.id);
    }
  }
});

test("arrondi au demi-point et distinction entre 20 arrondi et sans-faute",()=>{
  for(const [total,expected] of [[0,0],[24,0],[25,.5],[1424,14],[1425,14.5],[1474,14.5],[1475,15],[1974,19.5],[1975,20],[2000,20]]){
    assert.equal(grade({points:total},{points:2000}),expected);
  }
  assert.doesNotMatch(gradeComment(20,false),/sans faute/);
  assert.match(gradeComment(20,true),/sans faute/);
});


test("sélection des étapes : 31 combinaisons non vides et barème adapté",()=>{
  const keys=SKILLS.map(([key])=>key);
  for(let mask=1;mask<32;mask++){
    const skills=keys.filter((_,i)=>mask&(1<<i));
    const onlyFunctions=skills.length===1&&skills[0]==="functions";
    const phrases=draw(all,20,0,Math.random,onlyFunctions);
    const max=maxScores(phrases,skills);
    const earned=Object.fromEntries(keys.map(k=>[k,0]));
    for(const p of phrases){
      const phases=phasesFor(p,skills);
      assert.ok(phases.length);
      const phaseKeys={verb:"verbs",link:"links",bound1:"bounds",bound2:"bounds",nature1:"natures",nature2:"natures",function:"functions"};
      for(const ph of phases){
        const key=phaseKeys[ph];
        assert.ok(skills.includes(key));
        earned[key]++;
      }
      if(phases.includes("function"))assert.ok(p.propositions.some(x=>x.fonction));
    }
    assert.deepEqual(earned,max);
    assert.equal(grade(earned,max),20);
    for(const key of keys.filter(k=>!skills.includes(k)))assert.equal(max[key],0);
  }
});
test("tirage fonction seule : chaque phrase a une subordonnée et niveaux/types équilibrés",()=>{
  for(const n of [5,10,20])for(const l of [0,1,2,3])for(let i=0;i<100;i++){
    const d=draw(all,n,l,Math.random,true);
    assert.equal(d.length,n);
    assert.equal(new Set(d.map(x=>x.id)).size,n);
    assert.ok(d.every(p=>p.propositions.some(x=>x.fonction)));
    const kinds=Object.values(counts(d,"construction"));
    assert.equal(kinds.length,4);assert.ok(Math.max(...kinds)-Math.min(...kinds)<=1);
    const levels=counts(d,"niveau");
    if(l)assert.deepEqual(levels,{[l]:n});
    else assert.ok(Object.keys(levels).length===3&&Math.max(...Object.values(levels))-Math.min(...Object.values(levels))<=1);
  }
});
test("correction imprimée : deux propositions, liaison groupée et texte intact pour les 500 phrases",()=>{
  const decode=s=>s.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'");
  for(const p of all){
    const a=annotatedSentence(p);
    assert.equal((a.match(/class="bracket">\[/g)||[]).length,2,p.id);
    assert.equal((a.match(/class="bracket">\]/g)||[]).length,2,p.id);
    assert.equal((a.match(/class="circled"/g)||[]).length,Number(linkWords(p).length>0),p.id);
    assert.equal(decode(a.replace(/<sup>.*?<\/sup>/g,"").replace(/<[^>]+>/g,"").replace(/[\[\]]/g,"")),p.phrase,p.id);
    if(p.propositions[0].segments.length>1)assert.match(a,/<span class="bracket">\]<\/span><sup>2<\/sup>.*<span class="bracket">\]<\/span><sup>1<\/sup>/);
  }
  for(const count of [5,10,20]){
    const phrases=draw(all,count);
    assert.equal((worksheetHTML(phrases,labels,false).match(/<section class="sheet/g)||[]).length,1);
    const corrected=worksheetHTML(phrases,labels,true);
    assert.equal((corrected.match(/<section class="sheet/g)||[]).length,2);
    assert.equal((corrected.match(/<li>/g)||[]).length,2*count);
  }
});

test("encouragements : 30 sélections ciblées sans généralisation à toute l’analyse",()=>{
  const keys=SKILLS.map(([key])=>key);
  const topics=["verbes conjugués","mots de liaison","délimitation des propositions","nature des propositions","fonction des propositions subordonnées"];
  for(let mask=1;mask<31;mask++){
    const skills=keys.filter((k,i)=>mask&(1<<i));
    for(let n=0;n<=20;n+=.5){
      const comment=gradeComment(n,false,skills);
      assert.doesNotMatch(comment,/analyse|sans faute|toutes tes réponses/i);
      if(n>=10){
        const expected=skills.length===1?topics[keys.indexOf(skills[0])]:"les compétences travaillées";
        assert.ok(comment.includes(expected),comment);
      }
    }
    assert.equal(gradeComment(20,true,skills),"Bravo ! Toutes tes réponses sont correctes !");
  }
  for(let n=0;n<=20;n+=.5)assert.equal(gradeComment(n,false,keys),gradeComment(n,false));
  assert.equal(gradeComment(20,true,keys),"Bravo ! Une analyse grammaticale sans faute !");
});

test("fiche papier : encart d’identité au recto seulement et consigne justifiée",()=>{
  for(const n of [5,10,20])for(const corrected of [false,true]){
    const html=worksheetHTML(draw(all,n),labels,corrected);
    assert.equal((html.match(/class="student-info"/g)||[]).length,1);
    assert.match(html,/<div class="student-name">Nom : /);
    assert.match(html,/<div class="student-class">Classe : /);
    assert.match(html,/\.instruction\s*\{[^}]*text-align:justify/);
    const recto=html.split('<section class="sheet answers')[0];
    assert.ok(recto.includes('class="student-info"'));
    assert.ok(recto.indexOf('class="student-info"')<recto.indexOf('class="instruction"'));
    if(corrected)assert.ok(!html.split('<section class="sheet answers')[1].includes('class="student-info"'));
  }
});
