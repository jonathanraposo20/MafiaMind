const $ = (s) => document.querySelector(s);
const API_BASE = (window.MAFIAMIND_API_BASE_URL || '').replace(/\/$/, '');
let state = null, busy = false, scene = null, game = null, soundOn = false;
const CELL = 76, PAD = 18, SIZE = 7, BOARD = CELL * SIZE + PAD * 2;
const key = (r,c) => r + ',' + c;
const point = ([r,c]) => ({ x: PAD + c * CELL + CELL/2, y: PAD + r * CELL + CELL/2 });

async function post(url, body = {}) {
  const response = await fetch(API_BASE + url, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}
function showToast(message) {
  $('#eventLog').textContent = message;
  $('#eventLog').classList.add('flash');
  setTimeout(() => $('#eventLog').classList.remove('flash'), 500);
}
function texture(g, name, draw) {
  const graphics = g.add.graphics();
  draw(graphics);
  graphics.generateTexture(name, 64, 64);
  graphics.destroy();
}
function makeTextures(s) {
  texture(s,'floor',(g)=>{
    g.fillStyle(0x202a2b,1);g.fillRect(0,0,64,64);
    g.fillStyle(0x263233,.55);g.fillRect(3,3,58,58);
    g.lineStyle(1,0x354243,.38);g.strokeRect(3,3,58,58);
    g.lineStyle(1,0x121a1c,.55);g.lineBetween(8,53,56,53);
    g.fillStyle(0x71807a,.12);g.fillCircle(12,12,1);g.fillCircle(51,27,1);g.fillCircle(34,43,1);
  });
  texture(s,'wall',(g)=>{
    g.fillStyle(0x11191c,1);g.fillRect(0,0,64,64);
    g.fillStyle(0x344044,1);g.fillRoundedRect(4,5,56,54,5);
    g.fillStyle(0x475458,1);g.fillRect(7,8,50,5);
    g.lineStyle(2,0x1b2629,1);g.strokeRoundedRect(4,5,56,54,5);
    g.lineStyle(1,0x59666a,.7);g.lineBetween(10,31,54,31);g.lineBetween(31,11,31,29);g.lineBetween(18,34,18,55);g.lineBetween(45,34,45,55);
    g.fillStyle(0x101719,1);g.fillCircle(10,11,2);g.fillCircle(54,11,2);g.fillCircle(10,53,2);g.fillCircle(54,53,2);
  });
  texture(s,'player',(g)=>{
    // Goofy burglar: oversized beanie, eye mask, striped shirt and getaway bag.
    g.fillStyle(0x000000,.32);g.fillEllipse(32,55,45,14);
    g.fillStyle(0x69482f,1);g.fillRoundedRect(40,25,17,25,6);g.lineStyle(2,0x9b754e,1);g.strokeRoundedRect(40,25,17,25,6);
    g.fillStyle(0x26313a,1);g.fillRoundedRect(15,34,13,20,5);g.fillRoundedRect(36,34,13,20,5);
    g.fillStyle(0xe8dfcf,1);g.fillRoundedRect(10,23,44,28,12);
    g.fillStyle(0x9c2638,1);for(let y=27;y<49;y+=8)g.fillRect(13,y,38,4);
    g.fillStyle(0xe2b58e,1);g.fillCircle(32,19,15);
    g.fillStyle(0x171d24,1);g.fillRoundedRect(15,3,34,15,8);g.fillEllipse(32,7,38,13);
    g.fillStyle(0x171d24,1);g.fillRoundedRect(16,17,32,9,4);
    g.fillStyle(0xffffff,1);g.fillCircle(25,21,3);g.fillCircle(39,21,3);
    g.fillStyle(0x20252b,1);g.fillCircle(26,21,1.5);g.fillCircle(38,21,1.5);
    g.fillStyle(0x171d24,1);g.fillRoundedRect(23,29,18,4,2);
    g.fillStyle(0xe7c19a,1);g.fillCircle(9,37,6);g.fillCircle(55,37,6);
  });
  texture(s,'guard',(g)=>{
    // Chunky cartoon patrol cop with a round belly, cap and oversized moustache.
    g.fillStyle(0x000000,.35);g.fillEllipse(32,56,49,14);
    g.fillStyle(0x20232a,1);g.fillRoundedRect(15,39,14,16,6);g.fillRoundedRect(35,39,14,16,6);
    g.fillStyle(0x244f83,1);g.fillRoundedRect(8,20,48,34,16);
    g.fillStyle(0x3676b4,1);g.fillEllipse(32,37,49,34);
    g.fillStyle(0x1b3b62,1);g.fillRect(10,38,44,6);
    g.fillStyle(0xf0c54f,1);g.fillRoundedRect(27,37,10,8,2);
    g.fillStyle(0xe4b58f,1);g.fillCircle(32,20,16);
    g.fillStyle(0x1b2d43,1);g.fillRoundedRect(14,4,36,13,7);g.fillEllipse(32,7,39,12);
    g.fillStyle(0x173454,1);g.fillRoundedRect(12,12,40,5,3);
    g.fillStyle(0x26303a,1);g.fillEllipse(25,25,12,7);g.fillEllipse(39,25,12,7);
    g.fillStyle(0x20242b,1);g.fillEllipse(32,28,22,9);
    g.fillStyle(0xffd35c,1);g.fillCircle(44,36,5);g.fillStyle(0x244f83,1);g.fillRect(42,33,4,6);g.fillRect(41,34,6,4);
    g.fillStyle(0xe4b58f,1);g.fillCircle(6,34,7);g.fillCircle(58,34,7);
  });
  texture(s,'loot',(g)=>{
    g.fillStyle(0x000000,.35);g.fillEllipse(32,52,40,12);
    g.fillStyle(0x8c642c,1);g.fillRoundedRect(10,20,44,29,6);
    g.fillStyle(0xe4b85e,1);g.fillRoundedRect(12,17,40,28,5);
    g.fillStyle(0xffdf8b,1);g.fillRect(16,21,32,4);
    g.fillStyle(0x906324,1);g.fillRect(27,17,10,29);
    g.fillStyle(0xffefb7,1);g.fillRoundedRect(28,27,8,8,2);
    g.fillStyle(0x6f4a20,1);g.fillRect(28,30,8,2);
  });
  texture(s,'exit',(g)=>{
    g.fillStyle(0x000000,.35);g.fillEllipse(32,53,42,12);
    g.fillStyle(0x1a302a,1);g.fillRoundedRect(9,5,46,50,4);
    g.fillStyle(0x63b58a,1);g.fillRoundedRect(14,9,36,43,3);
    g.fillStyle(0x19382e,1);g.fillRect(19,14,26,33);
    g.fillStyle(0x9be8b6,1);g.fillRect(22,17,20,27);
    g.fillStyle(0x1b4235,1);g.fillCircle(38,32,2);
    g.fillStyle(0xc2f5cf,1);g.fillRect(26,3,12,3);
  });
}
class HeistScene extends Phaser.Scene {
  constructor(){ super('heist'); this.units = {}; this.tiles = []; }
  create(){
    makeTextures(this);
    this.cameras.main.setBackgroundColor('#11191b');
    this.add.rectangle(BOARD/2,BOARD/2,BOARD,BOARD,0x0b1114).setStrokeStyle(2,0x42504e);
    const wallSet=new Set(state.walls.map(([r,c])=>key(r,c)));
    for(let r=0;r<SIZE;r++) for(let c=0;c<SIZE;c++){
      const p=point([r,c]); const floor=this.add.image(p.x,p.y,'floor').setDisplaySize(CELL-2,CELL-2);
      floor.setAlpha(.95);
      this.add.rectangle(p.x,p.y,CELL-2,CELL-2).setStrokeStyle(1,0x394545,.35);
      if(wallSet.has(key(r,c))) this.add.image(p.x,p.y,'wall').setDisplaySize(CELL-2,CELL-2).setDepth(4);
    }
    this.add.rectangle(BOARD/2,BOARD/2,BOARD-8,BOARD-8).setStrokeStyle(3,0x090e10);
    this.guardBeam=this.add.graphics().setDepth(2);
    this.units.player=this.add.image(0,0,'player').setDisplaySize(66,66).setDepth(10);
    this.units.guard=this.add.image(0,0,'guard').setDisplaySize(70,70).setDepth(9);
    this.units.exit=this.add.image(0,0,'exit').setDisplaySize(60,60).setDepth(3);
    this.units.loot=[];
    this.flash=this.add.circle(0,0,34,0x66d6c2,.13).setDepth(2);
    this.guardFlash=this.add.circle(0,0,34,0xf06464,.12).setDepth(2);
    this.sync(state,true);
    this.input.on('pointerdown',(pointer)=>{
      if(busy||!state||state.ended)return;
      const c=Math.floor((pointer.x-PAD)/CELL),r=Math.floor((pointer.y-PAD)/CELL);
      if(r>=0&&r<SIZE&&c>=0&&c<SIZE) attemptMove(r,c);
    });
    this.tweens.add({targets:this.units.player,scale:1.07,duration:520,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
    this.tweens.add({targets:this.units.guard,scale:1.035,duration:760,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
    this.tweens.add({targets:this.flash,alpha:.05,scale:.8,duration:1100,yoyo:true,repeat:-1});
    this.tweens.add({targets:this.guardFlash,alpha:.04,scale:.8,duration:1000,yoyo:true,repeat:-1});
    this.input.keyboard.on('keydown',e=>handleKey(e));
  }
  drawFlashlight(next,gp){
    this.guardBeam.clear();
    if(!next.flashlight_cells||!next.guard_facing)return;
    const [dr,dc]=next.guard_facing;
    const fx=dc,fy=dr,sideX=-fy,sideY=fx;
    const farX=gp.x+fx*CELL*3,farY=gp.y+fy*CELL*3;
    const spread=CELL*1.35;
    this.guardBeam.fillStyle(0xffe49a,.18);
    this.guardBeam.fillPoints([
      new Phaser.Geom.Point(gp.x,gp.y),
      new Phaser.Geom.Point(farX+sideX*spread,farY+sideY*spread),
      new Phaser.Geom.Point(farX-sideX*spread,farY-sideY*spread)
    ],true);
    // Highlight only cells the backend confirms are visible; walls occlude the cone.
    this.guardBeam.fillStyle(0xffe49a,.10);
    next.flashlight_cells.forEach(([r,c])=>{
      const p=point([r,c]);
      this.guardBeam.fillRoundedRect(p.x-CELL*.31,p.y-CELL*.31,CELL*.62,CELL*.62,8);
    });
  }
  drawCellOverlay(p,color,alpha){
    const ring=this.add.circle(p.x,p.y,30,color,alpha).setDepth(1);
    this.tweens.add({targets:ring,alpha:0,scale:1.5,duration:550,onComplete:()=>ring.destroy()});
  }
  playSpottedAlert(gp){
    const alert=this.add.text(gp.x+23,gp.y-43,'!',{
      fontFamily:'Barlow Condensed, sans-serif',fontSize:'48px',fontStyle:'900',
      color:'#ff5d5d',stroke:'#241014',strokeThickness:7,
      shadow:{offsetX:0,offsetY:3,color:'#000000',blur:8,fill:true}
    }).setOrigin(.5,.8).setDepth(30).setScale(.15).setAlpha(0);
    const pulse=this.add.circle(gp.x,gp.y,31,0xef5555,0).setStrokeStyle(4,0xff6969,.95).setDepth(19);
    this.tweens.add({targets:alert,scale:1,alpha:1,y:gp.y-66,duration:210,ease:'Back.easeOut',onComplete:()=>{
      this.tweens.add({targets:alert,y:gp.y-78,alpha:0,scale:.86,delay:520,duration:330,ease:'Sine.easeIn',onComplete:()=>alert.destroy()});
    }});
    this.tweens.add({targets:pulse,scale:1.75,alpha:0,duration:520,ease:'Cubic.easeOut',onComplete:()=>pulse.destroy()});
    this.cameras.main.shake(110,.0025);
  }
  sync(next,instant=false){
    if(!next)return;
    const pp=point(next.thief),gp=point(next.guard),ep=point(next.exit);
    this.units.exit.setPosition(ep.x,ep.y);
    if(instant){this.units.player.setPosition(pp.x,pp.y);this.units.guard.setPosition(gp.x,gp.y);}
    else{
      this.tweens.add({targets:this.units.player,x:pp.x,y:pp.y,duration:180,ease:'Sine.easeInOut'});
      this.tweens.add({targets:this.units.guard,x:gp.x,y:gp.y,duration:250,ease:'Sine.easeInOut',delay:150});
      this.drawCellOverlay(pp,0x6ad5c3,.22);
    }
    this.flash.setPosition(pp.x,pp.y);this.guardFlash.setPosition(gp.x,gp.y);
    this.drawFlashlight(next,gp);
    this.units.guard.setRotation(next.guard_facing?Math.atan2(next.guard_facing[1],-next.guard_facing[0]):0);
    this.units.loot.forEach(x=>x.destroy());this.units.loot=[];
    next.loot.forEach(([r,c])=>{const p=point([r,c]);const glow=this.add.circle(p.x,p.y,27,0xe9b95e,.1).setDepth(2);const sprite=this.add.image(p.x,p.y,'loot').setDisplaySize(55,55).setDepth(5);this.units.loot.push(glow,sprite);});
    this.children.bringToTop(this.units.player);this.children.bringToTop(this.units.guard);
    if(next.spotted)this.playSpottedAlert(gp);
  }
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
  $('#guardText').textContent=chasing?'Target acquired. Tactical interception engaged.':'Guard is sweeping the area with a flashlight.';
  $('#guardAvatar').textContent=chasing?'!':'◉';
  $('#guardAvatar').classList.toggle('danger',chasing);
  $('#aiMode').textContent=chasing?'CHASE':'PATROL';
  $('#alertFill').style.width=chasing?'100%':(state.alert?'55%':'18%');
  $('#alertLabel').textContent=chasing?'CRITICAL':state.alert?'ELEVATED':'LOW';
  $('#alertLabel').className=chasing?'critical':'';
  const m=state.metrics||{};
  $('#nodes').textContent=m.evaluated_nodes||0;
  $('#pruned').textContent=m.pruned_branches||0;
  $('#skipped').textContent=m.pruned_nodes||0;
}
async function attemptMove(r,c){
  if(busy||!state||state.ended)return;
  busy=true;
  try{
    const data=await post('/api/move',{game_id:state.game_id,row:r,col:c});
    state=data.state;
    if(scene)scene.sync(state,false);
    updateHud();
    showToast(data.event);
    if(state.ended)setTimeout(finish,450);
  }catch(error){showToast(error.message);}
  finally{busy=false;}
}
async function start(){
  try{
    state=await post('/api/new-game');
    $('#welcome').classList.add('hidden');$('#results').classList.add('hidden');$('#game').classList.remove('hidden');
    updateHud();
    if(!game){
      scene=new HeistScene();
      game=new Phaser.Game({type:Phaser.AUTO,parent:'gameCanvas',width:BOARD,height:BOARD,backgroundColor:'#11191b',render:{antialias:true,pixelArt:false,roundPixels:true},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[scene]});
    }else if(scene)scene.sync(state,true);
    $('#eventLog').textContent='You are inside. Watch the patrol and move carefully.';
  }catch(error){showToast(error.message);}
}
function finish(){
  $('#game').classList.add('hidden');$('#results').classList.remove('hidden');
  $('#resultTitle').textContent=state.won?'CLEAN GETAWAY':'BUSTED';
  $('#resultMark').textContent=state.won?'✓':'×';
  $('#resultMark').classList.toggle('failed',!state.won);
  $('#resultText').textContent=state.won?'Three valuables secured. No witnesses. You disappeared into the night.':'Security intercepted the operation. Review the patrol and plan a smarter route.';
  $('#finalTurns').textContent=state.turn;$('#finalLoot').textContent=state.collected+' / 3';$('#finalMode').textContent=state.guard_mode;
}
$('#startBtn').addEventListener('click',start);
$('#againBtn').addEventListener('click',start);
$('#restartBtn').addEventListener('click',start);
$('#soundBtn').addEventListener('click',()=>{soundOn=!soundOn;$('#soundBtn').classList.toggle('selected',soundOn);showToast(soundOn?'Sound cues enabled soon':'Sound cues off');});
