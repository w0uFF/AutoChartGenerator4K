const ROLES = Object.freeze(["background", "highway", "hud", "notes"]);
const collection = (id,name,tier,genre,description,costs,palette) => Object.freeze({
  id,name,tier,genre,description,
  costs:Object.freeze(Object.fromEntries(ROLES.map((role,i)=>[role,costs[i]]))),
  palette:Object.freeze(palette)
});

export const MEDAL_SHOP_COLLECTIONS = Object.freeze([
  collection("leash-line","Leash Line Garage","easy","Garage rock",
    "Dog bands, amber amp lights, and guitar-pick notes.",
    [24,26,28,30],{surface:["#231d18","#2d231c","#52402b"],rail:"#67513d",edge:"#b68158",hit:"#ffe7b0"}),
  collection("midnight-purr","Midnight Purr Jazz","normal","Jazz",
    "A late-night cat quartet, brass details, and vinyl notes.",
    [27,29,30,33],{surface:["#191823","#21202e","#463d50"],rail:"#5c526b",edge:"#bd9e64",hit:"#fff0ae"}),
  collection("alley-beats","Alley Beats Rooftop","hard","Hip-hop",
    "A rooftop listening session with the alley crew and cassette notes.",
    [30,33,34,38],{surface:["#18192a","#252337","#4c3a54"],rail:"#605472",edge:"#b17c6f",hit:"#f9dfba"}),
  collection("signal-pack","Signal Pack Electro","expert","Electro",
    "The pack after dark, cool backlights, and solid synth-pad notes.",
    [34,37,39,44],{surface:["#132127","#1b2b35","#314954"],rail:"#4b6c77",edge:"#75ac9f",hit:"#c6fff0"})
]);

export const MASTERY_SHOP_COLLECTIONS = Object.freeze([
  Object.freeze({...collection("mastery-beauceron","Brahtan · Brass Buckle",null,"Garage rock","Brahtan’s rehearsal garage: brass buckle notes and amber stage lighting.",[22,28,34,40],{"surface":["#181219","#181219","#645365"],"rail":"#645365","edge":"#ac8473","hit":"#efad75"}),dogId:"beauceron"}),
  Object.freeze({...collection("mastery-staffie","Billie · Brass & Soul",null,"Soul","Billie’s soul club, with brass horn notes and warm stage lights.",[22,28,34,40],{"surface":["#20141a","#20141a","#755761"],"rail":"#755761","edge":"#b98769","hit":"#ffd38d"}),dogId:"staffie"}),
  Object.freeze({...collection("mastery-corgi","Torro · Folkwood",null,"Folk","Torro’s sunroom, its wooden strings and leaf-shaped notes.",[22,28,34,40],{"surface":["#101c19","#101c19","#476754"],"rail":"#476754","edge":"#8ca57b","hit":"#c4e6ac"}),dogId:"corgi"}),
  Object.freeze({...collection("mastery-collie","Bloom · Alpine Bell",null,"Acoustic","Bloom’s alpine room, with bell notes and a still mountain backdrop.",[22,28,34,40],{"surface":["#101c25","#101c25","#526776"],"rail":"#526776","edge":"#a59277","hit":"#f8dfac"}),dogId:"collie"}),
  Object.freeze({...collection("mastery-husky","Gamine · Indie Kite",null,"Indie pop","Gamine’s outdoor stage, with playful kite notes.",[22,28,34,40],{"surface":["#161324","#161324","#67607b"],"rail":"#67607b","edge":"#ad83a1","hit":"#f0b2d8"}),dogId:"husky"}),
  Object.freeze({...collection("mastery-beagle","Biscuit · Snack-Bar Special",null,"Doo-wop","Biscuit’s snack bar, with bone-biscuit notes and diner colors.",[22,28,34,40],{"surface":["#241719","#241719","#835c59"],"rail":"#835c59","edge":"#c6916f","hit":"#ffd096"}),dogId:"beagle"}),
  Object.freeze({...collection("mastery-swiss","Bleiz · Glacier Orchestra",null,"Orchestral","Bleiz’s snow-lit orchestra, with frosted crystal notes.",[22,28,34,40],{"surface":["#111a29","#111a29","#4d6989"],"rail":"#4d6989","edge":"#88a9bd","hit":"#bce7ef"}),dogId:"swiss"}),
  Object.freeze({...collection("mastery-aussie","Siouda · Waveside Synth",null,"Synthwave","Siouda’s waterside synth stage, with wave crests on the notes.",[22,28,34,40],{"surface":["#0f1d2b","#0f1d2b","#4c686f"],"rail":"#4c686f","edge":"#679aaa","hit":"#94e3d5"}),dogId:"aussie"}),
  Object.freeze({...collection("mastery-malinois","Spike · Industrial Pulse",null,"Industrial","Spike’s drum workshop, with bold bolt notes and matte steel lanes.",[22,28,34,40],{"surface":["#15191d","#15191d","#54666b"],"rail":"#54666b","edge":"#978873","hit":"#ffd385"}),dogId:"malinois"}),
]);
export const SHOP_SET_CATALOG = Object.freeze([...MEDAL_SHOP_COLLECTIONS,...MASTERY_SHOP_COLLECTIONS]);
export const medalShopCollection = id => SHOP_SET_CATALOG.find(set=>set.id===id)??null;
export const COLLECTION_SHOP_PRICES = Object.freeze(Object.fromEntries(
  SHOP_SET_CATALOG.flatMap(set=>ROLES.map(role=>[set.id+"-"+role,Object.freeze([set.costs[role],set.tier])]))
));
