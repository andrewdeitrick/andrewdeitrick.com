import * as THREE from './vendor/three.module.min.js?v=33';
import {keystrokes} from './commands.js?v=33';

// Desk coordinates in millimetres. The sculpted hands use the midpoint
// of F and J as their origin, slightly left of the center of the case.
const pitch=19, width=14.75*pitch, depth=6*pitch;
export const deck={x:.625*pitch,y:18.5,back:-81,width:354};
const rows=[
  [['esc',1.5],...Array.from({length:12},(_,i)=>'F'+(i+1)),['touch',1.25]],
  ['`',...'1234567890-=', ['delete',1.75]],
  [['tab',1.5],...'QWERTYUIOP[]',['\\',1.25]],
  [['caps lock',1.75],..."ASDFGHJKL;'",['ENTER',2]],
  [['shift',2],...'ZXCVBNM,./',['shift',2.75]],
  ['fn','control','option',['command',1.25],['',4.75],['command',1.5],['option',1.25],'←','↑↓','→']
];
const keys=[];
for(const [r,row] of rows.entries()) {
  let edge=deck.x-width/2;
  for(const key of row) {
    const [text,units]=Array.isArray(key)?key:[key,1];
    const span=units*pitch, x=edge+span/2, z=(r-3)*pitch;
    const add=(text,z,d=pitch)=>keys.push({text,x,z,span,d,press:0});
    if(text==='↑↓') {
      add('↑',z-pitch/4,pitch/2);
      add('↓',z+pitch/4,pitch/2);
    } else if(text==='←' || text==='→') add(text,z+pitch/4,pitch/2);
    else add(text,z);
    edge+=span;
  }
}

// The terminal, fingers and switches share an absolute clock. Resolve
// each target from the same layout that places its physical keycap.
const tracks=new Map(), events=[];
for(const {key,at} of keystrokes) {
  const cap=keys.find(k=>k.text===key.trim().toUpperCase());
  const side=key===' ' ? 1 : Math.sign(cap.x);
  const i=key===' ' ? 4 : THREE.MathUtils.clamp(Math.round(Math.abs(cap.x)/pitch-1.5),0,3);
  // Strike the near end of Return with the little finger. The thumb
  // rests over the right portion of the space bar.
  const dx=i===4 ? 0 : Math.abs(cap.x)-(1.5+i)*pitch-(key==='Enter'?9:0);
  const event={key,at,side,i,cap,dx,row:i===4?0:cap.z/pitch};
  const id=side*(i+1);
  if(!tracks.has(id)) tracks.set(id,[]);
  tracks.get(id).push(event);
  events.push(event);
}
const ease=t=>{
  t=Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
};
// The whole hand follows a long lateral reach. Adjacent fingers move
// with the palm instead of spreading one finger across multiple keys.
export function handTravel(side,time,typing) {
  let distance=0,weight=0;
  for(const event of events) {
    if(side!==event.side) continue;
    const t=time-event.at;
    const amount=ease((t+.28)/.21)*ease((.30-t)/.22);
    distance+=amount*event.dx*(event.key==='Enter'?.82:.72);
    weight+=amount;
  }
  return time<0?0:typing*distance/Math.max(1,weight);
}

export function keystroke(side,i,time,typing=1) {
  const track=tracks.get(side*(i+1))??[];
  let row=0,dx=0,travel=0,reach=0,press=0,key=null;
  for(let n=0;n<track.length;n++) {
    const event=track[n],t=time-event.at;
    if(time<0||t<-.24||t>.265) continue;
    // For C→D and E→C use a direct glide between the two rows after
    // release. A separate approach to each cap keeps it still until hit.
    const enter=Math.max(-.24,(track[n-1]?.at??-Infinity)-event.at+.08);
    const leave=Math.min(.265,(track[n+1]?.at??Infinity)-event.at-.06);
    const weight=ease((t-enter)/(-.06-enter))*ease((leave-t)/(leave-.08));
    row+=event.row*weight;
    dx+=event.dx*weight;
    travel+=weight;
    reach+=ease((t+.112)/.068)*ease((.13-t)/.062);
    const amount=ease((t+.044)/.044)*ease((.068-t)/.05);
    if(amount>0) {
      press=amount;
      key=event.key;
    }
  }
  const move=ease(typing/.65);
  return {key,row:row*move,dx:dx*move,travel:travel*move,reach:reach*ease((typing-.25)/.55),
    press:press*ease((typing-.8)/.2)};
}

