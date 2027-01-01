import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, Group, LatheGeometry, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PlaneGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { softLight } from './lighting'

type Section = [z:number, width:number, sill:number, shoulder:number, crown:number]
type Roof = [z:number, baseWidth:number, baseY:number, width:number, y:number]
type Variant = 'fastback' | 'sedan' | 'suv'
type Profile = {body:Section[]; roof:Roof[]; rearGlass:number; roofStart:number; roofEnd:number; wheels:[number,number]; rear:number; front:number; frontLight:number; tailY:number; lamp:'bar'|'split'}

const profiles: Record<Variant,Profile> = {
  fastback: {
    body:[[-2.36,.79,.34,.67,.68],[-2.22,.92,.27,.741,.76],[-1.66,.991,.25,.827,.87],[-1.08,1.005,.24,.855,.886],
      [0,.96,.25,.841,.883],[.77,.987,.26,.887,.929],[1.36,1.022,.27,.929,.966],
      [1.98,.983,.3,.927,.955],[2.26,.89,.35,.875,.899],[2.34,.787,.39,.799,.818]],
    roof:[[-1.33,.83,.834,.76,.872],[-1.05,.82,.864,.693,1.025],[-.57,.791,.884,.638,1.373],[-.24,.762,.901,.607,1.467],
      [.16,.765,.917,.612,1.481],[.53,.779,.926,.614,1.43],[.95,.785,.93,.67,1.259],[1.47,.815,.932,.764,1.006],[1.69,.828,.939,.787,.949]],
    roofStart:-.49,roofEnd:.55,rearGlass:1.46,wheels:[-1.43,1.39],rear:2.34,front:-2.36,frontLight:.708,tailY:.799,lamp:'bar',
  },
  sedan: {
    body:[[-2.3,.76,.35,.692,.716],[-2.13,.89,.27,.772,.803],[-1.58,.95,.24,.84,.873],[-.4,.95,.24,.863,.901],
      [.73,.946,.25,.877,.91],[1.45,.982,.27,.904,.944],[2.02,.931,.32,.908,.954],[2.27,.827,.38,.833,.87]],
    roof:[[-1.24,.813,.847,.725,.889],[-.72,.802,.884,.67,1.283],[-.4,.757,.901,.61,1.474],
      [.05,.75,.906,.605,1.506],[.61,.766,.912,.62,1.471],[.92,.775,.915,.688,1.259],[1.25,.792,.927,.755,.964]],
    roofStart:-.42,roofEnd:.62,rearGlass:1.22,wheels:[-1.39,1.36],rear:2.27,front:-2.3,frontLight:.72,tailY:.804,lamp:'split',
  },
  suv: {
    body:[[-2.29,.802,.43,.846,.894],[-2.16,.966,.34,.951,.998],[-1.64,1.005,.30,.98,1.024],[-.5,1.017,.31,.984,1.029],
      [.8,1.032,.318,1.019,1.052],[1.55,1.049,.344,1.027,1.066],[2.03,1.018,.365,1.025,1.056],[2.18,.909,.429,.967,1.006]],
    roof:[[-1.24,.867,.984,.803,1.012],[-.83,.861,1.001,.754,1.417],[-.5,.847,1.019,.713,1.668],
      [.03,.83,1.026,.715,1.716],[.8,.84,1.028,.718,1.715],[1.35,.856,1.03,.761,1.68],
      [1.65,.879,1.029,.807,1.61],[1.94,.896,1.021,.854,1.26],[2.001,.89,1.027,.88,1.041]],
    roofStart:-.53,roofEnd:1.52,rearGlass:1.93,wheels:[-1.41,1.355],rear:2.18,front:-2.29,frontLight:.87,tailY:.929,lamp:'split',
  },
}

function sample(rows: readonly (readonly number[])[], z: number, column: number) {
  let i=0
  while(i<rows.length-2 && rows[i+1][0]<z) i++
  const before=rows[Math.max(0,i-1)], a=rows[i], b=rows[i+1], after=rows[Math.min(rows.length-1,i+2)]
  const span=b[0]-a[0]
  const t=Math.max(0,Math.min(1,(z-a[0])/span))
  const m0=(b[column]-before[column])/(b[0]-before[0])*span
  const m1=(after[column]-a[column])/(after[0]-a[0])*span
  return (2*t**3-3*t*t+1)*a[column]+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*b[column]+(t**3-t*t)*m1
}

