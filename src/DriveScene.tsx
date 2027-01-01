import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BackSide, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, Group, MathUtils, Mesh, MeshPhysicalMaterial, PerspectiveCamera, ShaderMaterial, SphereGeometry } from 'three'
import { Car } from './Car'
import { BLOCK, StreetBlock } from './Street'
import { dayReflections, nightReflections } from './lighting'
import { COURSE_LENGTH, coursePoint, LANE_WIDTH } from './course'
import { advance, createSimulation, readDrive, VEHICLES, type DriveSnapshot, type Lane } from './simulation'

export type CameraMode = 'chase' | 'drone' | 'street'
type DriveProps = {
  playing: boolean
  target: number
  day: boolean
  cameraMode: CameraMode
  laneTarget: Lane | null
  autoLaneChange: boolean
  onFrame: (snapshot: DriveSnapshot) => void
}

const paint = (color: string) => new MeshPhysicalMaterial({color,roughness:.255,metalness:.32,clearcoat:.85,clearcoatRoughness:.135,envMapIntensity:1.35,side:DoubleSide})
const heroPaint = paint('#d8d9d9')
const trafficPaints = VEHICLES.map(vehicle=>paint(vehicle.color))
const variants = ['sedan','suv','fastback','sedan','suv','sedan','fastback','suv','sedan','fastback'] as const
const cameras = {
  chase: {height:8.1,back:15.1,look:14,fov:48,offset:0},
  drone: {height:22,back:23,look:21,fov:53,offset:7},
  street: {height:3.15,back:9.6,look:25,fov:60,offset:-1.35},
}
const ROUTE_SAMPLES = 65
const ROUTE_LENGTH = 128

function createRoute() {
  const geometry = new BufferGeometry()
  const uv = new Float32Array(ROUTE_SAMPLES*4)
  const indices:number[] = []
  for (let i=0;i<ROUTE_SAMPLES;i++) {
    uv.set([0,i/(ROUTE_SAMPLES-1),1,i/(ROUTE_SAMPLES-1)],i*4)
    if(i<ROUTE_SAMPLES-1) {
      const a=i*2
      indices.push(a,a+1,a+2,a+1,a+3,a+2)
    }
  }
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(ROUTE_SAMPLES*6),3))
  geometry.setAttribute('uv',new BufferAttribute(uv,2))
  geometry.setIndex(indices)
  return geometry
}

const routeDefinition = {
  transparent:true,depthWrite:false,
  vertexShader:`varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    varying vec2 vUv;
    uniform float distance;
    uniform float day;
    uniform float opacity;
    uniform float preview;
    void main(){
      float x = abs(vUv.x-.5)*2.;
      float ahead = vUv.y*128.-.7;
      float fade = (1.-smoothstep(35.,127.,ahead))*smoothstep(-.65,4.0,ahead);
      float edge = smoothstep(.85,.93,x)*(1.-smoothstep(.97,1.,x));
      float fill = (1.-smoothstep(.87,.97,x)) * (.205+.045*x);
      float arrowZ = mod(ahead+distance-3.5,8.3);
      float arrow = (1.-smoothstep(.16,.26,abs(arrowZ-3.2+x*1.47))) * (1.-smoothstep(.36,.42,x)) * (1.-smoothstep(29.,65.,ahead));
      if(preview>.5){
        fade=smoothstep(2.5,9.,ahead)*(1.-smoothstep(28.,46.,ahead));
        fill*=1.75;
      }
      vec3 color = mix(vec3(.03,.62,.45),vec3(.43,1.,.77),clamp(edge+arrow,0.,1.));
      gl_FragColor = vec4(color,clamp(fade*(fill+edge*.47+arrow*.85)*mix(1.,.92,day)*opacity,0.,1.));
    }`,
}

