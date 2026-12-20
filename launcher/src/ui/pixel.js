/* Textures et icônes pixel dessinées au runtime (aucune image externe). */
const PX = (() => {
  function rng(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}}
  function tile(size, fn, seed){
    const c=document.createElement("canvas");c.width=c.height=size;const g=c.getContext("2d");const r=rng(seed);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){g.fillStyle=fn(x,y,r);g.fillRect(x,y,1,1)}
    return c.toDataURL();
  }
  const pick=(r,a)=>a[Math.floor(r()*a.length)];
  const dirt=["#79553a","#6c4a30","#866043","#5c3f28","#8f6a4c","#966c4a"];
  const stone=["#7d7d7d","#747474","#868686","#6a6a6a","#8f8f8f","#7a7a7a"];
  const grass=["#5d9c38","#6aae41","#4f8a2e","#73b84a","#589534"];
  const deep=["#3a3a40","#34343a","#404048","#2e2e33","#45454d"];
  const T={
    dirt:()=>tile(16,(x,y,r)=>pick(r,dirt),7),
    stone:()=>tile(16,(x,y,r)=>pick(r,stone),11),
    deep:()=>tile(16,(x,y,r)=>pick(r,deep),23),
    grassSide:()=>{const edge=[3,4,3,2,4,5,3,2,3,4,2,3,5,4,3,2];
      return tile(16,(x,y,r)=>y<edge[x]?pick(r,grass):(y==edge[x]&&r()<.5?pick(r,grass):pick(r,dirt)),5)},
    planks:()=>tile(16,(x,y,r)=>{const b=["#a0814c","#9a7b48","#a88a53","#93754a"];
      if(y%4==3)return"#6e5532"; if((y>>2)%2?x==11:x==4)return"#7a5e38"; return pick(r,b)},3),
  };
  const PAL={K:"#1b1b1b",W:"#ffffff",w:"#d8d8d8",R:"#d2312b",r:"#8a1d1a",G:"#5d9c38",g:"#3c6e22",
    D:"#7a5539",d:"#56392a",B:"#26262b",L:"#7cfc5a",b:"#7b3a24",y:"#f0c93a",Y:"#b28a12",O:"#a77a43",
    o:"#6e4e27",S:"#c79c78",s:"#a97f5f",H:"#4a3222",P:"#8a5a4a",E:"#3d6ccf",e:"#2b4f9b",C:"#9aa0a6",c:"#5f656b",
    T:"#3fc7b6",t:"#21857a",M:"#a64ec7"};
  const ICONS={
    home:["GGGGGGGG","GgGGgGGg","gDgDDgDg","DDDdDDDD","DdDDDDdD","DDDDdDDD","DdDDDDDD","DDDdDDdD"],
    console:["KKKKKKKK","KBBBBBBK","KBLBBBBK","KBBLBBBK","KBLBBBBK","KBBBBLLK","KBBBBBBK","KKKKKKKK"],
    mods:[".KKKKKK.","KbbbbbWK","KbyybbWK","KbbbbbWK","KbyyybWK","KbbbbbWK","KbbbbbWK",".KKKKKK."],
    players:[".HHHHHH.","HHHHHHHH","HSSSSSSH","SWKSSKWS","SSSSSSSS","SSSPPSSS","SsSSSSsS",".SSSSSS."],
    settings:["...CC...",".C.CC.C.","..CCCC..","CCCKKCCC","CCCKKCCC","..CCCC..",".C.CC.C.","...CC..."],
    configs:[".wwwww..",".wKKKww.",".wwwwww.",".wKKKKw.",".wwwwww.",".wKKwKw.",".wwwwww.","........"],
    backups:["KKKKKKKK","KOOOOOOK","KOOOOOOK","KKKyyKKK","KooyyooK","KOOOOOOK","KOOOOOOK","KKKKKKKK"],
    account:["........",".yyy....","y...y...","y...yyyy","y...y.Y.",".yyy..Y.","........","........"],
    heart:[".rr.rr..","rRRrRRr.","rRWRRRr.","rRRRRRr.",".rRRRr..","..rRr...","...r....","........"],
    emerald:["...TT...","..TTTt..",".TWTTTt.","TTTTTTTt","tTTTTTTt",".tTTTtt.","..tTtt..","...tt..."],
    pick:[".CCCC...","C....C..","....KC..","...K..C.","..K.....",".K......","K.......","........"],
    redstone:["........","..r..r..","...RR...",".rRRRRr.","..RRRR..",".r.RR.r.","........","........"],
  };
  function icon(name,scale=4){
    const m=ICONS[name];if(!m)return"";const n=m.length;const c=document.createElement("canvas");
    c.width=c.height=n*scale;const g=c.getContext("2d");
    m.forEach((row,y)=>[...row].forEach((ch,x)=>{if(ch!=="."){g.fillStyle=PAL[ch];g.fillRect(x*scale,y*scale,scale,scale)}}));
    return c.toDataURL();
  }
  function apply(){
    const s=document.documentElement.style;
    for(const k of Object.keys(T))s.setProperty("--tx-"+k,`url(${T[k]()})`);
    document.querySelectorAll("[data-icon]").forEach(el=>{
      const i=document.createElement("img");i.src=icon(el.dataset.icon,+(el.dataset.scale||4));i.alt="";i.className="px-icon";
      el.prepend(i)});
  }
  return {apply,icon};
})();