function triangulate(vertices: number[], indices: number[]) {
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function shell(profile: Profile) {
  const points:number[]=[]
  const indices:number[]=[]
  const steps=88
  const ringSize=17
  for(let i=0;i<=steps;i++){
    const z=profile.front+(profile.rear-profile.front)*i/steps
    const width=sample(profile.body,z,1), base=sample(profile.body,z,2)
    const shoulder=sample(profile.body,z,3), crown=sample(profile.body,z,4)
    let sill=base
    for(const axle of profile.wheels){
      const dx=z-axle
      const radius=profile.lamp==='bar'?.406:.385
      if(Math.abs(dx)<radius) sill=Math.max(sill,.355+Math.sqrt(radius**2-dx**2))
    }
    sill=Math.min(sill,shoulder-.075)
    const side=[
      [-.84*width,sill+.018],[-.94*width,sill],[-.989*width,Math.max(sill+.035,shoulder-.35)],
      [-width,Math.max(sill+.045,shoulder-.20)],[-.986*width,shoulder-.092],
      [-.935*width,shoulder-.025],[-.81*width,shoulder+.002],[-.46*width,crown-.008],
    ]
    const ring=[...side,[0,crown],...side.slice().reverse().map(([x,y])=>[-x,y])]
    ring.forEach(([x,y])=>points.push(x,y,z))
    if(i<steps){
      for(let j=0;j<ringSize;j++){
        const a=i*ringSize+j,b=i*ringSize+(j+1)%ringSize
        indices.push(a,a+ringSize,b,b,a+ringSize,b+ringSize)
      }
    }
  }
  const rear=steps*ringSize
  for(let i=1;i<ringSize-1;i++) indices.push(0,i,i+1,rear,rear+i+1,rear+i)
  return triangulate(points,indices)
}

function surface(steps:number, across:number, point:(along:number,across:number)=>[number,number,number]) {
  const positions:number[]=[]
  const faces:number[]=[]
  const row=across+1
  for(let i=0;i<=steps;i++){
    for(let j=0;j<=across;j++){
      positions.push(...point(i/steps,j/across))
      if(i<steps&&j<across){
        const a=i*row+j
        faces.push(a,a+row,a+1,a+1,a+row,a+row+1)
      }
    }
  }
  return triangulate(positions,faces)
}

function top(profile:Profile, from:number, to:number, inset:number, lift:number) {
  return surface(27,10,(along,across)=>{
    const z=from+(to-from)*along
    const width=sample(profile.roof,z,3)*inset
    const y=sample(profile.roof,z,4)
    const t=across*2-1
    return [t*width,y-.052*t*t+lift,z]
  })
}

function flank(profile:Profile, side:number, from:number, to:number, clip:number, lift:number) {
  return surface(21,4,(along,across)=>{
    const z=from+(to-from)*along
    const t=clip+(1-clip*2)*across
    const width=sample(profile.roof,z,1)*(1-t)+sample(profile.roof,z,3)*t+.012*Math.sin(t*Math.PI)
    const y=sample(profile.roof,z,2)*(1-t)+(sample(profile.roof,z,4)-.052)*t+.014*Math.sin(t*Math.PI)
    return [side*(width+lift),y,z]
  })
}

function pipe(points:number[][], radius:number) {
  return new TubeGeometry(new CatmullRomCurve3(points.map(([x,y,z])=>new Vector3(x,y,z))),20,radius,6,false)
}

function model(profile:Profile, pattern:Variant) {
  const [start]=profile.roof[0]
  const end=profile.roof[profile.roof.length-1][0]
  const tail=profile.rear
  const arrows=[-1,1]
  const glass=[
    top(profile,start+.105,profile.roofStart-.055,.924,.008),
    top(profile,profile.roofEnd+.055,profile.rearGlass,.922,.009),
    ...arrows.flatMap(side=>[
      flank(profile,side,start+.35,.16,.105,.01),
      flank(profile,side,.221,end-.14,.12,.01),
    ]),
  ]
  const roofPanels=[
    top(profile,start,end,1,0),
    ...arrows.map(side=>flank(profile,side,start,end,0,0)),
  ]
  const tailLights=profile.lamp==='bar' ? [
    pipe([[-.922,profile.tailY+.045,tail-.13],[-.76,profile.tailY+.02,tail+.003],[0,profile.tailY,tail+.024],[.76,profile.tailY+.02,tail+.003],[.922,profile.tailY+.045,tail-.13]],.024),
  ] : arrows.map(side=>pipe([
    [.55*side,profile.tailY+.007,tail+.021],[.77*side,profile.tailY+.017,tail+.013],[.938*side,profile.tailY+.064,tail-.143],
  ],pattern==='suv'?.039:.031))
  const frontLights=arrows.map(side=>pipe([
    [side*.49,profile.frontLight-.02,profile.front-.008],[side*.738,profile.frontLight,profile.front+.01],
    [side*.928,profile.frontLight+.064,profile.front+.236],
  ],.025))
  const seams=arrows.map(side=>pipe([
    [side*.96,.47,-.79],[side*.972,.66,-.735],[side*.925,.829,-.675],[side*.91,.852,-.64],
  ],.006))
  return {
    body:shell(profile),roof:mergeGeometries(roofPanels),glass:mergeGeometries(glass),
    tails:mergeGeometries(tailLights),heads:mergeGeometries(frontLights),seams:mergeGeometries(seams),
  }
}

const models = {fastback:model(profiles.fastback,'fastback'),sedan:model(profiles.sedan,'sedan'),suv:model(profiles.suv,'suv')}
const trim=new MeshStandardMaterial({color:'#171d24',roughness:.43,metalness:.18})
const rubber=new MeshStandardMaterial({color:'#16191e',roughness:.96})
const alloy=new MeshPhysicalMaterial({color:'#8e969f',roughness:.32,metalness:.72,clearcoat:.3})
const glass=new MeshPhysicalMaterial({color:'#1a2835',roughness:.168,metalness:.33,clearcoat:1,clearcoatRoughness:.076,side:DoubleSide})
const roofPaint=new MeshPhysicalMaterial({color:'#293442',roughness:.22,metalness:.29,clearcoat:.84,side:DoubleSide})
const red=new MeshBasicMaterial({color:'#ff303a',toneMapped:false})
const white=new MeshBasicMaterial({color:'#e1f4ff',toneMapped:false})
const plate=new MeshStandardMaterial({color:'#e1e7ea',roughness:.81})
const outline=new MeshStandardMaterial({color:'#304351',roughness:.81})
const round=new RoundedBoxGeometry(1,1,1,3,.17)
const groundPlane=new PlaneGeometry().rotateX(-Math.PI/2)
const shadow=softLight('#030509',.78,.66)
const warmBounce=softLight('#ff3645',.3,1.8)
const lightBeam=softLight('#c1ddfa',.31,1.46)

const tire=new LatheGeometry([
  new Vector2(.208,-.134),new Vector2(.29,-.134),new Vector2(.332,-.114),new Vector2(.357,-.077),
  new Vector2(.362,-.037),new Vector2(.362,.037),new Vector2(.355,.075),new Vector2(.33,.108),
  new Vector2(.29,.13),new Vector2(.21,.13),new Vector2(.208,-.134),
],28)
const hub=new CylinderGeometry(.207,.207,.22,24)
const spokes=mergeGeometries(Array.from({length:10},(_,index)=>{
  const spoke=new BoxGeometry(.028,.274,.139)
  spoke.translate(.025,0,.112)
  spoke.rotateY(index*Math.PI/5+.12)
  return spoke
}))
const innerHub=new CylinderGeometry(.046,.046,.288,18)

export function Car({paint, variant='fastback', daylight=false, motion}:{
  paint:MeshStandardMaterial;variant?:Variant;daylight?:boolean;motion?:{s:number;speed:number}
}) {
  const p=profiles[variant]
  const g=models[variant]
  const wheels=useRef<(Group|null)[]>([])
  useFrame(()=>{
    if(!motion)return
    const angle=motion.s*(motion.speed<0?-1:1)/.357%(2*Math.PI)
    wheels.current.forEach(wheel=>{if(wheel)wheel.rotation.y=angle})
  })
  return <>
    <mesh geometry={groundPlane} material={shadow} position={[0,.039,.15]} scale={[3.34,1,5.86]} renderOrder={2}/>
    {!daylight&&<>
      <mesh geometry={groundPlane} material={warmBounce} position={[0,.045,3.0]} scale={[3,1,6.4]} renderOrder={3}/>
      {[-.66,.66].map(x=><mesh key={x} geometry={groundPlane} material={lightBeam} position={[x,.045,-5.9]} scale={[2.5,1,9.5]} renderOrder={3}/>)}
    </>}
    <mesh geometry={g.body} material={paint} castShadow receiveShadow/>
    <mesh geometry={g.roof} castShadow receiveShadow material={variant==='fastback'?roofPaint:paint}/>
    <mesh geometry={g.glass} material={glass}/>
    <mesh geometry={g.tails} material={red}/>
    <mesh geometry={g.heads} material={white}/>
    <mesh geometry={g.seams} material={trim}/>
    <mesh geometry={round} material={trim} position={[0,p.tailY-.327,p.rear-.041]} scale={[1.565,.149,.142]}/>
    <mesh geometry={round} material={trim} position={[0,p.frontLight-.183,p.front+.042]} scale={[1.25,.147,.125]}/>
    <mesh geometry={round} material={plate} position={[0,p.tailY-.187,p.rear+.027]} scale={[.32,.091,.022]}/>
    <mesh geometry={round} material={outline} position={[0,p.tailY-.171,p.rear+.041]} scale={[.207,.019,.009]}/>
    <mesh geometry={round} material={alloy} position={[0,p.tailY+.108,p.rear-.16]} scale={[.103,.014,.043]}/>
    {[-1,1].map((side,sideIndex)=><group key={side}>
      <mesh geometry={round} material={trim} position={[side*.974,p.frontLight+.157,-.937]} scale={[.19,.055,.141]}/>
      <mesh geometry={round} material={paint} position={[side*1.055,p.frontLight+.194,-.937]} scale={[.22,.105,.213]}/>
      {[-.41,.63].map(z=><mesh key={z} geometry={round} material={trim} position={[side*.95,p.frontLight+.014,z]} rotation={[0,side*.08,0]} scale={[.038,.026,.182]}/>)}
      {p.wheels.map((z,index)=><group key={z} position={[side*.887,.358,z]} rotation={[0,0,Math.PI/2]}>
        <group ref={node=>{wheels.current[sideIndex*2+index]=node}}>
          <mesh geometry={tire} material={rubber}/>
          <mesh geometry={hub} material={trim}/>
          <mesh geometry={spokes} material={alloy}/>
          <mesh geometry={innerHub} material={alloy}/>
        </group>
      </group>)}
    </group>)}
  </>
}

