const play=document.querySelector('#play')
let timer
function stop(){
 clearInterval(timer)
 timer=null
 play.textContent='自动旋转'
}

function example(source,title,initial){
 const section=document.querySelector('#example').content.firstElementChild.cloneNode(true)
 const panes=section.querySelector('.panes')
 const frames=[source.frames[0],source.frames[1],source.eight ?? source.frames[2]]
 const pictures=[1,3,8].map(step=>{
  const figure=document.createElement('figure')
  const caption=document.createElement('figcaption')
  const box=document.createElement('div')
  const img=new Image()
  img.draggable=false
  caption.textContent=step+' 张输入'
  box.append(img)
  figure.append(caption,box)
  panes.append(figure)
  return img
 })
 let direction=initial
 function rotate(index){
  direction=(index%48+48)%48
  pictures.forEach((img,i)=>{
   img.src=frames[i][direction]
   img.alt=title+' '+direction*7.5+'° '+img.closest('figure').querySelector('figcaption').textContent
  })
 }
 function reset(){rotate(initial)}
 let x,start,hovering=false,dragging=false
 section.onpointerenter=e=>{if(e.pointerType==='mouse')hovering=true}
 section.onpointerleave=e=>{if(e.pointerType==='mouse')hovering=false}
 panes.onlostpointercapture=()=>{dragging=false}
 panes.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0)return
  dragging=true
  x=e.clientX
  start=direction
  panes.setPointerCapture(e.pointerId)
 }
 panes.onpointermove=e=>{
  if(!panes.hasPointerCapture(e.pointerId))return
  const next=start-Math.round((e.clientX-x)/Math.min(12,panes.clientWidth/36))
  if((next%48+48)%48!==direction)rotate(next)
 }
 document.querySelector('main').append(section)
 reset()
 return {reset,advance:()=>{if(!hovering && !dragging)rotate(direction+1)}}
}
const rows=[example(archive.roof,'第一组',36),example(archive.biplane,'第二组',42)]
function startRotation(){
 timer=setInterval(()=>rows.forEach(row=>row.advance()),100)
 play.textContent='暂停旋转'
}
play.onclick=()=>timer?stop():startRotation()
document.querySelector('#reset').onclick=()=>rows.forEach(row=>row.reset())
startRotation()
