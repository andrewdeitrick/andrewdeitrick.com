import {clamp,ramp,mix,motion,narrow,makeScene} from './scene.js?v=39';

// Pip presents the guide, then comes back to see visitors out. First he
// hangs from the underside of the desk, lets go and runs through the book.
const still={y:0,turn:0,flip:1,falling:false};
const release=.1, landed=.34, away=.46, arrived=.9;
const acts={
  guide:{
    stops:layout=>[0,...layout.pages.map((_,n)=>layout.turned(n)),2],
    pose(u,layout) {
      const {w,h,px,hang,top,stride}=layout;
      const one=narrow.matches;
      const [from,middle,to]=one ? [.5,.46,.5] : [.27,.5,.73];
      if(u<landed) {
        // The desk scrolls away above. He holds on, then gravity wins.
        const k=clamp((u-release)/(landed-release));
        const start=top-hang+px(Math.min(u,release));
        return {...still,pose:'hang',x:from,y:start*(1-k*k),turn:180*ramp(k,.1,.92),falling:k>0};
      }
      if(u<away) return {...still,pose:'proud',x:from};
      if(u>=1.94) return {...still,pose:'margins',x:to};
      // On the page he covers ground. On the screen he mostly stays put.
      const a=px(away), b=px(1.94), now=px(u), k=(now-a)/(b-a);
      const x=k<.24 ? mix(from,middle,ramp(k,0,.24)) : mix(middle,to,ramp(k,.82,1));
      const step=(now-a)*1.15/stride*Math.PI;
      return {...still,pose:'run',x,y:Math.abs(Math.sin(step))*hang*.075,turn:3.2*Math.sin(step*2)};
    },
    // Seven chapters blow past. His wake lifts each page and lets it drop.
    scenery(u,{w,h,px,pages,pageWidth,gap,total},x) {
      const k=clamp((px(u)-px(.56))/(px(1.97)-px(.56)));
      pages.forEach((page,n)=>{
        const at=w*1.06+pageWidth/2+n*gap-k*total;
        const shown=at>-pageWidth && at<w+pageWidth;
        page.style.visibility=shown ? 'visible' : 'hidden';
        if(!shown) return;
        const d=(at-x*w)/pageWidth;
        const gust=Math.exp(-((d+.75)**2)/.3), fall=ramp(-d,1,3.2);
        const lean=[-3,2.2,-1.4,3.1,-2.4,1.6,-2][n];
        page.style.transform=`translate(${(at-pageWidth/2).toFixed(1)}px,${(h*(.17*fall-.05*gust)).toFixed(1)}px) rotate(${(lean-8*gust-19*fall).toFixed(2)}deg)`;
      });
    }
  },
  farewell:{
    stops:()=>[0,1],
    pose(u,{w,stride,hang,hidden}) {
      const one=narrow.matches;
      const from=one ? .5 : .27, to=one ? .64 : .73;
      if(u<away) return {...still,pose:'moved',x:from,flip:one ? 1 : -1};
      if(u>=arrived) return {...still,pose:'proud',x:to};
      const k=(u-away)/(arrived-away);
      // On a phone he runs off one side and comes back on the other.
      const wrap=one ? 1+2*hidden/w : 0;
      const travel=to-from+wrap;
      let x=from+travel*k;
      if(one && x>1+hidden/w) x-=wrap;
      const step=travel*k*w/stride*Math.PI;
      return {...still,pose:'run',x,y:Math.abs(Math.sin(step))*hang*.075,turn:3.2*Math.sin(step*2)};
    }
  }
};

// Remarks from the margins of the guide.
const remarks=[
  'I am not nervous. I am PREPARED.',
  'I have never rehearsed anything in my life. I am a duck.',
  'I have tenure.',
  'I remember everything. In order. With dates.',
  'Nobody learned anything. I’m thrilled.',
  'I’ve been having the same conversation with the bathroom faucet for eight years.'
];
let said=0;

function cast(scene) {
  const act=acts[scene.dataset.act];
  const spot=scene.querySelector('.duck-spot');
  const body=scene.querySelector('.duck-body');
  const edge=scene.querySelector('.desk-edge');
  const poke=scene.querySelector('.poke');
  const remark=scene.querySelector('.remark');
  const pages=[...scene.querySelectorAll('.pages li')];
  let timer;
  function hush() {
    clearTimeout(timer);
    remark.textContent='';
  }
  makeScene(scene,{
    leave:hush,
    stops:act.stops,
    measure({w,h}) {
      const rem=parseFloat(getComputedStyle(document.documentElement).fontSize);
      const hang=body.querySelector('.hang,.moved').offsetHeight;
      const pageWidth=pages[0]?.offsetWidth ?? 0, gap=pageWidth*1.13;
      const total=w*1.12+pageWidth*1.5+6*gap;
      const layout={
        hang,pages,pageWidth,gap,total,stride:5.5*rem,
        // How far past the edge of a phone he has to run to be out of sight.
        hidden:body.querySelector('.run').offsetWidth*.42,
        // Toes overlap the front of the desk.
        top:h-parseFloat(getComputedStyle(spot).bottom)-(edge?.offsetHeight ?? 0)+hang*.09
      };
      // The scroll position that holds a chapter in the middle of the screen.
      layout.turned=n=>{
        const px=(w*.56+pageWidth/2+n*gap)/total;
        const from=scene.querySelector('.beat').offsetHeight, long=scene.querySelector('.long').offsetHeight;
        return 1+Math.max(0,from*.56+px*(from*.44+long*.97)-from)/long;
      };
      return layout;
    },
    compose(u,layout) {
      const {pose,x,y,turn,flip,falling}=act.pose(u,layout);
      act.scenery?.(u,layout,x);
      spot.style.transform=`translate(${(x*layout.w).toFixed(1)}px,${(-y).toFixed(1)}px)`;
      scene.classList.toggle('falling',falling);
      // Rotate the fall about his middle and the run about his feet.
      body.style.transformOrigin=falling ? `0 ${-layout.hang/2}px` : '';
      body.style.transform=`rotate(${turn.toFixed(2)}deg) scaleX(${flip})`;
      if(scene.dataset.pose!==pose) {
        scene.dataset.pose=pose;
        hush();
      }
    }
  });
  poke.onclick=()=>{
    hush();
    remark.textContent=remarks[said++%remarks.length];
    timer=setTimeout(hush,4200);
    if(motion.matches || !body.animate) return;
    const hung=scene.dataset.pose==='hang';
    body.animate(hung ? [
      {rotate:'0deg'},{rotate:'13deg'},{rotate:'-10deg'},{rotate:'6deg'},{rotate:'0deg'}
    ] : [
      {scale:'1',translate:'0 0'},{scale:'1.12 .84',translate:'0 0',offset:.14},
      {scale:'.95 1.07',translate:'0 -60px',offset:.42},{translate:'0 0',scale:'1.1 .88',offset:.76},
      {scale:'1',translate:'0 0'}
    ],{duration:hung ? 900 : 460,easing:'ease-out'});
  };
}
document.querySelectorAll('.pip').forEach(cast);
