'use client';

/* ONE TAP PLAYS, ON AN IPHONE TOO.

   An iPhone lets a player sound only once the player's own tap has started it, and lets the page's volume lift
   (Web Audio) run only once a tap has woken it. These games ask k-kut for a line first and play it when it arrives,
   which is after the tap is over: the line was refused ("Tap play to listen"), or its clock ran with no sound.
   So every tap on a game page readies the sound at that moment: the lift is woken, and each player that has nothing
   in it yet plays a twentieth of a second of silence. After that the page may play it whenever the line arrives.
   Nothing is shown, and nothing that is playing is touched. */
/* A tiny silent sound made here (a blob, which the sites' security policy allows; a data: address it does not). */
let silence = '';
function silent(): string {
  if (silence) return silence;
  const n = 400;
  const b = new DataView(new ArrayBuffer(44 + n));
  const text = (at: number, t: string) => [...t].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  b.setUint32(4, 36 + n, true);
  text(8, 'WAVEfmt ');
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true);
  b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true);
  b.setUint32(28, 8000, true);
  b.setUint16(32, 1, true);
  b.setUint16(34, 8, true);
  text(36, 'data');
  b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  silence = URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
  return silence;
}

let ctx: AudioContext | null = null;
/** The one Web Audio context of the games. */
export function soundContext(): AudioContext {
  ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  return ctx;
}

export const isSilence = (a: HTMLAudioElement) => silence !== '' && a.src === silence;

const readied = new WeakSet<HTMLAudioElement>();
function ready(a: HTMLAudioElement) {
  if (readied.has(a) || a.getAttribute('src')) return;
  readied.add(a);
  a.src = silent();
  const clear = () => {
    /* The game may already have put its line in; then this leaves it alone. */
    if (!isSilence(a)) return;
    a.pause();
    a.removeAttribute('src');
    a.load();
  };
  a.play().then(clear, clear);
}

/* Players the games make as they go, readied ahead of time because they are made after the tap. */
const SPARE = 4;
const spare: HTMLAudioElement[] = [];
/** A player the page may start by itself: use in place of `new Audio()`. */
export function gameAudio(src?: string): HTMLAudioElement {
  const a = spare.shift() ?? new Audio();
  if (src) a.src = src;
  return a;
}

/** Called inside a tap. */
export function readySound() {
  try {
    soundContext();
  } catch {
    /* Without Web Audio it still plays, at full volume. */
  }
  while (spare.length < SPARE) spare.push(new Audio());
  spare.forEach(ready);
  document.querySelectorAll('audio').forEach(ready);
}
