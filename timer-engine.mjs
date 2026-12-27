// Monotonic laptop time. A confirmed stop is stamped at estimated second-hand landing.
const STOP_CONFIRMATION_MS={touch:0,responsive:140,balanced:275,strict:425};
export class TimerEngine {
  constructor(onSolve=()=>{}){
    this.onSolve=onSolve;this.stopProfile='strict';this.reset();
  }
  setStopProfile(profile='strict'){
    this.stopProfile=Object.hasOwn(STOP_CONFIRMATION_MS,profile)?profile:'balanced';
  }
  feed(left,right,{now,leftSince,rightSince}={}){
    if(this.manual)return;
    this.left=Boolean(left);this.right=Boolean(right);
    const checked=(value,enabled)=>enabled&&Number.isFinite(now)&&Number.isFinite(value)&&value<=now&&now-value<=800?value:null;
    this.leftSince=checked(leftSince,this.left);
    this.rightSince=checked(rightSince,this.right);
  }
  // Inspection runs independently of arming so both hands can rest during it.
  start(now,stamp=null,manual=false){
    if(this.inspectionEnabled && this.inspectAt===null){
      this.reset();
      this.inspectAt=now;
      this.inspectStamp=stamp;
      return;
    }
    const elapsed=this.inspectAt===null?0:
      stamp!==null && this.inspectStamp!==null?stamp-this.inspectStamp:now-this.inspectAt;
    this.penalty=elapsed>=17000?'DNF':elapsed>=15000?'+2':'';
    this.inspectAt=this.inspectStamp=null;
    this.manual=manual;
    this.startedAt=now;
    this.touchStart=stamp;
    this.phase='running';
    this.lastMs=0;
    this.holdAt=this.releaseAt=this.stopAt=this.stopConfirmAt=null;
  }
  reset(){
    this.inspectAt=this.inspectStamp=null;
    this.penalty='';
    this.phase='idle';this.left=false;this.right=false;
    this.leftSince=null;this.rightSince=null;
    this.touchStart=null;this.holdAt=null;this.releaseAt=null;this.stopAt=null;this.stopConfirmAt=null;
    this.rearmAt=null;this.startedAt=null;this.lastMs=0;this.manual=false;
  }
  manualToggle(now){
    if(this.phase==='running'){
      const ms=Math.max(0,now-this.startedAt);
      this.lastMs=ms;this.phase='stopped';this.manual=false;
      this.stopAt=this.stopConfirmAt=null;
      this.onSolve(ms);return;
    }
    if(['stopped','idle','arming','ready'].includes(this.phase)){
      this.start(now,null,true);
    }
  }
  cancelTouch(){
    this.feed(false,false);
    if(this.phase!=='running')this.reset();
  }
  // Keep the display on the laptop clock. Measure the final interval between
  // phone events so varying network delays don't change the saved solve.
  touch(left,right,stamp,now){
    if(this.manual)return;
    this.feed(left,right);
    if(this.phase==='ready'&&!left&&!right){
      this.start(now,stamp);
    }else if(this.phase==='running'&&this.touchStart!==null&&left&&right&&stamp>this.touchStart){
      this.lastMs=stamp-this.touchStart;
      this.phase='stopped';
      this.rearmAt=null;
      this.onSolve(this.lastMs);
    }else this.update(now);
  }
  update(now){
    const both=this.left&&this.right;
    if(this.phase==='idle'){
      if(both){this.holdAt=now;this.phase='arming';}
    }else if(this.phase==='arming'){
      if(!both){this.holdAt=null;this.phase='idle';}
      else if(now-this.holdAt>=(this.stopProfile==='touch'?(this.touchHold??350):600)){this.phase='ready';this.releaseAt=null;}
    }else if(this.phase==='ready'){
      if(!this.left&&!this.right){
        if(this.releaseAt===null)this.releaseAt=now;
        if(now-this.releaseAt>=100){
          this.start(this.releaseAt);
        }
      }else this.releaseAt=null;
    }else if(this.phase==='running'){
      this.lastMs=Math.max(0,now-this.startedAt);
      if(this.stopProfile!=='touch'&&!this.manual&&both&&this.lastMs>450){
        if(this.stopConfirmAt===null){
          this.stopConfirmAt=now;
          const leftAt=this.leftSince??now;
          const rightAt=this.rightSince??now;
          this.stopAt=Math.max(this.startedAt+400,Math.min(now,Math.max(leftAt,rightAt)));
        }
        if(now-this.stopConfirmAt>=STOP_CONFIRMATION_MS[this.stopProfile]){
          this.lastMs=Math.max(400,this.stopAt-this.startedAt);
          this.phase='stopped';this.rearmAt=null;this.onSolve(this.lastMs);
        }
      }else{this.stopAt=null;this.stopConfirmAt=null;}
    }else if(this.phase==='stopped'){
      if(!this.left&&!this.right){
        if(this.rearmAt===null)this.rearmAt=now;
        if(this.stopProfile==='touch'||now-this.rearmAt>=250)this.phase='idle';
      }else this.rearmAt=null;
    }
    return this.phase;
  }
  elapsed(now){
    if(this.phase==='running'&&this.startedAt!==null){
      // Freeze on the first credible both-hands placement during confirmation.
      // If the placement is rejected, resume the live clock automatically.
      if(this.stopConfirmAt!==null&&this.stopAt!==null)
        return Math.max(0,this.stopAt-this.startedAt);
      return Math.max(0,now-this.startedAt);
    }
    return this.lastMs;
  }
}
