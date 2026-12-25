/* Modelo de grupos: contenedores de número o texto, con o sin flechas. */
'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AnnotationModel=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  class AnnotationModel{
    constructor(){this.reset();}
    reset(){this.groups=[];this.history=[];this.nextId=1;}
    nextNumber(){
      for(let i=this.groups.length-1;i>=0;i--)if(this.groups[i].kind==='number')
        return Math.min(Number.MAX_SAFE_INTEGER-1,this.groups[i].value+1);
      return 1;
    }
    lastText(){
      for(let i=this.groups.length-1;i>=0;i--)if(this.groups[i].kind==='text')return this.groups[i].value;
      return '';
    }
    addGroup(center,kind,value,style,arrow=null){
      const group={id:this.nextId++,center:{...center},kind,value,style:{...style},standalone:!arrow,arrows:arrow?[arrow]:[]};
      this.groups.push(group);
      this.history.push({id:group.id,action:arrow?'arrow':'label'});
      return group;
    }
    addArrow(group,arrow){
      if(!this.groups.includes(group))return false;
      group.arrows.push(arrow);this.history.push({id:group.id,action:'arrow'});return true;
    }
    undo(){
      const entry=this.history.pop();if(!entry)return false;
      const i=this.groups.findIndex(g=>g.id===entry.id);if(i<0)return false;
      const g=this.groups[i];
      if(entry.action==='label')this.groups.splice(i,1);
      else {g.arrows.pop();if(!g.arrows.length&&!g.standalone)this.groups.splice(i,1);}
      return true;
    }
    get canUndo(){return this.history.length>0;}
    get arrowCount(){return this.groups.reduce((sum,g)=>sum+g.arrows.length,0);}
    get labelCount(){return this.groups.length;}
  }
  return AnnotationModel;
});
