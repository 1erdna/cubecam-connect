// Decode UART from the timer cable. No audio is recorded or sent to the page.
export function packet(s){
 const m=/([IACSLR ])(\d{5,6})([\x40-\x76])[\r\n]$/.exec(s);
 if(!m)return null;
 const [,header,digits,sum]=m;
 if([...digits].reduce((n,c)=>n+Number(c),64)!==sum.charCodeAt(0))return null;
 const sec=Number(digits.slice(1,3));
 if(sec>=60)return null;
 return {header,ms:(Number(digits[0])*60+sec)*1000+Number(digits.slice(3).padEnd(3,'0'))};
}
export class Decoder{
 constructor(rate,emit){
  this.width=rate/1200;this.emit=emit;this.peak=0;this.level=false;
  this.states=[0,1].map(()=>({bit:-1,text:''}));
 }
 feed(samples){
  for(const v of samples){
   this.peak=Math.max(.002,this.peak*.9998,Math.abs(v));
   const last=this.level;
   if(v>this.peak*.22)this.level=true;
   if(v< -this.peak*.22)this.level=false;
   for(let i=0;i<2;i++){
    const s=this.states[i],level=Number(this.level)^i;
    if(s.bit<0){
     if(!level&&last!==this.level){s.bit=0;s.next=this.width*1.5;s.byte=0}
    }else if(--s.next<=0){
     s.next+=this.width;
     if(s.bit<8)s.byte|=level<<s.bit++;
     else{
      s.bit=-1;
      if(!level){s.text='';continue}
      s.text=s.text.slice(-10)+String.fromCharCode(s.byte);
      const result=packet(s.text);
      if(result)this.emit(result);
     }
    }
   }
  }
 }
}
if(typeof AudioWorkletProcessor!=='undefined'){
 class Cable extends AudioWorkletProcessor{
  constructor(){super();this.decoder=new Decoder(sampleRate,p=>this.port.postMessage(p))}
  process(inputs){if(inputs[0]?.[0])this.decoder.feed(inputs[0][0]);return true}
 }
 registerProcessor('lab-cable',Cable);
}
