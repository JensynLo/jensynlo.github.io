// Shared orbit controls. A single orientation can drive several aligned views.
function stage(el,span,background){
 const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,100)
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 el.appendChild(renderer.domElement)
 if(background)scene.background=new THREE.Color(background)
 const sun=new THREE.DirectionalLight(0xffffff,2.3)
 sun.position.set(3,6,4)
 scene.add(sun,new THREE.HemisphereLight(0xffffff,0xbac6ee,1.85))
 const group=new THREE.Group()
 scene.add(group)
 camera.position.z=16
 const draw=()=>renderer.render(scene,camera)
 new ResizeObserver(()=>{
  const w=el.clientWidth,h=el.clientHeight
  if(!w||!h)return
  renderer.setSize(w,h,false)
  camera.right=span*Math.max(1,w/h);camera.left=-camera.right
  camera.top=span*Math.max(1,h/w);camera.bottom=-camera.top
  camera.updateProjectionMatrix();draw()
 }).observe(el)
 function clear(){
  group.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
  group.clear()
 }
 return {el,group,draw,clear}
}
function orbit(views,az=-.55,el=.35){
 const init=[az,el];let zoom=1
 function apply(){
  for(const v of views){
   v.group.rotation.set(el,az,0,'XYZ');v.group.scale.setScalar(zoom);v.draw()
  }
 }
 for(const v of views){
  let x,y
  v.el.onpointerdown=e=>{x=e.clientX;y=e.clientY;v.el.setPointerCapture(e.pointerId)}
  v.el.onpointermove=e=>{
   if(!v.el.hasPointerCapture(e.pointerId))return
   az+=(e.clientX-x)*.009;el+=(e.clientY-y)*.009;x=e.clientX;y=e.clientY;apply()
  }
  v.el.onwheel=e=>{
   e.preventDefault();zoom=Math.min(4,Math.max(.5,zoom*Math.exp(-.001*e.deltaY)));apply()
  }
 }
 apply()
 return {reset(){[az,el]=init;zoom=1;apply()},turn(angle){az+=angle;apply()}}
}
