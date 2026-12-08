let quickBuyCount = 0;
const quantities = [1,5,10];
const countFormatter = new Intl.NumberFormat("en");

const node = (doc,tag,cls,copy) => {
  const value = doc.createElement(tag);
  if (cls) value.className = cls;
  if (copy !== undefined) value.textContent = copy;
  return value;
};

function basketIcon(doc) {
  const icon = doc.createElementNS("http://www.w3.org/2000/svg","svg");
  for (const [key,value] of Object.entries({
    viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", "stroke-width":"1.75",
    "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true"
  })) icon.setAttribute(key,value);
  const path = doc.createElementNS("http://www.w3.org/2000/svg","path");
  path.setAttribute("d","M3 10h18l-2 9H5l-2-9Zm4 0 3-5m7 5-3-5m-4 9v2m4-2v2");
  icon.append(path);
  return icon;
}

export function gearAvailability(doc, {kind,name="Run gear",owned=0,onBuy} = {}) {
  const count = Number.isSafeInteger(owned) ? Math.max(0, owned) : 0;
  if (kind === "standard" || kind === "free") {
    return node(doc,"span","gear-availability gear-availability-free","Free");
  }
  if (count) {
    const badge = node(doc,"span","gear-availability gear-availability-count");
    const visible = node(doc,"span","",countFormatter.format(count));
    visible.setAttribute("aria-hidden","true");
    badge.append(visible,node(doc,"span","gear-ui-sr-only",countFormatter.format(count) + " owned"));
    return badge;
  }
  const action = node(doc,"button","gear-availability gear-availability-buy");
  action.type = "button";
  action.setAttribute("aria-label","Buy " + name);
  action.setAttribute("aria-haspopup","dialog");
  action.append(basketIcon(doc));
  action.disabled = typeof onBuy !== "function";
  action.addEventListener("click", event => {
    event.stopPropagation();
    onBuy?.(action);
  });
  return action;
}