const skyGeometry=new SphereGeometry(286,28,18)
function Sky({day,skyRef,onReady}:{day:boolean;skyRef:React.RefObject<Mesh|null>;onReady:()=>void}) {
  const rendered=useRef(false)
  const readyFrame=useRef(0)
  useEffect(()=>()=>window.cancelAnimationFrame(readyFrame.current),[])
  const material=useMemo(()=>new ShaderMaterial({
    side:BackSide,depthWrite:false,
    uniforms:{
      horizon:{value:new Color(day?'#c6d4dd':'#25374c')},
      zenith:{value:new Color(day?'#5c93ba':'#0c1627')},
      sun:{value:new Color(day?'#ffeacf':'#6c80a8')},
      daylight:{value:Number(day)},
    },
    vertexShader:`varying vec3 vSky; void main(){vSky=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec3 vSky; uniform vec3 horizon; uniform vec3 zenith; uniform vec3 sun; uniform float daylight;
      void main(){
        vec3 dir=normalize(vSky);
        float height=clamp(dir.y,0.,1.);
        vec3 color=mix(horizon,zenith,smoothstep(0.,.8,height));
        vec3 sunDir=normalize(vec3(.51,.46,-.73));
        float glare=pow(max(0.,dot(dir,sunDir)),13.)*.26;
        color=mix(color,sun,glare*daylight);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
  }),[day])
  useEffect(()=>()=>material.dispose(),[material])
  return <mesh ref={skyRef} geometry={skyGeometry} material={material} frustumCulled={false} renderOrder={-100} onAfterRender={()=>{
    if(rendered.current)return
    rendered.current=true
    readyFrame.current=window.requestAnimationFrame(()=>{
      readyFrame.current=window.requestAnimationFrame(onReady)
    })
  }}/>
}

function Atmosphere({day,sun}:{day:boolean;sun:React.RefObject<DirectionalLight|null>}) {
  const fog = day ? '#b2c4d1' : '#213044'
  return <>
    <primitive attach="environment" object={day?dayReflections:nightReflections}/>
    <fog attach="fog" args={[fog,day?75:39,day?265:194]}/>
    <hemisphereLight color={day?'#d7e9ff':'#aec7e9'} groundColor={day?'#a89b83':'#50515e'} intensity={day?1.04:.55}/>
    <directionalLight ref={sun} color={day?'#fff0d7':'#bad9ff'} intensity={day?2.65:.92}
      castShadow={day} shadow-mapSize={[1024,1024]} shadow-camera-left={-30} shadow-camera-right={30}
      shadow-camera-top={35} shadow-camera-bottom={-35} shadow-camera-near={.5} shadow-camera-far={124}
      shadow-bias={-.0002} shadow-normalBias={.048}/>
    <directionalLight color={day?'#c4e1f5':'#8eb4f4'} intensity={day?.53:.67} position={[-6,4,5]}/>
    <directionalLight color="#ffd8aa" intensity={day?0:.45} position={[8,8,-5]}/>
  </>
}

function World({playing,target,day,cameraMode,laneTarget,autoLaneChange,onFrame,onReady}:DriveProps & {onReady:()=>void}) {
  const blocks = useRef<(Group|null)[]>([])
  const cars = useRef<(Group|null)[]>([])
  const heroModel = useRef<Group>(null)
  const sun = useRef<DirectionalLight>(null)
  const sky = useRef<Mesh>(null)
  const sim = useMemo(createSimulation,[])
  const position = useRef({...cameras.chase})
  const timer = useRef(0)
  const geometry = useMemo(createRoute,[])
  const suggestionGeometry = useMemo(createRoute,[])
  const [material,suggestionMaterial] = useMemo(()=>[0,1].map(preview=>new ShaderMaterial({
    ...routeDefinition, uniforms:{distance:{value:0},day:{value:0},opacity:{value:1-preview},preview:{value:preview}},
  })),[])
  const suggestionMesh = useRef<Mesh>(null)
  const suggestion = useRef({ lane: 0, strength: 0 })
  const {camera,size,invalidate} = useThree()

  // A camera preset changes only the frame callback, so request a frame while paused.
  useEffect(()=>{invalidate()},[cameraMode,laneTarget,autoLaneChange,invalidate])

  useFrame((_,dt)=>{
    const delta = Math.min(dt,.24)
    if(playing && delta>0) {
      const previousPhase=sim.lanePhase
      const previousLane=sim.hero.lane
      // Keep movement on time during slow frames while keeping each traffic step small.
      const steps=Math.ceil(delta/.035)
      for(let step=0;step<steps;step++) advance(sim,target,delta/steps,laneTarget,autoLaneChange)
      timer.current+=delta
      if(previousPhase!==sim.lanePhase || previousLane!==sim.hero.lane || timer.current>=.105) {
        onFrame(readDrive(sim))
        timer.current=0
      }
    }

    const {hero,traffic} = sim
    const base = Math.floor(hero.s/COURSE_LENGTH)*COURSE_LENGTH
    const center = coursePoint(hero.s,hero.offset)
    if(sun.current){
      const light=sun.current
      light.position.set(center.x+(day?24:1),day?34:8,center.z+base-(day?29:5))
      light.target.position.set(center.x,0,center.z+base)
      light.target.updateMatrixWorld()
    }
    if(heroModel.current) {
      heroModel.current.position.set(center.x,0,center.z+base)
      const steering = MathUtils.clamp((hero.lane*LANE_WIDTH-hero.offset)*.07,-.19,.19)
      heroModel.current.rotation.y = center.yaw-steering
    }

    for(let i=0;i<traffic.length;i++) {
      const node = cars.current[i]
      if(!node) continue
      const car = traffic[i]
      const point = coursePoint(car.s,car.offset)
      node.position.set(point.x,0,point.z+base)
      const steering = MathUtils.clamp((car.lane*LANE_WIDTH-car.offset)*.07,-.19,.19)
      node.rotation.y = point.yaw-steering+(VEHICLES[i].cruise<0?Math.PI:0)
    }

    blocks.current.forEach((block,index)=>{
      if(!block)return
      const nominal = index*BLOCK
      const loop = Math.ceil((hero.s-65-nominal)/COURSE_LENGTH)
      block.position.z = base-nominal-loop*COURSE_LENGTH
    })

    const overlay = suggestion.current
    const previewLane = laneTarget === null && sim.assist.kind === 'preview' ? sim.assist.lane : null
    if(previewLane!==null) {
      if(overlay.lane!==previewLane) overlay.strength=0
      overlay.lane=previewLane
    }
    overlay.strength = MathUtils.lerp(overlay.strength,Number(previewLane!==null),playing?1-Math.exp(-7*delta):1)
    const showSuggestion = overlay.strength>.015
    if(suggestionMesh.current) suggestionMesh.current.visible=showSuggestion

    function drawRibbon(ribbon: BufferGeometry, destination: number, preview: boolean) {
      const vertices = ribbon.getAttribute('position')
      const count = preview ? 25 : ROUTE_SAMPLES
      for(let i=0;i<count;i++) {
        const ahead = i*ROUTE_LENGTH/(ROUTE_SAMPLES-1)-.7
        const spread = MathUtils.smoothstep(ahead,preview?3:1,preview?23:29)
        const lane = MathUtils.lerp(hero.offset,destination*LANE_WIDTH,spread)
        for(let side=0;side<2;side++){
          const point = coursePoint(hero.s+ahead,lane+(side?1.7:-1.7))
          vertices.setXYZ(i*2+side,point.x,preview?.038:.032,point.z+base)
        }
      }
      ribbon.setDrawRange(0,(count-1)*6)
      vertices.needsUpdate=true
    }

    drawRibbon(geometry,hero.lane,false)
    if(showSuggestion) drawRibbon(suggestionGeometry,overlay.lane,true)
    material.uniforms.distance.value=hero.s%8.3
    material.uniforms.day.value=Number(day)
    material.uniforms.opacity.value=1-.75*overlay.strength
    suggestionMaterial.uniforms.distance.value=hero.s%8.3
    suggestionMaterial.uniforms.day.value=Number(day)
    suggestionMaterial.uniforms.opacity.value=overlay.strength

    const compact = size.width/size.height < .86
    const desired = cameras[cameraMode]
    const frame = position.current
    const mix = playing ? 1-Math.exp(-6*delta) : 1
    frame.height = MathUtils.lerp(frame.height,desired.height,mix)
    frame.back = MathUtils.lerp(frame.back,desired.back,mix)
    frame.look = MathUtils.lerp(frame.look,desired.look,mix)
    frame.offset = MathUtils.lerp(frame.offset,desired.offset,mix)
    frame.fov = MathUtils.lerp(frame.fov,desired.fov,mix)
    const view = camera as PerspectiveCamera
    const cameraPoint = coursePoint(hero.s-frame.back-(compact?3.4:0),hero.offset*.56+frame.offset)
    const lookPoint = coursePoint(hero.s+frame.look,hero.offset*.38)
    view.position.set(cameraPoint.x,frame.height,cameraPoint.z+base)
    view.lookAt(lookPoint.x,0,lookPoint.z+base)
    sky.current?.position.copy(view.position)
    const fov = frame.fov+(compact?5:0)
    if(view.fov!==fov){view.fov=fov;view.updateProjectionMatrix()}
  })

  return <>
    <Atmosphere day={day} sun={sun}/>
    <Sky day={day} skyRef={sky} onReady={onReady}/>
    {Array.from({length:6},(_,index)=><group key={index} ref={node=>{blocks.current[index]=node}}>
      <StreetBlock index={index} day={day}/>
    </group>)}
    <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={1}/>
    <mesh ref={suggestionMesh} geometry={suggestionGeometry} material={suggestionMaterial} frustumCulled={false} renderOrder={1.1}/>
    {trafficPaints.map((paint,index)=><group key={index} ref={node=>{cars.current[index]=node}}>
      <Car paint={paint} variant={variants[index]} daylight={day} motion={sim.traffic[index]}/>
    </group>)}
    <group ref={heroModel} scale={1.065}><Car paint={heroPaint} daylight={day} motion={sim.hero}/></group>
  </>
}

class SceneBoundary extends Component<{children:ReactNode;fallback:ReactNode},{failed:boolean}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?this.props.fallback:this.props.children}
}

function SceneFallback({onReady}:{onReady:()=>void}) {
  useEffect(onReady,[onReady])
  return <div className="scene-message">This driving scene needs WebGL 2. Try opening this page in a browser with hardware acceleration enabled.</div>
}

export default function DriveScene({run,...props}:DriveProps & {run:number}) {
  const [ready,setReady]=useState(false)
  const markReady=useCallback(()=>setReady(true),[])
  const fallback=<SceneFallback onReady={markReady}/>
  return <div className="scene" aria-label="3D view of a car following a green route through traffic" role="img">
    <SceneBoundary fallback={fallback}>
      <Canvas shadows dpr={[1,1.5]} gl={{antialias:true,powerPreference:'high-performance'}} camera={{near:.2,far:340}} fallback={fallback} frameloop={ready&&props.playing?'always':'demand'}>
        <World key={run} {...props} playing={ready&&props.playing} onReady={markReady}/>
      </Canvas>
    </SceneBoundary>
    {!ready&&<div className="scene-loading" role="status"><span/>Loading road view</div>}
  </div>
}

