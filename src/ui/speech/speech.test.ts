// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AFTER_CANCEL_MS,
  isSpeaking,
  isSpeechSupported,
  portugueseVoiceStatus,
  speak,
  stopSpeaking,
} from './speech';
import { installSpeechMock, removeSpeechMock } from './speechMock';

afterEach(() => {
  removeSpeechMock();
  vi.useRealTimers();
});

describe('speech', () => {
  it('fala em português, na velocidade pedida, com o ajuste de pronúncia', () => {
    const { spoken } = installSpeechMock();
    speak('Entidade: ITEM_PEDIDO.', 1.5);

    expect(spoken).toHaveLength(1);
    expect(spoken[0]).toMatchObject({ text: 'Entidade: ITEM PEDIDO.', lang: 'pt-BR', rate: 1.5 });
  });

  it('interrompe a fala anterior antes de falar a próxima', () => {
    const { synthesis } = installSpeechMock();
    speak('primeiro', 1);
    speak('segundo', 1);
    expect(synthesis.cancel).toHaveBeenCalledTimes(2);
  });

  it('sem nada sendo falado, fala na hora', () => {
    const { spoken } = installSpeechMock();
    speak('olá', 1);
    expect(spoken).toHaveLength(1);
  });

  it('ao interromper uma fala, só pede a próxima depois do cancel (tarefa 49)', () => {
    vi.useFakeTimers();
    const { synthesis, spoken } = installSpeechMock();
    synthesis.speaking = true;

    speak('segundo', 1);
    expect(synthesis.cancel).toHaveBeenCalledTimes(1);
    expect(synthesis.speak).not.toHaveBeenCalled();

    vi.advanceTimersByTime(AFTER_CANCEL_MS);
    expect(spoken.map((utterance) => utterance.text)).toEqual(['segundo']);
    expect(synthesis.cancel.mock.invocationCallOrder[0]).toBeLessThan(
      synthesis.speak.mock.invocationCallOrder[0],
    );
  });

  it('com atraso, uma fala nova substitui a que ainda esperava', () => {
    vi.useFakeTimers();
    const { spoken } = installSpeechMock();
    speak('primeiro', 1, 150);
    speak('segundo', 1, 150);
    expect(isSpeaking()).toBe(true);

    vi.advanceTimersByTime(150);
    expect(spoken.map((utterance) => utterance.text)).toEqual(['segundo']);
  });

  it('stopSpeaking descarta também a fala agendada', () => {
    vi.useFakeTimers();
    const { spoken } = installSpeechMock();
    speak('primeiro', 1, 150);
    stopSpeaking();
    expect(isSpeaking()).toBe(false);

    vi.advanceTimersByTime(150);
    expect(spoken).toHaveLength(0);
  });

  it('prefere uma voz em português do Brasil', () => {
    const { spoken } = installSpeechMock([
      { lang: 'en-US', name: 'Samantha' },
      { lang: 'pt-PT', name: 'Joana' },
      { lang: 'pt-BR', name: 'Luciana' },
    ]);
    speak('olá', 1);
    expect(spoken[0].voice?.name).toBe('Luciana');
  });

  it('diz se há voz em português, e não decide antes de a lista de vozes carregar', () => {
    const { loadVoices } = installSpeechMock();
    expect(portugueseVoiceStatus()).toBe('unknown');

    loadVoices([{ lang: 'en-US', name: 'Samantha' }]);
    expect(portugueseVoiceStatus()).toBe('missing');

    loadVoices([{ lang: 'pt-PT', name: 'Joana' }]);
    expect(portugueseVoiceStatus()).toBe('available');
  });

  it('não faz nada quando o navegador não tem síntese de voz', () => {
    expect(isSpeechSupported()).toBe(false);
    expect(() => {
      speak('olá', 1);
      stopSpeaking();
    }).not.toThrow();
  });
});
