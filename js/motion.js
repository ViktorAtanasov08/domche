/* Lenis smooth scrolling plus GSAP entrances and scroll reveals. Nothing is hidden before it
   animates, so screens render normally if the libraries fail to load or motion is reduced. */
const motion=(()=>{
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const ready=!!(window.gsap&&window.ScrollTrigger&&window.Lenis);
  const on=()=>ready&&!reduce.matches;
  const EASE="power3.out";
  let lenis=null,lastKey="",ctx=null;

  if(ready)gsap.registerPlugin(ScrollTrigger);

  function startLenis(){
    if(lenis||!on())return;
    // inner scroll areas keep native scrolling
    lenis=new Lenis({duration:1.05,smoothWheel:true,prevent:n=>!!n.closest(".ed,.msgs,.ctrack,.npanel,.threads,select,[data-lenis-prevent]")});
    lenis.on("scroll",ScrollTrigger.update);
    gsap.ticker.add(t=>lenis.raf(t*1000));
    gsap.ticker.lagSmoothing(0);
  }
  reduce.addEventListener("change",()=>{if(reduce.matches&&lenis){lenis.destroy();lenis=null}else startLenis()});

  // re-renders of the same screen (chat, realtime) don't re-animate
  function screenKey(){
    if(state.view==="owner")return `owner:${ostate.view}:${ostate.pid||""}:${ostate.view==="property"?ostate.tab:""}`;
    return `${state.view}:${state.bookingId||""}:${state.pid||""}`;
  }

  const q=sel=>Array.from(document.querySelectorAll(sel));
  const rise=(els,o={})=>{if(els.length)gsap.from(els,{y:o.y??22,opacity:0,duration:o.d??.8,ease:EASE,stagger:o.s??.07,delay:o.delay??0,clearProps:"transform,opacity"})};

  function entrance(view){
    if(view==="landing"){
      gsap.timeline({defaults:{ease:EASE}})
        .from(".wm-in",{scale:.9,rotate:-14,opacity:0,duration:1.8,ease:"expo.out"},0)
        .from(".home .gtop>*",{y:-10,opacity:0,duration:.6,stagger:.08,clearProps:"transform,opacity"},.1)
        .from(".hero-h .w>span",{yPercent:110,duration:.95,stagger:.06,ease:"expo.out",clearProps:"transform"},.15)
        .from(".hero .choice",{y:34,opacity:0,duration:.9,stagger:.12,clearProps:"transform,opacity"},"-=.55")
        .from(".hero .choice .ci",{scale:.6,opacity:0,duration:.6,stagger:.12,ease:"back.out(2)",clearProps:"transform,opacity"},"<.15");
      return;
    }
    gsap.from(".wm-in",{opacity:0,scale:.96,duration:1.4,ease:"expo.out"});
    if(view==="guest-code"||view==="guest-details")return rise(q(".landing>*"),{s:.09});
    if(view==="guest"||view==="preview"){
      rise(q("#root .gtop, #root main>.banner, #root main>.head, #root main>.greet"),{y:16});
      gsap.from("#root main>.banner",{scale:1.04,duration:1.4,ease:"expo.out",clearProps:"transform"});
      return reveal(q("#root section"));
    }
    if(view==="owner-login")return rise(q(".otop, .oapp>.card, .oapp>.card>*"),{s:.06,y:16});
    if(view!=="owner")return;
    if(ostate.view==="list"){
      rise(q(".otop"),{y:-8,d:.5});
      rise(q(".ccard"),{y:30,s:.08,delay:.05});
      rise(q(".oapp>.card, .oapp>section, .plans>*"),{s:.06,delay:.15});
    }else{
      rise(q(".otop, .phead, .tabs"),{y:12,s:.06,d:.6});
      reveal(q("#otab .card, #otab>section, .plans>*, .oapp>.card"));
    }
  }

  // anything below the fold waits and fades up when scrolled into view
  function reveal(els){
    const fold=innerHeight*.92;
    const later=els.filter(el=>el.getBoundingClientRect().top>fold);
    rise(els.filter(el=>!later.includes(el)),{s:.08,delay:.1});
    if(!later.length)return;
    gsap.set(later,{opacity:0,y:28});
    ScrollTrigger.batch(later,{start:"top 90%",once:true,
      onEnter:b=>gsap.to(b,{opacity:1,y:0,duration:.8,ease:EASE,stagger:.08,clearProps:"transform,opacity"})});
  }

  function afterRender(){
    const key=screenKey();
    if(key===lastKey)return;
    lastKey=key;
    if(lenis)lenis.scrollTo(0,{immediate:true,force:true});
    if(!on())return;
    startLenis();
    if(ctx)ctx.revert();
    ctx=gsap.context(()=>entrance(state.view));
    requestAnimationFrame(()=>ScrollTrigger.refresh());
  }

  // pointer spotlight on the homepage cards, and a slow drift of the backdrop logo
  document.addEventListener("pointermove",e=>{
    const c=e.target.closest(".hero .choice");
    if(c){
      const r=c.getBoundingClientRect();
      c.style.setProperty("--mx",`${e.clientX-r.left}px`);
      c.style.setProperty("--my",`${e.clientY-r.top}px`);
    }
    const w=document.querySelector(".wm-in");
    if(!w||!on()||e.pointerType!=="mouse")return;
    const x=e.clientX/innerWidth-.5,y=e.clientY/innerHeight-.5;
    gsap.to(w,{x:x*-26,y:y*-20,rotate:-8+x*2,duration:1.6,ease:"power2.out",overwrite:"auto"});
  },{passive:true});

  return {afterRender};
})();
