const timing = [
  [7.90, 10.30],
  [10.30, 13.15],
  [13.15, 17.15],
  [17.15, 21.05],
  [21.05, 24.55],
  [26.03, 27.50],
  [27.53, 29.29],
  [38.23, 41.87],
  [41.87, 45.27],
  [45.27, 48.25],
  [48.25, 50.12],
];

const lines = text => text.trim().split("\n");
const subtitleLines = {
  en: lines(`
Hey! That’s our food!
I’ll eat every kibble on Earth!
My alien dish turns music into a tractor beam!
Every beat pulls more kibble into my ship.
Last note? Every bowl on Earth goes empty!
Not my bowl!
Here’s a taste.
His beat runs the beam. We can steal the signal.
Same song. All nine of us. Play it better.
Beat him and the beam shuts off.
Let’s go!
`),
  fr: lines(`
Hé ! C’est notre nourriture !
Je vais manger toutes les croquettes de la Terre !
Mon antenne extraterrestre transforme la musique en rayon aspirateur !
À chaque battement, mon vaisseau aspire encore plus de croquettes.
Dernière note ? Toutes les gamelles de la Terre seront vides !
Pas ma gamelle !
Petit avant-goût.
Son rythme fait marcher le rayon. On peut lui voler le signal.
Même morceau. Tous les neuf. On le joue mieux que lui.
Si on le bat, son rayon s’éteint.
On y va !
`),
  es: lines(`
¡Eh! ¡Esa es nuestra comida!
¡Me comeré todas las croquetas de la Tierra!
¡Mi antena alienígena convierte la música en un rayo tractor!
Con cada golpe de ritmo, mi nave aspira más croquetas.
¿La última nota? ¡Todos los comederos de la Tierra se vacían!
¡Mi cuenco no!
Una pequeña muestra.
Su ritmo controla el rayo. Podemos robarle la señal.
La misma canción. Los nueve. Vamos a tocarla mejor.
Si le ganamos, el rayo se apaga.
¡Vamos!
`),
  de: lines(`
Hey! Das ist unser Futter!
Ich fresse jedes Futterstück auf der Erde!
Meine Alien-Antenne macht aus Musik einen Traktorstrahl!
Mit jedem Schlag zieht mein Schiff mehr Futter an.
Beim letzten Ton? Da ist jeder Napf auf der Erde leer!
Nicht mein Napf!
Hier ein Vorgeschmack.
Sein Beat treibt den Strahl an. Wir können das Signal klauen.
Derselbe Song. Wir alle neun. Spielen wir ihn besser.
Wenn wir ihn schlagen, geht der Strahl aus.
Los geht’s!
`),
  it: lines(`
Ehi! È il nostro cibo!
Mangerò tutte le crocchette della Terra!
La mia parabola aliena trasforma la musica in un raggio traente!
A ogni battito la mia nave risucchia altre crocchette.
L’ultima nota? Tutte le ciotole della Terra si svuotano!
La mia ciotola no!
Ecco un assaggio.
Il suo ritmo alimenta il raggio. Possiamo rubargli il segnale.
Stessa canzone. Tutti e nove. Suoniamola meglio.
Se lo battiamo, il raggio si spegne.
Andiamo!
`),
  pt: lines(`
Ei! Essa comida é nossa!
Vou comer toda a ração da Terra!
Minha antena alienígena transforma música em raio trator!
A cada batida, minha nave suga mais ração.
Última nota? Todas as tigelas da Terra ficam vazias!
Minha tigela, não!
Aqui vai uma amostra.
A batida dele alimenta o raio. Podemos roubar o sinal.
A mesma música. Nós nove. Vamos tocar melhor que ele.
Se a gente vencer, o raio desliga.
Vamos lá!
`),
  zh: lines(`
喂！那是我们的狗粮！
我要吃光地球上所有的狗粮！
我的外星天线能把音乐变成牵引光束！
每一下节拍都会把更多狗粮吸进我的飞船。
最后一个音符？地球上所有的饭碗都会空空如也！
可别动我的饭碗！
先给你们见识一下。
是他的节拍在驱动光束。我们能抢过信号。
同一首歌。我们九个一起，演奏得比他好。
打败他，光束就会关掉。
出发！
`),
  ja: lines(`
おい！ それはぼくらのごはんだ！
地球中のカリカリを一粒残らず食べてやる！
宇宙アンテナで音楽を吸い寄せビームに変えるのさ！
ビートを刻むたびに、カリカリが船に吸い込まれる。
最後の音が鳴ったら、地球中のごはん皿は空っぽだ！
ぼくのお皿はやめて！
ちょっと見せてやろう。
やつのビートがビームを動かしてる。信号を奪えるぞ。
同じ曲を9匹全員で。やつよりうまく演奏しよう。
やつに勝てば、ビームは止まる。
行こう！
`),
  ko: lines(`
야! 그건 우리 밥이야!
지구의 사료를 한 알도 남김없이 다 먹어 주마!
내 외계 안테나로 음악을 흡입 광선으로 바꾸지!
박자에 맞춰 사료가 점점 더 내 우주선으로 빨려 들어와.
마지막 음이 울리면? 지구의 밥그릇은 전부 텅 비는 거야!
내 밥그릇은 안 돼!
맛보기로 보여 주지.
저 녀석의 박자가 광선을 움직여. 신호를 빼앗을 수 있어.
같은 곡이야. 우리 아홉이 모두 모여 더 잘 연주하자.
저 녀석을 이기면 광선은 꺼져.
가자!
`),
  ru: lines(`
Эй! Это наша еда!
Я съем весь сухой корм на Земле, до последнего кусочка!
Моя инопланетная антенна превращает музыку в притягивающий луч!
С каждым ударом в мой корабль затягивает всё больше корма.
Последняя нота? И все миски на Земле опустеют!
Только не моя миска!
Смотрите, как это работает.
Его ритм питает луч. Мы можем перехватить сигнал.
Та же песня. Все девять вместе. Сыграем лучше него.
Победим его, и луч отключится.
Вперёд!
`),
};

export const BOSS_SUBTITLE_CUES = Object.freeze(timing.map(([start,end],i) =>
  Object.freeze({start,end,text:Object.freeze(Object.fromEntries(
    Object.entries(subtitleLines).map(([locale,entries]) => [locale,entries[i]])))})));

export function bossSubtitleAt(time,lang) {
  if(!Number.isFinite(time)||typeof lang!=="string")return "";
  const locale=lang.trim().toLowerCase().split(/[-_]/u,1)[0];
  if(!locale||locale==="off")return "";
  const cue=BOSS_SUBTITLE_CUES.find(row=>time>=row.start&&time<row.end);
  return cue?(Object.hasOwn(cue.text,locale)?cue.text[locale]:cue.text.en):"";
}
