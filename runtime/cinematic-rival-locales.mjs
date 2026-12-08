const lines = value => value.trim().split("\n");
const english = lines(`
I brought a drum.
That’s your food bowl.
I polished my lucky paws.
Then why are they so sticky?
One song. Winner gets a snack.
Can we call it a tie and eat now?
Found the beat. It was under my ear.
Look under the other one for the bass.
My paws are set to turbo.
Oops. One’s set to tap dance.
That’s my lucky bandana.
It’s on backwards. Extra luck!
They call this the quiet part.
Not if you drop the snack tin.
I’m never dropping the beat.
Good. You already dropped your pick.
Four paws each. One beat together.
Does the tail count? Mine’s ready too.
Pack, count us in.
Not on the snack tin again!
Everyone ready? Stay on the beat.
Even the dog with two left paws?
We’ve got each other’s backs.
Good. Someone’s got my bandana.
Winner leads the band!
Deal. Loser packs the cables.
I call lead guitar!
You said that about the last sandwich.
Winner gets the front mic.
Great. Mine always smells like dog.
Did the lights just clap back?
Even the bulbs have rhythm now.
Did you hear that rumble?
Wasn’t my belly this time.
Why’s the treat bowl humming?
Finally. A snack with good timing.
Something’s off. Will you play beside me?
Any time. Even if I lose.
Whatever that sound is, we face it together.
Same band, remember? Count us in.
If the lights go, follow my count.
I’ve got you. One, two…
`);
const subtitles = {
fr: lines(`
J’ai apporté un tambour.
C’est ta gamelle.
J’ai lustré mes pattes porte-bonheur.
Alors pourquoi elles collent ?
Un morceau. Le gagnant a une friandise.
On peut faire match nul et manger ?
J’ai trouvé le rythme. Sous mon oreille.
Cherche la basse sous l’autre.
Mes pattes sont en mode turbo.
Oups. Y en a une en mode claquettes.
C’est mon bandana porte-bonheur.
Il est à l’envers. Double dose de chance !
C’est le passage calme.
Sauf si tu fais tomber la boîte à friandises.
Je vais pas lâcher le rythme.
Tant mieux. T’as déjà lâché ton médiator.
Quatre pattes chacun. Un seul rythme.
La queue compte ? La mienne est prête aussi.
La meute, donnez le départ.
Pas sur la boîte à friandises, encore !
Tout le monde est prêt ? Gardez le rythme.
Même le chien aux deux pattes gauches ?
On veille les uns sur les autres.
Tant mieux. Quelqu’un veille sur mon bandana ?
Le gagnant mène le groupe !
Marché conclu. Le perdant range les câbles.
Je prends la guitare solo !
T’as dit pareil pour le dernier sandwich.
Le gagnant a le micro de devant.
Super. Le mien sent toujours le chien.
Les lumières viennent de battre la mesure ?
Même les ampoules ont le rythme, maintenant.
T’as entendu ce grondement ?
Cette fois, c’était pas mon ventre.
Pourquoi la gamelle à friandises vibre ?
Enfin une friandise qui tombe pile au bon moment.
Y a un truc qui cloche. Tu joues à côté de moi ?
Quand tu veux. Même si je perds.
Quel que soit ce bruit, on l’affronte ensemble.
On est du même groupe, non ? Donne le départ.
Si ça s’éteint, suis mon tempo.
Je suis là. Un, deux…
`),
es: lines(`
He traído un tambor.
Ese es tu cuenco.
Me he lustrado las patas de la suerte.
¿Y por qué están tan pegajosas?
Una canción. Quien gane se lleva un premio.
¿Podemos empatar y comer ya?
Encontré el ritmo. Debajo de mi oreja.
Busca el bajo debajo de la otra.
Tengo las patas en modo turbo.
Uy. Una está en modo claqué.
Ese es mi pañuelo de la suerte.
Lo llevas al revés. ¡El doble de suerte!
Esta es la parte tranquila.
No si se te cae la lata de premios.
No pienso perder el ritmo.
Bien. Ya se te cayó la púa.
Cuatro patas cada uno. Un solo ritmo.
¿Cuenta la cola? La mía también está lista.
Manada, marcad la entrada.
¡Otra vez con la lata de premios, no!
¿Todo el mundo listo? Seguid el ritmo.
¿Hasta el perro con dos patas izquierdas?
Nos cubrimos las espaldas.
Bien. Que alguien me cubra el pañuelo.
¡Quien gane dirige la banda!
Trato hecho. Quien pierda recoge los cables.
¡Me pido la guitarra solista!
Eso dijiste del último bocadillo.
Quien gane se queda el micro de delante.
Genial. El mío siempre huele a perro.
¿Las luces acaban de marcar el ritmo?
Hasta las bombillas llevan el compás.
¿Has oído ese estruendo?
Esta vez no era mi barriga.
¿Por qué zumba el cuenco de premios?
Por fin, un premio que llega a tiempo.
Algo no cuadra. ¿Tocas a mi lado?
Cuando quieras. Aunque pierda.
Sea lo que sea ese ruido, vamos juntos.
Somos de la misma banda, ¿no? Marca la entrada.
Si se apagan las luces, sigue mi cuenta.
Estoy contigo. Uno, dos…
`),
de: lines(`
Ich hab eine Trommel mitgebracht.
Das ist dein Futternapf.
Ich hab meine Glückspfoten poliert.
Warum kleben sie dann so?
Ein Song. Wer gewinnt, kriegt ein Leckerli.
Können wir uns einigen und gleich essen?
Hab den Beat gefunden. Unterm Ohr.
Unter dem anderen ist bestimmt der Bass.
Meine Pfoten sind im Turbomodus.
Ups. Eine steht auf Stepptanz.
Das ist mein Glückshalstuch.
Es ist falsch herum. Doppelt Glück!
Das hier ist die leise Stelle.
Nicht, wenn dir die Leckerlidose runterfällt.
Ich verliere nie den Takt.
Gut. Dein Plektrum hast du schon verloren.
Vier Pfoten pro Hund. Ein Beat für alle.
Zählt der Schwanz? Meiner ist auch bereit.
Rudel, zählt uns ein.
Nicht schon wieder auf der Leckerlidose!
Alle bereit? Bleibt im Takt.
Auch der Hund mit zwei linken Pfoten?
Wir passen aufeinander auf.
Gut. Passt auch wer auf mein Halstuch auf?
Wer gewinnt, führt die Band an!
Abgemacht. Wer verliert, räumt die Kabel auf.
Ich spiele Leadgitarre!
Das hast du beim letzten Sandwich auch gesagt.
Wer gewinnt, kriegt das Mikro vorn.
Super. Meins riecht immer nach Hund.
Haben die Lichter gerade mitgeklatscht?
Jetzt haben sogar die Glühbirnen Taktgefühl.
Hast du das Grollen gehört?
Mein Bauch war’s diesmal nicht.
Warum summt der Leckerlinapf?
Endlich kommt ein Leckerli im richtigen Takt.
Hier stimmt was nicht. Spielst du neben mir?
Jederzeit. Auch wenn ich verliere.
Was das auch war, wir stellen uns dem zusammen.
Eine Band, schon vergessen? Zähl uns ein.
Geht das Licht aus, hör auf mein Zählen.
Ich bin da. Eins, zwei …
`),
it: lines(`
Ho portato un tamburo.
È la tua ciotola.
Ho lucidato le zampe portafortuna.
Allora perché appiccicano?
Un pezzo. Chi vince si prende un premietto.
Facciamo pari e mangiamo subito?
Ho trovato il ritmo. Era sotto l’orecchio.
Cerca il basso sotto l’altro.
Zampe in modalità turbo.
Ops. Una è in modalità tip tap.
È la mia bandana portafortuna.
È al contrario. Fortuna doppia!
Questa è la parte tranquilla.
Non se ti cade la scatola dei premietti.
Io il ritmo non lo perdo mai.
Bene. Hai già perso il plettro.
Quattro zampe a testa. Un ritmo solo.
La coda conta? La mia è pronta.
Branco, dateci il tempo.
Non con la scatola dei premietti, di nuovo!
Tutti pronti? Tenete il ritmo.
Anche il cane con due zampe sinistre?
Ci guardiamo le spalle.
Bene. Qualcuno mi guarda anche la bandana?
Chi vince guida la band!
Affare fatto. Chi perde sistema i cavi.
Io voglio la chitarra solista!
L’hai detto anche per l’ultimo panino.
Chi vince si prende il microfono davanti.
Ottimo. Il mio sa sempre di cane.
Le luci hanno appena battuto il tempo?
Ora anche le lampadine hanno ritmo.
Hai sentito quel brontolio?
Stavolta non era la mia pancia.
Perché ronza la ciotola dei premietti?
Finalmente un premietto che arriva a tempo.
C’è qualcosa che non va. Suoni al mio fianco?
Quando vuoi. Anche se perdo.
Qualunque cosa sia quel rumore, la affrontiamo insieme.
Siamo nella stessa band, ricordi? Dacci il tempo.
Se si spengono le luci, segui il mio conto.
Ci sono. Uno, due…
`),
pt: lines(`
Trouxe um tambor.
Isso é sua tigela.
Lustrei minhas patas da sorte.
Então por que estão pegajosas?
Uma música. Quem ganhar leva um petisco.
Dá pra empatar e comer logo?
Achei o ritmo. Tava debaixo da minha orelha.
Procura o baixo debaixo da outra.
Minhas patas estão no modo turbo.
Ops. Uma tá no modo sapateado.
Essa é minha bandana da sorte.
Tá ao contrário. Sorte em dobro!
Essa é a parte mais quieta.
Não se você derrubar a lata de petiscos.
Eu nunca perco o ritmo.
Ainda bem. Você já perdeu a palheta.
Quatro patas pra cada um. Um ritmo só.
O rabo conta? O meu tá pronto também.
Matilha, dá a contagem.
Na lata de petiscos de novo, não!
Todo mundo pronto? Não saiam do ritmo.
Até o cão com duas patas esquerdas?
A gente cuida um do outro.
Ótimo. Alguém cuida da minha bandana?
Quem ganhar lidera a banda!
Fechado. Quem perder guarda os cabos.
Eu quero a guitarra solo!
Você disse isso do último sanduíche.
Quem ganhar fica com o microfone da frente.
Boa. O meu sempre cheira a cachorro.
As luzes acabaram de bater no ritmo?
Até as lâmpadas têm ritmo agora.
Você ouviu esse estrondo?
Dessa vez não foi minha barriga.
Por que a tigela de petiscos tá zumbindo?
Finalmente um petisco que chega no ritmo.
Tem algo errado. Toca do meu lado?
Quando quiser. Mesmo se eu perder.
Seja lá que barulho foi esse, vamos encarar juntos.
Somos da mesma banda, lembra? Dá a contagem.
Se a luz apagar, segue minha contagem.
Tô com você. Um, dois…
`),
zh: lines(`
我带了面鼓。
那是你的饭碗。
我把幸运爪擦亮了。
那怎么还黏糊糊的？
比一首。赢的有零食。
能不能算平手，现在就吃？
找到节拍了！藏在耳朵底下。
看看另一只耳朵下面有没有贝斯。
我的爪子开了涡轮。
哎呀，有一只开成踢踏舞了。
那是我的幸运头巾。
戴反了。好运翻倍！
这段叫安静段。
你别把零食罐摔了就行。
我绝不会丢拍。
很好，你已经丢了拨片。
每只狗四个爪，全队一个拍。
尾巴算吗？我的也准备好了。
伙伴们，给我们打个拍子。
别又敲零食罐！
都准备好了吗？跟上节拍。
那只顺拐的狗也算吗？
咱们互相照应。
好啊，那谁照应一下我的头巾？
谁赢谁当队长！
成交。输的收线。
我要弹主音吉他！
最后一个三明治你也是这么抢的。
赢的用最前面的麦克风。
太好了。我的总有股狗味。
刚才灯光是在跟着打拍子吗？
现在连灯泡都有节奏感了。
你听见轰隆声了吗？
这回不是我肚子响。
零食碗怎么在嗡嗡响？
终于有个踩准节拍的零食了。
有点不对劲。你能在我旁边演奏吗？
随时都行，输了也行。
不管那声音是什么，我们一起面对。
咱们是一支乐队，记得吧？数拍吧。
要是灯灭了，就跟着我数。
有我在。一、二……
`),
ja: lines(`
ドラム持ってきたよ。
それ、ごはんのお皿だよ。
ラッキーな肉球を磨いたよ。
じゃあ、なんでベタベタなの？
一曲勝負。勝ったらおやつ。
引き分けってことにして、今食べない？
ビート見つけた。耳の下にあったよ。
もう片方の下にベースもあるかも。
足はターボモードだよ。
あれ、一本だけタップダンスだ。
それ、ぼくのラッキーバンダナ。
逆さまだよ。ラッキー２倍だね！
ここは静かなパートだよ。
おやつの缶を落とさなければね。
絶対にリズムは落とさないぞ。
いいね。ピックはもう落としたけど。
一匹に四つの足。みんなで一つのビート。
しっぽも数える？ ぼくのも準備できてるよ。
みんな、カウントお願い。
またおやつの缶でやるのはナシね！
準備いい？ ビートから外れないで。
足がもつれる子も？
みんなで支え合おう。
じゃあ、ぼくのバンダナも頼むよ。
勝った方がバンドのリーダー！
決まり。負けた方がケーブルを片付ける。
リードギターはもらった！
最後のサンドイッチの時もそう言ってたね。
勝った方が前のマイクね。
やった。ぼくのはいつも犬くさいんだ。
今、照明がリズムに合わせて光った？
ついに電球までノリノリだね。
今のゴロゴロ、聞こえた？
今回はぼくのお腹じゃないよ。
おやつのお皿がブーンって鳴ってる。
やっといいタイミングでおやつが来たね。
何か変だよ。隣で演奏してくれる？
いつでも。負けたっていいよ。
どんな音だろうと、みんなで立ち向かおう。
同じバンドだもんね。カウントお願い。
明かりが消えたら、ぼくのカウントを聞いて。
任せて。いち、に……
`),
ko: lines(`
북 가져왔어.
그거 네 밥그릇이잖아.
행운의 발을 반짝반짝 닦았어.
그런데 왜 이렇게 끈적해?
한 곡 승부야. 이긴 쪽이 간식 먹기.
비긴 걸로 하고 지금 먹으면 안 돼?
박자 찾았어. 내 귀 밑에 있더라.
반대쪽 귀 밑엔 베이스가 있겠다.
내 발에 터보를 켰어.
앗, 한쪽 발은 탭댄스 모드네.
그거 내 행운의 반다나야.
거꾸로 썼어. 행운도 두 배!
여긴 조용한 부분이야.
간식 통 떨어뜨리면 아니고.
난 절대 박자를 놓치지 않아.
좋아. 기타 피크는 벌써 놓쳤더라.
발은 네 개씩, 박자는 하나로.
꼬리도 쳐 줘? 내 꼬리도 준비됐어.
얘들아, 시작 박자 세어 줘.
또 간식 통으로 치진 마!
다들 준비됐어? 박자 놓치지 마.
발이 자꾸 꼬이는 강아지도?
우린 서로 지켜 주는 거야.
좋아. 내 반다나도 누가 좀 지켜 줘.
이긴 쪽이 밴드 리더야!
좋아. 진 쪽이 케이블 정리하기.
리드 기타는 내 거!
마지막 샌드위치 때도 그랬잖아.
이긴 쪽이 앞 마이크 쓰기.
좋아. 내 건 맨날 개 냄새가 나.
방금 조명이 박자를 맞춘 거야?
이젠 전구도 리듬을 타네.
방금 그 우르릉 소리 들었어?
이번엔 내 배에서 난 소리 아니야.
간식 그릇이 왜 윙윙거리지?
드디어 박자 맞춰 오는 간식이네.
뭔가 이상해. 내 옆에서 연주해 줄래?
언제든지. 내가 져도 괜찮아.
무슨 소리든 같이 맞서자.
우리 같은 밴드잖아. 박자 세어 줘.
불이 꺼지면 내가 세는 박자를 따라와.
내가 있잖아. 하나, 둘…
`),
ru: lines(`
Я принёс барабан.
Это твоя миска.
Я начистил лапы на удачу.
Тогда почему они липкие?
Одна песня. Победителю — вкусняшка.
А можно ничью и поесть прямо сейчас?
Нашёл ритм. Под ухом был.
Под другим поищи бас.
Мои лапы в турборежиме.
Ой. Одна в режиме чечётки.
Это моя бандана на удачу.
Она задом наперёд. Вдвое больше удачи!
Это тихая часть.
Если не уронишь банку с вкусняшками.
Я ни за что не собьюсь с ритма.
Отлично. Медиатор ты уже уронил.
У каждого четыре лапы. Ритм один на всех.
А хвост считается? Мой тоже готов.
Стая, отсчитайте нам вступление.
Только не стучи опять по банке!
Все готовы? Не сбивайтесь с ритма.
Даже пёс с двумя левыми лапами?
Мы прикрываем друг друга.
Отлично. Кто-нибудь прикроет мою бандану?
Кто победит, тот поведёт группу!
Договорились. Проигравший сматывает провода.
Соло-гитара моя!
С последним бутербродом ты так же сказал.
Кто победит, тому микрофон впереди.
Отлично. Мой всегда пахнет псиной.
Это лампы сейчас отбили ритм?
Теперь даже лампочки в такт мигают.
Слышал этот грохот?
В этот раз не мой живот.
Почему миска с вкусняшками гудит?
Наконец-то вкусняшка в такт.
Что-то не так. Сыграешь рядом со мной?
В любое время. Даже если проиграю.
Что бы это ни было, встретим вместе.
Мы же одна группа, помнишь? Дай отсчёт.
Если свет погаснет, слушай мой отсчёт.
Я рядом. Раз, два…
`)
};

const indices=new Map(english.map((line,index)=>[line,index]));

export function rivalSubtitle(english,lang){
  const locale=typeof lang==="string"?lang.toLowerCase().split(/[-_]/u,1)[0]:"";
  return (Object.hasOwn(subtitles,locale)?subtitles[locale][indices.get(english)]:undefined)??english;
}