// Loft a rounded rectangle through a short series of bevels. All keycaps
// share one mesh and all lit legends share one atlas and one draw call.
function batch() {
  const positions=[],colors=[],indices=[],uv=[];
  const color=new THREE.Color();
  function point(x,y,z) {
    positions.push(x,y,z);
    colors.push(color.r,color.g,color.b);
  }
  function solid(x,z,w,d,profile) {
    const segments=4, count=4*(segments+1);
    let last;
    for(const [y,inset,r,tint] of profile) {
      const base=positions.length/3;
      color.set(tint);
      for(let corner=0;corner<4;corner++) {
        const dx=(corner===0 || corner===3?1:-1)*(w/2-inset-r);
        const dz=(corner<2?1:-1)*(d/2-inset-r);
        for(let k=0;k<=segments;k++) {
          const a=(corner+k/segments)*Math.PI/2;
          point(x+dx+r*Math.cos(a),y,z+dz+r*Math.sin(a));
        }
      }
      if(last!==undefined) {
        for(let k=0;k<count;k++) {
          const j=(k+1)%count;
          indices.push(last+k,base+k,base+j, last+k,base+j,last+j);
        }
      }
      last=base;
    }
    const center=positions.length/3;
    point(x,profile.at(-1)[0],z);
    for(let k=0;k<count;k++) indices.push(center,last+(k+1)%count,last+k);
  }
  function label({x,z,span,d}) {
    const base=positions.length/3;
    color.set(0xe9effa);
    for(const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]) {
      const px=x+u*(span-4)/2,pz=z+v*(d-3)/2;
      point(px,22.08,pz);
      uv.push(.5+(px-deck.x)/width,.5-(pz+pitch/2)/depth);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  function mesh(material,animated=false) {
    const geo=new THREE.BufferGeometry();
    const pos=new THREE.Float32BufferAttribute(positions,3);
    const rgb=new THREE.Float32BufferAttribute(colors,3);
    geo.setAttribute('position',pos);
    geo.setAttribute('color',rgb);
    if(uv.length) geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    if(animated) {
      pos.setUsage(THREE.DynamicDrawUsage);
      rgb.setUsage(THREE.DynamicDrawUsage);
    }
    return new THREE.Mesh(geo,material);
  }
  return {solid,label,mesh,positions,colors};
}

// Use simple paths for the media legends so they stay consistent across
// platforms, including phones with limited keyboard symbol fonts.
function functionIcon(ctx,n) {
  ctx.save();
  ctx.translate(0,-2.4);
  ctx.lineWidth=.48;
  ctx.lineJoin=ctx.lineCap='round';
  if(n<=2) {
    const r=n===1?1.3:2;
    ctx.beginPath();
    ctx.arc(0,0,r,0,2*Math.PI);
    for(let j=0;j<8;j++) {
      ctx.moveTo(0,r+.65);ctx.lineTo(0,r+1.6);
      ctx.rotate(Math.PI/4);
    }
    ctx.stroke();
  } else if(n===3) {
    ctx.strokeRect(-3.2,-2.25,3,4.5);
    ctx.strokeRect(.8,-2.25,2.4,1.6);
    ctx.strokeRect(.8,.45,2.4,1.8);
  } else if(n===4) {
    ctx.beginPath();ctx.arc(-.6,-.65,2.35,0,2*Math.PI);
    ctx.moveTo(1.05,1);ctx.lineTo(3.1,3);ctx.stroke();
  } else if(n===5) {
    ctx.beginPath();ctx.roundRect(-1.25,-3.2,2.5,4.6,1.2);ctx.fill();
    ctx.beginPath();ctx.arc(0,0,2.35,0,Math.PI);
    ctx.moveTo(0,2.35);ctx.lineTo(0,3.55);ctx.stroke();
  } else if(n===6) {
    ctx.beginPath();ctx.arc(0,0,3,0,2*Math.PI);ctx.clip();
    ctx.moveTo(4.4,-1.4);ctx.arc(1.4,-1.4,3,0,2*Math.PI);ctx.fill('evenodd');
  } else if(n<=9) {
    if(n===7) ctx.scale(-1,1);
    for(const x of [-3.4,.1]) {
      if(n===8 && x>0) {
        ctx.fillRect(1,-2.15,.8,4.3);ctx.fillRect(2.8,-2.15,.8,4.3);
      } else {
        ctx.beginPath();ctx.moveTo(x,-2.15);ctx.lineTo(x+3.4,0);ctx.lineTo(x,2.15);ctx.fill();
      }
    }
  } else {
    ctx.beginPath();ctx.moveTo(-3.6,-1.2);ctx.lineTo(-2,-1.2);ctx.lineTo(.2,-3);
    ctx.lineTo(.2,3);ctx.lineTo(-2,1.2);ctx.lineTo(-3.6,1.2);ctx.fill();
    for(let i=0;i<n-10;i++) {
      ctx.beginPath();ctx.arc(.2,0,1.7+i*1.4,-.82,.82);ctx.stroke();
    }
  }
  ctx.restore();
}

function atlas() {
  const canvas=document.createElement('canvas');
  const density=6;
  canvas.width=Math.round(width*density);
  canvas.height=depth*density;
  const ctx=canvas.getContext('2d');
  ctx.scale(canvas.width/width,density);
  ctx.translate(width/2-deck.x,3.5*pitch);
  ctx.fillStyle=ctx.strokeStyle='white';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  const type=(text,x,z,size)=>{
    ctx.font='500 '+size+'px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
    ctx.fillText(text,x,z);
  };
  const shifted=Object.fromEntries([..."`1234567890-=[]\\;',./"].map((key,i)=>[key,"~!@#$%^&*()_+{}|:\"<>?"[i]]));
  for(const {text,x,z,span} of keys) {
    if(!text) continue;
    ctx.save();
    ctx.translate(x,z);
    if(text==='touch') {
      ctx.lineWidth=.42;ctx.strokeStyle='#7f8998';
      ctx.beginPath();ctx.arc(0,0,6.45,0,2*Math.PI);ctx.stroke();
    } else if(/^F\d+$/.test(text)) {
      functionIcon(ctx,Number(text.slice(1)));
      type(text,0,4.3,3.3);
    } else if(shifted[text]) {
      type(shifted[text],0,-3.8,4.6);
      type(text,0,3.7,4.65);
    } else if(text.length===1) {
      type(text,0,.3,5.55);
      if(text==='F'||text==='J') ctx.fillRect(-1.8,5.65,3.6,.42);
    } else {
      const side=x<0?-1:1;
      const shift={control:'⌃',option:'⌥',command:'⌘'};
      if(shift[text]) type(shift[text],-side*(span/2-5.8),-3.2,5.3);
      ctx.textAlign=side<0?'left':'right';
      type(text==='ENTER'?'return':text,side*(span/2-3.6),text==='esc'?0:4,3.15);
      if(text==='caps lock') {
        ctx.fillStyle='#617382';ctx.beginPath();ctx.arc(-span/2+4.3,-4.6,.8,0,2*Math.PI);ctx.fill();
      }
    }
    ctx.restore();
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

export function makeKeyboard(legendMap=atlas()) {
  const group=new THREE.Group();
  group.name='Keyboard';
  const body=batch(),caps=batch(),legends=batch(),inlays=batch();
  const aluminum=0x9298a0;
  const {x:axis,y:plane,back}=deck;
  // Round over the milled edges of the case. The key bed sits in a dark
  // well while the palm rest and trackpad share the same metal finish.
  body.solid(axis,back+122,deck.width,244,[
    [5.4,3,10,0x282d32],[6.1,1.6,11,0x464d53],[7,1,11,0x606771],
    [9.1,0,11.5,0x555d67],[17.95,0,11.5,0x757b82],
    [18.35,.22,11.3,0xcbd2da],[plane,.53,11,aluminum],[plane,1,10.5,aluminum]
  ]);
  body.solid(axis,106,161,100,[
    [plane+.02,0,6,0x191b21],[plane+.12,.6,5.4,0x272930],
    [plane+.12,.83,5.2,0x838b95],[plane+.12,1.12,4.9,0x838b95]
  ]);
  inlays.solid(axis,back+2.4,deck.width-44,8.7,[
    [plane,0,1,0x111317],[19.9,0,1,0x08090b],[21.4,.45,.8,0x181d23],
    [22.5,2,.6,0x272b31],[22.5,2.5,.5,0x0a0c0f]
  ]);
  inlays.solid(axis,-pitch/2,width+2.7,depth+2.6,[
    [plane,0,4.1,0x393e48],[plane+.25,.55,3.6,0x090a0d],
    [plane+.26,1,3.1,0x05070b]
  ]);
  for(const key of keys) {
    const {x,z,d,span}=key;
    key.begin=caps.positions.length;
    caps.solid(x,z,span-1.6,d-1.6,[
      [18.9,0,2.85,0x0b0d11],[19.45,0,2.85,0x121519],[21.4,.26,2.72,0x16191e],
      [21.8,.42,2.59,0x2a3037],[21.96,.74,2.38,0x484d54],
      [22,1.07,2.18,0x202328],[22,1.42,1.9,0x202328]
    ]);
    key.end=caps.positions.length;
    key.labelOffset=legends.positions.length;
    legends.label(key);
  }
  const shell=body.mesh(new THREE.MeshStandardMaterial({vertexColors:true,metalness:.55,roughness:.43}));
  // Perforated speakers. Filter the tiny holes at a distance so they
  // blend to an even grille, avoiding aliasing on the phone layout.
  shell.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 mm;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nmm=position.xz;');
    shader.fragmentShader='varying vec2 mm;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
        #include <color_fragment>
        vec2 local=vec2(abs(mm.x-${axis})-158.,mm.y+9.5);
        vec2 d=abs(local)-vec2(8.5,56.);
        float border=length(max(d,0.))+min(max(d.x,d.y),0.)-2.;
        float px=max(length(dFdx(mm)),length(dFdy(mm)));
        float perforation=length(fract(local/.92)-.5);
        float hole=1.-smoothstep(.32-.34*px,.32+.34*px,perforation);
        float tone=mix(hole,.48,smoothstep(.32,.96,px));
        diffuseColor.rgb*=1.-.92*tone*(1.-smoothstep(-.4*px,.4*px,border));
      `);
  };
  const buttons=caps.mesh(new THREE.MeshStandardMaterial({vertexColors:true,metalness:.02,roughness:.65}),true);
  const printing=legends.mesh(new THREE.MeshBasicMaterial({
    map:legendMap,vertexColors:true,transparent:true,depthWrite:false,toneMapped:false
  }),true);
  shell.castShadow=buttons.castShadow=true;
  shell.receiveShadow=buttons.receiveShadow=true;
  const wells=inlays.mesh(new THREE.MeshStandardMaterial({vertexColors:true,metalness:.15,roughness:.65}));
  wells.receiveShadow=true;
  group.add(shell,buttons,printing,wells);

  // Soft contact shadows darken the gaps between a finger and a key.
  // Keep the legends in the same light as the physical key surfaces.
  const pads={value:Array.from({length:10},()=>new THREE.Vector3())};
  const palms={value:[new THREE.Vector3(),new THREE.Vector3()]};
  const occupied={value:false};
  function contact(shader) {
    Object.assign(shader.uniforms,{pads,palms,occupied});
    shader.vertexShader='varying vec3 cap;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ncap=position;');
    shader.fragmentShader=`
      uniform vec3 pads[10];
      uniform vec3 palms[2];
      uniform bool occupied;
      varying vec3 cap;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(occupied) {
        float light=1.;
        for(int i=0;i<10;i++) {
          vec3 d=pads[i]-cap;
          vec2 away=vec2(d.x,(d.z+2.)*.81);
          float falloff=dot(away,away)+d.y*d.y*.64;
          light*=1.-.78*exp(-falloff*.0046);
        }
        // Broader penumbra underneath each palm.
        // Apply this to the aluminum as well as the caps and their legends.
        for(int i=0;i<2;i++) {
          vec3 d=palms[i]-cap;
          vec2 across=vec2(d.x-(i==0 ? .34 : -.34)*d.z,d.z*.65);
          light*=1.-.79*exp(-.00057*(dot(across,across)+d.y*d.y*.54));
        }
        outgoingLight*=light;
      }
      #include <opaque_fragment>
    `);
  }
  const grille=shell.material.onBeforeCompile;
  shell.material.onBeforeCompile=shader=>{grille(shader);contact(shader)};
  buttons.material.onBeforeCompile=printing.material.onBeforeCompile=contact;

  function travel(mesh,source,start,end,amount) {
    const {position,color}=mesh.geometry.attributes;
    for(let j=start;j<end;j+=3) {
      position.array[j+1]=source.positions[j+1]-2*amount;
      color.array[j]=source.colors[j]+amount*.01;
      color.array[j+1]=source.colors[j+1]+amount*.018;
      color.array[j+2]=source.colors[j+2]+amount*.024;
    }
    position.addUpdateRange(start,end-start);
    color.addUpdateRange(start,end-start);
    position.needsUpdate=color.needsUpdate=true;
  }
  function pose(time,typing,hands) {
    occupied.value=hands.group.visible;
    if(occupied.value) {
      for(const [i,hand] of hands.group.children.entries()) {
        palms.value[i].copy(hands.palms[i]).applyMatrix4(hand.matrixWorld);
      }
      for(const [i,point] of hands.pads.entries()) {
        const hand=hands.group.children[Math.floor(i/5)];
        pads.value[i].copy(point).applyMatrix4(hand.matrixWorld);
      }
    }
    for(const key of keys) key.next=0;
    for(const {side,i,at,cap} of events) {
      if(time<at-.044 || time>at+.068) continue;
      cap.next=keystroke(side,i,time,typing).press;
    }
    for(const key of keys) {
      if(key.press===key.next) continue;
      key.press=key.next;
      travel(buttons,caps,key.begin,key.end,key.press);
      travel(printing,legends,key.labelOffset,key.labelOffset+12,key.press);
    }
  }
  return {group,pose};
}
