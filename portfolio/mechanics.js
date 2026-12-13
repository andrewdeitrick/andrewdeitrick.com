// Layered endoskeleton, built in the common (unmirrored) hand space.
// Millimetres throughout, with t pointing from the elbow toward the keys.
import {Float32BufferAttribute,Vector3} from './vendor/three.module.min.js?v=33';

const along=(a,b,t)=>a.clone().lerp(b,t);
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const axis=(a,b)=>new Vector3().subVectors(b,a).normalize();
const cross=(a,b)=>new Vector3().crossVectors(a,b).normalize();

export function makeMechanics({hand,sweep,standard,joints,bolts,sockets,diode}) {
  const graphite=standard(0x15181e,.32,.64);
  const titanium=standard(0x8b8f9b,.37,.81);
  const alloy=standard(0x505768,.34,.75);
  const nickel=standard(0xb3b7bc,.27,.82);
  const cyan=standard(0x0b739c,.24,.47);
  cyan.emissive.setHex(0x21caff);
  cyan.emissiveIntensity=1.45;
  const surface=(mat,n,steps=12)=>sweep(hand,mat,n,steps);

  // Rolled metal edges with a dark gasket under the outer shoulder.
  const bezel=[[0,.82,.36],[.07,.96,.62],[.16,1,1.16],[.23,1,1],
    [.76,1,1],[.85,.995,1.13],[.94,.96,.77],[1,.84,.36]];
  const bands=[
    [-.044,.155,1.005,alloy], [.15,.181,.993,graphite],
    [.18,.207,1.008,nickel], [.755,.792,.987,graphite],
    [.789,.876,1.035,titanium], [.872,.91,.99,alloy],
    [.905,.928,.94,graphite], [.927,.953,.987,nickel],
    [.952,1.015,.91,graphite]
  ].map(([a,b,s,m])=>({a,b,s,draw:surface(m,bezel.length,28)}));

  // Cable sleeves and the curved shells straddling the exposed drives.
  const wires=many(7,i=>surface(i===3 ? alloy : graphite,10,10));
  const guards=[-1,1].map(sign=>({
    sign, outer:surface(titanium,9,18), bed:surface(graphite,9,18),
    trim:surface(alloy,7), runner:surface(nickel,7,8),
    diode:surface(cyan,5,8)
  }));
  const panel=[[.102,.18],[.14,.54],[.205,.89],[.31,1],[.42,.965],
    [.54,.86],[.694,.81],[.75,.68],[.788,.12]];
  const ridge=[[0,.2],[.05,.8],[.12,1],[.48,.98],[.86,.9],[.94,.75],[1,.12]];
  const light=[[0,.05],[.085,.96],[.62,1],[.91,.96],[1,.08]];

  // Offset the tendons by a constant polar angle as the wrist rolls.
  function arm({armAt,armSide,handAt,normal,handAxis,wrist,front}) {
    const stations=new Map();
    function section(t) {
      if(!stations.has(t)) {
        const tangent=axis(armAt(t-.015),armAt(t+.015));
        const up=cross(armSide(t),tangent);
        const lateral=cross(tangent,up);
        const w=44-15*Math.max(0,t)**1.33;
        stations.set(t,{origin:armAt(t),up,lateral,w,h:w*(.95-.24*t)});
      }
      return stations.get(t);
    }
    function radial(t,theta,inset,width,height,tone=1) {
      const {origin,up,lateral,w,h}=section(t);
      const x=Math.sin(theta),y=Math.cos(theta);
      const p=origin.clone().addScaledVector(up,(h+inset)*y)
        .addScaledVector(lateral,(w+inset)*x);
      const side=lateral.clone().multiplyScalar(w*y).addScaledVector(up,-h*x).normalize();
      return [p,width,height,side,tone];
    }
    for(const {a,b,s,draw} of bands) {
      draw(bezel.map(([u,r,tone])=>{
        const {origin,lateral,w,h}=section(a+(b-a)*u);
        return [origin,w*s*r,h*s*r,lateral,tone];
      }));
    }
    wires.forEach((draw,i)=>{
      draw(many(10,j=>{
        const t=.12+.073*j;
        const theta=(i-3)*.207+.075*Math.sin(7*t+i);
        const r=i%2===0 ? 2.35 : 3.25;
        return radial(t,theta,-1.9,r,r*.95);
      }));
    });
    for(const {sign,outer,bed,trim,runner,diode} of guards) {
      const shell=(z,w,h)=>panel.map(([t,s])=>
        radial(t,sign*(.98-.21*Math.sin(t*4.2)),z,section(t).w*w*s,h*s));
      bed(shell(-1.6,.53,5.3));
      outer(shell(.65,.496,4.75));
      trim(ridge.map(([t,s])=>radial(.19+.58*t,sign*1.49,-1,11*s,3*s)));
      runner(ridge.map(([t,s])=>radial(.17+.62*t,sign*.17,-.38,1.55*s,1.55*s)));
      diode(light.map(([t,s])=>radial(.26+.27*t,sign*.342,1.25,.77*s,.68*s)));
    }

    // Rigid metacarpal shells split along the finger axes, with a dark
    // undercut and narrow illuminated inlays on the outer two segments.
    const lateral=cross(axis(wrist,front),normal);
    base=handAt(.08);
    across=lateral.dot(handAxis)>0?lateral:lateral.negate();
    dorsal=normal;
  }

  let base,across,dorsal;
  const backs=many(4,i=>({
    shell:surface(i===1||i===2 ? titanium : alloy,9,16),
    under:surface(graphite,9,16),
    edge:i===0||i===3 ? surface(cyan,5,8) : null
  }));
  const couplings=many(5,()=>[surface(graphite,8,16),surface(nickel,8,16)]);
  const fingerShell=[[0,.14],[.045,.77],[.108,.93],[.48,.99],[.62,.86],
    [.805,1],[.887,.96],[.97,.74],[1,.1]];
  function metacarpal(i,bones,lat,radius) {
    const [a,b]=bones;
    if(i<4) {
      const k=i-1.5;
      const start=base.clone().addScaledVector(across,k*13.1).addScaledVector(dorsal,16.8-1.85*k*k);
      const end=a.clone().addScaledVector(dorsal,9.65);
      const at=(t,z)=>along(start,end,t).addScaledVector(dorsal,z+Math.sin(Math.PI*t)*(6.35-.79*k*k));
      const plate=(z,w,h)=>fingerShell.map(([t,s])=>[
        at(t,z),s*w*(.71+.29*t),h*s,along(across,lat,t),t<.1 ? .75 : 1
      ]);
      const {shell,under,edge}=backs[i];
      under(plate(-2.15,10.05,6.35));
      shell(plate(.69,9.35,4.85));
      edge?.(light.map(([u,s])=>{
        const t=.18+.37*u, side=along(across,lat,t);
        return [at(t,5.19).addScaledVector(side,Math.sign(k)*1.5),.68*s,.63*s,side];
      }));
    }

    // Compression collar and a thin polished lip on each proximal phalanx.
    couplings[i].forEach((draw,j)=>{
      const t0=j===0 ? .53 : .615;
      draw(bezel.map(([u,r,tone])=>{
        const t=t0+(j===0 ? .088 : .039)*u;
        const w=radius*r*(j===0?1.064:1.037);
        return [along(a,b,t),w,w,lat,tone];
      }));
    });
  }

  // Three independent hinges on every digit, including the thumb. A
  // graphite contact surface wraps under the last articulated metal shell.
  const phalanx=standard(0x55637a,.38,.79);
  const sleeve=standard(0x6b849f,.32,.76);
  const cap=standard(0x98adbc,.31,.82);
  phalanx.name=sleeve.name=cap.name='sleeve';
  const elastomer=standard(0x202831,.68,.05);
  elastomer.name='tactile';
  const barrel=[[.08,.77],[.12,1.06],[.17,1.1],[.23,1.08],[.27,1.02],
    [.65,1],[.74,.99],[.81,.91],[.85,.72]];
  const shield=[[.18,.42,.33],[.24,.75,.58],[.28,.88,.68],[.325,.89,.69],
    [.37,.853,.655],[.66,.828,.633],[.745,.785,.59],[.81,.70,.546],
    [.875,.51,.405],[.91,.17,.15]];
  // Match the same contact envelope used in the key solver, down to
  // the elliptical sections at .70 and .84 along the distal phalanx.
  const sole=[[0,.38],[.12,.7],[.24,.766],[.36,.828],[.51,.86,.96],
    [.7,.84,.96],[.84,.745,.95],[.965,.55],[1.036,.31],[1.068,.012]];

  function finger(i,r,pad) {
    function profiled(mat,profile,coordinate=t=>t) {
      const draw=surface(mat,profile.length,24);
      const points=[];
      for(const [t] of profile) for(let j=0;j<24;j++) {
        const angle=j*Math.PI/12;
        points.push(Math.cos(angle),coordinate(t),Math.sin(angle),i);
      }
      draw.geometry.setAttribute('joint',new Float32BufferAttribute(points,4));
      return draw;
    }
    const core=surface(graphite,5,18);
    const plates=[profiled(phalanx,barrel),profiled(sleeve,barrel)];
    const tip=profiled(cap,shield,t=>t-.065);
    const grip=profiled(elastomer,sole,t=>2+t);
    return (bones,lat)=>{
      const [a,b,c,d]=bones;
      pad.copy(d).lerp(c,.2);
      metacarpal(i,bones,lat,r);
      core([[a,r,r,lat],[b,r*.9,r*.9,lat],[along(b,c,.32),r*.87,r*.87,lat],
        [along(b,c,.72),r*.83,r*.83,lat],[c,r*.67,r*.67,lat]]);
      for(let j=0;j<3;j++) {
        const start=bones[j],end=bones[j+1],size=r*(1-j*.09);
        const tangent=axis(start,end);
        const spindle=cross(tangent,cross(lat,tangent));
        joints.add(start,spindle,size*.96,2*size);
        bolts.add(start,spindle,size*.66,2.12*size);
        sockets.add(start,spindle,size*.44,2.15*size);
        diode.add(start,spindle,size*.17,2.18*size);
        if(j<2) plates[j](barrel.map(([t,s])=>
          [along(start,end,t*(j?.94:1)),size*s,size*s,lat]));
      }
      // Offset the shield toward the back of the digit, leaving a
      // dark rim below the rolled titanium edge to land on the keys.
      const up=cross(lat,axis(c,d));
      tip(shield.map(([t,w,h])=>[along(c,d,t).addScaledVector(up,.266*r),w*r,h*r,lat]));
      grip(sole.map(([t,w,h=1])=>[along(c,d,t),w*r,w*r*h,lat]));
    };
  }
  return {arm,finger};
}
