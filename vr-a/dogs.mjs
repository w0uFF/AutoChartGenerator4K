export const dogs=Object.freeze({
  brahtan:{name:'Brahtan',coat:0x302725,toe:0xb67844},
  torro:{name:'Torro',coat:0x5c4d47,toe:0xe9ded2},
  bloom:{name:'Bloom',coat:0x292d2d,toe:0xbc8063},
  gamine:{name:'Gamine',coat:0x7d7779,toe:0xd9c4a6},
  biscuit:{name:'Biscuit',coat:0xa46e46,toe:0xf2e5d2},
  bleiz:{name:'Bleiz',coat:0xd3cfc6,toe:0xf2ece5,exposure:.52,toeTint:.06,toeExposure:.73},
  siouda:{name:'Siouda',coat:0x6a6367,toe:0xe8c5a6},
  spike:{name:'Spike',coat:0x886141,toe:0x4a3f34},
  billie:{name:'Billie',coat:0x535f68,toe:0x758087}
});
export function pickDog(id,random=Math.random){
  const pool=Object.values(dogs);
  return id==='random'?pool[Math.floor(random()*pool.length)]:Object.hasOwn(dogs,id)?dogs[id]:dogs.brahtan;
}
