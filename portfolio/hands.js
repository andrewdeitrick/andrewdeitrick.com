import * as T from './vendor/three.module.min.js?v=33';
import {keystroke,handTravel} from './keyboard.js?v=34';
import {makeMechanics} from './mechanics.js?v=36';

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
  function loft(rows,stitched=false) {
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
    if(!stitched) geometry.computeVertexNormals();
  }
  loft.geometry=geometry;
  return loft;
}

// Stitch the four 24-point finger roots to the 96-point palm. The top
// and bottom edges converge at each web, with shared normals at the wrist
// and knuckles. Each finger is still free to flex from the first joint.
function joinSkin(wrist,palm,roots,blendThumb) {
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
  const rise=[.74,1.82,3.05,2.37,.60];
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
    const cord=Math.exp(-5*(1-ridge));
    point.y+=taper*(.9*ridge+.64*cord+1.4*(1-edge))*Math.min(1,edge*3);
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
      p.y+=top*(ridge*rise[n-1]+.57*ridge**6*(1-t)-1.15*(1-ridge)*Math.sin(t*Math.PI));
      const shade=1-top*(1-ridge)*(.058+.33*t*t);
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
  blendThumb();
  for(const mesh of roots) mesh.computeVertexNormals();
  for(let j=0;j<96;j++) blend(wrist,13*96+j,palm,j);
  for(const [ring,finger,k] of links) {
    blend(palm,ring,finger,k);
    for(let n=1;n<5;n++) finger.attributes.color.copyAt(n*24+k,palm.attributes.color,ring);
  }
}

