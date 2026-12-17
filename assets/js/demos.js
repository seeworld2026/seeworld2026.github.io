(()=>{
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const groups=Array.from(document.querySelectorAll('.triplets article'),article=>{
 const clips=[...article.querySelectorAll('video')];
 const delay=Number(article.dataset.delay || 0);
 const pausedClips=new Set(reduceMotion ? clips : []);
 function play(clip){
   if(!clip.paused || clip.ended || clip.readyState<3 || pausedClips.has(clip))return;
   clip.play().catch(error=>{
     if(error.name==='NotAllowedError')pausedClips.add(clip);
   });
 }
 let pairedStart=true,visible=false,resetting=false,frame=0;
 function startRecording(){
   frame=0;
   if(clips[0].paused || !visible || pausedClips.size)return;
   if(clips[0].currentTime<delay)frame=requestAnimationFrame(startRecording);
   else update();
 }
 function update(){
   cancelAnimationFrame(frame);
   if(!visible||document.hidden||document.querySelector('dialog[open]')){
     clips.forEach(v=>v.pause());return;
   }
   // While one video is paused, its partner can play and loop independently.
   if(pausedClips.size){
     for(const clip of clips){
       if(pausedClips.has(clip))continue;
       if(clip.ended)clip.currentTime=0;
       play(clip);
     }
     return;
   }
   if(clips.some(v=>!v.ended&&v.readyState<3)){
     clips.forEach(v=>v.pause());return;
   }
   if(clips.every(v=>v.ended)){
     if(resetting)return;
     resetting=true; pairedStart=true;
     clips.forEach(v=>v.currentTime=0);
     resetting=false;
     return;
   }
   const waiting=pairedStart && clips[0].currentTime<delay;
   if(!waiting)pairedStart=false;
   if(waiting)frame=requestAnimationFrame(startRecording);
   clips.forEach((clip,i)=>{if(i!==1||!waiting)play(clip)});
 }
 clips.forEach(clip=>{
   clip.playbackRate=1;
   for(const ev of ['canplay','ended','waiting','seeked'])clip.addEventListener(ev,update);
   clip.addEventListener('click',()=>{
     pairedStart=false;
     if(clip.paused||clip.ended){
       pausedClips.delete(clip);
       if(clip.ended)clip.currentTime=0;
       play(clip);
     }else{
       pausedClips.add(clip);
       clip.pause();
     }
     update();
   });
 });
 // Fetch nearby pairs before entry, but only play while visible.
 const warm = new IntersectionObserver(([entry])=>{
   if (!entry.isIntersecting) return;
   warm.disconnect();
   for (const clip of clips) clip.preload = 'auto';
 }, {rootMargin:'300px 0px'});
 warm.observe(article);
 new IntersectionObserver(([entry])=>{
   visible=entry.isIntersecting;
   update();
 }).observe(article);
 return update;
});
function refresh(){groups.forEach(f=>f())}
document.addEventListener('visibilitychange',refresh);
document.querySelectorAll('[data-full]').forEach(a=>{
 const dialog=document.getElementById(a.dataset.full);
 a.onclick=()=>{dialog.showModal();dialog.scrollTop=0;refresh()};
 dialog.onclose=refresh;
});
refresh();
})();
