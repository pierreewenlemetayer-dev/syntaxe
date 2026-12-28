/** Règles de tirage et de notation, indépendantes de l’interface. */
export const TYPES = ["juxtaposition","coordination","relative","completive","circonstancielle","interrogative"];
export const NATURES = ["independante_juxtaposee","independante_coordonnee","principale","subordonnee_relative","subordonnee_conjonctive_completive","subordonnee_conjonctive_circonstancielle","subordonnee_interrogative"];
export const FUNCTIONS = ["epithete","sujet","cod","attribut_du_sujet","cc_temps","cc_cause","cc_but","cc_consequence","cc_condition"];
export const SKILLS = [
  ["verbs","Repérer les verbes conjugués"],["links","Repérer les mots de liaison"],
  ["bounds","Délimiter les propositions"],["natures","Identifier la nature"],["functions","Identifier la fonction"]
];
export function shuffle(input, rng=Math.random) {
  const values=[...input];
  for(let i=values.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[values[i],values[j]]=[values[j],values[i]]}
  return values;
}
export function draw(phrases,count,level=0,rng=Math.random,functionsOnly=false) {
  if(![5,10,20].includes(count)||![0,1,2,3].includes(level)) throw Error("Paramètres invalides");
  const subordinateTypes=functionsOnly?shuffle(TYPES.slice(2),rng):[];
  const kinds=functionsOnly?subordinateTypes.flatMap((kind,i)=>Array(Math.floor(count/4)+(i<count%4?1:0)).fill(kind)):count===5?[TYPES[Math.floor(rng()*2)],...TYPES.slice(2)]:
    TYPES.flatMap((kind,i)=>Array((i<2?1:2)*(count/10)).fill(kind));
  const order=shuffle([1,2,3],rng);
  const levels=level?Array(count).fill(level):order.flatMap((n,i)=>Array(Math.floor(count/3)+(i<count%3?1:0)).fill(n));
  const ks=shuffle(kinds,rng),ls=shuffle(levels,rng);
  const pools=new Map();
  for(const p of phrases){
    const key=p.construction+":"+p.niveau;
    if(!pools.has(key))pools.set(key,[]);
    pools.get(key).push(p);
  }
  for(const [key,items] of pools)pools.set(key,shuffle(items,rng));
  const chosen=ks.map((k,i)=>{
    const p=pools.get(k+":"+ls[i])?.pop();
    if(!p)throw Error("Corpus insuffisant pour le tirage équilibré");
    return p;
  });
  return shuffle(chosen,rng);
}
/** L'annotation de tête et de groupe permet d'exclure la suite du GN interrogatif. */
export function linkWords(p) {
  const intro=p.introducteur;
  if(!intro)return [];
  const headEnd=Math.max(...intro.tete);
  return intro.groupe.filter(i=>i<=headEnd);
}
export function verbUnit(p,i){return p.verbes_conjugues.find(u=>u.mots.includes(i))?.mots??[i]}
export function linkUnit(p,i){const l=linkWords(p);return l.includes(i)?l:[i]}
export function anchor(p,i,phase){
  if(phase==="verb")return verbUnit(p,i)[0];
  if(["link","bound1","bound2"].includes(phase))return linkUnit(p,i)[0];
  return i;
}
/** Une borne choisie à la première passe, y compris tout son groupe de liaison, est verrouillée à la seconde. */
export function isSecondBoundaryLocked(p,firstBounds,index){
  return firstBounds.has(anchor(p,index,"bound2"));
}
export function expanded(p,selection,phase) {
  const out=new Set();
  for(const i of selection){
    const unit=phase==="verb"?verbUnit(p,i):linkUnit(p,i);
    for(const n of unit)out.add(n);
  }
  return out;
}
export function scoreVerbs(p,selection){
  const good=new Set(p.verbes_conjugues.map(v=>v.mots[0]));
  let hit=0,miss=0;
  for(const i of new Set([...selection].map(i=>anchor(p,i,"verb"))))good.has(i)?hit++:miss++;
  return Math.max(0,0.5*(hit-miss));
}
export function scoreLinks(p,selection,none){
  const l=linkWords(p);
  const s=new Set([...selection].map(i=>anchor(p,i,"link")));
  return l.length?Number(!none&&s.size===1&&s.has(l[0])):Number(none&&s.size===0);
}
export function boundaryPairs(p,prop){
  const l=linkWords(p),start=prop.mots[0],end=prop.mots.at(-1),starts=new Set([anchor(p,start,"bound1")]);
  if(l.length){
    if(l.includes(start)){
      const following=prop.mots.find(i=>i>l.at(-1));
      if(following!==undefined)starts.add(anchor(p,following,"bound1"));
    }else if(p.construction==="coordination" && prop.id===2)starts.add(l[0]);
  }
  const last=anchor(p,end,"bound1");
  return [...starts].filter(i=>i!==last).map(i=>new Set([i,last]));
}
function equalSet(a,b){return a.size===b.size&&[...a].every(i=>b.has(i))}
export function matchBounds(p,selection,prop){
  const s=new Set([...selection].map(i=>anchor(p,i,"bound1")));
  return s.size===2&&boundaryPairs(p,prop).some(pair=>equalSet(s,pair));
}
/** Associe au mieux les deux réponses à deux propositions distinctes. */
export function resolveBounds(p,first,second){
  const [a,b]=p.propositions;
  const direct=[matchBounds(p,first,a),matchBounds(p,second,b)];
  const reverse=[matchBounds(p,first,b),matchBounds(p,second,a)];
  const sum=x=>x.filter(Boolean).length;
  return (sum(reverse)>sum(direct)||(sum(reverse)===sum(direct)&&reverse[0]&&!direct[0]))?
    {order:[b.id,a.id],correct:reverse,score:sum(reverse)}:
    {order:[a.id,b.id],correct:direct,score:sum(direct)};
}
export function scoreNature(prop,answer){return Number(prop.nature===answer)}
export function scoreFunction(prop,answer){return Number(prop.fonction===answer)}
export function maxScores(phrases,skills=SKILLS.map(([key])=>key)){
  const max={verbs:phrases.length,links:phrases.length,bounds:2*phrases.length,natures:2*phrases.length,functions:phrases.filter(p=>p.propositions.some(x=>x.fonction)).length};
  for(const key of Object.keys(max))if(!skills.includes(key))max[key]=0;
  return max;
}
/** Les étapes sont indépendantes ; seules celles demandées et applicables sont proposées. */
export function phasesFor(p,skills){
  const has=key=>skills.includes(key);
  return [
    ...(has("verbs")?["verb"]:[]),
    ...(has("links")?["link"]:[]),
    ...(has("bounds")?["bound1","bound2"]:[]),
    ...(has("natures")?["nature1","nature2"]:[]),
    ...(has("functions")&&p.propositions.some(x=>x.fonction)?["function"]:[])
  ];
}
export function grade(scores,max){
  const total=Object.values(scores).reduce((a,b)=>a+b,0),den=Object.values(max).reduce((a,b)=>a+b,0);
  return den?Math.round(total/den*40)/2:0;
}
export function gradeComment(n,perfect=n===20,skills=SKILLS.map(([key])=>key)){
  // Même barème pour les trois configurations ; le commentaire porte sur l'exercice réalisé.
  if(skills.length===1){
    const focus={
      verbs:["le repérage des verbes conjugués","au repérage des verbes conjugués","Tu repères correctement la plupart des verbes conjugués.","Tu as correctement repéré tous les verbes conjugués, sans aucune erreur !"],
      links:["le repérage des mots de liaison","au repérage des mots de liaison","Tu repères correctement la plupart des mots de liaison.","Tu as correctement repéré tous les mots de liaison, sans aucune erreur !"],
      bounds:["la délimitation des propositions","à la délimitation des propositions","Tu délimites correctement la plupart des propositions.","Tu as correctement délimité toutes les propositions, sans aucune erreur !"],
      natures:["l’identification de la nature des propositions","à l’identification de la nature des propositions","Tu identifies correctement la nature de la plupart des propositions.","Tu as correctement identifié la nature de toutes les propositions, sans aucune erreur !"],
      functions:["l’identification de la fonction des propositions subordonnées","à l’identification de la fonction des propositions subordonnées","Tu identifies correctement la fonction de la plupart des propositions subordonnées.","Tu as correctement identifié la fonction de toutes les propositions subordonnées, sans aucune erreur !"]
    };
    const [topic,training,good,allCorrect]=focus[skills[0]];
    if(n<5)return "Ne te décourage pas ! Continue à t’entraîner "+training+".";
    if(n<10)return "Encore quelques difficultés dans "+topic+". Observe bien les corrections et poursuis ton entraînement.";
    if(n<13)return "C’est encourageant ! Continue à travailler "+topic+".";
    if(n<16)return "Bon travail ! "+good;
    if(n<18)return "Très beau travail ! Tu maîtrises bien "+topic+".";
    if(n<20||!perfect)return "Excellent travail ! Tu maîtrises presque parfaitement "+topic+".";
    return "Bravo ! "+allCorrect;
  }
  if(skills.length<SKILLS.length){
    if(n<5)return "Ne te décourage pas ! Prends le temps de relire les corrections avant de recommencer.";
    if(n<10)return "Encore quelques difficultés. Observe bien les corrections et poursuis ton entraînement.";
    if(n<13)return "C’est encourageant ! Reviens sur tes erreurs pour mieux les comprendre.";
    if(n<16)return "Bon travail ! La plupart de tes réponses sont correctes.";
    if(n<18)return "Très bon travail ! Il ne reste que quelques erreurs à corriger.";
    if(n<20||!perfect)return "Excellent travail ! Tu as presque tout réussi.";
    return "Bravo ! Toutes tes réponses sont correctes !";
  }
  if(n<5)return "Ne te décourage pas ! Reprends les étapes de l’analyse une à une.";
  if(n<10)return "Poursuis tes efforts : chaque exercice te permet de progresser.";
  if(n<13)return "C’est encourageant ! Poursuis ton entraînement en prenant le temps de comprendre tes erreurs.";
  if(n<16)return "Bon travail ! Ta méthode d’analyse est solide. Continue de t’exercer pour t’améliorer encore.";
  if(n<18)return "Très beau travail ! Tu analyses les propositions avec beaucoup de justesse.";
  if(n<20||!perfect)return "Excellent travail ! Tu maîtrises presque parfaitement l’analyse des propositions.";
  return "Bravo ! Une analyse grammaticale sans faute !";
}

