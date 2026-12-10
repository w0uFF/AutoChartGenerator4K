const lines = value => Object.freeze(value.split("|"));
const beat = (id, fx, enAsk, enReply, frAsk, frReply) => Object.freeze({
  id, fx:Object.freeze(fx),
  en:Object.freeze([lines(enAsk),lines(enReply)]),
  fr:Object.freeze([lines(frAsk),lines(frReply)])
});

// Each row is a premise. Any reply in that row fits either opening.
export const RIVAL_DIALOGUE = Object.freeze({
  lead:Object.freeze([
    beat("stool",["tap"], "Winner gets the tall mic stool?|Can we play for the tall stool?", "Sure. I brought a booster cushion.|You’re on. No standing on tails.|Okay. Loser gets the squeaky stool.", "On joue pour le grand tabouret du micro ?|Le grand tabouret pour le gagnant ?", "Ça marche. J’ai pris un coussin.|D’accord. Pas debout sur la queue.|D’accord. Le perdant prend celui qui grince."),
    beat("count-in",[null,"tap"], "Who gets to count the band in?|One song to pick our band leader?", "Winner counts. I only know up to four.|Deal. Five is where I get stuck.|Winner counts. The rest of us bark.", "Qui donne le départ au groupe ?|Un morceau pour choisir le chef du groupe ?", "Le gagnant compte. Moi, j’arrive à quatre.|Marché conclu. Après quatre, je bloque.|Le gagnant compte. Nous, on aboie."),
    beat("rug",["rustle"], "Let’s play for the front-stage rug.|A duel for the good rug?", "Deal. It’s my best place to nap.|Only if I can keep the sunny corner.|Okay. First, shake the crumbs off.", "On joue pour le tapis devant la scène.|Un duel pour le bon tapis ?", "Ça marche. C’est mon coin sieste préféré.|Si je peux garder le coin au soleil.|D’accord. Secoue les miettes d’abord."),
    beat("solo",[null,"clink"], "Can my paws have the first solo?|One song to pick who solos first?", "Fair. My left paw wants a word.|Deal. My right paw’s been practicing.|Okay. The other paws can clap.", "Mes pattes peuvent jouer le premier solo ?|Un morceau pour choisir qui joue le solo ?", "D’accord. Ma patte gauche a son mot à dire.|Ma patte droite s’est entraînée.|D’accord. Les autres pattes applaudiront."),
    beat("bow",["tap"], "Winner gets the sparkly bow tie?|Can we play for that glittery bow tie?", "Deal. My tail needs a fancy outfit.|You’re on. I hope it fits my ears.|Okay. I wore it backwards last time.", "Le nœud papillon brillant pour le gagnant ?|On joue pour ce nœud qui brille ?", "Ça marche. Ma queue veut être chic.|D’accord. J’espère qu’il passe sur mes oreilles.|Je l’avais mis à l’envers la dernière fois."),
    beat("encore",[null,"tap"], "Let’s see who picks the encore.|One duel to choose our last song?", "Deal. Please not the bath song.|You’re on. The crowd likes a good howl.|Okay. Just don’t pick the vacuum song.", "On joue pour choisir le rappel.|Un duel pour choisir le dernier morceau ?", "D’accord. Mais pas la chanson du bain.|Ça marche. Le public adore quand on hurle.|D’accord. Mais pas la chanson de l’aspi.")
  ]),
  missing:Object.freeze([
    beat("echo",["clink"], "My bowl just echoed.|Why does my bowl sound hollow?", "Mine too. Not even a crumb.|Try barking in it. Still no snacks.|I checked twice. Empty both times.", "Ma gamelle fait de l’écho.|Pourquoi ma gamelle sonne creux ?", "La mienne aussi. Pas une miette.|Aboie dedans. Toujours rien à manger.|J’ai regardé deux fois. Toujours vide."),
    beat("bag",["rustle"], "Why won’t the snack bag rattle?|I shook the bag. Not a sound.", "Only the bag showed up for rehearsal.|That was my favorite instrument.|Maybe the kibble took a day off.", "Pourquoi le sac de croquettes ne fait plus de bruit ?|J’ai secoué le sac. Pas un bruit.", "Le sac est venu répéter tout seul.|C’était mon instrument préféré.|Les croquettes ont pris un jour de congé."),
    beat("pocket",["rustle"], "Got any kibble in your pocket?|Check your pocket. Any snacks?", "One bead. It’s from my collar.|Lint. I’m not that hungry yet.|Nothing. Do dogs even get pockets?", "T’as des croquettes dans ta poche ?|Regarde dans ta poche. Des friandises ?", "Une perle. Elle vient de mon collier.|Des peluches. J’ai pas faim à ce point.|Rien. On a des poches, nous ?"),
    beat("mat",["rustle"], "I looked under the snack mat.|Any kibble hiding under the mat?", "Just my old tennis ball.|No. The mat’s had a better lunch.|Nope. I did find three of my hairs.", "J’ai regardé sous le tapis des gamelles.|Des croquettes cachées sous le tapis ?", "Juste ma vieille balle de tennis.|Non. Le tapis a mieux mangé que nous.|Non. J’ai retrouvé trois de mes poils."),
    beat("jar",["clink"], "Who emptied the treat jar?|The treat jar’s empty. Where did the lid go?", "Not me. I can’t open the lid.|I can only reach the bottom shelf.|I heard it clink, but I saw nobody.", "Qui a vidé le bocal à friandises ?|Le bocal est vide. Même le couvercle a disparu.", "Pas moi. J’arrive pas à l’ouvrir.|J’atteins à peine l’étagère du bas.|J’ai entendu le bocal. J’ai vu personne."),
    beat("reserve",["clink"], "Tell me there’s emergency kibble.|Do we still have the backup snacks?", "The backup bowl needs a backup.|I checked. We’re down to one biscuit crumb.|No. I saved the spoon, though.", "Dis-moi qu’il reste des croquettes de secours.|On a encore les friandises de secours ?", "Il faut un secours pour la gamelle de secours.|Il reste une miette de biscuit.|Non. Mais j’ai gardé la cuillère.")
  ]),
  signal:Object.freeze([
    beat("floor",["thud"], "The bowls are empty. Feel that beat?|No kibble left. Feel that thumping?", "Yeah. I felt it through my paws.|My claws are tapping by themselves.|Even my tail can count that one.", "Les gamelles sont vides. Tu sens ce rythme ?|Plus de croquettes. Tu sens les boums ?", "Oui. Je le sens jusque dans mes pattes.|Mes griffes tapent toutes seules.|Même ma queue arrive à le suivre."),
    beat("collar",[null,"clink"], "Empty bowls. Is that beat your collar?|No kibble. Collar making that beat again?", "Nope. Mine goes jingle, not boom.|My collar can’t go that low.|I took mine off. Still hear it?", "Gamelles vides. Ce rythme, c’est ton collier ?|Plus de croquettes. C’est ton collier que j’entends ?", "Non. Le mien fait ding, pas boum.|Mon collier ne fait pas les graves.|J’ai enlevé le mien. Tu l’entends encore ?"),
    beat("window",["thud"], "Kibble gone. That beat came from outside, right?|No kibble. That beat was outside, wasn’t it?", "Yep. The window rattled on the bass.|I checked the drums. Nobody there.|That’s not our rehearsal track.", "Plus de croquettes. Ce rythme venait de dehors, non ?|Plus rien à manger. Ce rythme venait du jardin ?", "Oui. La vitre a vibré sur les basses.|J’ai regardé la batterie. Personne.|C’est pas notre musique de répétition."),
    beat("crumb",["clink","thud"], "Not a crumb left. Hear that beat?|Still no kibble. What’s that beat?", "I do. It shook the bowl.|It’s not me. My tummy sounds different.|Yeah. On the count where the bowl tipped.", "Plus une miette. T’entends ce rythme ?|Toujours pas de croquettes. C’est quoi ce rythme ?", "Oui. La gamelle a tremblé.|Pas moi. Mon ventre fait un autre bruit.|Oui. Au moment où la gamelle a basculé."),
    beat("cupboard",["rustle","thud"], "Empty kibble cupboard. Then that odd beat.|The kibble’s gone. You heard that beat too?", "I heard it too. Twice.|Yeah. Not a beat I recognize.|I thought someone dropped the bass drum.", "Placard à croquettes vide. Puis ce rythme bizarre.|Plus de croquettes. T’as entendu ce rythme aussi ?", "Je l’ai entendu aussi. Deux fois.|Oui. Je reconnais pas ce rythme.|J’ai cru qu’on avait lâché la grosse caisse."),
    beat("ears",["thud"], "No kibble, and that beat won’t stop.|Still no kibble. There’s that beat again.", "Both ears up. I hear it.|I hear it even with one ear folded.|It keeps coming back on four.", "Plus de croquettes, et ce rythme n’arrête pas.|Toujours pas de croquettes. Revoilà ce rythme.", "Les deux oreilles en l’air. Je l’entends.|Même avec une oreille pliée, je l’entends.|Ça revient à chaque quatrième temps.")
  ]),
  follow:Object.freeze([
    beat("door",["thud"], "That beat’s louder by the door.|The sound’s coming from the hallway.", "Then we take that door after the song.|Got it. Song first, sniff patrol second.|Finish the chorus. I’ll watch the door.", "Le rythme est plus fort près de la porte.|Le bruit vient du couloir.", "Alors on prend cette porte après le morceau.|Le morceau d’abord. La patrouille après.|Finis le refrain. Je surveille la porte."),
    beat("backstage",["thud","tap"], "The sound’s moving backstage.|Whatever’s making that beat just moved.", "One song. Then we follow it.|Let’s keep playing. I’ve got an ear on it.|After the chorus. I remember the way.", "Le bruit se déplace en coulisses.|Le rythme a changé de place.", "Un morceau. Puis on suit le bruit.|On continue. Je garde une oreille dessus.|Après le refrain. Je connais le chemin."),
    beat("ears-point",["thud"], "My ears keep pointing left.|My left ear says the beat is that way.", "We’ll check left after the song.|Good. Mine’s pointing left too.|Tell it to hold that thought till the encore.", "Mes oreilles pointent à gauche.|Mon oreille gauche dit que ça vient de là.", "On regarde à gauche après le morceau.|Bien. La mienne aussi pointe à gauche.|Dis-lui d’attendre la fin du morceau."),
    beat("not-drums",["tap","thud"], "That’s not our drummer’s beat.|Our drum kit didn’t make that sound.", "Nope. Let’s find it after our song.|Definitely not. I know our drummer’s mistakes.|Right. It didn’t even come from the stage.", "C’est pas le rythme de notre batteur.|Ce bruit vient pas de notre batterie.", "Non. On va voir après le morceau.|Non. Je connais les ratés de notre batteur.|Non. Ça venait même pas de la scène."),
    beat("paw-print",["rustle","thud"], "Crumbs by the door. The sound’s there, too.|The sound came from that trail of crumbs.", "Good spot. We’ll follow them next.|Then we know where to look after the song.|Leave the trail. No tasting the clues.", "Des miettes près de la porte. Et le bruit aussi.|Le bruit venait de la piste de miettes.", "Bien vu. On suivra la piste après.|On sait où chercher après le morceau.|Laisse la piste. On goûte pas aux indices."),
    beat("count-footsteps",["thud","tap"], "That sound keeps getting closer.|The next thump was even louder.", "Stay together. We finish the song first.|I heard it. One chorus, then we go.|Ready when you are. Keep your ears up.", "Le bruit se rapproche.|Le dernier boum était encore plus fort.", "On reste ensemble. On finit le morceau d’abord.|Je l’ai entendu. Un refrain, puis on y va.|Je suis prêt. Garde les oreilles en l’air.")
  ]),
  together:Object.freeze([
    beat("sniff-patrol",["tap"], "Last duel. Then we find the kibble together?|One more duel, then kibble patrol together?", "Together. I’m on sniff patrol.|Deal. We take turns sniffing.|Together. No running ahead this time.", "Dernier duel, puis on cherche les croquettes ensemble ?|Encore un duel, puis on renifle la piste ensemble ?", "Ensemble. Je m’occupe de la piste.|Ça marche. On renifle chacun notre tour.|Ensemble. Cette fois, pars pas devant."),
    beat("ears-and-nose",["clink"], "One last song, then we track the kibble together.|One more, then we follow the kibble trail together.", "Deal. Your nose, my ears.|Together. If we get lost, we bark.|You sniff. I’ll listen for the beat.", "Un dernier morceau, puis on suit la piste ensemble.|Encore un morceau, puis on cherche les croquettes ensemble.", "D’accord. Ton nez, mes oreilles.|Ensemble. Si on se perd, on aboie.|Tu renifles. J’écoute le rythme."),
    beat("paws-shake",["tap","clink"], "Paw shake? Last duel, then kibble hunt together.|Shake on it? One last song, then kibble patrol together.", "Paw shake. Watch the claws.|Deal. I washed this paw. I think.|Shake on it. We’ll bring an empty bowl.", "On se serre la patte ? Dernier duel, puis on cherche ensemble.|Patte serrée ? Un dernier morceau, puis on part ensemble.", "Patte serrée. Attention aux griffes.|D’accord. J’ai lavé cette patte. Je crois.|Marché conclu. On emporte une gamelle vide."),
    beat("bowl-rescue",["clink"], "One more duel. Then we rescue the kibble together.|Let’s play one more, then get the kibble back together.", "Together. Bring the big bowl.|I’m in. I’ll carry the spare bowl.|Good. My bowl’s had a very long day.", "Encore un duel. Puis on sauve les croquettes ensemble.|On en joue un dernier, puis on récupère les croquettes ensemble.", "Ensemble. Prends la grande gamelle.|J’en suis. Je prends celle de secours.|Bien. Ma gamelle a eu une longue journée."),
    beat("no-tabs",["tap"], "Last song as rivals. Then kibble hunting together.|One last song, then we find the kibble together.", "Together. Our bowls can’t wait.|Agreed. After this song, same team.|After this one, we follow the beat as a pack.", "Dernier morceau en rivaux. Puis on cherche les croquettes ensemble.|On en joue un de plus, puis on cherche ensemble.", "Ensemble. Nos gamelles peuvent plus attendre.|D’accord. Après ce morceau, même équipe.|Après ça, on suit le rythme en meute."),
    beat("carry",["rustle","tap"], "One song. Then we bring the kibble back together.|Last song before we fetch the kibble together.", "Deal. I’ll bring the snack bag.|Together. It’s too much for one mouth.|And nobody eats the clues on the way.", "Un morceau. Puis on ramène les croquettes ensemble.|Dernier morceau, puis on va chercher les croquettes ensemble.", "D’accord. Je prends le sac à friandises.|Ensemble. Une gueule, ça suffit pas.|Et personne ne mange les indices en route.")
  ])
});

