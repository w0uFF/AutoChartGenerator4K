export const HIT_SPLASH_SECONDS = 0.18;

export function hitSplashOpacity(hitAt, now) {
  return Math.max(0, Math.min(1, 1 - (now - hitAt) / HIT_SPLASH_SECONDS));
}

export function paintFretSplash(ctx,x,y,radius,color,alpha=1) {
  if(alpha<=0||radius<=0)return;
  ctx.save();
  ctx.globalAlpha=alpha;
  const glow=ctx.createRadialGradient(x,y,0,x,y,radius);
  glow.addColorStop(0,color);
  glow.addColorStop(1,'#0000');
  ctx.fillStyle=glow;
  ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  ctx.restore();
}

export function createFretHitEffects(frets) {
  const lanes=Array(frets).fill(-Infinity);
  let openAt=-Infinity;
  return {
    record(fretsHit,now) {
      if(!Number.isFinite(now))return;
      if(fretsHit.length===0)openAt=now;
      else for(const fret of fretsHit)if(Number.isInteger(fret)&&fret>=0&&fret<frets)lanes[fret]=now;
    },
    opacity(fret,now) {return hitSplashOpacity(lanes[fret]??-Infinity,now);},
    openOpacity(now) {return hitSplashOpacity(openAt,now);}
  };
}
