import * as T from './vendor/three.module.min.js?v=33';

// Use skin from the loaded portrait as a detail map. The creases around
// each joint are anchored to the finger rings in hands.js, independent
// of the camera. The arm patch supplies fine detail between the joints.
export function finish(group) {
  const photo=document.querySelector('#human-torso');
  const texture=new T.Texture(photo);
  texture.flipY=false;
  const loaded={value:0};
  function ready() {
    if(!photo.naturalWidth) return;
    texture.needsUpdate=true;
    loaded.value=1;
  }
  if(photo.complete) ready();
  else photo.addEventListener('load',ready,{once:true});

  function detail(shader) {
    shader.uniforms.portrait={value:texture};
    shader.uniforms.hasPhoto=loaded;
    shader.vertexShader=`
      attribute vec3 rest;
      #if defined(FLESH) || defined(SLEEVE)
        attribute vec4 joint;
        varying vec4 digit;
      #endif
      varying vec3 materialPoint;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      materialPoint=rest;
      #if defined(FLESH) || defined(SLEEVE)
        digit=joint;
      #endif
    `);
    shader.fragmentShader=`
      uniform sampler2D portrait;
      uniform float hasPhoto;
      varying vec3 materialPoint;
      #if defined(FLESH) || defined(SLEEVE)
        varying vec4 digit;
      #endif
      float relief(vec2 p,float lod) {
        vec2 uv=p/vec2(1254.,870.);
        return hasPhoto*(texture2D(portrait,uv).r-textureLod(portrait,uv,lod).r);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 st=materialPoint.xz+materialPoint.y*vec2(.26,.79);
      float grain=fract(sin(dot(floor(st*6.),vec2(.06711,.00584)))*43758.5)-.5;
      float bump=0.;
      float nail=0.;
      vec3 led=vec3(0.);
      #ifdef FLESH
        vec2 tile=abs(fract(st*.018)*2.-1.);
        float fine=relief(vec2(177.,478.)+vec2(76.,76.)*tile,2.4);
        float x=digit.x,t=digit.y,face=smoothstep(.07,.65,digit.z);
        // Locate the two interphalangeal joints on the second finger
        // in the 1254 x 870 human portrait. Vary width between fingers.
        float delta=t-1.0;
        float along=delta*(delta<0.?44.:51.)+x*(digit.w-1.5);
        vec2 sampleAt=vec2(592.+along,668.+.14*along+11.5*x);
        float coverage=face*smoothstep(.46,.71,t)*(1.-smoothstep(2.12,2.27,t));
        float lines=relief(sampleAt,1.88)*coverage;
        float fold=min(abs(delta),abs(t-2.));
        float warmth=face*(1.-smoothstep(.035,.28,fold));
        float ao=1.-smoothstep(.63,1.,abs(x))*.31;
        diffuseColor.rgb*=clamp(1.+fine*2.4+grain*.083+lines*3.2,.51,1.46);
        diffuseColor.rgb*=vec3(1.+.05*warmth,1.-.11*warmth,1.-.075*warmth)*ao;
        bump=.4*fine+.56*lines;

        // The nail follows the convex finger surface. A thin raised
        // cuticle sits around a translucent nail bed with a paler tip.
        float v=(t-2.603+.023*sin(4.7*digit.w))/.317;
        float u=(x-.054*sin(2.36*digit.w)+v*.032)/(.613-.02*digit.w);
        float shape=pow(pow(abs(u),3.)+pow(abs(v),3.2),.322);
        nail=face*(1.-smoothstep(.92,1.,shape));
        float foldEdge=face*(1.-smoothstep(.025,.134,abs(shape-1.02)));
        float halfMoon=1.-smoothstep(.20,.32,length(vec2(u*.43,v+.98)));
        float freeEdge=smoothstep(.68,.84,v+.19*u*u);
        float shine=relief(vec2(674.+11.*v,682.+9.8*u+1.3*v),1.65);
        vec3 bed=vec3(.449,.188,.16)*(1.+shine*1.75+grain*.042);
        bed+=vec3(.078,.061,.064)*halfMoon+vec3(.13,.114,.091)*freeEdge;
        bed*=1.-.26*smoothstep(.58,1.04,shape);
        diffuseColor.rgb=mix(diffuseColor.rgb,bed,nail)*(1.-.36*foldEdge);
        bump=mix(bump,.009*sin(32.*u)+.031*shine,nail)-.1*foldEdge;
      #elif defined(SLEEVE)
        float t=digit.y;
        float groove=smoothstep(.013,.027,min(abs(t-.26),abs(t-.661)));
        float trim=smoothstep(.69,.704,t)*(1.-smoothstep(.735,.75,t));
        diffuseColor.rgb*=vec3(1.14,1.04,.96)*(.18+.82*groove+trim*.71+grain*.144);
        bump=.14*groove+.023*grain;
        vec2 aperture=vec2(digit.x+.24*sin(digit.w*2.7),(t-.49)*1.65);
        float inlay=length(vec2(aperture.x,max(0.,abs(aperture.y)-.086)));
        float slot=smoothstep(.078,.151,inlay);
        diffuseColor.rgb*=.075+.925*slot;
        float glow=(.21*exp(-10.*inlay)+1.-smoothstep(.023,.062,inlay));
        led=vec3(.018,.75,1.75)*glow*max(0.,digit.z);
        bump+=.21*slot;
      #else
        float brush=sin(st.y*10.8+st.x*.4);
        diffuseColor.rgb*=1.+grain*.123+brush*.056;
        bump=.018*grain+.003*brush;
      #endif
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.35,nail);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 r1=cross(dy,normal),r2=cross(normal,dx);
      float det=dot(dx,r1);
      vec3 slope=dFdx(bump)*r1+dFdy(bump)*r2;
      normal=normalize(normal-sign(det)*slope/max(abs(det),.0001));
    `).replace('#include <opaque_fragment>',`
      #ifdef FLESH
        // A warm scatter through the thin sides of the fingers, under
        // the cool lighting cast by the screen.
        float rim=pow(clamp(1.-dot(normal,normalize(vViewPosition)),0.,1.),2.);
        outgoingLight+=vec3(.091,.021,.011)*rim;
      #endif
      outgoingLight+=led;
      #include <opaque_fragment>
    `);
  }
  group.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.material.isMeshStandardMaterial) return;
    const {geometry,material}=mesh;
    if(!geometry.hasAttribute('rest')) geometry.setAttribute('rest',geometry.getAttribute('position').clone());
    if(material.name==='skin') {
      material.defines.FLESH=1;
      if(!geometry.hasAttribute('joint')) {
        const count=geometry.attributes.position.count;
        geometry.setAttribute('joint',new T.BufferAttribute(new Float32Array(count*4),4));
      }
    }
    if(material.name==='sleeve') material.defines.SLEEVE=1;
    material.onBeforeCompile=detail;
  });
}
