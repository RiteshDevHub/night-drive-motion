import { useEffect, useRef, useState } from 'react'

type LocationState =
  | { kind: 'off' | 'waiting' }
  | { kind: 'error'; message: string }
  | { kind: 'fix'; coords: GeolocationCoordinates; date: Date }

const positionErrors: Record<number,string> = {
  1: 'Location permission was denied. You can enable it in your browser settings.',
  2: 'Your device could not get a location fix. Try again where the sky is visible.',
  3: 'Finding your location is taking longer than expected. The request is still active.',
}

export function useDeviceLocation() {
  const [state, setState] = useState<LocationState>({kind:'off'})
  const watch = useRef<number|null>(null)
  const request = useRef(0)

  function stopWatching() {
    request.current++
    if(watch.current!==null){
      navigator.geolocation.clearWatch(watch.current)
      watch.current=null
    }
  }

  useEffect(()=>stopWatching,[])

  function stop() {
    stopWatching()
    setState({kind:'off'})
  }

  function start() {
    stopWatching()
    if(!navigator.geolocation) {
      setState({kind:'error',message:'Location is unavailable in this browser.'})
      return
    }
    const id=request.current
    setState({kind:'waiting'})
    watch.current=navigator.geolocation.watchPosition(
      result=>{
        if(request.current===id) setState({kind:'fix',coords:result.coords,date:new Date(result.timestamp)})
      },
      error=>{
        if(request.current!==id)return
        if(error.code===1) stopWatching()
        setState({kind:'error',message:positionErrors[error.code] ?? 'Location is temporarily unavailable.'})
      },
      {enableHighAccuracy:true,maximumAge:2500,timeout:15000},
    )
  }

  return {state,start,stop,active:watch.current!==null}
}