function hashText(value) {
  let result = 2166136261;
  for (const char of value) result = Math.imul(result ^ char.codePointAt(0),16777619) >>> 0;
  result=Math.imul(result ^ result>>>16,0x85ebca6b);
  result=Math.imul(result ^ result>>>13,0xc2b2ae35);
  return (result ^ result>>>16)>>>0;
}

export function rivalStoryBeat(index,last) {
  const follow=Math.max(2,Math.ceil(last*.72));
  const evidence=Math.max(1,Math.floor(last*.5));
  if (index === 0) return {phase:"lead",slot:0};
  if (index >= last) return {phase:"together",slot:index-last};
  if (index >= follow) return {phase:"follow",slot:index-follow};
  if (index >= evidence) return {phase:"signal",slot:index-evidence};
  return {phase:"missing",slot:index-1};
}

export function pickRivalExchange(phase,slot,seed,language) {
  const pool = RIVAL_DIALOGUE[phase];
  const locale = typeof language==="string"?language.toLowerCase().split(/[-_]/u,1)[0]:"en";
  if (!pool || !["en","fr"].includes(locale)) return null;
  const offset = hashText(seed+"|"+phase) % pool.length;
  const entry = pool[(offset+slot)%pool.length];
  const [asks,replies] = entry[locale];
  const variant = (hashText(seed+"|"+entry.id+"|variants") + Math.floor(slot/pool.length))>>>0;
  const pair=variant%(asks.length*replies.length);
  return {id:entry.id, quotes:[asks[pair%asks.length],replies[Math.floor(pair/asks.length)]],effects:entry.fx};
}

export function rivalBubbleDuration(text,lang) {
  let wordCount;
  try {
    wordCount = Array.from(new Intl.Segmenter(lang||"en",{granularity:"word"}).segment(text)).filter(part=>part.isWordLike).length;
  } catch {
    wordCount = text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  }
  const glyphs=Array.from(text).length;
  return Math.min(3250,Math.max(1250,Math.ceil(Math.max(340+wordCount*205,420+glyphs*27)/50)*50));
}

export function rivalComicTiming(quotes,lang) {
  const ask=410, reply=ask+rivalBubbleDuration(quotes[0],lang);
  const clear=reply+rivalBubbleDuration(quotes[1],lang);
  return {ask,reply,clear,end:clear+470};
}
