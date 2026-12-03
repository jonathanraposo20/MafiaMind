const $ = (s) => document.querySelector(s);
let state = null, busy = false, game = null, soundOn = false;
let scene, camera, renderer, clock, player, guard, lootMeshes = [], exitMesh, floorGroup, wallGroup;
let playerRig, guardRig, guardBeam, playerParts = [], guardParts = [], cameraAngle = Math.PI * 0.25, cameraRadius = 13;
const SIZE = 7, TILE = 1.65, HALF = (SIZE - 1) * TILE / 2;
const key = (r,c) => r + ',' + c;
const world = ([r,c]) => new THREE.Vector3((c - 3) * TILE, 0, (r - 3) * TILE);

async function post(url, body = {}) {
  const response = await fetch(url, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}
function showToast(message) {
  $('#eventLog').textContent = message;
  $('#eventLog').classList.add('flash');
  setTimeout(() => $('#eventLog').classList.remove('flash'), 500);
}
function mat(color, roughness=.72, metalness=0) {
  return new THREE.MeshStandardMaterial({color, roughness, metalness});
}
function box(parent, x,y,z, sx,sy,sz, material, cast=true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz), material);
  mesh.position.set(x,y,z); mesh.castShadow=cast; mesh.receiveShadow=true; parent.add(mesh); return mesh;
}
function sphere(parent,x,y,z,r,material,segments=16) {
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,segments,12),material);
  mesh.position.set(x,y,z);mesh.castShadow=true;parent.add(mesh);return mesh;
}
function cylinder(parent,x,y,z,rt,rb,h,material,segments=16) {
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,segments),material);
  mesh.position.set(x,y,z);mesh.castShadow=true;parent.add(mesh);return mesh;
}
function createCharacter(isGuard=false) {
  const root=new THREE.Group(), uniform=mat(isGuard?0x2864a0:0x9b2635,.48), dark=mat(0x15191e), skin=mat(isGuard?0xe5b58f:0xd9a77e), accent=mat(isGuard?0xf0c84c:0xe9d7b2), white=mat(0xf2eadb);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(.43,.47,.13,32),dark);base.position.y=.08;root.add(base);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.42,.035,8,36),accent);ring.rotation.x=Math.PI/2;ring.position.y=.16;root.add(ring);
  const torso=sphere(root,0,.34,.02,isGuard ? .39 : .29,uniform,24);torso.scale.set(isGuard?1.34:1.02,.66,isGuard?1.22:1.12);
  const head=sphere(root,0,.43,-.31,isGuard?.205:.19,skin,20);head.scale.set(1,.68,1.05);
  if(isGuard){
    const belly=sphere(root,0,.31,.10,.34,uniform,24);belly.scale.set(1.22,.7,1.15);
    cylinder(root,0,.36,.08,.315,.315,.075,dark,24);
    box(root,0,.39,-.02,.13,.035,.07,accent,false);
    cylinder(root,0,.60,-.31,.235,.235,.11,mat(0x174477),24);
    box(root,0,.57,-.49,.34,.055,.16,mat(0x142e50),false);
    const badge=new THREE.Mesh(new THREE.CircleGeometry(.075,20),accent);badge.position.set(.19,.49,-.02);badge.rotation.x=-Math.PI/2;root.add(badge);
    sphere(root,-.075,.44,-.49,.09,dark,12).scale.set(1,.42,.55);
    sphere(root,.075,.44,-.49,.09,dark,12).scale.set(1,.42,.55);
    sphere(root,-.16,.42,-.43,.045,mat(0xd77d70),12);sphere(root,.16,.42,-.43,.045,mat(0xd77d70),12);
  } else {
    sphere(root,0,.54,-.31,.22,dark,20).scale.set(1,.55,1.08);
    box(root,0,.48,-.49,.34,.055,.06,dark,false);
    sphere(root,-.065,.49,-.525,.025,white,10);sphere(root,.065,.49,-.525,.025,white,10);
    box(root,0,.29,.32,.36,.25,.22,mat(0x65462e),true);
    for(let i=0;i<3;i++)box(root,0,.34+i*.075,-.02,.49,.025,.025,white,false);
    box(root,0,.64,-.31,.23,.06,.23,dark,false);
  }
  const armL=sphere(root,-.31,.31,.01,.105,uniform,14);armL.scale.set(.75,.72,1.5);
  const armR=sphere(root,.31,.31,.01,.105,uniform,14);armR.scale.set(.75,.72,1.5);
  const legL=box(root,-.14,.18,.18,.14,.22,.23,dark),legR=box(root,.14,.18,.18,.14,.22,.23,dark);
  root.userData.anim={body:torso,head,armL,armR,legL,legR};return root;
}
function createFlashlight(){
  const group=new THREE.Group(),shape=new THREE.Shape();
  shape.moveTo(-.16,0);shape.lineTo(-.42,-1.35);shape.quadraticCurveTo(0,-1.62,.42,-1.35);shape.lineTo(.16,0);shape.closePath();
  const beam=new THREE.Mesh(new THREE.ShapeGeometry(shape),new THREE.MeshBasicMaterial({color:0xffe6a0,transparent:true,opacity:.24,side:THREE.DoubleSide,depthWrite:false}));
  beam.rotation.x=-Math.PI/2;beam.position.set(0,.035,-.42);group.add(beam);
  const glow=new THREE.Mesh(new THREE.CircleGeometry(.19,24),new THREE.MeshBasicMaterial({color:0xffe6a0,transparent:true,opacity:.4}));
  glow.rotation.x=-Math.PI/2;glow.position.set(0,.04,-.38);group.add(glow);
  const lamp=new THREE.PointLight(0xffd987,.65,4);lamp.position.set(0,.25,-.4);group.add(lamp);return group;
}
function updateFlashlight(next){
  if(!guardBeam||!next)return;const facing=next.guard_facing||[-1,0];
  guard.rotation.y=Math.atan2(-facing[1],-facing[0]);guardBeam.position.copy(guard.position);guardBeam.rotation.y=guard.rotation.y;
}
function addGlow(position,color,radius) {
  const light=new THREE.PointLight(color,1.2,5);light.position.copy(position);light.position.y=1.1;scene.add(light);
  const orb=new THREE.Mesh(new THREE.SphereGeometry(radius,16,12),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.22}));
  orb.position.copy(position);orb.position.y=.08;scene.add(orb);
  return {light,orb};
}
function makeFloor(walls) {
  floorGroup=new THREE.Group();wallGroup=new THREE.Group();scene.add(floorGroup,wallGroup);
  const floorMat=mat(0x1a2829), tileMat=mat(0x263536), wallMat=mat(0x38464a), trimMat=mat(0x647174,.5,.3);
  const wallSet=new Set(walls.map(([r,c])=>key(r,c)));
  for(let r=0;r<SIZE;r++)for(let c=0;c<SIZE;c++){
    const p=world([r,c]);
    box(floorGroup,p.x,-.13,p.z,TILE-.035,.22,TILE-.035,wallSet.has(key(r,c))?floorMat:tileMat,false);
    const line=new THREE.Mesh(new THREE.BoxGeometry(TILE-.08,.012,.012),mat(0x435354));
    line.position.set(p.x,.001,p.z-TILE/2+.04);floorGroup.add(line);
    if(wallSet.has(key(r,c))){
      box(wallGroup,p.x,.78,p.z,TILE-.08,1.56,TILE-.08,wallMat);
      box(wallGroup,p.x,1.59,p.z,TILE-.04,.08,TILE-.04,trimMat);
      box(wallGroup,p.x,.24,p.z+TILE*.49,TILE-.16,.07,.06,mat(0x182326));
    }
  }
  // Perimeter pillars and overhead industrial lighting.
  for(let i=0;i<SIZE;i++){
    const x=(i-3)*TILE;
    for(const z of [-HALF-TILE/2,HALF+TILE/2]){
      box(wallGroup,x,.9,z,.14,1.8,.14,trimMat);
    }
  }
  for(const [r,c] of [[1,3],[3,5],[5,2]]){
    const p=world([r,c]);
    const lamp=box(scene,p.x,2.65,p.z,.38,.06,.38,mat(0x9fc9bb,.3,.1));
    const light=new THREE.PointLight(0x9ad8c6,1.05,5);light.position.set(p.x,2.5,p.z);scene.add(light);
  }
}
function makeExit(pos){
  const p=world(pos), group=new THREE.Group();group.position.copy(p);scene.add(group);
  const green=mat(0x3b9d76,.32,.2), dark=mat(0x102b25);
  box(group,0,.82,0,.92,1.65,.18,green);
  box(group,0,.82,.105,.7,1.42,.04,dark);
  const portal=new THREE.Mesh(new THREE.PlaneGeometry(.62,1.25),new THREE.MeshBasicMaterial({color:0x70efb5,transparent:true,opacity:.42,side:THREE.DoubleSide}));
  portal.position.set(0,.82,.14);group.add(portal);
  const light=new THREE.PointLight(0x55e9a1,2.2,4);light.position.set(0,1.2,.5);group.add(light);
  group.userData.portal=portal;return group;
}
function clearLoot(){lootMeshes.forEach(o=>scene.remove(o));lootMeshes=[];}
function makeLoot(items){
  clearLoot();
  for(const pos of items){
    const p=world(pos),g=new THREE.Group();g.position.set(p.x,.28,p.z);scene.add(g);
    const gold=mat(0xe8b85e,.28,.55), dark=mat(0x80551f,.45,.35);
    box(g,0,.16,0,.62,.36,.48,dark);
    box(g,0,.38,0,.58,.16,.45,gold);
    box(g,0,.39,.245,.13,.17,.025,mat(0xffe9a2,.25,.6));
    const glow=new THREE.PointLight(0xe7b65b,1.1,2.5);glow.position.y=.5;g.add(glow);
    g.userData.baseY=.28;g.userData.phase=Math.random()*Math.PI*2;lootMeshes.push(g);
  }
}
function setCharacterPosition(character,pos,instant=false){
  const p=world(pos);
  if(instant){character.position.set(p.x,0,p.z);return;}
  const from=character.position.clone(),to=new THREE.Vector3(p.x,0,p.z),duration=360,start=performance.now();
  character.userData.moving=true;
  const tick=(now)=>{
    const t=Math.min(1,(now-start)/duration),e=t*t*(3-2*t);
    character.position.lerpVectors(from,to,e);
    character.position.y=Math.sin(t*Math.PI)*.12;
    if(t<1)requestAnimationFrame(tick);else{character.position.copy(to);character.userData.moving=false;}
  };requestAnimationFrame(tick);
}
function updateCamera(){
  // Fixed, true overhead tactical camera: the entire facility stays visible.
  camera.position.set(0,22,0.001);
  camera.up.set(0,0,-1);
  camera.lookAt(0,0,0);
}

