import * as T from './vendor/three.module.min.js?v=33';
import {keystroke,handTravel} from './keyboard.js?v=34';
import {makeMechanics} from './mechanics.js?v=33';

const v=(...coords)=>new T.Vector3(...coords);
const mix=(a,b,t)=>a.clone().lerp(b,t);
const plane=(a,b,along)=>new T.Vector3().subVectors(b,a).normalize().cross(along).normalize().negate();
const Y=v(0,1,0), X=v(1,0,0);

// Sweep elliptical sections along the bones. Shared ring vertices keep
// normals continuous while the wrist rolls and the fingertips flex.
function sweep(parent,material,count,steps=18) {
  const geometry=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(count*steps*3),3);
  const tint=new T.BufferAttribute(new Float32Array(count*steps*3),3);
  const indices=[];
  for(let i=1;i<count;i++) for(let j=0;j<steps;j++) {
    const a=(i-1)*steps+j, b=(i-1)*steps+(j+1)%steps;
    indices.push(a,a+steps,b,b,a+steps,b+steps);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',pos.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('color',tint);
  const mesh=new T.Mesh(geometry,material);
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  parent.add(mesh);
  const angles=Array.from({length:steps},(_,j)=>[Math.cos(j*2*Math.PI/steps),Math.sin(j*2*Math.PI/steps)]);
  function loft(rows) {
    for(let i=0;i<count;i++) {
      const [center,w,h,side,tone=1,ridges=0,web,amount]=rows[i];
      const prev=rows[Math.max(i-1,0)][0], next=rows[Math.min(i+1,count-1)][0];
      const normal=plane(prev,next,side);
      const across=v().subVectors(next,prev).cross(normal).normalize();
      for(let j=0;j<steps;j++) {
        const [c,s]=angles[j],k=i*steps+j;
        const zz=h*s+ridges*Math.max(0,s)**2*Math.cos(c*4*Math.PI+Math.PI);
        const xx=c*w;
        pos.setXYZ(k,center.x+xx*across.x+zz*normal.x,center.y+xx*across.y+zz*normal.y,center.z+xx*across.z+zz*normal.z);
        if(web) {
          const at=web(c,s,j);
          pos.setXYZ(k,T.MathUtils.lerp(pos.getX(k),at.x,amount),
            T.MathUtils.lerp(pos.getY(k),at.y,amount),T.MathUtils.lerp(pos.getZ(k),at.z,amount));
        }
        const light=tone*(s<0?1+s*.26:1);
        tint.setXYZ(k,light,light,light);
      }
    }
    pos.needsUpdate=tint.needsUpdate=true;
    geometry.computeVertexNormals();
  }
  loft.geometry=geometry;
  return loft;
}

