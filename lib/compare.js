// Aligned views with one or two draggable boundaries.
function compare(folder,names,labels,columns=labels.map((_,i)=>i)){
 const panel=document.querySelector('#comparison')
 const stage=document.createElement('div'),list=document.createElement('div')
 stage.className='triple'; list.className='tiles'
 const tags=document.createElement('div');tags.className='tags'
 tags.style.gridTemplateColumns='repeat('+labels.length+',1fr)'
 const imgs=labels.map(label=>{
   const img=new Image();img.alt=label;stage.append(img)
   const tag=document.createElement('span');tag.textContent=label;tags.append(tag)
   return img
 })
 panel.append(tags,stage,list)
 const initial=labels.length===2?[50]:[33,67]
 const pos=initial.slice()
 const min=i=>i===0?2:pos[i-1]+12
 const max=i=>i===pos.length-1?98:pos[i+1]-12
 const bars=pos.map((_,i)=>{
   const bar=document.createElement('button')
   bar.className='divider';bar.setAttribute('role','slider')
   bar.setAttribute('aria-label',labels[i]+' / '+labels[i+1])
   stage.append(bar)
   bar.onpointerdown=e=>bar.setPointerCapture(e.pointerId)
   bar.onpointermove=e=>{
     if(!bar.hasPointerCapture(e.pointerId))return
     const rect=stage.getBoundingClientRect()
     move(i,(e.clientX-rect.left)/rect.width*100)
   }
   bar.onkeydown=e=>{
     if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
       e.preventDefault()
       move(i,({ArrowLeft:pos[i]-2,ArrowRight:pos[i]+2,Home:0,End:100})[e.key])
     }
   }
   return bar
 })
 function move(i,x){
   pos[i]=Math.max(min(i),Math.min(max(i),x))
   bars.forEach((bar,j)=>{
     bar.style.left=pos[j]+'%'
     stage.style.setProperty(j?'--r':'--l',pos[j]+'%')
     bar.setAttribute('aria-valuenow',Math.round(pos[j]))
     bar.setAttribute('aria-valuemin',Math.round(min(j)))
     bar.setAttribute('aria-valuemax',Math.round(max(j)))
   })
 }
 names.forEach((title,i)=>{
   const button=document.createElement('button')
   button.innerHTML='<img alt=""><span></span>'
   button.querySelector('span').textContent=title
   const path=folder+'/'+i+'-'
   button.firstChild.src=path+'0.jpg'
   button.onclick=()=>{
     for(const b of list.children)b.setAttribute('aria-pressed',b===button)
     imgs.forEach((img,j)=>{img.src=path+columns[j]+'.jpg'})
   }
   list.append(button)
 })
 document.querySelector('#reset').onclick=()=>{
   pos.splice(0,pos.length,...initial)
   move(0,pos[0])
 }
 move(0,initial[0])
 list.firstChild.click()
}
