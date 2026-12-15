import { forSpeech } from './pronunciation';

/** Velocidades oferecidas; 1 é a velocidade normal da voz. */
export const SPEECH_RATES = [0.75, 1, 1.25, 1.5, 2] as const;

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

/** Prefere uma voz em português do Brasil; senão, qualquer português; senão, a padrão. */
function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((voice) => voice.lang.toLowerCase() === 'pt-br') ??
    voices.find((voice) => voice.lang.toLowerCase().startsWith('pt'))
  );
}

/**
 * Se o sistema tem alguma voz em português. 'unknown' enquanto a lista de vozes não carregou:
 * no Chrome ela começa vazia e chega depois, pelo evento voiceschanged.
 */
export type PortugueseVoiceStatus = 'available' | 'missing' | 'unknown';

export function portugueseVoiceStatus(): PortugueseVoiceStatus {
  if (!isSpeechSupported() || window.speechSynthesis.getVoices().length === 0) {
    return 'unknown';
  }
  return pickVoice() ? 'available' : 'missing';
}

/** Avisa quando a lista de vozes muda. Devolve a função que cancela o aviso. */
export function onVoicesChanged(listener: () => void): () => void {
  if (!isSpeechSupported()) {
    return () => {};
  }
  const synthesis = window.speechSynthesis;
  synthesis.addEventListener('voiceschanged', listener);
  return () => synthesis.removeEventListener('voiceschanged', listener);
}

/**
 * Espera depois de cancel() quando havia fala em andamento: Chrome e Firefox às vezes descartam
 * a fala pedida no mesmo instante do cancelamento (tarefa 49).
 */
export const AFTER_CANCEL_MS = 50;

// Fala agendada e ainda não entregue ao navegador (pela espera acima ou por um atraso pedido).
let pendingSpeech: number | undefined;
// Referência à fala atual: sem ela, o Chrome pode descartar a fala antes do fim (coleta de lixo).
let currentUtterance: SpeechSynthesisUtterance | undefined;

/**
 * Fala o texto, interrompendo o que estiver sendo falado: ao mudar de item, a fala anterior
 * não deve acumular. Usa o mesmo ajuste de pronúncia do leitor de tela.
 *
 * delayMs adia a fala; um novo speak() nesse intervalo substitui a anterior. Assim, ao segurar
 * a seta na árvore, só o último item é falado.
 */
export function speak(text: string, rate: number, delayMs = 0): void {
  if (!isSpeechSupported() || text.trim() === '') {
    return;
  }
  const synthesis = window.speechSynthesis;
  const interrupting = pendingSpeech !== undefined || synthesis.speaking || synthesis.pending;
  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(forSpeech(text));
  utterance.lang = 'pt-BR';
  utterance.rate = rate;
  const voice = pickVoice();
  if (voice) {
    utterance.voice = voice;
  }
  const wait = Math.max(delayMs, interrupting ? AFTER_CANCEL_MS : 0);
  if (wait === 0) {
    start(utterance);
    return;
  }
  pendingSpeech = window.setTimeout(() => {
    pendingSpeech = undefined;
    start(utterance);
  }, wait);
}

function start(utterance: SpeechSynthesisUtterance): void {
  // O navegador pode ter perdido a síntese de voz enquanto a fala esperava.
  if (!isSpeechSupported()) {
    return;
  }
  currentUtterance = utterance;
  utterance.onend = () => {
    if (currentUtterance === utterance) {
      currentUtterance = undefined;
    }
  };
  window.speechSynthesis.speak(utterance);
}

/** Cala a fala atual e descarta a que estava agendada. */
export function stopSpeaking(): void {
  if (pendingSpeech !== undefined) {
    window.clearTimeout(pendingSpeech);
    pendingSpeech = undefined;
  }
  currentUtterance = undefined;
  if (isSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
}

/** Se há fala em andamento ou agendada (o Esc deve calar as duas). */
export function isSpeaking(): boolean {
  return pendingSpeech !== undefined || (isSpeechSupported() && window.speechSynthesis.speaking);
}