export function openGearQuickBuy(doc, {name="Run gear",level,quote,onBuy,onClose,onEscape,confirmPurchase=false} = {}) {
  const opener = doc.activeElement;
  const suffix = ++quickBuyCount;
  const dialog = node(doc,"dialog","gear-quick-buy");
  const heading = node(doc,"h2","gear-quick-buy-title","Buy " + name);
  heading.id = "gear-quick-buy-title-" + suffix;
  dialog.setAttribute("aria-labelledby",heading.id);
  const details = node(doc,"p","gear-quick-buy-details");
  details.id = "gear-quick-buy-details-" + suffix;
  dialog.setAttribute("aria-describedby",details.id);
  const closeButton = node(doc,"button","gear-quick-buy-dismiss","×");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label","Close quick buy");
  const head = node(doc,"header","gear-quick-buy-head");
  head.append(heading,closeButton);
  const choices = node(doc,"div","gear-quick-buy-choices");
  choices.setAttribute("role","group");
  choices.setAttribute("aria-label","Quantity");
  const status = node(doc,"p","gear-quick-buy-status");
  status.setAttribute("role","status");
  dialog.append(head,details,choices,status);

  const price = quote?.cost;
  const wallet = quote?.balance;
  const validPrice = Number.isSafeInteger(price) && price > 0;
  const validWallet = Number.isSafeInteger(wallet) && wallet >= 0;
  const allowed = new Set(quote?.allowedQuantities ?? []);
  const format = value => countFormatter.format(value);
  details.textContent = (typeof level === "string" && level ? level + " · " : "") +
    (validWallet ? format(wallet) + " Medal Points available" : "Medal balance unavailable");
  let busy = false;
  let closed = false;
  const buttons = [];
  let selected=null;
  const confirmation=node(doc,"div","gear-quick-confirmation");
  confirmation.hidden=true;
  const totals=node(doc,"dl","gear-quick-buy-totals");
  const values=["Your balance","Price","After purchase"].map(label=>{
    const row=node(doc,"div");
    const amount=node(doc,"dd");
    row.append(node(doc,"dt","",label),amount);
    totals.append(row);
    return amount;
  });
  const commands=node(doc,"div","gear-quick-confirm-actions"),
    back=node(doc,"button","secondary","Back"),
    confirm=node(doc,"button","primary gear-quick-confirm-buy","Confirm purchase");
  back.type=confirm.type="button";commands.append(back,confirm);
  confirmation.append(totals,commands);dialog.append(confirmation);
  function stepBack(){
    if(!selected||busy)return;
    const previous=selected.button;
    selected=null;choices.hidden=false;confirmation.hidden=true;
    status.textContent="";
    previous.focus({preventScroll:true});
  }
  back.addEventListener("click",stepBack);
  const firstAllowed = () => buttons.find(({canBuy}) => canBuy)?.button ?? closeButton;
  const dismiss = (why="dismiss") => {
    if (busy || closed) return;
    closed = true;
    dialog.close();
    dialog.remove();
    onClose?.(why);
    if (opener?.isConnected && !opener.disabled && (doc.activeElement === doc.body || doc.activeElement === dialog || !doc.activeElement?.isConnected)) {
      opener.focus({preventScroll:true});
    }
    if (why === "escape") onEscape?.();
  };
  const setBusy = value => {
    busy = value;
    dialog.setAttribute("aria-busy", String(value));
    closeButton.setAttribute("aria-disabled", String(value));
    back.disabled=confirm.disabled=value;
    for (const {button,canBuy} of buttons) button.setAttribute("aria-disabled", String(value || !canBuy));
  };

  for (const quantity of quantities) {
    const total = price * quantity;
    const canBuy = typeof onBuy === "function" && validPrice && validWallet && Number.isSafeInteger(total) && total <= wallet && allowed.has(quantity);
    const button = node(doc,"button","gear-quick-buy-option");
    button.type = "button";
    button.disabled = !canBuy;
    button.append(node(doc,"span","gear-quick-buy-quantity",quantity + (quantity === 1 ? " item" : " items")),
      node(doc,"strong","gear-quick-buy-price",validPrice && Number.isSafeInteger(total) ? format(total) + " Medal Points" : "Unavailable"));
    if (!canBuy && validPrice && validWallet && total > wallet) {
      button.append(node(doc,"small","gear-quick-buy-unavailable","Not enough points"));
    } else if (!canBuy && validPrice) {
      button.append(node(doc,"small","gear-quick-buy-unavailable","Unavailable"));
    }
    choices.append(button);
    buttons.push({button,canBuy});
    button.addEventListener("click", () => {
      if (!canBuy || busy || closed || selected) return;
      if(!confirmPurchase){void purchase(quantity,button);return;}
      selected={quantity,button};choices.hidden=true;confirmation.hidden=false;
      for(const [i,amount] of [wallet,total,wallet-total].entries())values[i].textContent=format(amount);
      confirm.textContent="Spend "+format(total)+" points";
      back.focus({preventScroll:true});
    });
  }

  async function purchase(quantity,button){
    if (busy || closed) return;
    setBusy(true);
    status.textContent = "Purchasing…";
    let result;
    try { result = await onBuy(quantity); } catch { result = null; }
    setBusy(false);
    if (result?.ok) dismiss("purchase");
    else {
      status.textContent = "Purchase couldn’t be completed. Try again.";
      if (!dialog.contains(doc.activeElement)) button.focus({preventScroll:true});
    }
  }
  confirm.addEventListener("click",()=>{if(selected)void purchase(selected.quantity,confirm);});

  closeButton.addEventListener("click", () => dismiss());
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    if(selected)stepBack();else dismiss("escape");
  });
  dialog.addEventListener("focusin", event => {
    if (event.target === dialog) firstAllowed().focus({preventScroll:true});
  });
  doc.body.append(dialog);
  dialog.showModal();
  firstAllowed().focus({preventScroll:true});
  return {dialog, close:dismiss};
}
