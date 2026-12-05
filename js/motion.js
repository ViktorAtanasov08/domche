/* Motion layer: Lenis smooth scrolling plus GSAP entrances and scroll reveals.
   Purely visual. If the libraries fail to load, or the visitor prefers reduced motion,
   every screen still renders normally because nothing is hidden before it animates. */
const motion=(()=>{
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const hasGsap=()=>!!window.gsap;
  const on=()=>hasGsap()&&!reduce.matches;
  const EASE="power3.out";
  let lenis=null,lastKey="",ctx=null;

  if(hasGsap()&&window.ScrollTrigger)gsap.registerPlugin(ScrollTrigger);

  function startLenis(){
    if(lenis||!window.Lenis||!on())return;
    lenis=new Lenis({
      duration:1.05,
      smoothWheel:true,
      // inner scroll areas keep their own native scrolling
      prevent:n=>!!(n.closest&&n.closest(".ed,.msgs,.ctrack,.npanel,.threads,select,[data-lenis-prevent]"))
    });
    if(window.ScrollTrigger)lenis.on("scroll",ScrollTrigger.update);
    gsap.ticker.add(t=>lenis.raf(t*1000));
    gsap.ticker.lagSmoothing(0);
  }
  reduce.addEventListener?.("change",()=>{if(reduce.matches&&lenis){lenis.destroy();lenis=null}else startLenis()});

  /* a "screen" is what the router shows; re-renders of the same screen (chat, realtime) don't re-animate */
  function screenKey(){
    const s=typeof state!=="undefined"?state:{},o=typeof ostate!=="undefined"?ostate:{};
    if(s.view==="owner")return `owner:${o.view}:${o.pid||""}:${o.view==="property"?o.tab:""}`;
    return `${s.view}:${s.bookingId||""}:${s.pid||""}`;
  }

  const q=sel=>Array.from(document.querySelectorAll(sel));
  const rise=(els,o={})=>{els=els.filter(Boolean);if(!els.length)return;
    gsap.from(els,{y:o.y??22,opacity:0,duration:o.d??.8,ease:EASE,stagger:o.s??.07,delay:o.delay??0,clearProps:"transform,opacity"})};

  function entrance(view){
    if(view!=="landing")gsap.from(".wm-in",{opacity:0,scale:.96,duration:1.4,ease:"expo.out"});
    if(view==="landing"){
      const tl=gsap.timeline({defaults:{ease:EASE}});
      tl.from(".wm-in",{scale:.9,rotate:-14,opacity:0,duration:1.8,ease:"expo.out"},0)
        .from(".home .gtop>*",{y:-10,opacity:0,duration:.6,stagger:.08,clearProps:"transform,opacity"},.1)
        .from(".hero-h .w>span",{yPercent:110,duration:.95,stagger:.06,ease:"expo.out",clearProps:"transform"},.15)
        .from(".hero .choice",{y:34,opacity:0,duration:.9,stagger:.12,clearProps:"transform,opacity"},"-=.55")
        .from(".hero .choice .ci",{scale:.6,opacity:0,duration:.6,stagger:.12,ease:"back.out(2)",clearProps:"transform,opacity"},"<.15");
      return;
    }
    if(view==="guest-code"||view==="guest-details"){
      rise(q(".landing>*"),{s:.09});
      return;
    }
    if(view==="guest"||view==="preview"){
      const secs=q("#root section");
      rise(q("#root .gtop, #root main>.banner, #root main>.head, #root main>.greet"),{y:16});
      gsap.from("#root main>.banner",{scale:1.04,duration:1.4,ease:"expo.out",clearProps:"transform"});
      reveal(secs);
      return;
    }
    if(view==="owner-login"){rise(q(".otop, .oapp>.card, .oapp>.card>*"),{s:.06,y:16});return}
    if(view==="owner"){
      const o=typeof ostate!=="undefined"?ostate:{};
      if(o.view==="list"){rise(q(".otop"),{y:-8,d:.5});rise(q(".ccard"),{y:30,s:.08,delay:.05});rise(q(".oapp>.card, .oapp>section, .plans>*"),{s:.06,delay:.15})}
      else{rise(q(".otop, .phead, .tabs"),{y:12,s:.06,d:.6});reveal(q("#otab .card, #otab>section, .plans>*, .oapp>.card"))}
    }
  }

  /* sections fade up as they scroll into view (only the ones below the fold wait) */
  function reveal(els){
    if(!els.length||!window.ScrollTrigger)return;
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
    ctx&&ctx.revert();
    ctx=gsap.context(()=>entrance(state.view));
    requestAnimationFrame(()=>window.ScrollTrigger&&ScrollTrigger.refresh());
  }

  /* soft spotlight that follows the pointer on the homepage cards */
  document.addEventListener("pointermove",e=>{
    const c=e.target.closest&&e.target.closest(".hero .choice");if(!c)return;
    const r=c.getBoundingClientRect();
    c.style.setProperty("--mx",`${e.clientX-r.left}px`);c.style.setProperty("--my",`${e.clientY-r.top}px`);
  },{passive:true});

  /* the backdrop logo drifts a little with the pointer, so the page feels alive without moving content */
  document.addEventListener("pointermove",e=>{
    if(!on()||e.pointerType!=="mouse")return;
    const w=document.querySelector(".wm-in");if(!w)return;
    const x=(e.clientX/innerWidth-.5),y=(e.clientY/innerHeight-.5);
    gsap.to(w,{x:x*-26,y:y*-20,rotate:-8+x*2,duration:1.6,ease:"power2.out",overwrite:"auto"});
  },{passive:true});

  return {afterRender};
})();