// Open the radial edge of the palm and sew the thumb into it. The same
// 24 vertices run from the web by the index finger around the heel of
// the thumb. A cubic patch lets the thumb oppose the fingers on Space.
function thenar(palm,thumb) {
  const rim=[];
  for(let j=46;j>43;j--) rim.push(9*96+j);
  for(let r=9;r>5;r--) rim.push(r*96+43);
  for(let j=43;j<51;j++) rim.push(5*96+j);
  for(let r=5;r<9;r++) rim.push(r*96+51);
  for(let j=51;j>46;j--) rim.push(9*96+j);
  const indices=[];
  for(let i=0;i<palm.index.count;i+=6) {
    const corner=palm.index.getX(i);
    const row=Math.floor(corner/96), col=corner%96;
    if(row>=5 && row<9 && col>=43 && col<51) continue;
    indices.push(...palm.index.array.subarray(i,i+6));
  }
  palm.setIndex(indices);
  const base=palm.attributes, tip=thumb.attributes;
  // Even out the rectangular corners of the opening. Weld both meshes
  // for this local smoothing pass, leaving the rest of the hand alone.
  const count=base.position.count;
  const neighbors=new Map();
  for(const [geometry,off] of [[palm,0],[thumb,count]]) {
    const index=geometry.index.array;
    const vertex=i=>off && i<24 ? rim[i] : off+i;
    for(let k=0;k<index.length;k+=3) {
      for(let j=0;j<3;j++) {
        const a=vertex(index[k+j]), b=vertex(index[k+(j+1)%3]);
        const nearWeb=a<count ? a>=3*96 && a<11*96 && a%96>=37 && a%96<=55 : a<count+14*24;
        if(!nearWeb) continue;
        if(!neighbors.has(a)) neighbors.set(a,new Set());
        neighbors.get(a).add(b);
      }
    }
  }
  // Relax the web along the dorsal axis, while keeping its attachment
  // to the sides of the palm fixed in plan. The outer loops are pinned.
  const patch=Array.from(neighbors,([i,links])=>{
    const col=i%96, row=Math.floor(i/96);
    const blend=i<count ? Math.min(1,(col-36)/5,(56-col)/5,(row-2)/3) : 1;
    return {i,around:Array.from(links),amount:.5*blend};
  });
  let coords=new Float32Array((count+15*24)*3);
  let next=new Float32Array(coords.length);
  function smooth() {
    coords.set(base.position.array);
    coords.set(tip.position.array.subarray(0,15*24*3),count*3);
    next.set(coords);
    for(let iter=0;iter<5;iter++) {
      for(const {i,around,amount} of patch) {
        let x=0,y=0,z=0;
        for(const j of around) {
          x+=coords[j*3];
          y+=coords[j*3+1];
          z+=coords[j*3+2];
        }
        const n=around.length, off=i*3;
        const lateral=i<count ? .11*amount : amount;
        next[off]=T.MathUtils.lerp(coords[off],x/n,lateral);
        next[off+1]=T.MathUtils.lerp(coords[off+1],y/n,amount);
        next[off+2]=T.MathUtils.lerp(coords[off+2],z/n,lateral);
      }
      [coords,next]=[next,coords];
    }
    base.position.array.set(coords.subarray(0,count*3));
    tip.position.array.set(coords.subarray(count*3),0);
    for(const [j,idx] of rim.entries()) tip.position.copyAt(j,base.position,idx);
  }
  return ()=>{
    for(const [j,idx] of rim.entries()) {
      const start=v().fromBufferAttribute(base.position,idx);
      const end=v().fromBufferAttribute(tip.position,16*24+j);
      const after=v().fromBufferAttribute(tip.position,17*24+j);
      const outer=.5-.5*Math.cos((j-22)*Math.PI/12);
      const bend=v(-4-11*outer,-3.4*Math.sin(j*Math.PI/12),-.18*(start.z-end.z));
      const guide1=start.clone().add(bend);
      const guide2=end.clone().addScaledVector(end.clone().sub(after),1+outer*2.6);
      for(let row=0;row<16;row++) {
        const t=row/16,u=1-t,k=row*24+j;
        const p=start.clone().multiplyScalar(u*u*u).addScaledVector(guide1,3*u*u*t)
          .addScaledVector(guide2,3*u*t*t).addScaledVector(end,t*t*t);
        tip.position.setXYZ(k,p.x,p.y,p.z);
        const tone=T.MathUtils.lerp(base.color.getX(idx),tip.color.getX(16*24+j),t);
        tip.color.setXYZ(k,tone,tone,tone);
      }
    }
    smooth();
    palm.computeVertexNormals();
    thumb.computeVertexNormals();
    for(const [j,idx] of rim.entries()) {
      const n=v().fromBufferAttribute(base.normal,idx).add(v().fromBufferAttribute(tip.normal,j)).normalize();
      base.normal.setXYZ(idx,n.x,n.y,n.z);
      tip.normal.setXYZ(j,n.x,n.y,n.z);
    }
  };
}

