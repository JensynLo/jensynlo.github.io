// Three aligned views. Only the two clipping boundaries move.
function compare(folder,names,labels){
 const panel=document.querySelector('#comparison')
 const stage=document.createElement('div'),list=document.createElement('div')
 stage.className='triple'; list.className='tiles'
 const tags=document.createElement('div');tags.className='tags'
 const imgs=labels.map(label=>{
   const img=new Image();img.alt=label;stage.append(img)
   const tag=document.createElement('span');tag.textContent=label;tags.append(tag)
   return img
 })
 panel.append(tags,stage,list)
 const pos=[33,67]
 const bars=['--l','--r'].map((name,i)=>{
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
   pos[i]=Math.max(i?pos[0]+12:2,Math.min(i?98:pos[1]-12,x))
   bars.forEach((bar,j)=>{
     bar.style.left=pos[j]+'%'
     stage.style.setProperty(j?'--r':'--l',pos[j]+'%')
     bar.setAttribute('aria-valuenow',Math.round(pos[j]))
     bar.setAttribute('aria-valuemin',j?Math.round(pos[0]+12):2)
     bar.setAttribute('aria-valuemax',j?98:Math.round(pos[1]-12))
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
     imgs.forEach((img,j)=>{img.src=path+j+'.jpg'})
   }
   list.append(button)
 })
 document.querySelector("#reset").onclick=()=>{pos[1]=67;move(0,33)};move(0,33);list.firstChild.click()
}
