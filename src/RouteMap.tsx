import { ArrowUp, CornerUpLeft, CornerUpRight, Maximize2, Minimize2 } from 'lucide-react'
import { coursePoint, LANE_WIDTH, upcomingBend } from './course'
import type { DriveSnapshot } from './simulation'

function MapArtwork({drive,wide}:{drive:DriveSnapshot,wide:boolean}) {
  const width=330
  const height=wide?327:206
  const originY=height-(wide?39:55)
  const center=coursePoint(drive.distance,drive.lane*LANE_WIDTH)
  const scale=wide?.77:1.5
  const length=wide?365:133
  const route=Array.from({length:56},(_,index)=>{
    const point=coursePoint(drive.distance+(index*length/55-19),drive.lane*LANE_WIDTH)
    const x=width/2+(point.x-center.x)*scale
    const y=originY+(point.z-center.z)*scale
    return (index===0?'M':'L')+x.toFixed(2)+' '+y.toFixed(2)
  }).join(' ')
  const rotation=-Math.atan2(Math.sin(center.yaw),Math.cos(center.yaw))*180/Math.PI
  const drift=drive.distance*scale%38
  return <svg className="nd-map-svg" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <pattern id="nd-street-grid" width="84" height="76" patternUnits="userSpaceOnUse" patternTransform={`translate(0 ${drift})`}>
        <rect width="84" height="76" fill="#202e41"/>
        <path d="M0 0H84V76H0ZM53 0V40H84M24 76V36H0" stroke="#36465a" strokeWidth="5" fill="none"/>
        <path d="M6 6H45V28H6zM61 6h15v25H61zM32 49h42v18H32z" fill="#24354a"/>
      </pattern>
      <radialGradient id="nd-map-shadow"><stop offset=".38" stopColor="#080f1b" stopOpacity="0"/><stop offset="1" stopColor="#080f1b" stopOpacity=".51"/></radialGradient>
      <linearGradient id="nd-heading" x2="0" y2="1"><stop stopColor="#62f3c1" stopOpacity="0"/><stop offset="1" stopColor="#62f3c1" stopOpacity=".35"/></linearGradient>
    </defs>
    <rect width={width} height={height} fill="url(#nd-street-grid)"/>
    <path d={`M-15 ${53+drift}H355 M-9 ${129+drift}H355 M-9 ${205+drift}H355 M47 -20V550 M248 -20V550 M-20 45L212 320`} fill="none" stroke="#4a5b70" strokeWidth="7"/>
    <path d={`M61 ${63+drift}h59v52H61z M265 ${138+drift}h61v47h-61z`} fill="#214740"/>
    <rect width={width} height={height} fill="url(#nd-map-shadow)"/>
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={route} stroke="#182a32" strokeWidth="19"/>
      <path d={route} stroke="#53677c" strokeWidth="13"/>
      <path d={route} stroke="#14ac84" strokeWidth="9"/>
      <path d={route} stroke="#5cf1bd" strokeWidth="5"/>
    </g>
    <g transform={`translate(${width/2} ${originY}) rotate(${rotation})`}>
      <path d="M0 5L-41 -61Q0 -81 41 -61Z" fill="url(#nd-heading)"/>
      <circle r="26" fill="#46eabc" opacity=".12"/>
      <path d="M0 -19L15 13L0 7L-15 13Z" stroke="#071722" strokeWidth="8" strokeLinejoin="round" opacity=".78"/>
      <path d="M0 -19L15 13L0 7L-15 13Z" fill="#36e6ae" stroke="white" strokeWidth="3.25" strokeLinejoin="round"/>
    </g>
    <g fill="#b8c8d8" fontSize="11" letterSpacing=".3">
      <text x="15" y="20">N</text>
      <path d="M19 27l-4 10h8z" fill="#b8c8d8"/>
    </g>
  </svg>
}

export function RouteMap({drive,wide,flip}:{drive:DriveSnapshot,wide:boolean,flip:()=>void}) {
  const bend=upcomingBend(drive.distance)
  const Icon=bend.direction==='right'?CornerUpRight:CornerUpLeft
  const meters=Math.max(5,Math.ceil(bend.distance/5)*5)
  const laneText=['Left lane','Center lane','Right lane'][drive.lane+1]
  return <section className={'nd-route nd-glass '+(wide?'nd-wide':'')} aria-label="Navigation">
    <header className="flex items-center">
      {bend.inside?<ArrowUp className="nd-bend" strokeWidth={2.8}/>:<Icon className="nd-bend" strokeWidth={2.8}/>}
      <div className="nd-instruction">
        <strong>{bend.inside?'On bend':<>{meters} <span>m</span></>}</strong>
        <div>{bend.inside?`${bend.direction==='right'?'Right':'Left'} curve`:`Curve ${bend.direction} ahead`}</div>
      </div>
      <button aria-label={wide?'Collapse map':'Expand map'} aria-expanded={wide} onClick={flip} className="nd-round">{wide?<Minimize2/>:<Maximize2/>}</button>
    </header>
    <button className="nd-map" onClick={flip} aria-label={wide?'Show next turn':'Show route preview'}><MapArtwork wide={wide} drive={drive}/></button>
    <div className="nd-trip flex items-center justify-between"><strong>{laneText}</strong><span>{(drive.distance/1000).toFixed(2)} km</span></div>
  </section>
}

