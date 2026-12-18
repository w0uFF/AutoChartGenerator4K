// Adapted from Sebastian Böck's SuperFlux reference. See NOTICE-SuperFlux.txt.
const SIZE=2048, HALF=SIZE/2, FPS=100, RATE=22050;
const hann=Float64Array.from({length:SIZE},(_,i)=>(.5-.5*Math.cos(2*Math.PI*i/(SIZE-1))));
const bitrev=new Uint16Array(SIZE);
for(let i=1;i<SIZE;i++)bitrev[i]=(bitrev[i>>1]>>1)|((i&1)*HALF);
const c=Float64Array.from({length:HALF},(_,i)=>Math.cos(-2*Math.PI*i/SIZE));
const s=Float64Array.from({length:HALF},(_,i)=>Math.sin(-2*Math.PI*i/SIZE));
const scaled=Number(2**(1/24));
const edges=new Set([Math.round(440*SIZE/RATE)]);
for(let f=440;f<=10000;){f*=scaled;edges.add(Math.round(f*SIZE/RATE));}
for(let f=440;f>=30;){f/=scaled;edges.add(Math.round(f*SIZE/RATE));}
const bins=[...edges].filter(k=>k<HALF).sort((a,b)=>a-b);
const bands=bins.length-2, lag=Math.max(1,Math.round((HALF-hann.findIndex(x=>x>.5))/(RATE/FPS)));

export function superFlux(pcm,threshold=1.1) {
  if(!(pcm instanceof Float32Array)||!pcm.length)throw Error('Use 22.05 kHz mono PCM');
  const frames=Math.ceil(pcm.length*FPS/RATE), re=new Float64Array(SIZE),im=new Float64Array(SIZE);
  const magnitude=new Float64Array(HALF);
  const recent=Array.from({length:lag+1},()=>new Float32Array(bands));
  const activation=new Float32Array(frames), sums=new Float64Array(frames+1);
  for(let f=0;f<frames;f++){
    im.fill(0);
    const start=Math.trunc(f*RATE/FPS-HALF);
    for(let i=0;i<SIZE;i++){
      const n=pcm[start+i]||0;
      re[bitrev[i]]=Math.trunc(Math.max(-1,Math.min(1,n))*32767)*hann[i]/32767;
    }
    for(let len=2;len<=SIZE;len*=2){
      const h=len>>1,step=SIZE/len;
      for(let i=0;i<SIZE;i+=len)for(let j=0;j<h;j++){
        const a=i+j,b=a+h,k=j*step;
        const x=re[b]*c[k]-im[b]*s[k],y=re[b]*s[k]+im[b]*c[k];
        re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y;
      }
    }
    for(let i=0;i<HALF;i++)magnitude[i]=Math.hypot(re[i],im[i]);
    const now=recent[f%(lag+1)], previous=recent[(f+1)%(lag+1)];
    for(let j=0;j<bands;j++){
      const [a,b,d]=[bins[j],bins[j+1],bins[j+2]];
      let mag=0;
      for(let k=a;k<b;k++)mag+=magnitude[k]*(k-a)/(b-a);
      for(let k=b;k<d;k++)mag+=magnitude[k]*(d-k)/(d-b);
      now[j]=Math.log10(1+mag);
    }
    if(f>=lag)for(let j=0;j<bands;j++){
      const ref=Math.max(previous[j],previous[j-1]??0,previous[j+1]??0);
      activation[f]+=Math.max(0,now[j]-ref);
    }
    sums[f+1]=sums[f]+activation[f];
  }
  const attacks=[];
  for(let i=0;i<frames;i++){
    const strength=activation[i],avg=(sums[i+1]-sums[Math.max(0,i-15)])/16;
    if(strength<avg+threshold)continue;
    let peak=true;
    for(let j=Math.max(0,i-1);j<=Math.min(i+5,frames-1);j++)if(activation[j]>strength){peak=false;break;}
    if(peak)attacks.push({t:i/FPS,strength});
  }
  return attacks;
}
