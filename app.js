(() => {
  'use strict';
  const menuButton=document.querySelector('.menu-toggle');
  const nav=document.querySelector('.main-nav');
  if(menuButton&&nav){
    const closeMenu=()=>{nav.classList.remove('open');menuButton.setAttribute('aria-expanded','false');menuButton.setAttribute('aria-label','Open navigation');};
    menuButton.addEventListener('click',()=>{
      const open=nav.classList.toggle('open');
      menuButton.setAttribute('aria-expanded',String(open));
      menuButton.setAttribute('aria-label',open?'Close navigation':'Open navigation');
    });
    nav.querySelectorAll('a').forEach(link=>link.addEventListener('click',closeMenu));
    document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMenu();});
    document.addEventListener('click',event=>{if(nav.classList.contains('open')&&!nav.contains(event.target)&&!menuButton.contains(event.target))closeMenu();});
  }

  const faqItems=[...document.querySelectorAll('.faq-list details')];
  faqItems.forEach(item=>item.addEventListener('toggle',()=>{
    if(item.open)faqItems.forEach(other=>{if(other!==item)other.open=false;});
  }));

  const countdown=document.querySelector('.launch-countdown');
  if(!countdown)return;
  const launchTime=Date.parse('2027-01-05T00:00:00+01:00');
  const parts={
    days:countdown.querySelector('[data-countdown-days]'),
    hours:countdown.querySelector('[data-countdown-hours]'),
    minutes:countdown.querySelector('[data-countdown-minutes]'),
    seconds:countdown.querySelector('[data-countdown-seconds]')
  };
  const note=countdown.querySelector('[data-countdown-note]');
  const pad=value=>String(value).padStart(2,'0');
  let timer=null;
  const update=()=>{
    const remaining=launchTime-Date.now();
    if(remaining<=0){
      Object.values(parts).forEach(part=>{if(part)part.textContent='00';});
      if(note)note.textContent='The planned date has arrived. Check official TAG channels for confirmed launch information.';
      if(timer!==null)window.clearInterval(timer);
      return;
    }
    const total=Math.floor(remaining/1000);
    const values={days:Math.floor(total/86400),hours:Math.floor(total%86400/3600),minutes:Math.floor(total%3600/60),seconds:total%60};
    Object.entries(values).forEach(([key,value])=>{if(parts[key])parts[key].textContent=key==='days'?String(value):pad(value);});
  };
  update();
  if(launchTime>Date.now())timer=window.setInterval(update,1000);
})();
