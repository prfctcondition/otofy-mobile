export type Crop={x:number;y:number;zoom:number};
export const centered:Crop={x:.5,y:.5,zoom:1};
export function frame(width:number,height:number,side:number,crop:Crop) {
  const scale=side*crop.zoom/Math.min(width,height);
  const w=width*scale,h=height*scale;
  return {width:w,height:h,left:(side-w)*crop.x,top:(side-h)*crop.y};
}
export function move(crop:Crop,dx:number,dy:number,w:number,h:number,side:number):Crop {
  const clamp=(n:number)=>Math.max(0,Math.min(1,n));
  return {...crop,x:w-side>0.01?clamp(crop.x-dx/(w-side)):.5,y:h-side>0.01?clamp(crop.y-dy/(h-side)):.5};
}
