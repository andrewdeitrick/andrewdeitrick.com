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
      vec2 noisePoint=floor(st*5.7);
      float grain=fract(52.982*fract(dot(noisePoint,vec2(.06711,.00584))))-.5;
      float bump=0.;
      float nail=0.;
      float gloss=0.;
      vec3 led=vec3(0.);
      #ifdef FLESH
        vec2 tile=abs(fract(st*.018)*2.-1.);
        float fine=relief(vec2(177.,478.)+vec2(76.,76.)*tile,2.4);
        float x=digit.x,t=digit.y;
        float actualFinger=smoothstep(.17,.48,t);
        if(digit.w>3.5) actualFinger=smoothstep(1.21,1.74,t);
        float face=smoothstep(.04,.7,digit.z)*actualFinger;
        // Match the spacing of the creases on three different fingers
        // in the portrait. Strip off the baked lighting at a coarser mip.
        float delta=t-1.0;
        float along=delta*(delta<0.?47.:51.);
        vec2 sampleAt=vec2(592.+along,668.+.14*along+12.5*x);
        if(digit.w>1.5 && digit.w<2.5)
          sampleAt=vec2(606.-along,705.+.12*along-12.*x);
        if(digit.w<.5 || digit.w>3.5)
          sampleAt=vec2(591.+along,747.+.08*along+11.5*x);
        float coverage=face*smoothstep(.46,.71,t)*(1.-smoothstep(2.12,2.27,t));
        float lines=relief(sampleAt,2.62)*coverage;
        float mottling=relief(sampleAt,3.9)*coverage;
        float fold=min(abs(delta),abs(t-2.));
        float warmth=face*(1.-smoothstep(.03,.27,fold));
        // Occlusion between the fingers falls off quickly towards the nail.
        float inner=smoothstep(.29,.98,abs(x))*actualFinger;
        float ao=1.-inner*(.59-.38*smoothstep(.25,2.,t));
        ao*=1.-.14*face*(1.-smoothstep(.19,.8,t));
        // The dorsal texture follows the tendons toward the wrist. Read
        // only local contrast from the hand in the original photo so
        // lighting and perspective still come from the live 3D scene.
        vec2 p=materialPoint.xz-vec2(66.,80.);
        vec2 dorsal=vec2(489.-1.21*p.y,730.+1.44*(p.x-.32*p.y));
        float back=smoothstep(45.,77.,materialPoint.z)*(1.-smoothstep(137.,169.,materialPoint.z))
          *smoothstep(45.,62.,materialPoint.y)*(1.-smoothstep(45.,66.,abs(dorsal.y-730.)));
        float sinew=relief(dorsal,3.35)*back;
        // A soft branching vein runs alongside the index and middle
        // metacarpals. Anchor the relief to the undeformed hand surface.
        float lane=p.x-.32*p.y+1.6*sin(p.y*.27)+2.4*sin(p.y*.107);
        float vein=exp(-.17*(lane+9.)*(lane+9.));
        vein+=.57*exp(-.32*pow(abs(lane+9.+.5*(p.y-36.)),2.))*(1.-smoothstep(28.,41.,p.y));
        vein*=back*smoothstep(3.,25.,p.y);
        diffuseColor.rgb*=1.-vec3(.135,.062,.046)*vein;
        float cut=t-floor(t+.5)+.064*x*x+.012*sin(x*6.+digit.w)+fine*.143;
        float wrinkle=min(abs(cut+.03-.011*x),abs(cut-.046+.034*x));
        wrinkle=min(wrinkle,abs(cut+.094+.018*cos(x*6.+digit.w))+.018);
        float width=clamp(.55*fwidth(cut),.011,.035);
        float crease=(1.-smoothstep(.0,width*1.85,wrinkle))*warmth;
        float freckle=relief(vec2(168.,460.)+tile*vec2(88.,91.),3.);
        diffuseColor.rgb*=clamp(1.+fine*1.35+freckle*1.32+grain*.063+lines*2.34+mottling*1.71+sinew*2.16-.19*crease,.45,1.58);
        float knuckle=back*(1.-smoothstep(2.,15.,abs(p.y)));
        vec3 flush=vec3(1.08,.731,.701);
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.06,.82,.77),smoothstep(.39,.96,abs(x))*face);
        diffuseColor.rgb*=mix(vec3(1.),flush,clamp(warmth*.88+knuckle*.93+face*smoothstep(2.12,2.68,t)*.85,0.,1.))*ao;
        bump=.62*fine+.88*lines+1.05*sinew-.082*crease+.31*vein;
        gloss=.05*face+.065*knuckle-.17*crease;

        // The nail follows the convex finger surface. A thin raised
        // cuticle sits around a translucent nail bed with a paler tip.
        float v=(t-2.59+.024*sin(4.7*digit.w))/(digit.w>3.5?.314:.358);
        float u=(x-.064*sin(2.36*digit.w)+v*.035)/(.661-.009*digit.w);
        float shape=pow(pow(abs(u),3.2)+pow(abs(v+.095*u*u),3.),.323);
        float aa=clamp(fwidth(shape)*.46,.036,.19);
        nail=face*(1.-smoothstep(.96-aa,.96+aa,shape));
        float foldEdge=face*(1.-smoothstep(.015,.145+aa*.55,abs(shape-1.024)));
        float halfMoon=1.-smoothstep(.20,.32,length(vec2(u*.43,v+.98)));
        float freeEdge=smoothstep(.68,.84,v+.19*u*u);
        float shine=relief(vec2(674.+11.*v,682.+9.8*u+1.3*v),1.65);
        vec3 bed=vec3(.652,.231,.185)*(1.+shine*1.16+grain*.038);
        bed+=vec3(.048,.047,.035)*(1.-smoothstep(.24,.8,abs(u)));
        bed+=vec3(.086,.082,.077)*halfMoon+vec3(.19,.208,.16)*freeEdge;
        bed*=1.-.24*smoothstep(.7,1.02,shape);
        diffuseColor.rgb=mix(diffuseColor.rgb,bed,nail)*(1.-.46*foldEdge);
        bump=mix(bump,.12*(1.-shape*shape)+.002*sin(29.*u)+.025*shine,nail)-.055*foldEdge;
      #elif defined(SLEEVE)
        float t=digit.y;
        float groove=smoothstep(.013,.027,min(abs(t-.26),abs(t-.661)));
        float trim=smoothstep(.69,.704,t)*(1.-smoothstep(.735,.75,t));
        float bezel=1.-smoothstep(.018,.04,min(abs(t-.217),abs(t-.772)));
        float facet=smoothstep(.65,.75,abs(digit.x));
        diffuseColor.rgb*=vec3(1.05,1.,.96)*(.16+.81*groove+trim*.71+grain*.092+bezel*.54)*(1.-.31*facet);
        bump=.14*groove+.011*grain-.07*facet;
        vec2 aperture=vec2(digit.x+.12*sin(digit.w*2.7),(t-.465)*1.44);
        float inlay=length(vec2(aperture.x,max(0.,abs(aperture.y)-.086)));
        float slot=smoothstep(.145,.188,inlay);
        diffuseColor.rgb*=.075+.925*slot;
        float glow=(.28*exp(-9.*inlay)+1.-smoothstep(.036,.087,inlay));
        led=vec3(.016,1.15,2.85)*glow*max(0.,digit.z);
        bump+=.21*slot;
      #else
        float brush=sin(st.y*10.8+st.x*.4);
        diffuseColor.rgb*=1.+grain*.123+brush*.056;
        bump=.007*grain+.002*brush;
      #endif
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor-gloss,.298,nail);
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
        outgoingLight+=vec3(.112,.022,.011)*rim;
        float light=clamp(dot(normal,normalize(vec3(-.42,.81,.21))),0.,1.);
        // Screen light grazes the silhouette. Keep the skin warm where
        // reflected blue would otherwise mask the folds of the knuckles.
        float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        // Soft shadow in the spaces between fingers and a cool edge
        // along the side facing the laptop display.
        outgoingLight*=vec3(.90,.80,.79)*(.79+.21*facing)*(.5+.5*ao);
        outgoingLight+=vec3(.026,.005,.003)*ao;
        float edge=pow(max(0.,dot(normal,normalize(vec3(-.66,.72,.19)))),5.);
        outgoingLight+=vec3(.021,.05,.081)*edge*(.34+.66*rim);
        outgoingLight+=vec3(.022,.041,.064)*light*light*light;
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
