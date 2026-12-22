/** Envoltorios de las APIs de voz del navegador: no todos las tienen (Firefox no dicta, por ejemplo). */

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
  abort?(): void;
}

type Win = Record<string, unknown>;

export function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Win;
  return ((w['SpeechRecognition'] ?? w['webkitSpeechRecognition']) as new () => SpeechRecognitionLike) ?? null;
}

export function canSpeak(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Win;
  return !!w['speechSynthesis'] && typeof w['SpeechSynthesisUtterance'] === 'function';
}

/** Lee el texto en voz alta en español; corta lo que estuviera leyendo antes. */
export function speak(text: string): void {
  if (!canSpeak()) return;
  const w = window as unknown as Win;
  const synth = w['speechSynthesis'] as { cancel(): void; speak(u: unknown): void };
  const Utterance = w['SpeechSynthesisUtterance'] as new (t: string) => { lang: string };
  synth.cancel();
  const u = new Utterance(text);
  u.lang = 'es-ES';
  synth.speak(u);
}

export function stopSpeaking(): void {
  if (!canSpeak()) return;
  ((window as unknown as Win)['speechSynthesis'] as { cancel(): void }).cancel();
}