function init3D(){
  const mount=$('#gameCanvas');mount.innerHTML='';
  scene=new THREE.Scene();scene.background=new THREE.Color(0x0b1317);scene.fog=new THREE.Fog(0x0b1317,15,29);
  camera=new THREE.OrthographicCamera(-7.9,7.9,7.9,-7.9,.1,80);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  mount.appendChild(renderer.domElement);
  clock=new THREE.Clock();
  scene.add(new THREE.HemisphereLight(0x9cb8c4,0x18201e,1.45));
  const keyLight=new THREE.DirectionalLight(0xffdfb2,2.5);keyLight.position.set(-5,12,7);keyLight.castShadow=true;keyLight.shadow.mapSize.set(1024,1024);keyLight.shadow.camera.left=-9;keyLight.shadow.camera.right=9;keyLight.shadow.camera.top=9;keyLight.shadow.camera.bottom=-9;scene.add(keyLight);
  makeFloor(state.walls);
  player=createCharacter(false);guard=createCharacter(true);guardBeam=createFlashlight();scene.add(player,guard,guardBeam);
  playerRig=player.userData.anim;guardRig=guard.userData.anim;
  exitMesh=makeExit(state.exit);makeLoot(state.loot);
  const p=world(state.thief),g=world(state.guard);player.position.set(p.x,0,p.z);guard.position.set(g.x,0,g.z);updateFlashlight(state);
  addGlow(p,0x65d9c1,.22);addGlow(g,0xef6868,.22);
  let dragging=false,lastX=0;
  renderer.domElement.addEventListener('pointerdown',e=>{dragging=true;lastX=e.clientX;renderer.domElement.setPointerCapture(e.pointerId);});
  renderer.domElement.addEventListener('pointermove',e=>{if(dragging){cameraAngle-=(e.clientX-lastX)*.008;lastX=e.clientX;}});
  renderer.domElement.addEventListener('pointerup',()=>dragging=false);
  renderer.domElement.addEventListener('pointercancel',()=>dragging=false);
  renderer.domElement.addEventListener('wheel',e=>{cameraRadius=Math.max(9,Math.min(18,cameraRadius+e.deltaY*.008));});
  renderer.domElement.addEventListener('click',e=>{
    if(busy||!state||state.ended)return;
    const rect=renderer.domElement.getBoundingClientRect(),mouse=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-((e.clientY-rect.top)/rect.height)*2+1);
    const ray=new THREE.Raycaster();ray.setFromCamera(mouse,camera);
    const plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),hit=new THREE.Vector3();
    if(ray.ray.intersectPlane(plane,hit)){const c=Math.round(hit.x/TILE+3),r=Math.round(hit.z/TILE+3);if(r>=0&&r<SIZE&&c>=0&&c<SIZE)attemptMove(r,c);}
  });
  resize3D();window.addEventListener('resize',resize3D);
  if(!game){game=true;animate3D();}
}
function resize3D(){
  if(!renderer)return;const w=$('#gameCanvas').clientWidth,h=$('#gameCanvas').clientHeight||Math.round(w*.78);
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
}
function animate3D(){
  requestAnimationFrame(animate3D);if(!renderer)return;
  const t=clock.getElapsedTime();
  [player,guard].forEach((character,i)=>{
    if(!character)return;
    const moving=character.userData.moving;
    const swing=moving?Math.sin(t*13):Math.sin(t*2)*.025;
    character.rotation.y=moving?Math.sin(t*7)*.08:0;
    character.userData.anim.body.position.y=.27+Math.abs(swing)*.35;
    character.userData.anim.armL.rotation.z=swing*.25;
    character.userData.anim.armR.rotation.z=-swing*.25;character.userData.anim.legL.rotation.x=swing*.45;character.userData.anim.legR.rotation.x=-swing*.45;character.position.y=moving?Math.abs(Math.sin(t*13))*.08:Math.sin(t*2+i)*.018;
  });
  lootMeshes.forEach(o=>{o.position.y=o.userData.baseY+Math.sin(t*2.2+o.userData.phase)*.09;o.rotation.y+=.008;});
  if(exitMesh)exitMesh.userData.portal.material.opacity=.28+Math.sin(t*2.4)*.12;
  if(guardBeam&&state){guardBeam.position.copy(guard.position);guardBeam.rotation.y=guard.rotation.y;guardBeam.children[0].material.opacity=.20+Math.sin(t*3)*.035;}
  updateCamera();renderer.render(scene,camera);
}
function sync3D(next,instant=false){
  if(!scene)return;
  setCharacterPosition(player,next.thief,instant);setCharacterPosition(guard,next.guard,instant);
  updateFlashlight(next);
  makeLoot(next.loot);
}
function handleKey(e){
  const map={ArrowUp:[-1,0],w:[-1,0],ArrowDown:[1,0],s:[1,0],ArrowLeft:[0,-1],a:[0,-1],ArrowRight:[0,1],d:[0,1]};
  const move=map[e.key]||map[e.key.toLowerCase()];
  if(move&&!$('#game').classList.contains('hidden')){e.preventDefault();if(state)attemptMove(state.thief[0]+move[0],state.thief[1]+move[1]);}
}
function updateHud(){
  if(!state)return;
  $('#turnLabel').textContent=String(state.turn).padStart(2,'0');
  $('#lootLabel').textContent=state.collected+' / 3';
  $('#lootProgress').style.width=(state.collected/3*100)+'%';
  $('#objectiveText').textContent=state.collected===3?'All valuables secured — reach the marked exit':'Secure '+(3-state.collected)+' remaining valuables';
  const chasing=state.guard_mode==='CHASE';
  $('#guardMode').textContent=chasing?'ACTIVE PURSUIT':'PATROL ROUTINE';
  $('#guardText').textContent=chasing?'Target acquired. Tactical interception engaged.':'Flashlight sweeping ahead — stay out of the beam.';
  $('#guardAvatar').textContent=chasing?'!':'◉';$('#guardAvatar').classList.toggle('danger',chasing);
  $('#aiMode').textContent=chasing?'CHASE':'PATROL';
  $('#alertFill').style.width=chasing?'100%':(state.alert?'55%':'18%');
  $('#alertLabel').textContent=chasing?'CRITICAL':state.alert?'ELEVATED':'LOW';$('#alertLabel').className=chasing?'critical':'';
  const m=state.metrics||{};$('#nodes').textContent=m.evaluated_nodes||0;$('#pruned').textContent=m.pruned_branches||0;$('#skipped').textContent=m.pruned_nodes||0;
}
async function attemptMove(r,c){
  if(busy||!state||state.ended)return;busy=true;
  try{
    const data=await post('/api/move',{game_id:state.game_id,row:r,col:c});state=data.state;
    sync3D(state,false);updateHud();showToast(data.event);if(state.ended)setTimeout(finish,550);
  }catch(error){showToast(error.message);}finally{busy=false;}
}
async function start(){
  try{
    state=await post('/api/new-game');$('#welcome').classList.add('hidden');$('#results').classList.add('hidden');$('#game').classList.remove('hidden');
    updateHud();if(!game)init3D();else sync3D(state,true);
    $('#eventLog').textContent='You are inside. Watch the patrol and move carefully.';
  }catch(error){showToast(error.message);}
}
function finish(){
  $('#game').classList.add('hidden');$('#results').classList.remove('hidden');
  $('#resultTitle').textContent=state.won?'CLEAN GETAWAY':'BUSTED';$('#resultMark').textContent=state.won?'✓':'×';$('#resultMark').classList.toggle('failed',!state.won);
  $('#resultText').textContent=state.won?'Three valuables secured. No witnesses. You disappeared into the night.':'Security intercepted the operation. Review the patrol and plan a smarter route.';
  $('#finalTurns').textContent=state.turn;$('#finalLoot').textContent=state.collected+' / 3';$('#finalMode').textContent=state.guard_mode;
}
$('#startBtn').addEventListener('click',start);$('#againBtn').addEventListener('click',start);$('#restartBtn').addEventListener('click',start);
$('#soundBtn').addEventListener('click',()=>{soundOn=!soundOn;$('#soundBtn').classList.toggle('selected',soundOn);showToast(soundOn?'Sound cues enabled soon':'Sound cues off');});
document.addEventListener('keydown',handleKey);
