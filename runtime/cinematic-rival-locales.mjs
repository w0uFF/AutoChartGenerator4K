const lines = value => value.trim().split("\n");
const english = lines(`
One song for the band’s lead spot?
You’re on. We can split the snacks after.
Let’s play for the front mic.
Deal. Whoever wins has to count us in.
You take the first verse. I’ll take the chorus.
Then we’ll see who gets to lead the band.
Did you finish the kibble backstage?
No. I was saving mine for after the song.
My bowl’s empty. Yours too?
Yep. I was hoping you’d brought extra.
I looked all over for the snack bag.
I found the bag. It’s the snacks that are missing.
Even the spare bowls are empty.
Ours too. Wait… do you hear that beat?
All that kibble, and not one crumb left.
I heard a low beat before it went quiet.
The cupboard was full before rehearsal.
Then that low beat started. Did you hear it too?
That beat is getting louder.
Let’s finish this song, then find where it’s coming from.
That sound wasn’t part of our song.
No. It came from outside. We should look together.
Someone’s taking our kibble. One last round?
Deal. Then we follow that sound together.
One more song as rivals?
One more. After that, we find the kibble together.
One last duel. Then we find the missing kibble.
Together. I’ve got a good nose. You’ve got good ears.
`);
const subtitles = {
fr: lines(`
Un morceau pour savoir qui mène le groupe ?
Ça marche. On partage les friandises après.
On joue pour le micro de devant ?
Marché conclu. Le gagnant donnera le départ.
Prends le premier couplet. Je prends le refrain.
On verra ensuite qui mène le groupe.
T’as fini les croquettes en coulisses ?
Non. Je gardais ma part pour après le morceau.
Ma gamelle est vide. La tienne aussi ?
Ouais. J’espérais que t’en avais apporté en plus.
J’ai cherché le sac de friandises partout.
J’ai trouvé le sac. C’est les friandises qui manquent.
Même les gamelles de réserve sont vides.
Les nôtres aussi. Attends… t’entends ce rythme ?
Toutes ces croquettes, et pas une miette.
J’ai entendu un rythme sourd avant que ça se taise.
Le placard était plein avant la répétition.
Puis ce rythme sourd a commencé. Tu l’as entendu aussi ?
Ce rythme est de plus en plus fort.
On finit le morceau, puis on cherche d’où ça vient.
Ce bruit ne faisait pas partie de notre morceau.
Non. Ça venait de dehors. On devrait regarder ensemble.
On nous pique nos croquettes. Une dernière manche ?
Marché conclu. Après, on suit ce bruit ensemble.
Encore un morceau en rivaux ?
Un dernier. Après, on cherche les croquettes ensemble.
Un dernier duel. Après, on retrouve les croquettes.
Ensemble. J’ai du flair, toi tu as l’ouïe fine.
`),
es: lines(`
¿Una canción para ver quién lidera la banda?
Vale. Luego nos repartimos los premios.
¿Tocamos por el micro de delante?
Trato hecho. Quien gane nos da la entrada.
Tú toca la primera estrofa. Yo me encargo del estribillo.
Luego veremos quién lidera la banda.
¿Te acabaste las croquetas de detrás del escenario?
No. Me guardaba las mías para después de la canción.
Mi cuenco está vacío. ¿El tuyo también?
Sí. Esperaba que hubieras traído más.
He buscado la bolsa de premios por todas partes.
Yo encontré la bolsa. Lo que falta son los premios.
Hasta los cuencos de reserva están vacíos.
Los nuestros también. Espera… ¿oyes ese ritmo?
Tantas croquetas y no queda ni una miga.
Oí un ritmo grave justo antes de que todo se callara.
El armario estaba lleno antes del ensayo.
Luego empezó ese ritmo grave. ¿Tú también lo oíste?
Ese ritmo suena cada vez más fuerte.
Acabemos la canción y luego busquemos de dónde viene.
Ese ruido no era parte de nuestra canción.
No. Venía de fuera. Vamos a mirar juntos.
Alguien se lleva nuestras croquetas. ¿Una última ronda?
Trato hecho. Luego seguimos ese ruido juntos.
¿Una canción más como rivales?
Una más. Luego buscamos juntos las croquetas.
Un último duelo. Luego buscamos las croquetas.
Juntos. Yo tengo buen olfato. Tú tienes buen oído.
`),
de: lines(`
Ein Song um den Platz vorne in der Band?
Abgemacht. Danach teilen wir die Leckerlis.
Spielen wir um das Mikro vorne?
Abgemacht. Wer gewinnt, zählt uns ein.
Du spielst die erste Strophe. Ich nehme den Refrain.
Dann sehen wir, wer die Band anführt.
Hast du das Trockenfutter hinter der Bühne aufgefressen?
Nein. Ich wollte meins erst nach dem Lied fressen.
Mein Napf ist leer. Deiner auch?
Ja. Ich hatte gehofft, du hättest noch was dabei.
Ich hab überall nach der Leckerlitüte gesucht.
Die Tüte hab ich gefunden. Die Leckerlis fehlen.
Sogar die Ersatznäpfe sind leer.
Unsere auch. Warte … hörst du den Beat?
Das ganze Futter ist weg. Kein Krümel übrig.
Ich hab einen dumpfen Beat gehört, bevor es still wurde.
Vor der Probe war der Schrank noch voll.
Dann kam dieser dumpfe Beat. Hast du ihn auch gehört?
Der Beat wird immer lauter.
Wir spielen zu Ende und schauen dann, woher er kommt.
Das Geräusch gehörte nicht zu unserem Lied.
Nein. Es kam von draußen. Gehen wir zusammen nachsehen.
Jemand klaut unser Futter. Noch eine letzte Runde?
Abgemacht. Danach folgen wir zusammen dem Geräusch.
Noch ein Lied als Rivalen?
Ein letztes. Danach suchen wir zusammen das Futter.
Ein letztes Duell. Dann suchen wir das Futter.
Zusammen. Ich habe eine gute Nase. Du hast gute Ohren.
`),
it: lines(`
Un pezzo per decidere chi guida la band?
Ci sto. Dopo ci dividiamo i premietti.
Suoniamo per il microfono davanti?
Affare fatto. Chi vince dà il via.
Prendi la prima strofa. Io faccio il ritornello.
Poi vediamo chi guiderà la band.
Hai finito le crocchette dietro le quinte?
No. Tenevo le mie per dopo il pezzo.
La mia ciotola è vuota. Anche la tua?
Sì. Speravo che ne avessi portate altre.
Ho cercato dappertutto il sacchetto dei premietti.
Il sacchetto l’ho trovato. Sono i premietti che mancano.
Anche le ciotole di scorta sono vuote.
Anche le nostre. Aspetta… senti quel ritmo?
Tutte quelle crocchette, e neanche una briciola.
Ho sentito un ritmo cupo prima che tornasse il silenzio.
L’armadietto era pieno prima delle prove.
Poi è partito quel ritmo cupo. L’hai sentito anche tu?
Quel ritmo si sente sempre più forte.
Finiamo il pezzo, poi cerchiamo da dove viene.
Quel rumore non faceva parte del nostro pezzo.
No. Veniva da fuori. Andiamo a vedere insieme.
Qualcuno ci ruba le crocchette. Un ultimo round?
Affare fatto. Poi seguiamo quel rumore insieme.
Un altro pezzo da rivali?
L’ultimo. Poi cerchiamo insieme le crocchette.
Un ultimo duello. Poi cerchiamo le crocchette.
Insieme. Io ho un buon naso. Tu hai un buon orecchio.
`),
pt: lines(`
Uma música pra decidir quem lidera a banda?
Fechado. Depois a gente divide os petiscos.
Vamos tocar pelo microfone da frente?
Combinado. Quem ganhar dá a contagem.
Você toca a primeira estrofe. Eu pego o refrão.
Aí a gente vê quem vai liderar a banda.
Você comeu toda a ração nos bastidores?
Não. Guardei a minha pra depois da música.
Meu pote tá vazio. O seu também?
Tá. Eu tava torcendo pra você ter trazido mais.
Procurei o saco de petiscos por todo lado.
Eu achei o saco. O que sumiu foram os petiscos.
Até os potes de reserva estão vazios.
Os nossos também. Pera… tá ouvindo essa batida?
Tinha tanta ração, e agora não tem nem farelo.
Ouvi uma batida grave antes de tudo ficar quieto.
O armário tava cheio antes do ensaio.
Aí começou aquela batida grave. Você ouviu também?
A batida tá ficando mais alta.
Vamos terminar a música e depois ver de onde ela vem.
Esse barulho não fazia parte da nossa música.
Não. Veio lá de fora. Vamos olhar juntos.
Alguém tá levando a nossa ração. Uma última rodada?
Fechado. Depois a gente segue esse barulho junto.
Mais uma música como rivais?
Só mais uma. Depois a gente procura a ração junto.
Um último duelo. Depois a gente procura a ração.
Juntos. Eu tenho um bom faro. Você tem um bom ouvido.
`),
zh: lines(`
比一首，看看谁来领队？
好啊，演完我们平分零食。
比一场，赢的用前面的麦克风？
说定了。赢的人数拍开场。
你来第一段，我来副歌。
然后再看看谁来带乐队。
后台的狗粮是你吃完的吗？
没有，我那份还想留到演完呢。
我的碗空了。你的也是？
是啊，还指望你多带了点呢。
我到处找那袋零食。
袋子我找到了。是里面的零食不见了。
连备用的碗都空了。
我们的也是。等等……你听见那个节拍了吗？
那么多狗粮，连一点渣都没剩。
安静下来之前，我听到一阵低低的节拍。
排练前，柜子明明还是满的。
后来那低低的节拍就响了。你也听见了？
那个节拍越来越响了。
先把这首演完，再去看看声音从哪儿来。
刚才那个声音可不在我们这首歌里。
对，是外面传来的。一起去看看吧。
有人在偷我们的狗粮。再比最后一轮？
说定了。然后我们一起顺着声音找过去。
再当一首歌的对手？
最后一首。然后一起找狗粮。
最后比一场。然后我们去找丢掉的狗粮。
一起去。我鼻子灵，你耳朵尖。
`),
ja: lines(`
一曲勝負で、バンドのリーダーを決めない？
いいよ。終わったらおやつは半分こね。
勝った方が前のマイクを使うってどう？
決まり。勝った方がカウントを取るんだよ。
最初の節は任せたよ。サビはぼくがやる。
それから誰がバンドを引っ張るか決めよう。
舞台裏のドッグフード、食べちゃった？
ううん。演奏のあとに食べるつもりだったよ。
ぼくの皿、空っぽだ。そっちも？
うん。予備を持ってきてくれたかと思った。
おやつの袋をあちこち探したよ。
袋なら見つけたよ。中のおやつだけないんだ。
予備のお皿まで空っぽだ。
こっちも。待って……あのビート、聞こえる？
あんなにあったのに、かけらも残ってない。
静かになる前に、低いビートが聞こえたよ。
練習前は戸棚にぎっしり入ってたのに。
そのあと低いビートが鳴ったよね。そっちも聞いた？
あのビート、だんだん大きくなってる。
この曲が終わったら、どこから聞こえるか探そう。
今の音、ぼくらの曲には入ってなかったね。
うん、外から聞こえた。一緒に見に行こう。
誰かがぼくらのごはんを取ってる。最後にもう一勝負？
決まり。それから一緒にあの音を追おう。
ライバルとして、あと一曲だけ？
最後の一曲ね。そのあとは一緒にごはんを探そう。
最後に一勝負。それから消えたごはんを探そう。
一緒にね。ぼくは鼻が利く。きみは耳がいい。
`),
ko: lines(`
한 곡으로 누가 밴드를 이끌지 정할까?
좋아. 끝나면 간식은 나눠 먹자.
앞 마이크를 걸고 한 곡 할래?
좋아. 이긴 쪽이 시작 박자 세기다.
첫 소절은 네가 해. 후렴은 내가 맡을게.
그리고 누가 밴드를 이끌지 보자.
무대 뒤에 있던 사료를 네가 다 먹었어?
아니. 내 건 연주 끝나고 먹으려고 뒀어.
내 밥그릇이 비었어. 네 것도?
응. 네가 더 가져왔으면 했는데.
간식 봉지를 사방으로 찾아봤어.
봉지는 내가 찾았어. 안에 든 간식만 없어.
여분의 밥그릇도 전부 비었어.
우리 것도 그래. 잠깐… 저 박자 들려?
그 많던 사료가 한 알도 안 남았어.
조용해지기 전에 낮은 박자 소리가 들렸어.
연습 전엔 찬장이 꽉 차 있었는데.
그러고 낮은 박자가 들렸어. 너도 들었어?
저 박자 소리가 점점 커지고 있어.
이 곡 끝내고 어디서 나는 소린지 찾아보자.
저 소리는 우리 곡에 없었는데.
응, 밖에서 났어. 같이 가 보자.
누가 우리 사료를 가져가고 있어. 마지막 한 판?
좋아. 그다음엔 같이 저 소리를 따라가자.
라이벌로 딱 한 곡 더 할까?
마지막 한 곡. 그리고 같이 사료를 찾자.
마지막 한 판. 그다음엔 사라진 사료를 찾자.
같이 가자. 난 코가 좋고, 넌 귀가 밝잖아.
`),
ru: lines(`
Одна песня решит, кто поведёт группу?
Давай. После песни поделим вкусняшки.
Сыграем за микрофон впереди?
Договорились. Победитель отсчитает вступление.
Первый куплет твой. Я сыграю припев.
А потом решим, кто поведёт группу.
Ты доел корм за сценой?
Нет. Я оставил свой на после концерта.
Моя миска пустая. Твоя тоже?
Ага. Я надеялся, что ты принёс ещё.
Я везде искал пакет с вкусняшками.
Пакет я нашёл. А вкусняшек в нём нет.
Даже запасные миски пустые.
Наши тоже. Погоди… слышишь этот ритм?
Столько корма было, и ни крошки не осталось.
Перед тем как всё стихло, я услышал глухой ритм.
До репетиции шкаф был полный.
Потом зазвучал этот глухой ритм. Ты тоже слышал?
Этот ритм всё громче.
Доиграем песню, а потом узнаем, откуда он.
Этого звука не было в нашей песне.
Нет, он снаружи. Пойдём посмотрим вместе.
Кто-то таскает наш корм. Последний раунд?
Договорились. Потом вместе пойдём на звук.
Ещё одна песня, пока мы соперники?
Последняя. А потом вместе поищем корм.
Последний поединок. Потом поищем пропавший корм.
Вместе. У меня хороший нюх, а у тебя острый слух.
`)
};

export const LEGACY_RIVAL_LINES=Object.freeze(english);
const indices=new Map(LEGACY_RIVAL_LINES.map((line,index)=>[line,index]));

export function rivalSubtitle(english,lang){
  const locale=typeof lang==="string"?lang.toLowerCase().split(/[-_]/u,1)[0]:"";
  return (Object.hasOwn(subtitles,locale)?subtitles[locale][indices.get(english)]:undefined)??english;
}
