const $=id=>document.getElementById(id)
let scene,poses,walking=false
const buttons=[...$('scenes').children]
function choose(index){
 scene=scenes[index]
 poses=scene.poses
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===index))
 $('scene').textContent='ScanNet++ · '+scene.id
 $('comparison').replaceChildren()
 compare('scenes/'+scene.id,poses.map((_,i)=>'视角 '+(i+1)),['GT','小幅调整','大范围调整'])
 document.querySelector('.triple').style.aspectRatio='1744 / 1168'
 if(walking)openRoom()
}
buttons.forEach((b,i)=>b.onclick=()=>choose(i))
const room=document.querySelector('#room'), statusEl=document.querySelector('#status')
let eye,az,pitch,viewer
const rig={fx:.455,fy:.68,cx:.5,cy:.5,
 error(text){statusEl.textContent=text},
 repaint(){if(viewer?.dataId===scene.id && viewer.drawN){viewer.draw();statusEl.textContent='拖动环视 · WASD 移动 · 滚轮前进或后退'}}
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
function move(forward,right){
 const c=Math.cos(az),s=Math.sin(az)
 eye[0]+=forward*c+right*s; eye[1]+=forward*s-right*c;update()
}
scenes[0].poses.forEach((_,i)=>{
 const b=document.createElement('button');b.textContent='视角 '+(i+1)
 b.onclick=()=>go(i);document.querySelector('#positions').append(b)
})
choose(0)
document.querySelector('#forward').onclick=()=>move(.16,0)
document.querySelector('#back').onclick=()=>move(-.16,0)
document.querySelector('#home').onclick=()=>go(0)
let x,y
room.onpointerdown=e=>{x=e.clientX;y=e.clientY;room.setPointerCapture(e.pointerId)}
room.onpointermove=e=>{
 if(!room.hasPointerCapture(e.pointerId))return
 az+=(e.clientX-x)*.004;pitch=Math.min(1.45,Math.max(-1.45,pitch+(e.clientY-y)*.004))
 x=e.clientX;y=e.clientY;update()
}
room.onwheel=e=>{e.preventDefault();move(Math.max(-.16,Math.min(.16,-e.deltaY*.0015)),0)}
window.addEventListener('keydown',e=>{
 if(!walking||e.metaKey||e.ctrlKey||e.altKey)return
 const d={w:[.075,0],a:[0,-.075],s:[-.075,0],d:[0,.075]}[e.key.toLowerCase()]
 if(d)move(...d)
})
const pending=new Set()
function openRoom(){
 walking=true
 $('walk').hidden=false
 $('load').hidden=true
 room.style.background='center / cover url(scenes/'+scene.id+'/0-1.jpg)'
 go(0)
 if(viewer?.dataId===scene.id){
  viewer.cv.style.visibility='visible'
  return
 }
 if(viewer)viewer.cv.style.visibility='hidden'
 statusEl.textContent='正在加载三维高斯…'
 const id=scene.id
 if(pending.has(id))return
 pending.add(id)
 const script=document.createElement('script')
 script.src='scenes/'+id+'/room.js'
 script.onload=()=>{script.remove();pending.delete(id)}
 script.onerror=()=>{
  script.onload()
  if(scene.id===id){statusEl.textContent='加载失败，请重试';$('load').hidden=false}
 }
 document.head.append(script)
}
$('load').onclick=openRoom
function loadRoom(id,encoded){
 if(scene.id!==id)return
 try{
  viewer??=new SplatView(room,rig)
  const data=Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):decode(encoded)
  viewer.setData(data.buffer,data.length/32,id)
  viewer.cv.style.visibility="visible"
 }catch(e){rig.error('三维预览需要 WebGL 2 · '+e.message)}
}
function decode(encoded){
 const str=atob(encoded),out=new Uint8Array(str.length)
 for(let i=0;i<str.length;i++)out[i]=str.charCodeAt(i)
 return out
}
