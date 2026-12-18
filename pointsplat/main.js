const $=id=>document.getElementById(id)
let scene,poses
const names=['挂衣间','办公室','会议室']
const resets=scenes.map((item,index)=>{
 const card=$('card').content.firstElementChild.cloneNode(true)
 const title=names[index]
 card.querySelector('h2').textContent=title
 card.querySelector('.number').textContent='ScanNet++ · '+item.id
 const panel=card.querySelector('.comparison')
 const reset=compare('scenes/'+item.id,item.poses.map((_,i)=>'视角 '+(i+1)),['GT','Prediction'],[0,2],panel)
 const enter=card.querySelector('.enter')
 enter.setAttribute('aria-label',title+' 3DGS 漫游')
 enter.onclick=()=>{
  scene=item
  poses=item.poses
  $('room-title').textContent=title+' · 3DGS'
  $('walk').showModal()
  const tiles=[...panel.querySelectorAll('.tiles button')]
  openRoom(tiles.findIndex(button=>button.getAttribute('aria-pressed')==='true'))
 }
 $('gallery').append(card)
 return reset
})
$('reset').onclick=()=>resets.forEach(reset=>reset())
$('close').onclick=()=>$('walk').close()
$('walk').onclose=()=>{
 if(locked())document.exitPointerLock()
 keys.clear()
}
const room=document.querySelector('#room'), statusEl=document.querySelector('#status')
let eye,az,pitch,viewer
const rig={fx:.455,fy:.68,cx:.5,cy:.5,
 error(text){statusEl.textContent=text},
 repaint(){if(viewer?.dataId===scene.id && viewer.drawN){viewer.draw()}}
}
function update(){
 const c=Math.cos(az),s=Math.sin(az),a=Math.cos(pitch),b=Math.sin(pitch)
 const axes=[[s,-c,0],[b*c,b*s,-a],[a*c,a*s,b]]
 rig.view=new Float32Array([0,1,2,3].flatMap(k=>[...axes.map(r=>k===3?-r.reduce((v,u,j)=>v+eye[j]*u,0):r[k]),k===3?1:0]))
 if(viewer?.dataId===scene.id)viewer.resort()
}
function go(i){
 const w=poses[i]
 eye=[0,1,2].map(k=>-w.slice(0,3).reduce((v,r)=>v+r[k]*r[3],0))
 az=Math.atan2(w[2][1],w[2][0]);pitch=Math.asin(w[2][2]);update()
 for(const [j,button] of [...document.querySelector('#positions').children].entries())button.setAttribute('aria-pressed',j===i)
}
scenes[0].poses.forEach((_,i)=>{
 const b=document.createElement('button')
 b.textContent='视角 '+(i+1)
 b.onclick=()=>go(i)
 $('positions').append(b)
})
$('home').onclick=()=>go(0)

const keys=new Set()
const locked=()=>document.pointerLockElement===room
let animation,last
function look(dx,dy){
 az-=dx*.0025
 pitch=Math.max(-1.55,Math.min(1.55,pitch-dy*.0025))
 update()
}
function tick(now){
 if(!locked())return
 const dt=Math.max(0,Math.min(.06,(now-last)/1000))
 last=now
 const forward=keys.has('KeyW')-keys.has('KeyS')
 const right=keys.has('KeyD')-keys.has('KeyA')
 const up=keys.has('KeyE')-keys.has('KeyQ')
 if(forward||right||up){
  const c=Math.cos(az),s=Math.sin(az)
  const distance=1.35*dt/Math.hypot(forward,right,up)
  eye[0]+=distance*(forward*c+right*s)
  eye[1]+=distance*(forward*s-right*c)
  eye[2]+=distance*up
  update()
 }
 animation=requestAnimationFrame(tick)
}
function lockError(){
 statusEl.textContent='请允许鼠标锁定后再次点击，或拖动环视'
}
room.onclick=e=>{
 if(e.button!==0||e.pointerType==='touch'||locked()||viewer?.dataId!==scene.id)return
 if(!room.requestPointerLock)return lockError()
 room.focus({preventScroll:true})
 room.requestPointerLock()?.catch(lockError)
}
document.addEventListener('pointerlockerror',lockError)
document.addEventListener('pointerlockchange',()=>{
 keys.clear()
 cancelAnimationFrame(animation)
 if(locked()){
  statusEl.textContent='Esc 退出第一人称'
  last=performance.now()
  animation=requestAnimationFrame(tick)
 }else statusEl.textContent='左键点击进入第一人称'
})
document.addEventListener('mousemove',e=>{
 if(locked())look(e.movementX,e.movementY)
})
document.addEventListener('keydown',e=>{
 if(!locked()||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.code==='Escape'){e.preventDefault();document.exitPointerLock();return}
 if(/^Key[WASDQE]$/.test(e.code)){e.preventDefault();keys.add(e.code)}
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',()=>{
 keys.clear()
 if(locked())document.exitPointerLock()
})
let x,y
room.onpointerdown=e=>{
 if(locked()||e.button!==0||viewer?.dataId!==scene.id)return
 x=e.clientX;y=e.clientY
 room.setPointerCapture(e.pointerId)
}
room.onpointermove=e=>{
 if(locked()||!room.hasPointerCapture(e.pointerId))return
 look(e.clientX-x,e.clientY-y)
 x=e.clientX;y=e.clientY
}
const pending=new Set()
function ready(){
 viewer.cv.style.visibility='visible'
 room.style.background='#131c29'
 statusEl.textContent=matchMedia('(pointer:coarse)').matches?'拖动环视':'左键点击进入第一人称'
}
function openRoom(index){
 room.style.background='center / cover url(scenes/'+scene.id+'/'+index+'-2.jpg)'
 go(index)
 if(viewer?.dataId===scene.id){
  ready()
  return
 }
 if(viewer)viewer.cv.style.visibility='hidden'
 statusEl.textContent='正在加载三维高斯…'
 const id=scene.id
 if(pending.has(id))return
 pending.add(id)
 const script=document.createElement('script')
 script.src='scenes/'+id+'/model.js'
 script.onload=()=>{script.remove();pending.delete(id)}
 script.onerror=()=>{
  script.onload()
  if(scene.id===id){statusEl.textContent='加载失败，请重试'}
 }
 document.head.append(script)
}
function loadRoom(id,encoded){
 if(scene.id!==id)return
 try{
  viewer??=new SplatView(room,rig)
  const data=Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):decode(encoded)
  viewer.setData(data.buffer,data.length/32,id)
  ready()
 }catch(e){rig.error('三维预览需要 WebGL 2 · '+e.message)}
}
function decode(encoded){
 const str=atob(encoded),out=new Uint8Array(str.length)
 for(let i=0;i<str.length;i++)out[i]=str.charCodeAt(i)
 return out
}
