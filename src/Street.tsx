import { useLayoutEffect, useRef } from 'react'
import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, InstancedMesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SphereGeometry,
} from 'three'
import { coursePoint, COURSE_LENGTH } from './course'
import { asphalt, curb, grass, walkway } from './surfaces'
import { randomSequence, softLight } from './lighting'

export const BLOCK = COURSE_LENGTH / 6
const box=new BoxGeometry()
const trunkGeometry=new CylinderGeometry(.55,1,1,7)
const groundPlane=new PlaneGeometry().rotateX(-Math.PI/2)
const crown=new SphereGeometry(1,14,10)
const vertices=crown.getAttribute('position')
for(let i=0;i<vertices.count;i++){
  const x=vertices.getX(i), y=vertices.getY(i), z=vertices.getZ(i)
  const noise=1 + .107*Math.sin(6*x+3*z)*Math.cos(10*y-3*z) + .062*Math.sin(13*z+9*y)
  vertices.setXYZ(i,x*noise,y*noise,z*noise)
}
crown.computeVertexNormals()

const trunk=new MeshStandardMaterial({color:'#514334',roughness:.99})
const leaves=new MeshStandardMaterial({color:'#ffffff',roughness:.94,envMapIntensity:.14})
const concrete=new MeshStandardMaterial({color:'#ffffff',roughness:.90,envMapIntensity:.25})
const glass=new MeshStandardMaterial({color:'#c7d3df',roughness:.23,metalness:.54,envMapIntensity:.73})
const litWindows=new MeshBasicMaterial({color:'#ffffff'})
const lane=new MeshStandardMaterial({color:'#d4d3c9',roughness:.82,envMapIntensity:.08})
const yellow=new MeshStandardMaterial({color:'#b69957',roughness:.88,envMapIntensity:.12})
const pole=new MeshStandardMaterial({color:'#777e81',roughness:.61,metalness:.37})
const lamp=new MeshBasicMaterial({color:'#fff0d3',toneMapped:false})
const roadLight=softLight('#ffc991',.42,1.08)
const pavementLight=softLight('#ffc588',.41,1.1)
const plantingShade=softLight('#090f0e',.79,.89)

type Volume = {x:number;y:number;z:number;w:number;h:number;d:number;color?:string;anchor?:number;lean?:number}
type BatchProps = {
  items: Volume[]
  material: MeshBasicMaterial|MeshStandardMaterial
  index: number
  geometry?: BufferGeometry
  order?: number
  solid?: boolean
}

function Batch({items,material,index,geometry=box,order=0,solid=false}:BatchProps) {
  const batch=useRef<InstancedMesh>(null)
  useLayoutEffect(()=>{
    const node=new Object3D()
    const mesh=batch.current
    if(!mesh)return
    const tint=new Color()
    items.forEach(({x,y,z,w,h,d,color,anchor=z,lean=0},slot)=>{
      const start=index*BLOCK
      const point=coursePoint(start-anchor,x)
      const dz=z-anchor
      node.position.set(point.x+dz*Math.sin(point.yaw),y,point.z+start+dz*Math.cos(point.yaw))
      node.rotation.set(0,point.yaw,lean)
      node.scale.set(w,h,d)
      node.updateMatrix()
      mesh.setMatrixAt(slot,node.matrix)
      if(color)mesh.setColorAt(slot,tint.set(color))
    })
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    mesh.computeBoundingSphere()
  },[items,index])
  return items.length ? <instancedMesh ref={batch} args={[geometry,material,items.length]} renderOrder={order} castShadow={solid} receiveShadow={solid}/> : null
}

const volume=(x:number,y:number,z:number,w:number,h:number,d:number,color?:string,anchor?:number):Volume=>({x,y,z,w,h,d,color,anchor})

