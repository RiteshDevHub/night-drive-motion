import {
  CanvasTexture, EquirectangularReflectionMapping, MeshBasicMaterial, SRGBColorSpace,
} from 'three'

export function randomSequence(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, ctx: canvas.getContext('2d')! }
}

function reflections(day: boolean) {
  const {canvas,ctx} = makeCanvas(1024,512)
  const sky = ctx.createLinearGradient(0,0,0,512)
  sky.addColorStop(0,day?'#809db7':'#1b293e')
  sky.addColorStop(.4,day?'#d2e5f1':'#5b748d')
  sky.addColorStop(.51,day?'#e3e9ec':'#303e53')
  sky.addColorStop(.53,day?'#606975':'#1a2533')
  sky.addColorStop(1,day?'#4f535a':'#10151c')
  ctx.fillStyle=sky
  ctx.fillRect(0,0,1024,512)

  const random=randomSequence(221)
  for(let x=0;x<1024;){
    const w=13+random()*52
    const h=18+random()*89
    const y=272-h
    ctx.fillStyle=day ? (random()>.5?'#637383':'#8194a3') : (random()>.5?'#202e42':'#29394d')
    ctx.fillRect(x,y,w,272-y)
    for(let wx=x+5;wx<x+w-5;wx+=9)for(let wy=y+5;wy<267;wy+=10){
      if(random()>.68){
        ctx.fillStyle=day?'#aabdc8':(random()>.5?'#b2a18a':'#7e9aa9')
        ctx.fillRect(wx,wy,3,5)
      }
    }
    x+=w+random()*9
  }

  // Broad sky highlights read clearly in curved body panels and windshields.
  const highlights = day ? [[295,126,105],[760,174,88]] : [[130,147,47],[430,105,57],[795,172,55]]
  for(const [x,y,r] of highlights) {
    const g=ctx.createRadialGradient(x,y,1,x,y,r)
    g.addColorStop(0,day?'#fff5e6':'#b8d2ee')
    g.addColorStop(.55,day?'#f5f5ec66':'#89add65c')
    g.addColorStop(1,'#b1d6ff00')
    ctx.fillStyle=g
    ctx.fillRect(x-r,y-r,r*2,r*2)
  }

  const map=new CanvasTexture(canvas)
  map.mapping=EquirectangularReflectionMapping
  map.colorSpace=SRGBColorSpace
  return map
}

export const nightReflections = reflections(false)
export const dayReflections = reflections(true)

export function softLight(color: string, opacity: number, feather=1.2) {
  const {canvas,ctx}=makeCanvas(64,64)
  const gradient=ctx.createRadialGradient(32,32,0,32,32,31)
  for(let i=0;i<=8;i++) gradient.addColorStop(i/8,`rgba(255,255,255,${Math.pow(1-i/8,feather)})`)
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,64,64)
  const map=new CanvasTexture(canvas)
  return new MeshBasicMaterial({
    color,map,transparent:true,opacity,depthWrite:false,polygonOffset:true,
    polygonOffsetFactor:-2,toneMapped:false,
  })
}

