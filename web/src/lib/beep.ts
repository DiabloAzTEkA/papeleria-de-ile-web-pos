"use client";

let ctx: AudioContext | null = null;

// Beep corto de confirmación/error para operación con escáner (sin mirar la pantalla)
export function beep(kind: "ok" | "error" | "done" = "ok") {
  try {
    ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    const notes = kind === "ok" ? [[1200, 0.07]] : kind === "done" ? [[880, 0.08], [1320, 0.12]] : [[220, 0.18], [180, 0.22]];
    let t = ctx.currentTime;
    for (const [freq, dur] of notes as [number, number][]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "error" ? "sawtooth" : "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      t += dur;
    }
  } catch {
    /* Audio no disponible: se ignora silenciosamente. */
  }
}
