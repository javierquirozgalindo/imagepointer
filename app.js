'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const canvas=$('canvas'),workspace=$('workspace'),ctx=canvas.getContext('2d');
  const preview=$('preview'),pctx=preview.getContext('2d');
  const numberDialog=$('number-dialog'),confirmDialog=$('confirm-dialog'),aboutDialog=$('about-dialog');
  const G=window.ArrowGeometry,model=new window.AnnotationModel(),view=new window.ImageViewport(),I=window.AppI18n;
  // Se conserva la clave V1 para recuperar preferencias si se usa el mismo origen.
  const STORAGE_KEY='anotador-imagenes.estilo.v1',THEME_KEY='anotador-imagenes.tema',MODE_KEY='anotador-imagenes.tipo',LANG_KEY='anotador-imagenes.idioma';
  const DEFAULT_STYLE=Object.freeze({argb:'#FFEF4444',arrow:3,border:2,diameter:36,font:20,padding:4,shape:'auto',smooth:50});
  const FIELDS=[
    {key:'arrow',label:'Grosor de flecha',min:1,max:24},
    {key:'border',label:'Grosor del contorno',min:1,max:24},
    {key:'diameter',label:'Tamaño mínimo del contenedor',min:12,max:160},
    {key:'font',label:'Tamaño de fuente',min:8,max:100},
    {key:'padding',label:'Espaciado interior',min:0,max:48}
  ];
  const PALETTE=['EF4444','2563EB','16A34A','F59E0B','A855F7','000000','FFFFFF'];
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n)),validARGB=v=>typeof v==='string'&&/^#[0-9A-F]{8}$/i.test(v);
  const SHAPES=['auto','circle','capsule','rounded','rectangle'];
  let style={...DEFAULT_STYLE},theme='system',mode='number',languagePref='auto';
  try{
    const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}')||{};
    if(validARGB(saved.argb))style.argb=saved.argb.toUpperCase();
    for(const f of [...FIELDS,{key:'smooth',min:0,max:100}])if(Number.isFinite(saved[f.key]))style[f.key]=clamp(Math.round(saved[f.key]),f.min,f.max);
    if(SHAPES.includes(saved.shape))style.shape=saved.shape;
    const m=localStorage.getItem(MODE_KEY);if(['number','text'].includes(m))mode=m;
    const l=localStorage.getItem(LANG_KEY);if(['auto','es','en'].includes(l))languagePref=l;
    const t=localStorage.getItem(THEME_KEY);if(['system','light','dark'].includes(t))theme=t;
  }catch(_){}
  let image=null,gesture=null,pending=null,busy=false,scale=1,referenceScale=1,tool='straight',toastTimer,renderFrame=0;
  let lang=I.resolve(languagePref,navigator.languages||[navigator.language||'en']);
  const t=(key,args)=>I.t(lang,key,args);
  const pointers=new Map();let navigation=null,spaceHeld=false,checker=null,checkerTheme='',lastToast=null,hoveredLabel=null;
  document.documentElement.dataset.iconMode=location.protocol==='file:'?'img':'mask';
  let modalNotice=null;
  const fileInput=$('file'),systemTheme=window.matchMedia('(prefers-color-scheme: dark)');
  function applyTheme(){
    const dark=theme==='dark'||(theme==='system'&&systemTheme.matches);
    document.documentElement.dataset.theme=dark?'dark':'light';
    for(const value of ['system','light','dark'])$('theme-'+value).checked=value===theme;
    const asset='icons/ui/theme-'+theme+'.svg',icon=$('theme-icon');
    icon.style.setProperty('--asset','url('+asset+')');icon.querySelector('img').src=asset;
    document.querySelector('meta[name="theme-color"]').content=dark?'#202226':'#f8f9fa';
    render();
  }
  if(systemTheme.addEventListener)systemTheme.addEventListener('change',()=>{if(theme==='system')applyTheme();});
  else systemTheme.addListener(()=>{if(theme==='system')applyTheme();});
  function changeTheme(value){
    theme=value;applyTheme();try{localStorage.setItem(THEME_KEY,theme);}catch(_){toast('No se pudo guardar el tema.');}
  }
  function toast(key,args={}){
    const message=t(key,args);lastToast={key,args};
    // Si un diálogo modal está abierto, la notificación debe estar dentro de él.
    const active=confirmDialog.open?confirmDialog:numberDialog.open?numberDialog:aboutDialog.open?aboutDialog:null;
    if(modalNotice){modalNotice.remove();modalNotice=null;}
    if(active){
      modalNotice=document.createElement('p');modalNotice.className='dialog-notice';modalNotice.setAttribute('role','status');modalNotice.textContent=message;active.querySelector('form').append(modalNotice);
    }else{$('toast').textContent=message;$('toast').hidden=false;}
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>{lastToast=null;$('toast').hidden=true;if(modalNotice){modalNotice.remove();modalNotice=null;}},4200);
  }
  function saveStyle(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(style));}catch(_){toast('No se pudo guardar el estilo.');}}
  const rgba=argb=>'#'+argb.slice(3)+argb.slice(1,3),alphaHex=n=>Number(n).toString(16).padStart(2,'0').toUpperCase();
  const scaledStyle=(s,factor)=>({argb:s.argb,arrow:s.arrow*factor,border:s.border*factor,diameter:s.diameter*factor,font:s.font*factor,padding:s.padding*factor,shape:s.shape});
  function makeFields(){
    for(const f of FIELDS){
      const el=document.createElement('div');el.className='field';
      const label=document.createElement('label');label.htmlFor=f.key+'-range';label.id=f.key+'-label';label.textContent=t('{label} (px)',{label:t(f.label)});
      const row=document.createElement('div');row.className='range-row';
      const range=document.createElement('input');range.type='range';range.id=f.key+'-range';range.min=f.min;range.max=f.max;range.step=1;
      const num=document.createElement('input');num.type='number';num.id=f.key+'-value';num.min=f.min;num.max=f.max;num.step=1;num.setAttribute('aria-label',t('{label} en píxeles',{label:t(f.label)}));
      range.addEventListener('input',()=>{style[f.key]=+range.value;syncStyle();saveStyle();});
      num.addEventListener('change',()=>{if(num.value!==''&&Number.isFinite(+num.value))style[f.key]=clamp(Math.round(+num.value),f.min,f.max);syncStyle();saveStyle();});
      row.append(range,num);el.append(label,row);$('numeric-fields').append(el);
    }
    for(const color of PALETTE){
      const b=document.createElement('button');b.type='button';b.style.background='#'+color;b.title='#'+color;b.setAttribute('aria-label',t('Color {color}',{color:'#'+color}));b.dataset.rgb=color;
      b.addEventListener('click',()=>{style.argb=style.argb.slice(0,3)+color;syncStyle();saveStyle();});$('palette').append(b);
    }
  }
  function syncStyle(){
    $('color').value='#'+style.argb.slice(3);$('argb').value=style.argb;$('argb').removeAttribute('aria-invalid');$('color-error').hidden=true;
    $('alpha').value=parseInt(style.argb.slice(1,3),16);$('alpha-out').textContent=Math.round(+$('alpha').value/255*100)+'%';
    $('current-swatch').style.background=rgba(style.argb);
    for(const b of $('palette').children)b.setAttribute('aria-pressed',String(b.dataset.rgb===style.argb.slice(3)));
    for(const f of FIELDS){$(f.key+'-range').value=style[f.key];$(f.key+'-value').value=style[f.key];}
    $('shape').value=style.shape;$('smooth').value=style.smooth;$('smooth-out').textContent=style.smooth+'%';
    drawPreview();
  }
  $('color').addEventListener('input',e=>{style.argb=style.argb.slice(0,3)+e.target.value.slice(1).toUpperCase();syncStyle();saveStyle();});
  $('alpha').addEventListener('input',e=>{style.argb='#'+alphaHex(e.target.value)+style.argb.slice(3);syncStyle();saveStyle();});
  $('argb').addEventListener('input',e=>{
    let v=e.target.value.trim().toUpperCase();if(!v.startsWith('#'))v='#'+v;
    const valid=validARGB(v);$('color-error').hidden=valid;e.target.setAttribute('aria-invalid',String(!valid));
    if(valid){style.argb=v;syncStyle();saveStyle();}
  });
  $('argb').addEventListener('blur',()=>{if(!validARGB($('argb').value))syncStyle();});
  $('shape').addEventListener('change',e=>{style.shape=e.target.value;syncStyle();saveStyle();});
  $('smooth').addEventListener('input',e=>{style.smooth=+e.target.value;syncStyle();saveStyle();});
  $('reset').addEventListener('click',()=>{style={...DEFAULT_STYLE};syncStyle();saveStyle();});
  function showSettings(open){$('settings-panel').hidden=!open;$('settings-backdrop').hidden=!open;$('settings').setAttribute('aria-expanded',String(open));}
  $('settings').addEventListener('click',()=>showSettings($('settings-panel').hidden));
  $('close-settings').addEventListener('click',()=>showSettings(false));
  $('settings-backdrop').addEventListener('click',()=>showSettings(false));
  const mobileLayout=matchMedia('(max-width: 800px), (pointer: coarse) and (max-width: 1100px)');
  if(mobileLayout.matches)showSettings(false);
  if(mobileLayout.addEventListener)mobileLayout.addEventListener('change',e=>{if(e.matches)showSettings(false);});
  function updateHint(){
    $('hint').textContent=t(tool==='hand'?'Arrastra para desplazar la imagen.':tool==='label'?'Haz clic para colocar una anotación sin flechas.':tool==='curve'?'Dibuja la curva hacia una anotación o desde ella.':'Arrastra hacia una anotación o desde ella.');
  }
  function updateCursor(){canvas.dataset.cursor=navigation?'grabbing':(tool==='hand'||spaceHeld)?'hand':'draw';}
  function setTool(type){
    if(gesture||pending||busy||pointers.size)return;
    clearHover();tool=type;
    for(const item of ['hand','straight','curve','label'])$('tool-'+item).setAttribute('aria-pressed',String(type===item));
    $('smooth-field').hidden=type!=='curve';updateHint();updateCursor();drawPreview();
  }
  for(const item of ['hand','straight','curve','label'])$('tool-'+item).addEventListener('click',e=>{setTool(item);if(e.detail>0&&image)canvas.focus({preventScroll:true});});
  $('about-contact').href=APP_CONFIG.contact;
  $('about').addEventListener('click',()=>{if(!busy&&!aboutDialog.open){clearHover();closeMenu();aboutDialog.showModal();}});
  function applyLanguage(){
    lang=I.resolve(languagePref,navigator.languages||[navigator.language||'en']);
    I.apply(document,lang);for(const value of ['auto','es','en'])$('language-'+value).checked=value===languagePref;
    const name=APP_CONFIG.name;
    $('app-name').textContent=name;document.title=name;$('about-name').textContent=name;
    $('about-version').textContent=t('Versión {version}',{version:APP_CONFIG.version});
    $('about-message').textContent=t('Un producto de {author} sin fines de lucro',{author:APP_CONFIG.author});
    for(const f of FIELDS){
      $(f.key+'-label').textContent=t('{label} (px)',{label:t(f.label)});
      $(f.key+'-value').setAttribute('aria-label',t('{label} en píxeles',{label:t(f.label)}));
    }
    for(const b of $('palette').children)b.setAttribute('aria-label',t('Color {color}',{color:'#'+b.dataset.rgb}));
    if(lastToast){const message=t(lastToast.key,lastToast.args);if(modalNotice)modalNotice.textContent=message;else $('toast').textContent=message;}
    updateHint();updateUI();
  }
  function changeLanguage(value){
    languagePref=value;try{localStorage.setItem(LANG_KEY,languagePref);}catch(_){toast('No se pudo guardar el idioma.');}applyLanguage();
  }
  window.addEventListener('languagechange',()=>{if(languagePref==='auto')applyLanguage();});
  // Preferencias generales: popover lateral en escritorio, debajo de la barra en móvil.
  let activeMenu=null;
  const menus={
    theme:{values:['system','light','dark'],current:()=>theme,apply:changeTheme},
    language:{values:['auto','es','en'],current:()=>languagePref,apply:changeLanguage}
  };
  function positionMenu(){
    if(!activeMenu)return;
    const anchor=$(activeMenu+'-trigger').getBoundingClientRect(),menu=$(activeMenu+'-menu');
    const w=menu.offsetWidth,h=menu.offsetHeight,gap=8;
    let x=mobileLayout.matches?anchor.left:anchor.right+gap;
    let y=mobileLayout.matches?anchor.bottom+gap:anchor.top;
    if(mobileLayout.matches&&y+h>window.innerHeight-gap&&anchor.top-h-gap>=gap)y=anchor.top-h-gap;
    x=clamp(x,gap,Math.max(gap,window.innerWidth-w-gap));
    y=clamp(y,gap,Math.max(gap,window.innerHeight-h-gap));
    menu.style.left=x+'px';menu.style.top=y+'px';
  }
  function closeMenu(returnFocus=false){
    if(!activeMenu)return;
    const trigger=$(activeMenu+'-trigger');$(activeMenu+'-menu').hidden=true;
    trigger.setAttribute('aria-expanded','false');activeMenu=null;
    if(returnFocus)trigger.focus({preventScroll:true});
  }
  function openMenu(name){
    if(activeMenu===name){closeMenu(true);return;}
    clearHover();closeMenu();activeMenu=name;
    $(name+'-menu').hidden=false;$(name+'-trigger').setAttribute('aria-expanded','true');
    positionMenu();$(name+'-'+menus[name].current()).focus({preventScroll:true});
  }
  for(const [name,spec] of Object.entries(menus)){
    $(name+'-trigger').addEventListener('click',()=>{if(!busy)openMenu(name);});
    for(const value of spec.values){
      const option=$(name+'-'+value);
      // click cubre selección de la opción actual; change cubre las flechas del teclado.
      const choose=()=>{if(activeMenu!==name||!option.checked)return;spec.apply(value);closeMenu(true);};
      option.addEventListener('click',choose);option.addEventListener('change',choose);
    }
  }
  document.addEventListener('pointerdown',e=>{
    if(!activeMenu)return;
    const menu=$(activeMenu+'-menu'),trigger=$(activeMenu+'-trigger');
    if(menu.contains(e.target)||trigger.contains(e.target))return;
    closeMenu();
    // Cerrar sobre el lienzo no debe crear accidentalmente una etiqueta.
    if(e.target===canvas){e.preventDefault();e.stopPropagation();}
  },true);
  document.addEventListener('focusin',e=>{
    if(activeMenu&&!$(activeMenu+'-menu').contains(e.target)&&!$(activeMenu+'-trigger').contains(e.target))closeMenu();
  });
  window.addEventListener('resize',positionMenu);
  if(mobileLayout.addEventListener)mobileLayout.addEventListener('change',positionMenu);
  function localized(el,key){el.setAttribute('data-i18n',key);el.textContent=t(key);}
  // Geometría de contenedores: la forma automática depende del tipo de contenido.
  function textMetrics(c,g){
    c.save();c.font='700 '+g.style.font+'px Arial, sans-serif';
    c.textAlign='center';c.textBaseline='alphabetic';
    const finite=(value,fallback)=>Number.isFinite(value)?value:fallback;
    // Cada línea tiene su propio centro horizontal. El bloque se centra
    // verticalmente por sus límites reales; las líneas vacías conservan espacio.
    const lines=String(g.value).replace(/\r\n?/g,'\n').split('\n').map(text=>{
      const m=c.measureText(text),blank=!text.trim();
      const ascent=blank?g.style.font*.72:finite(m.actualBoundingBoxAscent,g.style.font*.72);
      const descent=blank?g.style.font*.2:finite(m.actualBoundingBoxDescent,g.style.font*.2);
      const left=finite(m.actualBoundingBoxLeft,m.width/2),right=finite(m.actualBoundingBoxRight,m.width/2);
      return {text,ascent,descent,w:Math.max(m.width,left+right,0),offsetX:(left-right)/2};
    });
    c.restore();
    // Paso común para evitar solapamientos incluso con acentos y descendentes.
    const maxAscent=lines.reduce((n,l)=>Math.max(n,l.ascent),0);
    const maxDescent=lines.reduce((n,l)=>Math.max(n,l.descent),0);
    const step=Math.max(g.style.font*1.25,maxAscent+maxDescent+g.style.font*.12);
    let top=Infinity,bottom=-Infinity,w=0;
    lines.forEach((l,i)=>{
      l.offsetY=i*step;top=Math.min(top,l.offsetY-l.ascent);
      bottom=Math.max(bottom,l.offsetY+l.descent);w=Math.max(w,l.w);
    });
    const mid=(top+bottom)/2;
    for(const l of lines)l.offsetY-=mid;
    return {w,h:Math.max(0,bottom-top),lines};
  }
  function shapeFor(c,g){
    const s=g.style,m=textMetrics(c,g),pad=s.padding+s.border/2;
    const kind=s.shape==='auto'?(g.kind==='text'?'capsule':'circle'):s.shape;
    const tx=m.w/2+pad,ty=m.h/2+pad,min=s.diameter/2;
    if(kind==='circle'){
      const r=Math.max(min,Math.hypot(m.w/2,m.h/2)+pad);
      return {hx:r,hy:r,r};
    }
    const hy=Math.max(min,ty);
    const r=kind==='capsule'?hy:kind==='rounded'?Math.min(hy*.4,12*s.font/20):0;
    // Garantiza que aun las esquinas del bloque de texto entren en la forma.
    const dy=Math.max(0,ty-(hy-r));
    const correction=r-Math.sqrt(Math.max(0,r*r-dy*dy));
    const hx=Math.max(min,kind==='capsule'?hy:0,tx+correction);
    return {hx,hy,r};
  }
  function shapePath(c,center,shape,margin=0){
    const hx=shape.hx+margin,hy=shape.hy+margin,r=Math.min(hx,hy,shape.r+margin);
    const x=center.x-hx,y=center.y-hy,w=2*hx,h=2*hy;
    c.beginPath();
    if(r<=0){c.rect(x,y,w,h);return;}
    c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.arcTo(x+w,y,x+w,y+r,r);
    c.lineTo(x+w,y+h-r);c.arcTo(x+w,y+h,x+w-r,y+h,r);
    c.lineTo(x+r,y+h);c.arcTo(x,y+h,x,y+h-r,r);
    c.lineTo(x,y+r);c.arcTo(x,y,x+r,y,r);c.closePath();
  }
  function trimmedPath(c,g,a){
    const shape=shapeFor(c,g);
    return G.trimAtBoundary(a.path,p=>G.roundedDistance(p,g.center,shape),g.style.border/2);
  }
  function validArrow(c,g,a){
    const trim=trimmedPath(c,g,a);return !!trim&&G.pathLength(trim)>g.style.arrow&&!!G.initialDirection(trim,g.style.arrow);
  }
  function drawArrow(c,g,a){
    const s=g.style,path=trimmedPath(c,g,a);
    if(!path)return;
    const length=G.pathLength(path);if(length<=s.arrow)return;
    const head=Math.min(length,Math.max(s.arrow*4,s.font*.4));
    const dir=G.initialDirection(path,Math.max(s.arrow,head*.45));if(!dir)return;
    const start=path[0],half=head*.48;
    c.save();c.strokeStyle=rgba(s.argb);c.lineWidth=s.arrow;c.lineCap='round';c.lineJoin='round';
    c.beginPath();c.moveTo(start.x,start.y);
    for(let i=1;i<path.length;i++)c.lineTo(path[i].x,path[i].y);
    c.moveTo(start.x+dir.x*head-dir.y*half,start.y+dir.y*head+dir.x*half);c.lineTo(start.x,start.y);c.lineTo(start.x+dir.x*head+dir.y*half,start.y+dir.y*head-dir.x*half);
    c.stroke();c.restore();
  }
  function drawLabel(c,g){
    const s=g.style,m=textMetrics(c,g),shape=shapeFor(c,g);
    c.save();c.strokeStyle=rgba(s.argb);c.fillStyle=rgba(s.argb);c.lineWidth=s.border;
    shapePath(c,g.center,shape);c.stroke();
    c.font='700 '+s.font+'px Arial, sans-serif';c.textAlign='center';c.textBaseline='alphabetic';
    for(const l of m.lines)c.fillText(l.text,g.center.x+l.offsetX,g.center.y+l.offsetY);c.restore();
  }
  function drawGroups(c,groups){
    for(const g of groups)for(const arrow of g.arrows)drawArrow(c,g,arrow);
    for(const g of groups)drawLabel(c,g);
  }
  function defaultValue(kind){return kind==='number'?model.nextNumber():model.lastText();}
  function drawPreview(){
    pctx.clearRect(0,0,preview.width,preview.height);
    let f=Math.min(1,80/Math.max(style.diameter,style.font*1.7,style.arrow*3,style.border*3,style.padding*3));
    const sample={kind:mode,value:mode==='text'?t('Texto'):1,style:scaledStyle(style,f)};
    const dims=shapeFor(pctx,sample);
    f*=Math.min(1,90/dims.hx,45/dims.hy);
    sample.style=scaledStyle(style,f);
    const sh=shapeFor(pctx,sample),center={x:tool==='label'||tool==='hand'?150:285-sh.hx,y:56},start={x:22,y:28};
    const raw=tool==='curve'?[start,{x:47,y:17},{x:73,y:39},{x:68,y:74},{x:104,y:89},{x:134,y:72},center]:[start,center];
    sample.center=center;sample.arrows=tool==='label'||tool==='hand'?[]:[{type:tool,path:tool==='curve'?G.curvePath(raw,style.smooth,1):raw}];
    drawGroups(pctx,[sample]);
  }
  function findLabel(p,extra=0){
    let best=null,score=Infinity;
    for(let i=model.groups.length-1;i>=0;i--){
      const g=model.groups[i],sh=shapeFor(ctx,g),d=G.roundedDistance(p,g.center,sh);
      if(d<=g.style.border/2+extra){
        // Normalización por dimensiones: si se superponen, gana el centro
        // más próximo en relación con el tamaño del contenedor.
        const normalized=Math.hypot((p.x-g.center.x)/sh.hx,(p.y-g.center.y)/sh.hy);
        if(normalized<score){best=g;score=normalized;}
      }
    }
    return best;
  }
  // El resaltado al pasar el ratón usa la misma detección que el inicio
  // de una flecha. Es sólo una ayuda visual, nunca parte de la anotación.
  function setHoveredLabel(group){
    if(hoveredLabel===group)return;
    hoveredLabel=group;requestRender();
  }
  function clearHover(){setHoveredLabel(null);}
  function updateHover(e){
    if(e.pointerType!=='mouse'||e.buttons||!image||busy||pending||gesture||navigation||
       pointers.size||spaceHeld||(tool!=='straight'&&tool!=='curve')||
       numberDialog.open||confirmDialog.open||aboutDialog.open||activeMenu){
      clearHover();return;
    }
    const p=screenPoint(e);
    setHoveredLabel(view.contains(p)?findLabel(view.toImage(p)):null);
  }
  function highlight(g){
    const sh=shapeFor(ctx,g),margin=g.style.border/2+5/scale;
    ctx.save();ctx.setLineDash([4/scale,3/scale]);ctx.lineWidth=3/scale;ctx.strokeStyle='#FFFFFF';
    shapePath(ctx,g.center,sh,margin);ctx.stroke();
    ctx.lineWidth=1.8/scale;ctx.strokeStyle='#3478EF';ctx.stroke();ctx.restore();
  }
  function candidate(g,target){
    const center=target?target.center:g.end;
    let points;
    if(g.type==='label')return {center:g.start,kind:g.kind,value:g.value,style:g.style,arrow:null};
    if(g.origin){
      // Inverso: el usuario parte del contenedor y termina en la punta.
      // Al invertir la ruta, el renderizador recibe siempre punta -> centro.
      points=g.type==='straight'?[g.end,center]:[...g.points].reverse();
      if(g.type==='curve'&&G.distance(points[points.length-1],center)>1e-8)points.push(center);
    }else{
      points=g.type==='straight'?[g.start,center]:[...g.points];
      if(g.type==='curve'&&G.distance(points[points.length-1],center)>1e-8)points.push(center);
    }
    const path=g.type==='curve'?G.curvePath(points,g.smooth,g.units):points;
    return {center,kind:target?target.kind:g.kind,value:target?target.value:g.value,style:target?target.style:g.style,arrow:{type:g.type,path}};
  }
  // La superficie de Canvas permanece del tamaño del viewport, no de la imagen ampliada.
  // El zoom/pan sólo cambia esta transformación: el modelo conserva coordenadas originales.
  function setupCanvas(reset=false){
    const w=Math.max(1,workspace.clientWidth),h=Math.max(1,workspace.clientHeight);
    if((view.w!==w||view.h!==h)&&pointers.size)resetPointers();
    if(image){
      if(reset===true){view.setImage(image.width,image.height,w,h);referenceScale=view.scale;}
      else view.resize(w,h);
    }else view.resize(w,h);
    const dpr=Math.min(window.devicePixelRatio||1,3);
    canvas.style.width=w+'px';canvas.style.height=h+'px';
    const bw=Math.max(1,Math.round(w*dpr)),bh=Math.max(1,Math.round(h*dpr));
    if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
    viewChanged();
  }
  function checkerPattern(){
    const themeKey=document.documentElement.dataset.theme;
    if(!checker||checkerTheme!==themeKey){
      const tile=document.createElement('canvas');tile.width=16;tile.height=16;
      const c=tile.getContext('2d');
      c.fillStyle=themeKey==='dark'?'#474a50':'#dce1e7';c.fillRect(0,0,16,16);
      c.fillStyle=themeKey==='dark'?'#34373d':'#f8fafc';c.fillRect(0,0,8,8);c.fillRect(8,8,8,8);
      checker=tile;checkerTheme=themeKey;
    }
    return ctx.createPattern(checker,'repeat');
  }
  function render(){
    const dx=canvas.width/view.w,dy=canvas.height/view.h;
    ctx.setTransform(dx,0,0,dy,0,0);ctx.clearRect(0,0,view.w,view.h);
    if(!image)return;
    const l=Math.max(0,view.x),top=Math.max(0,view.y),r=Math.min(view.w,view.x+image.width*scale),b=Math.min(view.h,view.y+image.height*scale);
    if(r>l&&b>top){ctx.fillStyle=checkerPattern();ctx.fillRect(l,top,r-l,b-top);}
    ctx.save();
    ctx.setTransform(dx*scale,0,0,dy*scale,dx*view.x,dy*view.y);
    ctx.beginPath();ctx.rect(0,0,image.width,image.height);ctx.clip();
    ctx.drawImage(image.bitmap,0,0);
    for(const group of model.groups)for(const arrow of group.arrows)drawArrow(ctx,group,arrow);
    if(gesture){
      const target=gesture.origin||(gesture.type==='label'?null:findLabel(gesture.end,7/scale)),c=candidate(gesture,target);
      if(c.arrow)drawArrow(ctx,c,c.arrow);
      if(!target)drawLabel(ctx,c);
      for(const group of model.groups)drawLabel(ctx,group);
      if(target)highlight(target);
    }else{
      for(const group of model.groups)drawLabel(ctx,group);
      if(pending){if(pending.arrow)drawArrow(ctx,pending,pending.arrow);drawLabel(ctx,pending);}
      else if(hoveredLabel&&model.groups.includes(hoveredLabel))highlight(hoveredLabel);
    }
    ctx.restore();
  }
  function requestRender(){if(!renderFrame)renderFrame=requestAnimationFrame(()=>{renderFrame=0;render();});}
  function zoomUI(){
    $('zoom-actual').textContent=image?((scale*100<1?(scale*100).toFixed(1):Math.round(scale*100))+'%'):'—';
    for(const id of ['zoom-out','zoom-in','zoom-actual','zoom-fit'])$(id).disabled=busy||!image;
    if(image&&!busy){$('zoom-out').disabled=scale<=view.minScale+1e-8;$('zoom-in').disabled=scale>=view.maxScale-1e-8;}
  }
  function viewChanged(){clearHover();scale=view.scale;zoomUI();requestRender();}
  function zoomCenter(next){if(!image||busy||pending)return;if(gesture)cancelGesture();view.transform(next,{x:view.w/2,y:view.h/2});viewChanged();}
  $('zoom-out').addEventListener('click',()=>zoomCenter(scale/1.25));
  $('zoom-in').addEventListener('click',()=>zoomCenter(scale*1.25));
  $('zoom-actual').addEventListener('click',()=>zoomCenter(1));
  $('zoom-fit').addEventListener('click',()=>{if(!image||busy||pending)return;if(gesture)cancelGesture();view.fit();viewChanged();});
  if('ResizeObserver' in window)new ResizeObserver(()=>setupCanvas()).observe(workspace);
  else window.addEventListener('resize',()=>setupCanvas());
  function updateUI(){
    $('undo').disabled=busy||!model.canUndo;$('clear').disabled=busy||!model.canUndo;$('export').disabled=busy||!image;$('open').disabled=busy;$('drop-open').disabled=busy;
    for(const item of ['hand','straight','curve','label'])$('tool-'+item).disabled=busy;
    $('about').disabled=busy;$('add-number').disabled=busy;
    $('theme-trigger').disabled=busy;$('language-trigger').disabled=busy;if(busy){clearHover();closeMenu();}
    $('count').textContent=model.labelCount+' '+t(model.labelCount===1?'anotación':'anotaciones')+' · '+model.arrowCount+' '+t(model.arrowCount===1?'flecha':'flechas');
    $('image-info').textContent=image?image.name:t('Sin imagen cargada');$('image-info').title=$('image-info').textContent;
    $('image-size').textContent=image?image.width+' × '+image.height+' px':'';
    syncMode();zoomUI();
  }
  function screenPoint(e){
    const r=canvas.getBoundingClientRect();
    return {x:e.clientX-r.left,y:e.clientY-r.top};
  }
  function point(e){
    const p=view.toImage(screenPoint(e));
    return {x:clamp(p.x,0,image.width),y:clamp(p.y,0,image.height)};
  }
  function appendPoint(g,p,force=false){
    g.end=p;
    if(g.type==='curve'&&(force||G.distance(g.points[g.points.length-1],p)>.65*g.units)){
      if(G.distance(g.points[g.points.length-1],p)>1e-8)g.points.push(p);
      // Limita la memoria de gestos extremadamente largos, sin perder los extremos.
      if(g.points.length>12000)g.points=G.simplify(g.points,1.2*g.units);
    }
  }
  // Gestos: una entrada dibuja; dos contactos táctiles cancelan el borrador
  // y navegan. Después de un pellizco, el dedo restante sólo desplaza.
  function touchPair(){
    const touches=[...pointers.entries()].filter(([,p])=>p.type==='touch');
    return touches.length>=2?touches.slice(0,2):null;
  }
  function pairMetrics(pair){
    const a=pair[0][1],b=pair[1][1];
    return {mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  function startMulti(){
    const pair=touchPair();if(!pair)return false;
    gesture=null;const m=pairMetrics(pair);
    navigation={kind:'multi',mid:m.mid,distance:m.distance,ids:pair.map(([id])=>id)};
    updateCursor();requestRender();return true;
  }
  function startPan(id,p){
    gesture=null;navigation={kind:'pan',id,last:{x:p.x,y:p.y}};updateCursor();requestRender();
  }
  function resetPointers(){
    clearHover();gesture=null;navigation=null;pointers.clear();spaceHeld=false;updateCursor();requestRender();
  }
  canvas.addEventListener('pointerdown',e=>{
    clearHover();
    if(!image||busy||pending||confirmDialog.open||aboutDialog.open)return;
    if(e.pointerType!=='touch'&&e.button!==0&&e.button!==1)return;
    const p=screenPoint(e);p.type=e.pointerType||'mouse';
    pointers.set(e.pointerId,p);
    if(e.pointerType!=='touch')canvas.focus({preventScroll:true});
    e.preventDefault();try{canvas.setPointerCapture(e.pointerId);}catch(_){}
    if(startMulti())return;
    if(gesture||navigation||pointers.size>1)return;
    if(tool==='hand'||spaceHeld||e.button===1){startPan(e.pointerId,p);return;}
    if(!view.contains(p))return;
    const start=point(e);
    gesture={type:tool,start,end:start,points:[start],kind:mode,value:defaultValue(mode),origin:tool==='label'?null:findLabel(start),style:scaledStyle(style,1/referenceScale),smooth:style.smooth,units:1/scale,pointerId:e.pointerId};requestRender();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId)){updateHover(e);return;}
    if(busy)return;
    const p=screenPoint(e);p.type=pointers.get(e.pointerId).type;pointers.set(e.pointerId,p);
    if(navigation){
      if(navigation.kind==='multi'){
        const pair=navigation.ids.map(id=>[id,pointers.get(id)]);
        if(pair.every(([,v])=>v)){
          const m=pairMetrics(pair);view.transform(scale*m.distance/navigation.distance,navigation.mid,m.mid);
          navigation.mid=m.mid;navigation.distance=m.distance;viewChanged();
        }
      }else if(navigation.id===e.pointerId){
        view.pan(p.x-navigation.last.x,p.y-navigation.last.y);navigation.last={x:p.x,y:p.y};viewChanged();
      }
      return;
    }
    if(!gesture||gesture.pointerId!==e.pointerId)return;
    const events=e.getCoalescedEvents?.()||[];
    for(const sample of events.length?events:[e])appendPoint(gesture,point(sample));
    appendPoint(gesture,point(e));requestRender();
  });
  function cancelGesture(){gesture=null;requestRender();}
  function finishNavigation(id){
    if(!navigation)return false;
    if(navigation.kind==='pan'&&navigation.id!==id)return true;
    if(startMulti())return true;
    const next=[...pointers.entries()].find(([,p])=>p.type==='touch')||[...pointers.entries()][0];
    if(next){startPan(next[0],next[1]);return true;}
    navigation=null;updateCursor();return true;
  }
  function endPointer(e,cancelled=false){
    if(!pointers.has(e.pointerId))return;
    if(!cancelled&&navigation&&navigation.kind==='pan'&&navigation.id===e.pointerId){
      const p=screenPoint(e);view.pan(p.x-navigation.last.x,p.y-navigation.last.y);viewChanged();
    }
    pointers.delete(e.pointerId);
    if(finishNavigation(e.pointerId))return;
    if(!gesture||gesture.pointerId!==e.pointerId)return;
    const g=gesture;gesture=null;
    if(cancelled||busy){requestRender();return;}
    appendPoint(g,point(e),true);
    if(g.type==='label'){
      if(G.distance(g.start,g.end)*scale>6){requestRender();return;}
      openAnnotation(candidate(g,null));return;
    }
    if(G.distance(g.start,g.end)*scale<5&&g.type==='straight'){requestRender();return;}
    const target=g.origin||findLabel(g.end,7/scale),c=candidate(g,target);
    if(G.pathLength(c.arrow.path)*scale<5){requestRender();return;}
    if(target){
      if(!validArrow(ctx,target,c.arrow)){requestRender();toast('La flecha es demasiado corta para esa anotación.');return;}
      model.addArrow(target,c.arrow);requestRender();updateUI();return;
    }
    openAnnotation(c);
  }
  canvas.addEventListener('pointerleave',clearHover);
  canvas.addEventListener('pointercancel',e=>{clearHover();endPointer(e,true);});
  canvas.addEventListener('lostpointercapture',e=>endPointer(e,true));
  canvas.addEventListener('pointerup',e=>endPointer(e));
  canvas.addEventListener('wheel',e=>{
    if(!image||busy||pending)return;
    e.preventDefault();if(gesture)cancelGesture();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?view.h:1);
    view.transform(scale*Math.exp(-clamp(delta,-500,500)*.002),screenPoint(e));viewChanged();
  },{passive:false});
  function syncMode(){
    const numeric=mode==='number';
    $('mode-number').checked=numeric;$('mode-text').checked=!numeric;
    $('number-field').hidden=!numeric;$('text-field').hidden=numeric;
    $('number').disabled=!numeric;$('number').required=numeric;
    $('annotation-text').disabled=numeric||busy;$('annotation-text').required=!numeric;
    $('number').disabled=!numeric||busy;$('mode-number').disabled=busy;$('mode-text').disabled=busy;
    drawPreview();
  }
  function focusModeField(){
    const field=mode==='number'?$('number'):$('annotation-text');field.focus();field.select();
  }
  function refreshPending(){
    if(!pending)return;
    pending.kind=mode;
    if(mode==='number'){
      const n=$('number').valueAsNumber;
      pending.value=Number.isSafeInteger(n)&&n>=0&&n<Number.MAX_SAFE_INTEGER?n:model.nextNumber();
    }else pending.value=$('annotation-text').value;
    $('number-error').hidden=true;render();
  }
  function openAnnotation(c){
    pending=c;
    $('number').value=model.nextNumber();$('annotation-text').value=model.lastText();
    syncMode();refreshPending();numberDialog.showModal();focusModeField();
  }
  function changeMode(kind){
    if(busy)return;
    mode=kind;
    try{localStorage.setItem(MODE_KEY,mode);}catch(_){toast('No se pudo guardar el tipo de anotación.');}
    syncMode();refreshPending();if(numberDialog.open)focusModeField();
  }
  $('mode-number').addEventListener('change',()=>changeMode('number'));
  $('mode-text').addEventListener('change',()=>changeMode('text'));
  $('number').addEventListener('input',refreshPending);
  $('annotation-text').addEventListener('input',refreshPending);
  $('number-form').addEventListener('submit',e=>{
    e.preventDefault();if(!pending||busy)return;
    const v=mode==='number'?$('number').valueAsNumber:$('annotation-text').value.trim();
    if(mode==='number'&&(!Number.isSafeInteger(v)||v<0||v>=Number.MAX_SAFE_INTEGER))return;
    if(mode==='text'&&!v){localized($('number-error'),'Escribe un texto para la anotación.');$('number-error').hidden=false;return;}
    pending.kind=mode;pending.value=v;
    const sh=shapeFor(ctx,pending);
    if(sh.hx*2+pending.style.border>image.width||sh.hy*2+pending.style.border>image.height){
      localized($('number-error'),'La anotación es más grande que la imagen. Reduce el texto o el tamaño de fuente.');$('number-error').hidden=false;render();return;
    }
    if(pending.arrow&&!validArrow(ctx,pending,pending.arrow)){
      localized($('number-error'),'La flecha es demasiado corta para ese contenedor. Reduce el contenido o cancela y arrastra más lejos.');$('number-error').hidden=false;render();return;
    }
    model.addGroup(pending.center,pending.kind,pending.value,pending.style,pending.arrow);
    pending=null;numberDialog.close();render();updateUI();
  });
  $('cancel-number').addEventListener('click',()=>{if(!busy)numberDialog.close();});
  numberDialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  numberDialog.addEventListener('close',()=>{if(!numberDialog.open){pending=null;render();}});
  function confirmAction(title,message,button){
    localized($('confirm-title'),title);localized($('confirm-text'),message);localized($('confirm-yes'),button);
    confirmDialog.returnValue='cancel';
    return new Promise(resolve=>{confirmDialog.addEventListener('close',()=>resolve(confirmDialog.returnValue==='yes'),{once:true});confirmDialog.showModal();});
  }
  function undo(){if(busy||pending||gesture||!model.canUndo)return;clearHover();model.undo();updateUI();render();}
  $('undo').addEventListener('click',undo);
  $('clear').addEventListener('click',async()=>{
    if(busy||!model.canUndo||pending)return;
    busy=true;updateUI();
    try{if(await confirmAction('Limpiar anotaciones','Se eliminarán todas las flechas y anotaciones de esta imagen. La numeración y el último texto se reiniciarán.','Limpiar')){model.reset();cancelGesture();}}
    finally{busy=false;updateUI();render();}
  });

  // Formatos y exportación: se conserva la lógica validada por el usuario en V1.
  function formatOf(bytes){
    const at=(i,s)=>Array.from(s).every((ch,j)=>bytes[i+j]===ch.charCodeAt(0));
    if(bytes.length>=8&&bytes[0]===137&&at(1,'PNG')&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10)return 'image/png';
    if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
    if(bytes.length>=12&&at(0,'RIFF')&&at(8,'WEBP'))return 'image/webp';return null;
  }
  function animated(bytes,mime){
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),tag=i=>String.fromCharCode(...bytes.subarray(i,i+4));
    if(mime==='image/png')for(let i=8;i+12<=bytes.length;){const size=v.getUint32(i);if(tag(i+4)==='acTL')return true;if(tag(i+4)==='IDAT')break;i+=12+size;}
    if(mime==='image/webp')for(let i=12;i+8<=bytes.length;){const name=tag(i),size=v.getUint32(i+4,true);if(name==='ANIM'||name==='ANMF')return true;i+=8+size+(size%2);}
    return false;
  }
  function sameBytes(a,b){if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true;}
  async function decode(file,mime){
    const url=URL.createObjectURL(new Blob([file],{type:mime}));
    try{const bitmap=new Image();bitmap.src=url;await bitmap.decode();if(!bitmap.naturalWidth||!bitmap.naturalHeight)throw Error('Imagen inválida');return bitmap;}
    finally{URL.revokeObjectURL(url);}
  }
  // La numeración pendiente NO bloquea la carga de otra imagen.
  // El estado anterior sólo se modifica tras confirmar el reemplazo.
  async function loadFile(file){
    if(!file||busy||confirmDialog.open)return;
    busy=true;updateUI();
    try{
      const bytes=new Uint8Array(await file.arrayBuffer()),mime=formatOf(bytes);
      if(!mime){toast('Formato no compatible. Utiliza PNG, JPEG o WebP.');return;}
      if(image&&sameBytes(bytes,image.bytes)){toast('Esta imagen ya está cargada. No se ha reemplazado.');return;}
      if(animated(bytes,mime)){toast('No se admiten imágenes animadas. Utiliza una imagen estática.');return;}
      const bitmap=await decode(file,mime);
      if(image&&!await confirmAction('¿Reemplazar imagen?','Se descartarán la imagen actual, todas sus anotaciones, flechas y cualquier edición pendiente. La numeración y el último texto se reiniciarán.','Reemplazar'))return;
      resetPointers();pending=null;if(numberDialog.open)numberDialog.close();if(aboutDialog.open)aboutDialog.close();model.reset();
      image={bitmap,bytes,mime,name:file.name,width:bitmap.naturalWidth,height:bitmap.naturalHeight};
      $('empty').hidden=true;canvas.hidden=false;setupCanvas(true);toast('Imagen cargada.');
    }catch(error){console.error(error);toast('No se pudo abrir la imagen. Comprueba que el archivo sea válido.');}
    finally{busy=false;updateUI();render();}
  }
  function openFile(){if(!busy&&!confirmDialog.open)fileInput.click();}
  $('open').addEventListener('click',openFile);$('drop-open').addEventListener('click',openFile);
  fileInput.addEventListener('change',()=>{const f=fileInput.files[0];fileInput.value='';loadFile(f);});
  // Captura global, incluyendo laterales, dock y el diálogo modal de numeración.
  let dragDepth=0;
  const fileDrag=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
  function showDrop(on){
    const active=(numberDialog.open||aboutDialog.open)&&!confirmDialog.open;
    $('drop-overlay').hidden=!on||active;
    numberDialog.classList.toggle('drag-file',on&&numberDialog.open&&!confirmDialog.open);
    aboutDialog.classList.toggle('drag-file',on&&aboutDialog.open&&!confirmDialog.open);
    numberDialog.querySelector('.dialog-drop').hidden=!(on&&active);
  }
  window.addEventListener('dragenter',e=>{
    if(!fileDrag(e))return;e.preventDefault();clearHover();dragDepth++;if(!busy&&!confirmDialog.open)showDrop(true);
  },true);
  window.addEventListener('dragover',e=>{
    if(!fileDrag(e))return;e.preventDefault();const allowed=!busy&&!confirmDialog.open;
    e.dataTransfer.dropEffect=allowed?'copy':'none';if(allowed)showDrop(true);
  },true);
  window.addEventListener('dragleave',e=>{if(!fileDrag(e))return;dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)showDrop(false);},true);
  window.addEventListener('drop',e=>{
    if(!fileDrag(e)&&!e.dataTransfer?.files?.length)return;
    e.preventDefault();dragDepth=0;showDrop(false);
    if(e.dataTransfer.files.length>1){toast('Selecciona una sola imagen a la vez.');return;}
    loadFile(e.dataTransfer.files[0]);
  },true);
  window.addEventListener('blur',()=>{dragDepth=0;showDrop(false);resetPointers();});
  $('export').addEventListener('click',async()=>{
    if(!image||busy||pending)return;busy=true;updateUI();
    try{
      const out=document.createElement('canvas');out.width=image.width;out.height=image.height;
      const c=out.getContext('2d');if(!c)throw Error('Canvas no disponible');
      c.drawImage(image.bitmap,0,0);drawGroups(c,model.groups);
      const blob=await new Promise(resolve=>out.toBlob(resolve,image.mime,.98));
      if(!blob||blob.type!==image.mime)throw Error('No se pudo conservar el formato original');
      const ext=image.mime==='image/jpeg'?(/\.jpeg$/i.test(image.name)?'jpeg':'jpg'):image.mime.split('/')[1];
      const name=image.name.replace(/\.[^.]+$/,'')+'_anotada.'+ext;
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      toast('Imagen exportada · {size} px',{size:image.width+' × '+image.height});out.width=out.height=1;
    }catch(error){console.error(error);toast('No se pudo exportar en el formato y tamaño originales.');}
    finally{busy=false;updateUI();}
  });
  document.addEventListener('keydown',e=>{
    if(numberDialog.open||confirmDialog.open||aboutDialog.open)return;
    if(e.key==='Escape'&&activeMenu){e.preventDefault();closeMenu(true);return;}
    if(e.key==='Escape'){if(gesture||navigation)resetPointers();else showSettings(false);return;}
    if(e.target.matches?.('input, textarea, select, [contenteditable]'))return;
    if(e.code==='Space'||e.key===' '){
      if(e.target.matches?.('button'))return;
      e.preventDefault();clearHover();spaceHeld=true;updateCursor();
      if(gesture&&pointers.has(gesture.pointerId))startPan(gesture.pointerId,pointers.get(gesture.pointerId));
      return;
    }
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();}
    else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){e.preventDefault();openFile();}
    else if(!e.ctrlKey&&!e.metaKey&&!e.altKey){
      if(e.key.toLowerCase()==='r')setTool('straight');
      else if(e.key.toLowerCase()==='c')setTool('curve');
      else if(e.key.toLowerCase()==='a')setTool('label');
      else if(e.key.toLowerCase()==='h')setTool('hand');
      else if(e.key==='+'||e.key==='=')zoomCenter(scale*1.25);
      else if(e.key==='-')zoomCenter(scale/1.25);
      else if(e.key==='0'&&image){view.fit();viewChanged();}
    }
  });
  document.addEventListener('keyup',e=>{if(e.code==='Space'||e.key===' '){spaceHeld=false;updateCursor();}});
  makeFields();syncStyle();syncMode();applyTheme();applyLanguage();setupCanvas();
  // Ajusta el diálogo si el teclado reduce el viewport visual en móviles.
  if(window.visualViewport){
    const resizeDialog=()=>document.documentElement.style.setProperty('--visual-height',window.visualViewport.height+'px');
    window.visualViewport.addEventListener('resize',resizeDialog);resizeDialog();
  }
  if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
      const notifyUpdate=()=>toast('Hay una actualización disponible. Exporta tu trabajo y cierra todas las ventanas de la aplicación para actualizar.');
      if(reg.waiting&&navigator.serviceWorker.controller)notifyUpdate();
      reg.addEventListener('updatefound',()=>{
        const worker=reg.installing;
        if(worker)worker.addEventListener('statechange',()=>{
          if(worker.state==='installed'&&navigator.serviceWorker.controller)notifyUpdate();
        });
      });
    }).catch(error=>console.warn('PWA:',error));
  }
})();
