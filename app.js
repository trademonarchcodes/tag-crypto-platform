const menuButton=document.querySelector('.menu-toggle');const nav=document.querySelector('.main-nav');if(menuButton&&nav){menuButton.addEventListener('click',()=>{const open=nav.classList.toggle('open');menuButton.setAttribute('aria-expanded',String(open));});nav.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>{nav.classList.remove('open');menuButton.setAttribute('aria-expanded','false');}));}document.querySelectorAll('.faq-list details').forEach(item=>{item.addEventListener('toggle',()=>{if(item.open){document.querySelectorAll('.faq-list details').forEach(other=>{if(other!==item)other.open=false;});}});});

/* TAG launch countdown timer */
(()=>{
  const countdown=document.querySelector('.launch-countdown');
  if(!countdown)return;
  // The target is midnight at the start of 5 January 2027 in West Africa Time (UTC+1).
  const launchTime=new Date('2027-01-05T00:00:00+01:00').getTime();
  const parts={
    days:countdown.querySelector('[data-countdown-days]'),
    hours:countdown.querySelector('[data-countdown-hours]'),
    minutes:countdown.querySelector('[data-countdown-minutes]'),
    seconds:countdown.querySelector('[data-countdown-seconds]')
  };
  const note=countdown.querySelector('[data-countdown-note]');
  const pad=value=>String(value).padStart(2,'0');
  let intervalId;
  const update=()=>{
    const remaining=launchTime-Date.now();
    if(remaining<=0){
      Object.values(parts).forEach(part=>{if(part)part.textContent='00';});
      if(note)note.textContent='The planned date has arrived. Please check official TAG channels for confirmed launch information.';
      if(note)note.textContent='The planned date has arrived. The countdown remains displayed; check official TAG channels for confirmed launch information.';
      if(intervalId)window.clearInterval(intervalId);
      return;
    }
    const total=Math.floor(remaining/1000);
    const values={
      days:Math.floor(total/86400),
      hours:Math.floor((total%86400)/3600),
      minutes:Math.floor((total%3600)/60),
      seconds:total%60
    };
    Object.entries(values).forEach(([key,value])=>{
      if(parts[key])parts[key].textContent=key==='days'?String(value):pad(value);
    });
  };
  update();
  intervalId=window.setInterval(update,1000);
})();
