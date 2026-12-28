// Keep the student panel aligned with Bangladesh time, including open tabs.
(()=>{
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',hour:'2-digit',hourCycle:'h23'});
  const phaseForHour=hour=>hour>=5&&hour<11?'morning':hour>=11&&hour<17?'day':hour>=17&&hour<20?'evening':'night';
  const update=()=>{const phase=phaseForHour(Number(clock.format(new Date())));if(document.documentElement.dataset.studentTime!==phase)document.documentElement.dataset.studentTime=phase;};
  update();setInterval(update,60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
  window.addEventListener('pageshow',update);
})();
