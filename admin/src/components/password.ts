// A strong password made in the browser (crypto.getRandomValues). It is never sent anywhere except as the
// new password the Admin chooses to save, and the server never sends a password back.
const LOWER = "abcdefghijkmnopqrstuvwxyz"; // no l (looks like 1)
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O
const DIGITS = "23456789"; // no 0 or 1
const SYMBOLS = "-_!?";

function randomIndex(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max; // reject the biased tail
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % max;
}

export function makePassword(length = 16): string {
  const all = LOWER + UPPER + DIGITS + SYMBOLS;
  const chars = [LOWER, UPPER, DIGITS, SYMBOLS].map((set) => set[randomIndex(set.length)]); // one of each kind
  while (chars.length < length) chars.push(all[randomIndex(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
