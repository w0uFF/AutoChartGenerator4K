export const PLAYER_PLACES = 4;
export const SPECTATOR_PLACES = 2;
export const ROOM_CAPACITY = PLAYER_PLACES + SPECTATOR_PLACES;
export const isRoomPlace = value => Number.isInteger(value) && value >= 0 && value < ROOM_CAPACITY;
export const isPlayerPlace = value => isRoomPlace(value) && value < PLAYER_PLACES;

export function reconcileRoomPlaces(members, previous = new Map()) {
  const next = new Map();
  const free = new Set(Array.from({ length: ROOM_CAPACITY }, (_, place) => place));
  for (const { id } of members) {
    const place = previous.get(id);
    if (free.delete(place)) next.set(id, place);
  }
  for (const { id } of members) {
    if (next.has(id) || !free.size) continue;
    const place = free.values().next().value;
    next.set(id, place);
    free.delete(place);
  }
  return next;
}

export function moveRoomMember(places, id, place) {
  if (!isRoomPlace(place) || !places.has(id) || places.get(id) === place) return null;
  if ([...places.values()].includes(place)) return null;
  return new Map(places).set(id, place);
}

export function swapRoomMembers(places, request) {
  const { from, to, fromPlace, toPlace } = request ?? {};
  if (from === to || fromPlace === toPlace || !isRoomPlace(fromPlace) || !isRoomPlace(toPlace)) return null;
  if (places.get(from) !== fromPlace || places.get(to) !== toPlace) return null;
  return new Map(places).set(from, toPlace).set(to, fromPlace);
}