function ribbon(index:number,left:number,right:number,y:number,tilt=0,repeat=4) {
  const start=index*BLOCK
  const positions:number[]=[]
  const uv:number[]=[]
  const faces:number[]=[]
  for(let local=-32;local<=32;local+=1){
    for(const [end,side] of [left,right].entries()){
      const point=coursePoint(start+local,side)
      positions.push(point.x,y+end*tilt,point.z+start)
      uv.push(side/repeat,(start+local)/repeat)
    }
    if(local<32){
      const a=(local+32)*2
      faces.push(a,a+1,a+2,a+1,a+3,a+2)
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

const markings:Volume[]=[]
for(const x of [-1.79,1.79,-11.73,-15.18]){
  for(let z=-28;z<32;z+=8)markings.push(volume(x,.009,z,.108,.014,3.1))
}

const roadStrips=Array.from({length:6},(_,index)=>[
  {geometry:ribbon(index,-55,53,0),material:asphalt},
  {geometry:ribbon(index,5.47,12.4,.128,0,3.2),material:walkway},
  {geometry:ribbon(index,-23.5,-18.23,.128,0,3.2),material:walkway},
  {geometry:ribbon(index,5.32,5.47,.009,.119,3.2),material:curb},
  {geometry:ribbon(index,-18.23,-18.13,.128,-.119,3.2),material:curb},
  {geometry:ribbon(index,-8.46,-8.29,0,.184,3.2),material:curb},
  {geometry:ribbon(index,-8.29,-5.98,.184,0,3.2),material:curb},
  {geometry:ribbon(index,-5.98,-5.81,.184,-.183,3.2),material:curb},
  {geometry:ribbon(index,-8.22,-6.05,.196,0,2),material:grass},
  ...[5.22,-18.01].map(x=>({geometry:ribbon(index,x-.052,x+.052,.01),material:lane})),
  ...[-5.30,-8.58].map(x=>({geometry:ribbon(index,x-.052,x+.052,.01),material:yellow})),
])

function makeBlock(seed:number) {
  const random=randomSequence(seed)
  const towers:Volume[]=[], windows:Volume[]=[], lit:Volume[]=[], trees:Volume[]=[], trunks:Volume[]=[]
  const poles:Volume[]=[], lamps:Volume[]=[], pools:Volume[]=[], pavementPools:Volume[]=[], shadows:Volume[]=[]
  const foliage=['#364d36','#41593b','#57714a','#2a4433','#465e39','#628053']
  const facades=[
    {wall:'#6a6d69',trim:'#88847a',bay:1.82,floor:2.84,glass:'#75889b'},
    {wall:'#5b6876',trim:'#788998',bay:1.34,floor:2.75,glass:'#8299ad'},
    {wall:'#77736c',trim:'#a09a86',bay:2.10,floor:2.95,glass:'#687b88'},
    {wall:'#5c6267',trim:'#818489',bay:1.56,floor:2.68,glass:'#738899'},
  ]
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const style=facades[(i+(seed+i*2)%4+(side>0?1:0))%4]
      const height=10+random()*24
      const depth=10.2+random()*4.7
      const width=6.2+random()*7
      const setback=(side===1?11.4:22.9)+random()*2.5
      const x=side*(setback+width/2),z=-24+16*i
      const face=side*setback
      const facade=(out:number)=>face-side*out
      const building=(x:number,y:number,zAt:number,w:number,h:number,d:number,color:string)=>
        volume(x,y,zAt,w,h,d,color,z)
      towers.push(building(x,height/2,z,width,height,depth,style.wall))
      towers.push(building(x,height+.14,z,width+.16,.29,depth+.16,style.trim))
      towers.push(building(x+.8,height+.47,z+depth*.23,width*.53,.77,depth*.34,'#484f57'))
      towers.push(building(x,height+.09,z-depth*.475,width+.15,.31,.14,style.trim))
      towers.push(building(x,height+.09,z+depth*.475,width+.15,.31,.14,style.trim))
      towers.push(building(x,2.42,z,width+.23,.23,depth+.23,style.trim))
      towers.push(building(x,.19,z,width+.12,.37,depth+.15,'#5c5d58'))
      const bays=Math.floor((depth-.8)/style.bay)
      const floors=Math.floor((height-2.7)/style.floor)
      for(let row=0;row<floors;row++){
        const y=3.73+row*style.floor
        towers.push(building(facade(.03),y-.86,z,.13,.11,depth-.12,style.trim))
        for(let col=0;col<bays;col++){
          const wz=z+(col-(bays-1)/2)*style.bay
          const windowWidth=style.bay*(style.bay<1.55?.81:.67)
          windows.push(building(facade(.03),y,wz,.077,1.22,windowWidth,style.glass))
          towers.push(building(facade(.1),y-.66,wz,.18,.1,windowWidth+.25,style.trim))
          towers.push(building(facade(.09),y,wz,.12,1.19,.048,style.trim))
          if(random()>.77){
            lit.push(building(facade(.083),y,wz-.022,.037,1.12,windowWidth-.115,random()>.55?'#ab9272':'#cda16f'))
          }
        }
        for(let col=0;col<Math.floor(width/style.bay);col++){
          const wx=x+(col-(Math.floor(width/style.bay)-1)/2)*style.bay
          for(const sign of [-1,1]){
            const surface=z+sign*(depth/2+.025)
            windows.push(building(wx,y,surface,style.bay*.66,1.18,.075,style.glass))
            if(random()>.88) lit.push(building(wx,y,surface+sign*.048,style.bay*.58,1.1,.026,'#af987a'))
          }
        }
      }
      for(let col=0;col<5;col++){
        const wz=z+(col-2)*1.79
        windows.push(building(facade(.045),1.28,wz,.13,1.84,1.58,'#526675'))
        towers.push(building(facade(.1),1.31,wz,.2,1.96,.062,style.trim))
        if(random()>.46)lit.push(building(facade(.135),1.25,wz+.25,.05,1.64,.53,'#c3a282'))
      }
      if(i%2===0){
        towers.push(building(facade(.49),2.39,z,.98,.12,4.8,'#646560'))
        towers.push(building(facade(.007),3.24,z,.12,.6,4.75,style.trim))
      }
    }

    const treeX=side===1?8.19:-7.12
    const poleX=side===1?6.21:-8.01
    for(let z=-24;z<32;z+=16){
      const treeZ=z+(random()-.5)*2.1
      const treeHeight=3.1+random()*1.5
      const treeWidth=side===1?1.22+random()*.57:.85+random()*.38
      const trunkWidth=.11+random()*.07
      trunks.push(volume(treeX,treeHeight*.39,treeZ,trunkWidth,treeHeight*.70,trunkWidth))
      for(const direction of [-1,1])trunks.push({...volume(treeX+direction*.27,treeHeight*.62,treeZ,.073,treeHeight*.43,.073),lean:-direction*.46})
      for(let leaf=0;leaf<18;leaf++){
        const angle=leaf*2.39996
        const lower=random()
        const reach=Math.sqrt(lower)*treeWidth
        const scale=.48+random()*.48
        trees.push(volume(
          treeX+Math.cos(angle)*reach,
          treeHeight+(1-lower)*.9-random()*1.0,
          treeZ+Math.sin(angle)*reach,
          scale,scale*(.79+random()*.43),scale*(.8+random()*.29),
          foliage[Math.floor(random()*foliage.length)],
        ))
      }
      const base=side===1?.133:.199
      shadows.push(volume(treeX,base,treeZ,treeWidth*3.12,1,treeWidth*2.9))
      if(side===1){
        towers.push(volume(treeX,.145,treeZ,1.42,.11,1.47,'#747368'))
        towers.push(volume(treeX,.205,treeZ,1.18,.015,1.19,'#51473b'))
      }else{
        for(let shrub=0;shrub<7;shrub++){
          const zAt=treeZ-6+shrub*1.54
          trees.push(volume(treeX+(random()-.5)*.67,.324,zAt,.37,.26+random()*.15,.48,foliage[shrub%foliage.length]))
        }
      }

      const lampZ=z+7
      const arm=side===1?-1:1
      const head=poleX+arm*.97
      poles.push(volume(poleX,2.84,lampZ,.116,5.38,.116))
      poles.push(volume(poleX,.29,lampZ,.29,.25,.29))
      poles.push({...volume(poleX+arm*.44,5.49,lampZ,.99,.09,.1),lean:arm*.19})
      poles.push(volume(head,5.49,lampZ,.56,.142,.3))
      lamps.push(volume(head,5.405,lampZ,.46,.06,.23))
      pools.push(volume(head+arm*1.19,.023,lampZ,7.3,1,12.4))
      if(side===1)pavementPools.push(volume(head+1.61,.139,lampZ,4.8,1,10.2))
    }
  }
  return {towers,windows,lit,trees,trunks,poles,lamps,pools,pavementPools,shadows}
}

const blocks=Array.from({length:6},(_,index)=>makeBlock(71+index*29))

export function StreetBlock({index,day}:{index:number;day:boolean}) {
  const items=blocks[index]
  return <>
    {roadStrips[index].map(({geometry,material},id)=><mesh key={id} geometry={geometry} material={material} receiveShadow/>)}
    <Batch index={index} items={markings} material={lane}/>
    <Batch index={index} items={items.towers} material={concrete} solid/>
    <Batch index={index} items={items.windows} material={glass}/>
    {!day&&<Batch index={index} items={items.lit} material={litWindows}/>}
    <Batch index={index} items={items.trunks} material={trunk} geometry={trunkGeometry}/>
    <Batch index={index} items={items.trees} material={leaves} geometry={crown} solid/>
    <Batch index={index} items={items.poles} material={pole}/>
    <Batch index={index} items={items.shadows} material={plantingShade} geometry={groundPlane}/>
    {!day&&<>
      <Batch index={index} items={items.lamps} material={lamp}/>
      <Batch index={index} items={items.pools} material={roadLight} geometry={groundPlane}/>
      <Batch index={index} items={items.pavementPools} material={pavementLight} geometry={groundPlane}/>
    </>}
  </>
}

