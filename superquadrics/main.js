// Display meshes share a 32 × 16 grid with optional closed edges.
const topologies=[0,1,2,3].map(seams=>{
 const triangles=[]
 for(let u=0;u<31+(seams&1);u++){
  for(let v=0;v<15+((seams>>1)&1);v++){
   const next=(u+1)%32, col=(v+1)%16
   const a=u*16+v,b=next*16+v,c=u*16+col,d=next*16+col
   triangles.push(a,b,c,b,d,c)
  }
 }
 return triangles
})
const $=id=>document.getElementById(id)
const surface=stage($('model'),2.08), cloud=stage($('gt'),2.08)
const angles={air:[-2.26,.62],pipe:[1.08,.28],moto:[1.21,.19],cantilever:[2.43,.34]}
let controls
function geometry(data){
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
 const points=Float32Array.from(new Int16Array(bytes.buffer),x=>x/4096)
 return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(points,3))
}
function paint(){
 const colored=$('color').getAttribute('aria-pressed')==='true'
 surface.group.children.forEach((mesh,i)=>{
  mesh.material.color.set(colored?'hsl('+Math.round((166+i*137.5)%360)+',65%,59%)':'#93dacf')
 })
 surface.draw()
}
function choose(key){
 const {parts,points}=results[key]
 surface.clear()
 cloud.clear()
 for(const [seams,data] of parts){
  const geo=geometry(data)
  geo.setIndex(topologies[seams])
  geo.computeVertexNormals()
  surface.group.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.63})))
 }
 const gt=geometry(points)
 const n=gt.attributes.position.count
 cloud.group.add(new THREE.Points(gt,new THREE.PointsMaterial({
  color:0xbce3ff,size:n<3000?2.6:1.35,sizeAttenuation:false,transparent:true,opacity:.76,depthWrite:false
 })))
 $('parts').textContent=parts.length+' 个基元'
 $('count').textContent=n.toLocaleString('en-US')+' 点'
 $('dataset').textContent=(key==='moto'?'ShapeNetPart':'ShapeNet')+' · 手工引导拟合'
 for(const b of $('examples').children)b.setAttribute('aria-pressed',b.dataset.key===key)
 paint()
 controls=orbit([surface,cloud],...angles[key])
}
for(const b of $('examples').children)b.onclick=()=>choose(b.dataset.key)
$('color').onclick=()=>{
 $('color').setAttribute('aria-pressed',$('color').getAttribute('aria-pressed')!=='true')
 paint()
}
$('reset').onclick=()=>controls.reset()
choose('cantilever')
