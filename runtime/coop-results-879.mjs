export function coopHumanAwards(rows, roundScoreboard, passed) {
  const board = roundScoreboard(rows.filter(row => !row.bot && !row.ally));
  const best = board.players.find(row => row.place === 1 && row.result);
  return {...board, players:board.players.map(row => {
    const titles = row.titles.filter(title => title !== "MVP");
    if (row === best && passed) titles.unshift("MVP");
    if (row === best && !passed && !titles.length) titles.push("Rhythm Crew");
    return {...row,titles,svp:row === best && !passed};
  })};
}

export function appendCoopResultPlayer(list,row,seat,track,number,dog,motion,passed,appendRoundPlayer) {
  const titles = row.playful
    ? [...row.titles.filter(title => title === "MVP"),"Emotional Support Rhythm",...row.titles.filter(title => title !== "MVP" && title !== "Emotional Support Rhythm")]
    : row.titles;
  appendRoundPlayer(list,{...row,playful:false,titles},seat,track,number,dog,motion,Boolean(row.result) && !passed);
  if (!row.svp) return;
  const badge = list.lastElementChild?.querySelector(".round-player-defeat");
  if (badge) {
    badge.classList.add("round-player-svp");
    badge.textContent = "SVP";
    badge.title = "Best result on your team in a defeat.";
    badge.setAttribute("aria-label",badge.title);
  }
}

function paintRivalPortrait(holder, id, defeated, {frameFor,frameUrl,bossId}) {
  const doc = holder.ownerDocument;
  if (id === bossId) {
    const boss = doc.createElement("span");
    boss.className = "coop-result-rival-boss campaign-boss-sprite";
    holder.append(boss);
    return;
  }
  const fallback = doc.createElement("span");
  fallback.className = "campaign-dog-art";
  fallback.dataset.companionArt = id;
  holder.append(fallback);
  const frame = frameFor(id, defeated);
  if (!frame) return;
  const canvas = doc.createElement("canvas");
  const image = doc.createElement("img");
  canvas.hidden = true;
  image.onload = () => {
    if (!holder.isConnected) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const width = image.naturalWidth / frame.columns, height = image.naturalHeight / frame.rows;
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    context.drawImage(image,frame.col*width,frame.row*height,width,height,0,0,canvas.width,canvas.height);
    canvas.hidden = false;
    fallback.remove();
  };
  holder.append(canvas);
  image.src = frameUrl(frame);
}

export function renderCoopRivalResults(target,rivals,{passed,rivalTitle,frameFor,frameUrl,bossId}) {
  if (!target) return;
  target.hidden = !rivals.length;
  const doc = target.ownerDocument, defeated = Boolean(passed);
  target.classList.add("coop-result-rivals");
  target.setAttribute("aria-label",defeated ? "Defeated rivals" : "Winning rivals");
  target.replaceChildren(...rivals.map(row => {
    const card = doc.createElement("li"), portrait = doc.createElement("span"), name = doc.createElement("strong");
    card.dataset.outcome = defeated ? "defeated" : "standing";
    portrait.className = "coop-result-rival-art";
    portrait.setAttribute("aria-hidden","true");
    name.textContent = rivalTitle(row.id);
    name.title = name.textContent;
    paintRivalPortrait(portrait,row.id,defeated,{frameFor,frameUrl,bossId});
    card.append(portrait,name);
    return card;
  }));
}
