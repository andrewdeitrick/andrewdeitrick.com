import * as T from './vendor/three.module.min.js?v=33';
import {makeHands} from './hands.js?v=36';
import {focalLength} from './sequence.js?v=33';
import {finish} from './finish.js?v=36';
import {makeKeyboard,deck} from './keyboard.js?v=34';

// Long studio strip lights reflected in the articulated steel. Bake once,
// so the aluminum case and every joint share the same reflections.
function studio(renderer,scene) {
  const room=new T.Scene(),box=new T.BoxGeometry();
  function softbox(x,y,z,w,h,d,tint,strength) {
    const lamp=new T.Mesh(box,new T.MeshBasicMaterial({
      color:new T.Color(tint).multiplyScalar(strength)
    }));
    lamp.position.set(x,y,z);
    lamp.scale.set(w,h,d);
    room.add(lamp);
  }
  softbox(0,5,-2,8,.1,2,0xd9edff,5);
  softbox(0,1,-4,6,1.8,.1,0x89d5ff,4.2);
  softbox(4,1,1,.1,5,1.5,0xffe8d7,3);
  softbox(-4,2,1,.1,4,2,0x479cff,6);
  softbox(1,2,4,7,.35,.1,0x87cfff,6);
  const generator=new T.PMREMGenerator(renderer);
  scene.environment=generator.fromScene(room,0,.1,15,{size:64}).texture;
  generator.dispose();
  room.children.forEach(lamp=>lamp.material.dispose());
  box.dispose();

  renderer.setClearColor(0,0);
  scene.add(new T.HemisphereLight(0xcde1ff,0x233048,.38));
  const key=new T.DirectionalLight(0xfff3e6,1.38);
  key.position.set(310,480,-340);
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-247,right:247,top:225,bottom:-215,near:35,far:1050});
  key.shadow.normalBias=.44;
  key.shadow.bias=-.00017;
  key.shadow.intensity=.48;
  const blue=new T.DirectionalLight(0x72baff,1.06);
  blue.position.set(-290,135,-180);
  const bounce=new T.PointLight(0xffdac4,15800,570,2);
  bounce.position.set(5,180,-185);
  const rim=new T.DirectionalLight(0x85cfff,.74);
  rim.position.set(-125,46,-302);
  scene.add(key,blue,bounce,rim);
}

export function makeDesk(canvas,gl) {
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.485;
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(40,1,5,1800);
  let compact=0;
  studio(renderer,scene);
  const hands=makeHands(), keys=makeKeyboard();
  scene.add(hands.group,keys.group);
  hands.group.visible=false;
  finish(hands.group);
  function resize(w,h,viewportAspect) {
    // The narrow canvas can use more of a phone's native pixels without
    // increasing the cost of the large desktop buffer.
    const narrow=1-T.MathUtils.smoothstep(w,570,1020);
    compact=narrow*(1-T.MathUtils.smoothstep(viewportAspect,.78,1.4));
    const ratio=Math.min(devicePixelRatio,1.8+narrow*.9,Math.sqrt(2350000/(w*h)));
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
    camera.aspect=w/h;
  }
  function draw({yaw,arc,pitch,reach,typing,approach},time) {
    // Orbit the actual keyboard, keeping the optical axis at the hinge.
    // Leave extra room above and left for the far corner as it swings
    // into view. Match the CSS perspective without resizing the buffer.
    // Move the phone viewpoint closer and above the keys as the screen
    // faces us. Keep the hinge width fixed by matching the field of view.
    const focus=compact*approach*approach;
    const lens=focalLength-.97*focus;
    pitch+=T.MathUtils.degToRad(7.5*focus);
    const distance=deck.width*lens;
    const radius=distance*Math.cos(pitch);
    camera.position.set(deck.x+radius*arc,deck.y+distance*Math.sin(pitch),deck.back+radius*Math.cos(yaw));
    camera.lookAt(deck.x,deck.y,deck.back);
    const overscan=1+.94*arc;
    const offset=.4*arc;
    canvas.style.transform=arc ? `translateY(${-100*offset*overscan}%) scale(${overscan})` : 'none';
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(1.28*overscan/(2*lens*camera.aspect)));
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9]=2*offset-1;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    hands.group.visible=reach>0;
    if(hands.group.visible) {
      hands.pose(time,typing);
      hands.group.children.forEach((hand,i)=>{
        const t=T.MathUtils.clamp((reach-.09*i)/.91,0,1);
        const away=1-t;
        const side=i===0?1:-1;
        hand.position.set(side*away*(25+8*i),14*Math.sin(t*Math.PI),away*243);
        hand.rotation.y=-side*.11*away;
      });
      hands.group.updateMatrixWorld();
    }
    keys.pose(time,typing,hands);
    renderer.render(scene,camera);
  }
  return {resize,draw};
}