// Stitch the four 24-point finger roots to the 96-point palm. The top
// and bottom edges converge at each web, with shared normals at the wrist
// and knuckles. Each finger is still free to flex from the first joint.
function joinSkin(wrist,palm,roots) {
  const read=(mesh,i)=>v().fromBufferAttribute(mesh.attributes.position,i);
  const put=(mesh,i,p)=>mesh.attributes.position.setXYZ(i,p.x,p.y,p.z);
  function blend(a,i,b,j) {
    const first=a.attributes.normal, second=b.attributes.normal;
    const n=v().fromBufferAttribute(first,i).add(v().fromBufferAttribute(second,j)).normalize();
    first.setXYZ(i,n.x,n.y,n.z);
    second.setXYZ(j,n.x,n.y,n.z);
    b.attributes.color.copyAt(j,a.attributes.color,i);
  }
  const links=[];
  const rise=[.5,1.25,2.7,2.55,1.55];
  // Follow the four metacarpals into the knuckles. The top of the
  // hand is flatter than the underside, with a subtle hollow between
  // bones and a changing crest as each finger reaches.
  for(let row=2;row<=6;row++) for(let j=1;j<48;j++) {
    const i=row*96+j;
    const edge=Math.sin(Math.PI*j/48);
    const lane=j/12-.5;
    const taper=Math.sin((row-1)*.29);
    const ridge=Math.cos(lane*Math.PI*2);
    const point=read(palm,i);
    point.y+=taper*(.86*ridge+1.4*(1-edge))*Math.min(1,edge*3);
    put(palm,i,point);
  }
  for(let j=0;j<96;j++) {
    put(palm,j,read(wrist,13*96+j));
    const col=j<=48?j:96-j;
    const digit=Math.min(3,Math.floor(col/12));
    const finger=roots[3-digit], k=j>48?(12*digit+24-col)%24:col-12*digit;
    const ring=11*96+j;
    const point=read(finger,4*24+k);
    if(k===0 && digit>0) {
      point.lerp(read(roots[4-digit],4*24+12),.5);
      if(j<=48) links.push([ring,roots[4-digit],12]);
    }
    if(j<=48 || k!==0) links.push([ring,finger,k]);
    const mid=read(palm,6*96+j);
    const raised=read(palm,9*96+j);
    const ridge=.5-.5*Math.cos(Math.PI*col/6);
    const top=j<48?Math.min(1,Math.sin(j*Math.PI/48)*3.6):0;
    for(let n=1;n<=5;n++) {
      const t=n/5;
      const p=mix(mix(mid,raised,t),mix(raised,point,t),t);
      // Roll the extensor tendons over the head of each bone. Slightly
      // darker web valleys keep the silhouette legible at phone scale.
      p.y+=top*ridge*rise[n-1];
      const shade=1-top*(1-ridge)*(.08+.28*t);
      const idx=(6+n)*96+j;
      palm.attributes.color.setXYZ(idx,shade,shade,shade);
      put(palm,idx,p);
    }
  }
  for(const [ring,finger,k] of links) {
    const start=read(palm,ring),end=read(finger,5*24+k);
    // Continue each dorsal arc into its finger with matching slopes.
    // The underside retains its pinched web at the sides of each root.
    const weight=k<12?Math.sin(k*Math.PI/12):0;
    const last=read(palm,ring-96),next=read(finger,6*24+k);
    const slope0=start.y-last.y, slope1=(next.y-end.y)*.6;
    for(let r=0;r<=4;r++) {
      const t=r*.2, p=mix(start,end,t);
      p.y+=weight*t*(1-t)*((1-t)*(slope0+start.y-end.y)-t*(slope1+start.y-end.y));
      put(finger,r*24+k,p);
    }
  }
  palm.computeVertexNormals();
  for(const mesh of roots) mesh.computeVertexNormals();
  for(let j=0;j<96;j++) blend(wrist,13*96+j,palm,j);
  for(const [ring,finger,k] of links) {
    blend(palm,ring,finger,k);
    for(let n=1;n<5;n++) finger.attributes.color.copyAt(n*24+k,palm.attributes.color,ring);
  }
}

