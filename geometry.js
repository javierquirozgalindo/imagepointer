/* Geometría de flechas. Las coordenadas siempre corresponden a la imagen original. */
'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ArrowGeometry=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
  const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  function segmentDistanceSquared(p,a,b){
    const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
    const t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)):0;
    return (p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2;
  }
  // Ramer-Douglas-Peucker iterativo: conserva extremos, evita desbordar la pila.
  function simplify(points,tolerance){
    if(points.length<3||tolerance<=0)return points.slice();
    const keep=new Uint8Array(points.length),stack=[[0,points.length-1]],limit=tolerance*tolerance;
    keep[0]=keep[points.length-1]=1;
    while(stack.length){
      const [first,last]=stack.pop();let best=limit,index=-1;
      for(let i=first+1;i<last;i++){
        const d=segmentDistanceSquared(points[i],points[first],points[last]);
        if(d>best){best=d;index=i;}
      }
      if(index!==-1){keep[index]=1;stack.push([first,index],[index,last]);}
    }
    return points.filter((_,i)=>keep[i]);
  }
  // Catmull-Rom centrípeta -> controles Bézier. Tensión graduable.
  function controls(a,b,c,d,amount){
    const t0=0,t1=t0+Math.max(1e-6,Math.sqrt(distance(a,b))),t2=t1+Math.max(1e-6,Math.sqrt(distance(b,c))),t3=t2+Math.max(1e-6,Math.sqrt(distance(c,d)));
    const component=k=>{
      const m1=(t2-t1)*((b[k]-a[k])/(t1-t0)-(c[k]-a[k])/(t2-t0)+(c[k]-b[k])/(t2-t1));
      const m2=(t2-t1)*((c[k]-b[k])/(t2-t1)-(d[k]-b[k])/(t3-t1)+(d[k]-c[k])/(t3-t2));
      return [b[k]+m1/3*amount,c[k]-m2/3*amount];
    };
    const x=component('x'),y=component('y');
    return [{x:x[0],y:y[0]},{x:x[1],y:y[1]}];
  }
  // Subdivisión adaptativa de Bézier a polilínea de precisión subpíxel.
  function flatten(a,b,c,d,tolerance,result,depth=0){
    if(depth>=10||Math.max(segmentDistanceSquared(b,a,d),segmentDistanceSquared(c,a,d))<=tolerance*tolerance){result.push(d);return;}
    const ab=mix(a,b,.5),bc=mix(b,c,.5),cd=mix(c,d,.5),p=mix(ab,bc,.5),q=mix(bc,cd,.5),m=mix(p,q,.5);
    flatten(a,ab,p,m,tolerance,result,depth+1);flatten(m,q,cd,d,tolerance,result,depth+1);
  }
  function curvePath(points,smooth,unitsPerPixel=1){
    const distinct=points.filter((p,i)=>!i||distance(p,points[i-1])>1e-8);
    if(distinct.length<3||smooth<=0)return distinct;
    const strength=Math.min(100,Math.max(0,smooth))/100;
    const reduced=simplify(distinct,unitsPerPixel*(.25+5*strength*strength));
    if(reduced.length<3)return reduced;
    const result=[reduced[0]],tol=Math.max(.005,Math.min(.2,.16*unitsPerPixel));
    for(let i=0;i<reduced.length-1;i++){
      const b=reduced[i],c=reduced[i+1];
      // Extensión lineal en los extremos para conservar la tangente inicial/final.
      const a=reduced[i-1]||{x:2*b.x-c.x,y:2*b.y-c.y};
      const d=reduced[i+2]||{x:2*c.x-b.x,y:2*c.y-b.y};
      const [u,v]=controls(a,b,c,d,strength);
      flatten(b,u,v,c,tol,result);
    }
    return result;
  }
  function pathLength(points){let length=0;for(let i=1;i<points.length;i++)length+=distance(points[i-1],points[i]);return length;}
  // Recorta la cola al borde del círculo, usando la intersección del último
  // segmento exterior con la circunferencia. La cabeza permanece en el origen.
  function trimAtCircle(points,center,radius){
    if(points.length<2||distance(points[0],center)<=radius)return null;
    let i=points.length-2;
    while(i>=0&&distance(points[i],center)<radius)i--;
    if(i<0)return null;
    const a=points[i],b=points[i+1],dx=b.x-a.x,dy=b.y-a.y;
    const x=a.x-center.x,y=a.y-center.y,A=dx*dx+dy*dy,B=2*(x*dx+y*dy),C=x*x+y*y-radius*radius;
    const disc=Math.max(0,B*B-4*A*C);
    const t=A?Math.max(0,Math.min(1,(-B-Math.sqrt(disc))/(2*A))):0;
    return [...points.slice(0,i+1),mix(a,b,t)];
  }
  // Sigue los primeros segmentos hasta una distancia pequeña y estable.
  function initialDirection(points,lookAhead){
    if(points.length<2)return null;
    let length=0,target=points[1];
    for(let i=1;i<points.length;i++){
      const d=distance(points[i-1],points[i]);if(d<1e-9)continue;
      if(length+d>=lookAhead){target=mix(points[i-1],points[i],(lookAhead-length)/d);break;}
      length+=d;target=points[i];
    }
    let dx=target.x-points[0].x,dy=target.y-points[0].y,m=Math.hypot(dx,dy);
    if(m<1e-9){for(let i=1;i<points.length&&m<1e-9;i++){dx=points[i].x-points[0].x;dy=points[i].y-points[0].y;m=Math.hypot(dx,dy);}}
    return m>1e-9?{x:dx/m,y:dy/m}:null;
  }
  // Distancia firmada a la frontera de un rectángulo redondeado.
  // Una cápsula utiliza radio=semialtura; un círculo usa hx=hy=radio.
  function roundedDistance(p,center,shape){
    const qx=Math.abs(p.x-center.x)-(shape.hx-shape.r);
    const qy=Math.abs(p.y-center.y)-(shape.hy-shape.r);
    return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-shape.r;
  }
  // La ruta siempre empieza en la punta y termina en el centro del contenedor.
  // Busca el último segmento que entra al contenedor y recorta por bisección.
  function trimAtBoundary(points,signedDistance,margin=0){
    const within=p=>signedDistance(p)<=margin;
    if(points.length<2||within(points[0])||!within(points[points.length-1]))return null;
    let i=points.length-2;
    while(i>=0&&within(points[i]))i--;
    if(i<0)return null;
    let lo=0,hi=1;
    for(let k=0;k<32;k++){
      const mid=(lo+hi)/2;
      if(within(mix(points[i],points[i+1],mid)))hi=mid;else lo=mid;
    }
    return [...points.slice(0,i+1),mix(points[i],points[i+1],(lo+hi)/2)];
  }
  return {distance,simplify,curvePath,pathLength,trimAtCircle,trimAtBoundary,roundedDistance,initialDirection};
});
