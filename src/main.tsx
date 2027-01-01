import { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BatteryMedium, Camera, CarFront, Crosshair,
  Map, Maximize, Minimize, Moon, Pause, Play, RotateCcw, Sun, X,
} from 'lucide-react'
import DriveScene, { type CameraMode } from './DriveScene'
import { RouteMap } from './RouteMap'
import { useDeviceLocation } from './deviceLocation'
import { INITIAL_SPEED, MAX_SPEED, type DriveSnapshot, type Lane, type LaneStep } from './simulation'
import './styles.css'

const START: DriveSnapshot = {
  distance: 0, speed: INITIAL_SPEED, lane: 0, lanePhase: 'idle', nextLane: null, assist: { kind: 'clear' },
}
const CAMERAS: { id: CameraMode; label: string; description: string }[] = [
  { id:'chase',label:'Chase',description:'Elevated view behind the car' },
  { id:'drone',label:'Drone',description:'High and wide view' },
  { id:'street',label:'Street',description:'Low view behind the car' },
]
const LANES=['Left lane','Center lane','Right lane']

function App() {
  const [playing,play]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [target,setTarget]=useState(INITIAL_SPEED)
  const [drive,setDrive]=useState(START)
  const [map,setMap]=useState(false)
  const [focus,setFocus]=useState(false)
  const [day,setDay]=useState(false)
  const [camera,setCamera]=useState<CameraMode>('chase')
  const [panel,setPanel]=useState<'camera'|'gps'|null>(null)
  const [run,resetRun]=useState(0)
  const [laneTarget,setLaneTarget]=useState<Lane|null>(null)
  const [autoLaneChange,setAutoLaneChange]=useState(true)
  const gps=useDeviceLocation()

  const changeTarget=useCallback((amount:number)=>setTarget(current=>Math.max(0,Math.min(MAX_SPEED,current+amount))),[])
  const activeLane=drive.lanePhase==='moving' ? drive.nextLane ?? drive.lane : drive.lane
  const selectedLane=laneTarget ?? activeLane
  const changeLane=useCallback((step:LaneStep)=>{
    setLaneTarget(current=>Math.min(1,Math.max(-1,(current ?? activeLane)+step)) as Lane)
  },[activeLane])

  useEffect(()=>{
    if(drive.lanePhase==='idle' && laneTarget===drive.lane) {
      setLaneTarget(current=>current===drive.lane?null:current)
    }
  },[drive.lane,drive.lanePhase,laneTarget])

  useEffect(()=>{
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){setPanel(null);setMap(false);setFocus(false);return}
      const element=event.target
      if(event.altKey||event.ctrlKey||event.metaKey||element instanceof HTMLInputElement||element instanceof HTMLSelectElement)return
      if(event.key==='ArrowUp'||event.key==='ArrowDown'){
        event.preventDefault()
        if(!event.repeat)changeTarget(event.key==='ArrowUp'?8:-12)
      }
      if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
        event.preventDefault()
        if(!event.repeat)changeLane(event.key==='ArrowRight'?1:-1)
      }
    }
    window.addEventListener('keydown',onKey)
    return ()=>window.removeEventListener('keydown',onKey)
  },[changeLane,changeTarget])

  function toggleMap() {
    setMap(value=>!value)
    setPanel(null)
  }
  function togglePanel(next:'camera'|'gps') {
    setPanel(value=>value===next?null:next)
    setMap(false)
  }
  function reset() {
    setTarget(INITIAL_SPEED)
    setDrive(START)
    setLaneTarget(null)
    resetRun(value=>value+1)
  }

  const rootClass=['dashboard',focus?'focused':'',day?'daylight':''].filter(Boolean).join(' ')
  const queued=laneTarget!==null && (laneTarget!==drive.lane || (drive.lanePhase==='moving' && laneTarget!==drive.nextLane))
  let laneMessage=LANES[drive.lane+1]
  if(!playing&&queued) laneMessage='Paused · lane change queued'
  else if(drive.lanePhase==='moving'&&drive.nextLane!==null) {
    laneMessage='Moving to '+LANES[drive.nextLane+1].toLowerCase()
  } else if(drive.lanePhase==='waitingAhead'&&queued) laneMessage='Waiting for a gap ahead'
  else if(drive.lanePhase==='waitingBehind'&&queued) laneMessage='Waiting for a car behind'
  else if(queued) laneMessage=LANES[laneTarget+1]+' requested'
  const assist=drive.assist
  const previewing=laneTarget===null && assist.kind==='preview'
  const assisting=laneTarget===null && assist.kind==='overtaking'
  if(previewing) {
    const direction=assist.lane<drive.lane?'left':'right'
    laneMessage=autoLaneChange&&playing?'Preparing to pass '+direction:'Suggested lane: '+direction
  } else if(assisting) laneMessage='Passing · '+LANES[assist.lane+1].toLowerCase()
  else if(laneTarget===null && assist.kind==='following') laneMessage='Following · no clear lane'
  const deviceSpeed=gps.state.kind==='fix'?gps.state.coords.speed:null
  return <main className={rootClass}>
    <DriveScene run={run} playing={playing} target={target} day={day} cameraMode={camera}
      laneTarget={laneTarget} autoLaneChange={autoLaneChange} onFrame={setDrive}/>
    <div className="vignette" aria-hidden="true"/>
    <div className="speedometer" aria-label={drive.speed+' simulated kilometers per hour'}>
      <div className="limit" aria-label="Sample speed limit 60">60</div>
      <strong>{drive.speed}</strong>
      <span>km/h</span>
      <svg aria-label="Lane guidance active" className="assist" viewBox="0 0 56 40" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round">
        <path d="M3 35L11 6M53 35L45 6"/><circle cx="28" cy="20" r="14"/>
        <path d="M14 18Q28 14 42 18M15 19Q25 19 26 33M41 19Q31 19 30 33"/>
        <circle cx="28" cy="20" r="1.4"/>
      </svg>
    </div>
    <div className="status">
      <span>82% <BatteryMedium/></span>
      <time dateTime={day?'12:28':'20:28'}>{day?'12:28 PM':'8:28 PM'}</time>
    </div>

    {!focus&&<RouteMap wide={map} flip={toggleMap} drive={drive}/>}
    <div className="view-tools" aria-label="View controls">
      {!focus&&<>
        <button type="button" className="round" aria-label={day?'Switch to night mode':'Switch to day mode'} title={day?'Night mode':'Day mode'} aria-pressed={day} onClick={()=>setDay(value=>!value)}>
          {day?<Moon/>:<Sun/>}
        </button>
        <button type="button" className="round" aria-label="Camera angle" title="Camera angle" aria-expanded={panel==='camera'} onClick={()=>togglePanel('camera')}><Camera/></button>
        <button type="button" className="round" aria-label="Device GPS" title="Device GPS" aria-expanded={panel==='gps'} onClick={()=>togglePanel('gps')}>
          <Crosshair/>{gps.state.kind==='fix'&&<i className="gps-dot"/>}
        </button>
      </>}
      <button type="button" className="round" aria-label={focus?'Show dashboard':'Focus on road'} title={focus?'Show dashboard':'Focus on road'} aria-pressed={focus} onClick={()=>{setFocus(value=>!value);setMap(false);setPanel(null)}}>
        {focus?<Minimize/>:<Maximize/>}
      </button>
    </div>
    {panel&&<section className="control-panel" aria-label={panel==='camera'?'Camera views':'Device location'}>
      <header><h2>{panel==='camera'?'Camera view':'Device GPS'}</h2><button className="round" aria-label="Close panel" onClick={()=>setPanel(null)}><X size={16}/></button></header>
      {panel==='camera'?<div className="camera-options">
        {CAMERAS.map(mode=><button key={mode.id} aria-pressed={camera===mode.id} onClick={()=>setCamera(mode.id)}>
          <strong>{mode.label}</strong><span>{mode.description}</span>
        </button>)}
      </div>:<>
        <p>Read your device location and speed with permission. The readings stay in this tab. The route and traffic remain simulated.</p>
        {gps.state.kind==='waiting'&&<p role="status">Waiting for a location fix…</p>}
        {gps.state.kind==='error'&&<p className="gps-error" role="status">{gps.state.message}</p>}
        {gps.state.kind==='fix'&&<dl className="position-data">
          <div><dt>Position</dt><dd>{gps.state.coords.latitude.toFixed(5)}, {gps.state.coords.longitude.toFixed(5)}</dd></div>
          <div><dt>Accuracy</dt><dd>±{Math.round(gps.state.coords.accuracy)} m</dd></div>
          <div><dt>Device speed</dt><dd>{deviceSpeed===null?'Unavailable':`${Math.round(deviceSpeed*3.6)} km/h`}</dd></div>
          <div><dt>Last fix</dt><dd>{gps.state.date.toLocaleTimeString()}</dd></div>
        </dl>}
        {gps.active?<button className="gps-action secondary" onClick={gps.stop}>Disconnect GPS</button>:<button className="gps-action" onClick={gps.start}>Enable device GPS</button>}
      </>}
    </section>}

    <section className="lane-panel" aria-label="Lane controls">
      <h2>Change lane</h2>
      <div className="lane-actions">
        <button className="round" type="button" aria-label="Change lane left" aria-keyshortcuts="ArrowLeft"
          title="Change lane left (←)" disabled={selectedLane===-1} onClick={()=>changeLane(-1)}><ArrowLeft size={21}/></button>
        <span className="lane-reader" role="img" aria-label={LANES[drive.lane+1]}>
          {LANES.map((lane,index)=><i key={lane} className={drive.lane===index-1?'active':
            selectedLane===index-1?'requested':previewing&&assist.lane===index-1?'suggested':''}/>)}
        </span>
        <button className="round" type="button" aria-label="Change lane right" aria-keyshortcuts="ArrowRight"
          title="Change lane right (→)" disabled={selectedLane===1} onClick={()=>changeLane(1)}><ArrowRight size={21}/></button>
      </div>
      <p className="lane-progress" role="status" data-assist={previewing?'preview':assisting?'overtaking':undefined}>{laneMessage}</p>
      <button className="auto-lane-switch" type="button" role="switch" aria-label="Auto Lane Change"
        aria-checked={autoLaneChange} onClick={()=>setAutoLaneChange(value=>!value)}>
        <span>Auto Lane Change</span>
        <span className="switch-track" aria-hidden="true"/>
      </button>
      {(queued||!playing)&&<div className="lane-options">
        {!playing&&<button type="button" onClick={()=>play(true)}>Resume driving</button>}
        {queued&&<button type="button" onClick={()=>setLaneTarget(null)}>Cancel request</button>}
      </div>}
    </section>
    <footer className="toolbar" aria-label="Simulation controls">
      {!focus&&<div className="identity">
        <div className="mark"><CarFront size={22}/></div>
        <div><h1>Night Drive</h1><span className="simulation"><i className={playing?'running':''}/> {playing?'Simulation running':'Simulation paused'}</span></div>
      </div>}
      <div className="playback">
        <button className="round" type="button" aria-label="Reset simulation" title="Reset simulation" onClick={reset}><RotateCcw size={19}/></button>
        <button className="round play" type="button" aria-label={playing?'Pause simulation':'Resume simulation'} title={playing?'Pause simulation':'Resume simulation'} onClick={()=>play(value=>!value)}>{playing?<Pause size={21}/>:<Play size={21}/>}</button>
        <div className="driving-group" aria-label="Speed controls">
          <button className="round" type="button" aria-label="Brake" title="Brake (↓)" disabled={target===0} onClick={()=>changeTarget(-12)}><ArrowDown size={19}/></button>
          <span>Target <b>{target}</b></span>
          <button className="round" type="button" aria-label="Accelerate" title="Accelerate (↑)" disabled={target===MAX_SPEED} onClick={()=>changeTarget(8)}><ArrowUp size={19}/></button>
        </div>
      </div>
      {!focus&&<button type="button" className="route-button" aria-expanded={map} onClick={toggleMap}><Map size={19}/> <span>{map?'Next bend':'Route overview'}</span></button>}
    </footer>
  </main>
}

createRoot(document.getElementById('root')!).render(<App/>)