function makeSide(root,robot,pads,palmPoint) {
  const hand=new T.Group();
  const side=robot?-1:1;
  hand.scale.x=side;
  root.add(hand);
  const standard=(color,roughness,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness,vertexColors:true});
  const skin=standard(0xbf7960,.51);
  skin.name='skin';
  skin.envMapIntensity=.62;
  const dark=standard(0x1b2636,.42,.64);
  const steel=standard(0x818694,.33,.81);
  const edge=standard(0x6b849f,.32,.76);
  const phalanx=standard(0x55637a,.38,.79);
  edge.name=phalanx.name='sleeve';
  // Joint drums and their recessed end caps are instanced to minimize
  // draw calls even when both hands are fully visible.
  function instances(geo,mat,count) {
    const mesh=new T.InstancedMesh(geo,mat,count);
    mesh.frustumCulled=false;
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    mesh.count=0;
    hand.add(mesh);
    const transform=new T.Object3D();
    return {
      clear(){ mesh.count=0; },
      add(point,direction,x,y,z=x) {
        transform.position.copy(point);
        transform.quaternion.setFromUnitVectors(Y,direction);
        transform.scale.set(x,y,z);
        transform.updateMatrix();
        mesh.setMatrixAt(mesh.count++,transform.matrix);
        mesh.instanceMatrix.needsUpdate=true;
      }
    };
  }
  const drum=new T.CylinderGeometry(1,1,1,18);
  // Rounded hinge and recessed ridges, machined around the joint axis.
  const hinge=new T.LatheGeometry([
    [.87,-.50],[.98,-.46],[1,-.40],[1,-.33],[.93,-.30],[.93,-.24],
    [.98,-.21],[.98,.21],[.93,.24],[.93,.30],[1,.33],[1,.40],[.98,.46],[.87,.50]
  ].map(([x,y])=>new T.Vector2(x,y)),22);
  const joints=instances(hinge,standard(0x4b5464,.37,.76),20);
  const bolts=instances(drum,steel,20);
  const sockets=instances(drum,dark,20);
  const diode=instances(drum,new T.MeshBasicMaterial({color:0x6adfff}),20);
  const forearm=sweep(hand,robot?dark:skin,robot?16:14,robot?32:96);
  const surfaces=[];
  const palm=sweep(hand,robot?dark:skin,12,robot?36:96);
  const mechanics=robot ? makeMechanics({hand,sweep,standard}) : null;
  const radius=[9.05,9.22,8.58,7.36,10.25];
  const fingers=radius.map((r,i)=>{
    const finger=sweep(hand,skin,31,24);
    if(!robot && i<4) surfaces.push(finger.geometry);
    // Preserve skin detail at each joint when the finger bends. Distances
    // along the finger run from the large knuckle (0) to the pad (3).
    const rings=[-.46,-.29,-.1,.05,.16,.3,.54,.71,.83,.91,.94,.972,1,
      1.04,1.08,1.18,1.45,1.69,1.84,1.91,1.97,2,2.055,2.14,2.28,2.51,2.7,2.84,2.965,3.036,3.068];
    const surface=[];
    for(const t of rings) for(let n=0;n<24;n++) {
      const theta=n*Math.PI/12;
      surface.push(Math.cos(theta),t,Math.sin(theta),i);
    }
    finger.geometry.setAttribute('joint',new T.Float32BufferAttribute(surface,4));
    // The exposed distal pads carry through the skin at the end of the
    // machined fingers in the portrait. Steel ends at the middle joint.
    const core=robot?sweep(hand,dark,5):null;
    const plates=robot?[phalanx,edge].map(mat=>sweep(hand,mat,9,24)):[];
    if(robot) {
      const sleeve=[];
      for(const u of [.08,.12,.17,.23,.27,.65,.74,.81,.85]) for(let j=0;j<24;j++) {
        sleeve.push(Math.cos(j*Math.PI/12),u,Math.sin(j*Math.PI/12),i);
      }
      for(const plate of plates) plate.geometry.setAttribute('joint',new T.Float32BufferAttribute(sleeve,4));
    }
    return (bones,lat)=>{
      const [a,b,c,d]=bones;
      pads[i].copy(d).lerp(c,.2);
      if(robot) {
        core([[a,r,r,lat],[b,r*.9,r*.9,lat],[mix(b,c,.32),r*.87,r*.87,lat],
          [mix(b,c,.72),r*.83,r*.83,lat],[mix(b,c,.79),r*.4,r*.4,lat]]);
        plates.forEach((draw,j)=>{
          const start=bones[j],end=bones[j+1],size=r*(1-j*.09);
          const along=v().subVectors(end,start).normalize().cross(plane(start,end,lat)).normalize();
          joints.add(start,along,size*.96,2*size);
          bolts.add(start,along,size*.66,2.12*size);
          sockets.add(start,along,size*.44,2.15*size);
          diode.add(start,along,size*.17,2.18*size);
          draw([[.08,.77],[.12,1.06],[.17,1.1],[.23,1.08],[.27,1.02],[.65,1],[.74,.99],[.81,.91],[.85,.72]]
            .map(([t,s])=>[mix(start,end,t*(j?.94:1)),size*s,size*s,lat]));
        });
        mechanics.finger(i,bones,lat,r);
      }
      // The root sits inside the palm. The raised knuckles taper into
      // paired creases, with a softer, wider pad on the last phalanx.
      const rows=[];
      const row=(p,q,t,w,tone=1,h=1)=>rows.push([mix(p,q,t),w*r,w*r*h,lat,tone]);
      row(a,b,-.46,.52,.9);row(a,b,-.29,.86,.95);
      row(a,b,-.1,1.08,.98);row(a,b,.05,1.12,1);row(a,b,.16,1.068);
      row(a,b,.3,1.015);row(a,b,.54,.966,.99);row(a,b,.71,.954,.98);
      row(a,b,.83,.99,.98,1);row(a,b,.91,1.006,.94);
      row(a,b,.94,1,.82);row(a,b,.972,1.022,.94);row(a,b,1,1.023,.95);
      row(b,c,.04,1.008,.78);row(b,c,.08,1,.88);row(b,c,.18,.977,.95);
      row(b,c,.45,.871);row(b,c,.69,.835);row(b,c,.84,.867,.94);
      row(b,c,.91,.888,.77);row(b,c,.97,.898,.88);row(b,c,1,.898,.81);
      row(c,d,.055,.892,.85);row(c,d,.14,.882,.92);row(c,d,.28,.87,.94,.99);
      row(c,d,.51,.86,1,.96);row(c,d,.7,.84,1,.96);row(c,d,.84,.745,1,.95);
      row(c,d,.965,.55,.95);row(c,d,1.036,.31,.9);row(c,d,1.068,.012,.84);
      if(robot) {
        // Terminate cleanly inside the joint collar.
        for(let j=0;j<18;j++) rows[j]=[mix(b,c,.46+j*.012),r*j*.049,r*j*.049,lat,.7];
      }
      finger(rows);
    };
  });
  const thumbPad=sweep(hand,robot?steel:skin,7,18);
  return (time,typing)=>{
    for(const set of [joints,bolts,sockets,diode]) set.clear();
    const beat=side*time*1.94;
    const slide=handTravel(side,time,typing);
    const sway=typing*2.15*Math.sin(beat*.83+side);
    const shift=slide+sway;
    const strikes=radius.map((_,i)=>keystroke(side,i,time,typing));
    const load=strikes.reduce((sum,s)=>sum+s.press,0);
    const tilt=strikes.reduce((sum,s,i)=>sum+s.travel*(i===4?-1:i-1.5),0);
    const rise=typing*1.35*Math.sin(beat*1.68)-load*.65;
    // Pivot around the heel of the hand on a long reach. The wrist
    // trails the fingertips as weight transfers across the knuckles.
    const wrist=v(94+shift*.6,44+rise,168);
    const handAxis=v(1,-.035-.029*tilt,.24-.003*shift).normalize();
    const elbow=v(187,52,277);
    const guide=wrist.clone().add(v(19,0,64));
    const armAt=t=>mix(mix(elbow,guide,t),mix(guide,wrist,t),t);
    const armSide=t=>mix(v(.67,0,-.75),handAxis,t).normalize();
    // Bend at the elbow into the upper arm, disappearing into shadow.
    forearm([
      [v(185,265,358),56,53,X],[v(elbow.x-4,175,338),53,52,X],
      [v(elbow.x+8,116,317),53,49,X],[v(elbow.x+13,85,300),46,48,X],
      [v(elbow.x+12,65,285),44,46,X],[v(elbow.x+8,51,268),44,44,X],
      ...[[0,45],[.17,45],[.31,42],[.51,38],[.72,33],[.87,30],[.96,29],[1,29],[1.055,26],[1.1,13]]
      .map(([t,w])=>[armAt(t),w*(robot?.83:1),w*(.95-.24*t)*(robot?.83:1),armSide(t),t>.84?.95:1])
    ]);
    const center=v(71+shift,50+rise,104);
    const front=v(63+shift,51+rise,83);
    const normal=plane(wrist,front,handAxis);
    const handAt=t=>{
      const k=mix(wrist,front,t);
      const bulge=center.clone().sub(mix(wrist,front,.74));
      return k.addScaledVector(bulge,Math.sin(Math.PI*.85*t));
    };
    palmPoint.copy(handAt(.89));
    const roots=[];
    mechanics?.arm({armAt,armSide,handAt,normal,handAxis,wrist,front});
    // Four fingertips converge on the home keys. Flex the two longer
    // segments in a plane normal to the keyboard to keep contact intact.
    for(let i=0;i<4;i++) {
      const {row,reach,press,dx,travel}=strikes[i];
      const xf=28.5+19*i;
      const a=v(xf+[11.5,12.2,11.4,9.8][i]+shift,
        [53,54,50,45][i]+rise+3.4*Math.min(row,0)-.84*(i-1.5)*tilt,
        [75,77,79.5,81][i]+(row<0?19:11)*row);
      // The fingers open into a fan on approach. The resting arc slopes
      // toward the little finger, which sits nearer the typist.
      const drift=typing*Math.sin(beat*1.1+i*1.53);
      const neighbor=(strikes[i===0?4:i-1].reach+(i<3?strikes[i+1].reach:0));
      const hover=[31.4,31.1,31.9,32.6][i]+drift+5*Math.abs(row)*(1-Math.abs(row))
        +1.6*neighbor+1.25*travel*(1-reach);
      const open=(1-reach)*(1-typing);
      // Yield a little space to the index finger crossing towards R.
      const spread=i===1 ? .42*Math.max(0,strikes[0].dx)*(1-travel) : 0;
      const d=v(xf+dx+spread+(1-travel)*slide+(1-reach)*((i-1.5)*1.92+.28*sway),
        hover+open*(i===0?4:2),19*row-2+(1-reach)*([1.8,-2.9,4.2,13.3][i]
          +side*[.8,-1.2,1.2,-.6][i]+drift*.84+Math.sin(beat*.6+i)*typing*.6));

      // Solve the two triangles formed by the finger bones. The last
      // joint uncurls slightly on extension without stretching the tips.
      const base=[38,40,38,33][i], middle=[26,27,26,22][i], tip=[21,22,21,19][i];
      const bend=[.13,.16,.22,.24][i]+.054*row;
      const chord2=middle*middle+tip*tip+2*middle*tip*Math.cos(bend);
      function flex() {
        const path=v().subVectors(d,a), span=path.length();
        const n=path.clone().cross(X).negate().normalize();
        const along=(span*span+base*base-chord2)/(2*span);
        const b=mix(a,d,along/span).addScaledVector(n,Math.sqrt(Math.max(0,base*base-along*along)));
        const arch=v().subVectors(d,b).cross(X).negate().normalize();
        const c=mix(b,d,.5+(middle*middle-tip*tip)/(2*chord2))
          .addScaledVector(arch,middle*tip*Math.sin(bend)/Math.sqrt(chord2));
        return [b,c];
      }
      // Project the pad's elliptical cross sections onto the vertical
      // axis, including sideways reaches to T and Return.
      let [b,c]=flex();
      if(reach>0) {
        for(let n=0;n<3;n++) {
          const normal=plane(c,d,X);
          const across=v().subVectors(d,c).cross(normal).normalize();
          const extent=(t,w,h=1)=>w*radius[i]*Math.hypot(across.y,h*normal.y)-(1-t)*(c.y-d.y);
          const pad=Math.max(extent(.7,.84,.96),extent(.84,.745,.95),
            extent(.965,.55),extent(1.036,.31));
          d.y=T.MathUtils.lerp(hover,22.055+pad-2*press,reach);
          [b,c]=flex();
        }
      }
      const bones=[a,b,c,d];
      roots.push(bones);
      fingers[i](bones,X);
    }

    // Shape the front half of the hand around all four moving knuckles.
    // This makes a continuous web between fingers, including the pinky,
    // instead of leaving exposed circular ends when the hand rolls.
    const join=(i,t)=>{
      const [a,b]=roots[i];
      return mix(a,b,t);
    };
    function web(t) {
      const joints=roots.map((_,i)=>join(i,t));
      return (c,s,j)=>{
        const pos=3.5-Math.min(j,96-j)/12;
        const i=T.MathUtils.clamp(Math.floor(pos),0,2);
        const at=mix(joints[i],joints[i+1],pos-i);
        const crease=1.3*Math.cos(pos*2*Math.PI);
        const thick=(10.7+crease)*Math.min(1,Math.abs(s)*2.45);
        at.addScaledVector(normal,Math.sign(s)*thick);
        return at;
      };
    }
    palm([[-.045,25,17],[.078,29.8,20.55],[.151,30.8,20.7],[.218,32.3,21],[.33,36.1,20.5],[.49,39,19.4],
        [.64,40,17.6,.18,-.24],[.76,41.5,16.8,.48,-.14],[.88,41.5,14.55,.79,-.02],
        [.98,39,12.8,.92,.085],[1.08,36.5,10,.94,.17],[1.13,29,.06,.56,.14]]
      .map(([t,w,h,weight,u])=>[handAt(t),w,h*(robot?.79:1),handAxis,
          t<.07?.97:1,robot && t>.65?1.3:0,!robot && weight?web(u):null,weight]));

    if(!robot) joinSkin(forearm.geometry,palm.geometry,surfaces);
    const thumb=strikes[4];
    const hover=31.4+.9*Math.sin(beat*.9)*typing;
    const pad=T.MathUtils.lerp(hover,27.46,thumb.reach)-2.3*thumb.press;
    // Oppose the thumbs across the space bar, rolling the right one
    // inward as it presses. The idle thumb sits a little farther back.
    const thumbJoints=[v(56+shift,43+rise,123),v(32+shift,41+.5*rise,91),
      v(15.5+slide+.48*sway,38+(pad-28)*.32,62),
      v((robot?10:13)+slide-2*thumb.reach,pad,(robot?42:34)-2*thumb.reach)];
    const thumbAxis=v(.56,.83,0);
    const start=mix(wrist,center,.44);
    thumbPad([[0,.15],[.23,.8],[.45,1],[.62,1],[.79,.87],[.94,.68],[1.12,.29]]
      .map(([t,w])=>[mix(start,thumbJoints[1],t),15.3*w,15*w,thumbAxis]));
    fingers[4](thumbJoints,thumbAxis);
  };
}

export function makeHands() {
  const group=new T.Group();
  const pads=Array.from({length:10},()=>v());
  const palms=[v(),v()];
  const human=makeSide(group,false,pads.slice(0,5),palms[0]);
  const machine=makeSide(group,true,pads.slice(5),palms[1]);
  function pose(time,typing) {
    human(time,typing);
    machine(time,typing);
  }
  pose(0,0);
  return {group,pose,pads,palms};
}
