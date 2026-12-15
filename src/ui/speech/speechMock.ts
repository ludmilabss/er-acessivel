import { vi } from 'vitest';
import { stopSpeaking } from './speech';

interface FakeUtterance {
  text: string;
  lang: string;
  rate: number;
  voice: { lang: string; name: string } | null;
}

/** Instala uma Web Speech API falsa no jsdom e devolve o que foi "falado". */
export function installSpeechMock(initialVoices: { lang: string; name: string }[] = []) {
  const spoken: FakeUtterance[] = [];
  let voices = initialVoices;
  const events = new EventTarget();
  const synthesis = {
    speaking: false,
    pending: false,
    speak: vi.fn((utterance: FakeUtterance) => {
      spoken.push(utterance);
    }),
    cancel: vi.fn(),
    getVoices: () => voices,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  };
  /** Simula o navegador terminando de carregar as vozes. */
  function loadVoices(next: { lang: string; name: string }[]) {
    voices = next;
    events.dispatchEvent(new Event('voiceschanged'));
  }
  class Utterance implements FakeUtterance {
    text: string;
    lang = '';
    rate = 1;
    voice: FakeUtterance['voice'] = null;
    constructor(text: string) {
      this.text = text;
    }
  }
  Object.assign(window, { speechSynthesis: synthesis, SpeechSynthesisUtterance: Utterance });
  return { synthesis, spoken, loadVoices, lastText: () => spoken.at(-1)?.text };
}

export function removeSpeechMock() {
  // Descarta a fala agendada, para ela não vazar para o próximo teste.
  stopSpeaking();
  const target = window as unknown as Record<string, unknown>;
  delete target.speechSynthesis;
  delete target.SpeechSynthesisUtterance;
}
