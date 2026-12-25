/* Viewport independiente de la resolución del archivo. Coordenadas en píxeles CSS. */
'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;else root.ImageViewport=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  class ImageViewport{
    constructor(){this.iw=0;this.ih=0;this.w=1;this.h=1;this.scale=1;this.x=0;this.y=0;this.fitting=true;}
    get ready(){return this.iw>0&&this.ih>0;}
    get fitScale(){
      const pad=Math.min(16,this.w*.04,this.h*.04);
      return Math.max(1e-6,Math.min((this.w-2*pad)/this.iw,(this.h-2*pad)/this.ih));
    }
    get minScale(){return Math.min(this.fitScale,.1);}
    get maxScale(){return Math.max(8,this.fitScale*4);}
    setImage(iw,ih,w,h){this.iw=iw;this.ih=ih;this.w=Math.max(1,w);this.h=Math.max(1,h);this.fit();}
    resize(w,h){
      w=Math.max(1,w);h=Math.max(1,h);
      if(this.w===w&&this.h===h)return;
      const center=this.toImage({x:this.w/2,y:this.h/2});
      this.w=w;this.h=h;
      if(!this.ready)return;
      if(this.fitting){this.fit();return;}
      this.scale=clamp(this.scale,this.minScale,this.maxScale);
      this.x=w/2-center.x*this.scale;this.y=h/2-center.y*this.scale;this.constrain();
    }
    fit(){
      if(!this.ready)return;this.scale=this.fitScale;
      this.x=(this.w-this.iw*this.scale)/2;this.y=(this.h-this.ih*this.scale)/2;this.fitting=true;
    }
    toImage(p){return {x:(p.x-this.x)/this.scale,y:(p.y-this.y)/this.scale};}
    toScreen(p){return {x:this.x+p.x*this.scale,y:this.y+p.y*this.scale};}
    contains(p){const q=this.toImage(p);return this.ready&&q.x>=0&&q.y>=0&&q.x<=this.iw&&q.y<=this.ih;}
    transform(next,from,to=from){
      if(!this.ready||!Number.isFinite(next)||next<=0)return;
      const target=this.toImage(from);
      this.scale=clamp(next,this.minScale,this.maxScale);
      this.x=to.x-target.x*this.scale;this.y=to.y-target.y*this.scale;
      this.fitting=false;this.constrain();
    }
    pan(dx,dy){
      if(!this.ready)return;this.x+=dx;this.y+=dy;this.fitting=false;this.constrain();
    }
    constrain(){
      // Mantiene la imagen accesible: ejes pequeños centrados y grandes panning limitado.
      const axis=(offset,size,view)=>size<=view?(view-size)/2:clamp(offset,view-size,0);
      this.x=axis(this.x,this.iw*this.scale,this.w);this.y=axis(this.y,this.ih*this.scale,this.h);
    }
  }
  return ImageViewport;
});
