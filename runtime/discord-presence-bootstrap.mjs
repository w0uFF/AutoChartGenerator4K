import {createDiscordPresence} from "./discord-presence.mjs?v=fast-bridge-start";

const setupEndpoint = "http://127.0.0.1:8937/v2/setup";
const pairedKey = "pulse-four-youtube-helper-paired:" + new URL("../", import.meta.url).pathname;
const wasPaired = () => {
  try { return globalThis.localStorage?.getItem(pairedKey) === "true"; }
  catch { return false; }
};
export async function fetchDiscordSetup({signal, request = globalThis.fetch} = {}) {
  const reply = await request(setupEndpoint, {
    method:"GET", mode:"cors", credentials:"omit", cache:"no-store", redirect:"error",
    referrerPolicy:"no-referrer", targetAddressSpace:"loopback", signal,
  });
  if (!reply.ok) throw Error("The Local Bridge is unavailable.");
  const answer = await reply.json();
  if (answer?.version !== 2 || !["installing", "ready", "error"].includes(answer.status)) throw Error("Unexpected Local Bridge status.");
  return answer;
}
export function createDiscordStartup({
  connect = createDiscordPresence, setup = fetchDiscordSetup, paired = wasPaired,
} = {}) {
  let readState = () => ({context:"menu"});
  let available = false, notify = () => {};
  const controller = connect({
    setup, paired, getState:()=>readState(),
    onAvailable(value){available=value;notify(value);},
  });
  return ({getState, onAvailable = () => {}}) => {
    readState = getState;
    notify = onAvailable;
    notify(available);
    controller.changed();
    return controller;
  };
}

// The bootstrap also loads from the main bundle; both URLs must match so
// there is only one publishing session per tab. Rendering-only iframes are inert.
const inactive = {changed(){},bridgeReady(){},dispose(){}};
const mainPage = globalThis.window && globalThis.window === globalThis.window.top &&
  !new URLSearchParams(globalThis.location?.search).has("renderReplay");
export const attachDiscordPresence = mainPage
  ? createDiscordStartup()
  : ({onAvailable})=>{onAvailable?.(false);return inactive;};
