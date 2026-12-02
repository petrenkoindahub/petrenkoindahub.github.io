// Preserve a shared section/article link while the visitor solves the entrance puzzle.
const lobby=document.querySelector('#lobby');
let requested=location.hash;
function revealRequested(){
  if(!lobby||lobby.hidden||!requested)return;
  let id;try{id=decodeURIComponent(requested.slice(1));}catch{return;}
  const target=document.getElementById(id);
  if(!target||!lobby.contains(target))return;
  const details=target.matches('article')?target.querySelector('details'):null;
  if(details)details.open=true;
  requestAnimationFrame(()=>target.scrollIntoView({behavior:'instant',block:'start'}));
  requested='';
}
new MutationObserver(revealRequested).observe(lobby,{attributes:true,attributeFilter:['hidden']});
addEventListener('hashchange',()=>{requested=location.hash;revealRequested();});
revealRequested();
