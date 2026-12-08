// Which cards left the battlefield for a graveyard or exile between two snapshots of one player's zones (Kevin, 2026-12-08: death and exile effects; frontend/src/vfx.js
// draws them). Plain JavaScript with no browser code, so Node tests can load it (scripts/test-card-exits.mjs). Like `commanderArrivals` in shared/effects.mjs, every page
// works it out from what it already sees (my own game, and the other players' public zones), so nothing is written for it and the database rules need no change.
// A snapshot is { battlefield: [...], graveyard: [...], exile: [...] } with cards that have a uid. Returns [{ uid, to }] in battlefield order, where `to` is
// 'graveyard', 'exile', or 'gone' for a token that left the battlefield (a token stops existing then, wherever it went: shared/zones.mjs moveCard).
// A card that left for a hand or a library is not one (and another player's hand and library cannot be seen anyway). A missing snapshot (the page has just loaded) gives none.
export function cardExits(before, after) {
  if (!before || !after) return [];
  const nowOn = new Set((after.battlefield ?? []).map((card) => card?.uid));
  const inZone = (zone) => new Set((after[zone] ?? []).map((card) => card?.uid));
  const graveyard = inZone('graveyard');
  const exile = inZone('exile');
  const exits = [];
  for (const card of before.battlefield ?? []) {
    if (!card || card.uid === undefined || nowOn.has(card.uid)) continue;
    if (graveyard.has(card.uid)) exits.push({ uid: card.uid, to: 'graveyard' });
    else if (exile.has(card.uid)) exits.push({ uid: card.uid, to: 'exile' });
    else if (card.tok) exits.push({ uid: card.uid, to: 'gone' });
  }
  return exits;
}