function makeSide(root,robot,pads,palmPoint) {
  const hand=new T.Group();
  const side=robot?-1:1;
  hand.scale.x=side;
  root.add(hand);
  const standard=(color,roughness,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness,vertexColors:true});
  const skin=robot ? null : Object.assign(standard(0xd58b68,.59),{name:'skin',envMapIntensity:.38});
  const dark=standard(0x1b2636,.42,.64);
  const steel=standard(0x818694,.33,.81);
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
  const drum=robot && new T.CylinderGeometry(1,1,1,18);
  // Rounded hinge and recessed ridges, machined around the joint axis.
  const hinge=robot && new T.LatheGeometry([
    [.87,-.50],[.98,-.46],[1,-.40],[1,-.33],[.93,-.30],[.93,-.24],
    [.98,-.21],[.98,.21],[.93,.24],[.93,.30],[1,.33],[1,.40],[.98,.46],[.87,.50]
  ].map(([x,y])=>new T.Vector2(x,y)),22);
  const joints=robot && instances(hinge,standard(0x4b5464,.37,.76),15);
  const bolts=robot && instances(drum,steel,15);
  const sockets=robot && instances(drum,dark,15);
  const diode=robot && instances(drum,new T.MeshBasicMaterial({color:0x6adfff}),15);
  const forearm=sweep(hand,robot?dark:skin,robot?16:14,robot?32:96);
  const surfaces=[];
  const palm=sweep(hand,robot?dark:skin,12,robot?36:96);
  const mechanics=robot ? makeMechanics({hand,sweep,standard,joints,bolts,sockets,diode}) : null;
  const radius=robot ? [9.05,9.22,8.58,7.36,10.25] : [9.05,9.21,8.55,7.35,10.6];
  const fingers=radius.map((r,i)=>{
    if(robot) return mechanics.finger(i,r,pads[i]);
    const finger=sweep(hand,skin,31,24);
    surfaces.push(finger.geometry);
    // Preserve skin detail at each joint when the finger bends. Distances
    // along the finger run from the large knuckle (0) to the pad (3).
    const rings=[-.46,-.29,-.1,.05,.16,.3,.54,.71,.83,.91,.94,.972,1,
      1.04,1.08,1.18,1.45,1.69,1.84,1.91,1.97,2,2.055,2.14,2.28,2.51,2.7,2.84,2.965,3.036,3.068];
    const surface=[];
    for(const [row,t] of rings.entries()) for(let n=0;n<24;n++) {
      const theta=n*Math.PI/12;
      // The thumb has one visible interphalangeal joint.
      surface.push(Math.cos(theta),i===4 && row<16 ? 1.45*row/16 : t,Math.sin(theta),i);
    }
    finger.geometry.setAttribute('joint',new T.Float32BufferAttribute(surface,4));
    return (bones,lat)=>{
      const [a,b,c,d]=bones;
      pads[i].copy(d).lerp(c,.2);
      // Each joint turns through a short arc rather than a sharp corner.
      // Carry the cross section over the knuckle and into a slimmer shaft.
      const rows=[];
      const row=(p,q,t,w,h,tone=1)=>{
        const at=mix(p,q,t);
        const u=t<.5 ? t : 1-t;
        if(u<.235 && u>=0) {
          const j=t<.5 ? p : q;
          if(j===b || j===c) {
            const prev=j===b?a:b,next=j===b?c:d;
            const span=(t<.5?q:p).distanceTo(j);
            const radius=j===b?7.5:4.2;
            const falloff=Math.max(0,1-u*span/radius);
            const curve=v().subVectors(prev,j).normalize().add(v().subVectors(next,j).normalize());
            at.addScaledVector(curve,.25*radius*falloff*falloff);
          }
        }
        rows.push([at,w*r,h*r,lat,tone]);
      };
      row(a,b,-.46,.58,.60);row(a,b,-.29,.88,.88);
      row(a,b,-.1,1.04,1.025);row(a,b,.05,1.06,1.01);row(a,b,.16,1.03,.985);
      row(a,b,.3,1,.962);row(a,b,.54,.933,.91);row(a,b,.71,.91,.898);
      row(a,b,.83,.94,.929);row(a,b,.91,.99,.976,.98);
      row(a,b,.94,1,.99,.96);row(a,b,.972,1.005,1,.97);row(a,b,1,1.005,1.003,.95);
      row(b,c,.04,1,1,.93);row(b,c,.08,.985,.986,.95);row(b,c,.18,.936,.93,.99);
      row(b,c,.45,.835,.837);row(b,c,.69,.804,.795);row(b,c,.84,.825,.805);
      row(b,c,.91,.852,.825,.98);row(b,c,.97,.858,.84,.94);row(b,c,1,.858,.843,.95);
      row(c,d,.055,.852,.838,.96);row(c,d,.14,.833,.819);row(c,d,.28,.81,.802);
      row(c,d,.51,.838,.80);row(c,d,.7,.84,.8064);row(c,d,.84,.745,.70775);
      row(c,d,.965,.55,.55);row(c,d,1.036,.31,.31);row(c,d,1.068,.012,.012);
      finger(rows,true);
    };
  });
  const thumbPad=robot ? sweep(hand,steel,7,18) : null;
  const blendThumb=robot ? null : thenar(palm.geometry,surfaces.pop());
  return (time,typing)=>{
    if(robot) for(const set of [joints,bolts,sockets,diode]) set.clear();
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
    const advance=robot ? 0 : -Math.min(0,...strikes.map(s=>s.row));
    const wrist=v(94+shift*.6,44+rise,168-13*advance);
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
    const center=v(71+shift,(robot?50:44)+rise,104-16*advance);
    const front=v(63+shift,(robot?51:44)+rise,83-18*advance);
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
      const a=robot ? v(xf+[11.5,12.2,11.4,9.8][i]+shift,
        [53,54,50,45][i]+rise+3.4*Math.min(row,0)-.84*(i-1.5)*tilt,
        [75,77,79.5,81][i]+(row<0?19:11)*row) :
        v(xf+[16.8,16.65,16.6,15.9][i]+shift,
          [44.5,46.5,42.8,37.8][i]+rise-(i-1.5)*tilt,0);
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

      if(!robot) {
        // Extend the wrist and neighbouring digits together on the upper row.
        d.x+=[-1.55,-.1,.5,2.5][i]*(1-travel);
        d.z+=(1-travel)*([2.4,1.65,2.7,4][i]-advance*(13+2*i));
      }

      // Solve the two triangles formed by the finger bones. The last
      // joint uncurls slightly on extension without stretching the tips.
      const base=[38,40,38,33][i], middle=[26,27,26,22][i], tip=[21,22,21,19][i];
      const bend=robot ? [.13,.16,.22,.24][i]+.054*row :
        [.088,.117,.149,.157][i]-.076*reach;
      const chord2=middle*middle+tip*tip+2*middle*tip*Math.cos(bend);
      // Keep the human fingers at their anatomical lengths even on
      // Return. Pivot each metacarpal forward as its fingertip descends.
      const curl=[.43,.485,.51,.59][i]-.21*reach+.032*drift;
      const span2=base*base+chord2+2*base*(middle*Math.cos(curl)+tip*Math.cos(curl+bend));
      function flex() {
        if(!robot) a.z=d.z+Math.sqrt(Math.max(0,span2-(a.x-d.x)**2-(a.y-d.y)**2));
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
          t<.07?.97:1,robot && t>.65?1.3:0,!robot && weight?web(u):null,weight]),!robot);

    const thumb=strikes[4];
    const hover=31.4+.9*Math.sin(beat*.9)*typing;
    const pad=T.MathUtils.lerp(hover,28.27,thumb.reach)-2.3*thumb.press;
    // Oppose the thumbs across the space bar, rolling the right one
    // inward as it presses. The idle thumb sits a little farther back.
    const thumbJoints=robot ? [v(56+shift,43+rise,123),v(32+shift,41+.5*rise,91),
      v(17.1+slide+.48*sway,38+(pad-28)*.32,62),
      v(12.4+slide,pad,42)] : [
      v(59+shift,42+rise,120-12*advance),v(29.4+shift,40+.65*rise,87-9*advance),
      v(13+slide+.43*sway,35.8+(pad-28)*.48,63-5*advance),
      v(12.4+slide-2*thumb.reach,pad,37-1.1*thumb.reach-3*advance)
    ];
    const thumbAxis=robot?v(.56,.83,0):v(.68,.735,0);
    const start=mix(wrist,center,.44);
    thumbPad?.([[0,.15],[.23,.8],[.45,1],[.62,1],[.79,.87],[.94,.68],[1.12,.29]]
      .map(([t,w])=>[mix(start,thumbJoints[1],t),15.3*w,15*w,thumbAxis]));
    fingers[4](thumbJoints,thumbAxis);
    if(!robot) joinSkin(forearm.geometry,palm.geometry,surfaces,blendThumb);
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
