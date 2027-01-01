import {
  CanvasTexture, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace,
} from 'three'
import { makeCanvas, randomSequence } from './lighting'

function aggregate(seed:number, lightness:number, contrast:number, type:'asphalt'|'stone'|'plant') {
  const size=256
  const {canvas,ctx}=makeCanvas(size,size)
  const random=randomSequence(seed)
  const image=ctx.createImageData(size,size)
  const macropattern=Array.from({length:16},()=>random()-.5)
  const coarse=(x:number,y:number)=>{
    const a=Math.floor(x/64), b=Math.floor(y/64)
    const tx=(x%64)/64, ty=(y%64)/64
    const top=macropattern[b*4+a]*(1-tx)+macropattern[b*4+(a+1)%4]*tx
    const bottom=macropattern[((b+1)%4)*4+a]*(1-tx)+macropattern[((b+1)%4)*4+(a+1)%4]*tx
    return top*(1-ty)+bottom*ty
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const mortar=type==='stone'&&((x+Math.floor(y/128)*32)%128<2||y%128<2)
    const value=lightness+(random()-.5)*contrast+coarse(x,y)*41-(mortar?52:0)
    const i=(y*size+x)*4
    image.data.set([value,value,value,255],i)
  }
  ctx.putImageData(image,0,0)
  if(type==='asphalt'){
    for(let i=0;i<3500;i++){
      ctx.fillStyle=random()>.66?'#dae0e950':'#0c13184d'
      const radius=.3+random()*1.15
      ctx.fillRect(random()*size,random()*size,radius,radius)
    }
  }
  const tex=new CanvasTexture(canvas)
  tex.wrapS=RepeatWrapping
  tex.wrapT=RepeatWrapping
  tex.anisotropy=6
  tex.colorSpace=SRGBColorSpace
  return tex
}

const roadMap=aggregate(144,153,83,'asphalt')
const pavingMap=aggregate(422,174,74,'stone')
const medianMap=aggregate(611,143,105,'plant')
export const asphalt=new MeshPhysicalMaterial({
  color:'#6c7177',map:roadMap,bumpMap:roadMap,bumpScale:.011,
  roughness:.84,clearcoat:.23,clearcoatRoughness:.38,envMapIntensity:.24,
})
export const walkway=new MeshStandardMaterial({
  color:'#7e7a73',map:pavingMap,bumpMap:pavingMap,bumpScale:.024,roughness:.95,envMapIntensity:.18,
})
export const grass=new MeshStandardMaterial({
  color:'#4c5836',map:medianMap,bumpMap:medianMap,bumpScale:.045,roughness:1,
})
export const curb=new MeshStandardMaterial({
  color:'#968f81',map:pavingMap,bumpMap:pavingMap,bumpScale:.014,roughness:.9,
})

asphalt.onBeforeCompile=(shader)=>{
  shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nvarying vec2 vCourse;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvCourse=uv * 4.0;')
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\nvarying vec2 vCourse;')
    .replace('#include <map_fragment>',`
      #include <map_fragment>
      float x = vCourse.x;
      float z = vCourse.y;
      float track = abs(abs(mod(x+1.79,3.58)-1.79)-.76);
      float rubber = 1.-smoothstep(.14,.53,track);
      float road = smoothstep(-8.4,-7.9,x) * (1.-smoothstep(5.25,5.55,x))
                 + smoothstep(-18.4,-18.,x) * (1.-smoothstep(-8.8,-8.5,x));
      float patches = sin(z*.59+sin(x*2.6))*sin(z*.225+x*.6);
      float scrape = smoothstep(.91,.99,sin(z*.302)) * (1.-smoothstep(.005,.026,abs(sin(x*.68+z*.32))));
      diffuseColor.rgb *= (1.-.125*rubber*road + .115*patches - .16*scrape);
    `)
}

