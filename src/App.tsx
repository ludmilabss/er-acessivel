import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  buildSemanticTree,
  exportMarkdown,
  parseErDiagram,
  type ParseResult,
  type SemanticReference,
} from './core';
import { downloadText } from './ui/lib/download';
import { describeParseResult } from './ui/speech/announcements';
import { DiagramEditor } from './ui/editor/DiagramEditor';
import { DIAGRAM_AREA_ID, DiagramPreview } from './ui/preview/DiagramPreview';
import { ErrorList } from './ui/editor/ErrorList';
import { exampleDiagram } from './ui/lib/exampleDiagram';
import { SemanticTree, type TreeFocus } from './ui/tree/SemanticTree';
import type { TreeMemory } from './ui/tree/treeNavigation';
import { ShortcutsDialog } from './ui/components/ShortcutsDialog';
import { ConfirmDialog } from './ui/components/ConfirmDialog';
import { LabeledSelect } from './ui/components/LabeledSelect';
import {
  SPEECH_RATES,
  isSpeaking,
  isSpeechSupported,
  onVoicesChanged,
  portugueseVoiceStatus,
  speak,
  stopSpeaking,
} from './ui/speech/speech';
import { ToggleButton } from './ui/components/ToggleButton';
import { lineRange } from './ui/editor/textPosition';
import { forSpeech } from './ui/speech/pronunciation';
import {
  loadDiagram,
  loadEnlargePreview,
  loadVoiceEnabled,
  loadVoiceRate,
  loadShowPreview,
  loadTheme,
  saveDiagram,
  saveEnlargePreview,
  saveVoiceEnabled,
  saveVoiceRate,
  saveShowPreview,
  saveTheme,
  themeNames,
  type Theme,
} from './ui/lib/preferences';

const EDITOR_ID = 'codigo-diagrama';
const EXPORT_FILE_NAME = 'diagrama-er.md';
/** Espera para anunciar depois de mover o foco, para o leitor de tela não descartar o anúncio. */
const AFTER_FOCUS_DELAY_MS = 300;
/**
 * Espera a pessoa parar num item da árvore antes de falar: ao segurar a seta, só o último item
 * é falado, e a voz própria disputa menos com o leitor de tela (tarefa 49).
 */
export const TREE_SPEECH_DELAY_MS = 150;
const SECONDARY_BUTTON =
  'focus-ring rounded-sm border-2 border-muted bg-raised px-3 py-1 font-semibold text-fg';

type PanelTarget = 'codigo' | 'arvore' | 'desenho';
const PANEL_SHORTCUTS: Readonly<Record<string, PanelTarget>> = {
  Digit1: 'codigo',
  Digit2: 'arvore',
  Digit3: 'desenho',
};
const EDITOR_HINT_ID = 'codigo-diagrama-dica';
const ERRORS_ID = 'codigo-diagrama-erros';
const WARNINGS_ID = 'codigo-diagrama-avisos';
const TREE_HINT_ID = 'arvore-instrucoes';
const VOICE_HINT_ID = 'voz-dica';

function App() {
  // Abre com o código da última visita; na primeira, com o exemplo, para já ter o que navegar.
  const [source, setSource] = useState(() => loadDiagram(exampleDiagram));
  const [result, setResult] = useState(() => parseCode(source));
  // Muda a cada interpretação: recria a árvore, que recupera grupos abertos e item atual da memória.
  const [version, setVersion] = useState(0);
  // Estado da árvore entre interpretações (inclusive depois de uma com erro, sem árvore).
  const [treeMemory, setTreeMemory] = useState<TreeMemory>();
  // O id muda a cada anúncio, para o leitor de tela repetir mesmo um texto igual ao anterior.
  // urgent: vai para a região assertive, que interrompe o que o leitor de tela está falando.
  const [announcement, setAnnouncement] = useState({ id: 0, text: '', urgent: false });
  const [treeFocus, setTreeFocus] = useState<TreeFocus>();
  // Continua destacado no desenho depois que o foco sai da árvore (ex.: para rolar o diagrama).
  const [highlight, setHighlight] = useState<SemanticReference>();
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [showPreview, setShowPreview] = useState(loadShowPreview);
  const [enlargePreview, setEnlargePreview] = useState(loadEnlargePreview);
  const speechSupported = isSpeechSupported();
  const [voiceEnabled, setVoiceEnabled] = useState(() => speechSupported && loadVoiceEnabled());
  const [voiceRate, setVoiceRate] = useState(() => loadVoiceRate(SPEECH_RATES));
  const [voiceStatus, setVoiceStatus] = useState(portugueseVoiceStatus);
  // Ação que aguarda confirmação no diálogo, por descartar código escrito pela pessoa.
  const [pendingDiscard, setPendingDiscard] = useState<DiscardAction>();
  const missingPortugueseVoice = voiceStatus === 'missing';
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveDiagram(source);
  }, [source]);

  useEffect(() => {
    saveShowPreview(showPreview);
  }, [showPreview]);

  useEffect(() => {
    saveEnlargePreview(enlargePreview);
  }, [enlargePreview]);

  const tree = useMemo(
    () => (result.diagram ? buildSemanticTree(result.diagram) : undefined),
    [result],
  );
  const hasErrors = result.errors.length > 0;
  // Editor vazio na última interpretação: não é erro, só ainda não há diagrama.
  const isEmpty = !result.diagram && !hasErrors;
  const missingDiagramReason = isEmpty ? 'o editor está vazio' : 'corrija os erros de sintaxe';

  useEffect(() => {
    saveVoiceEnabled(voiceEnabled);
  }, [voiceEnabled]);

  useEffect(() => {
    saveVoiceRate(voiceRate);
  }, [voiceRate]);

  useEffect(() => onVoicesChanged(() => setVoiceStatus(portugueseVoiceStatus())), []);

  // Esc cala a voz em qualquer lugar da página (sem impedir o Esc de fechar o diálogo).
  useEffect(() => {
    if (!voiceEnabled) {
      return;
    }
    const stopOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isSpeaking()) {
        stopSpeaking();
      }
    };
    document.addEventListener('keydown', stopOnEscape);
    return () => document.removeEventListener('keydown', stopOnEscape);
  }, [voiceEnabled]);

  /** Mostra na barra de status, avisa o leitor de tela (aria-live) e, com a voz ligada, fala. */
  function announce(text: string, urgent = false) {
    setAnnouncement((current) => ({ id: current.id + 1, text, urgent }));
    if (voiceEnabled) {
      speak(text, voiceRate);
    }
  }

  function toggleVoice() {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    const text = next
      ? `Voz ligada.${missingPortugueseVoice ? ` ${MISSING_VOICE_TEXT}.` : ''}`
      : 'Voz desligada.';
    setAnnouncement((current) => ({ id: current.id + 1, text, urgent: false }));
    if (next) {
      speak(text, voiceRate);
    } else {
      stopSpeaking();
    }
  }

  function changeVoiceRate(rate: number) {
    setVoiceRate(rate);
    // Fala já na nova velocidade, para a pessoa ouvir a diferença.
    speak(`Velocidade ${rateLabel(rate)}.`, rate);
  }

  // Painel que estava oculto no momento do atalho: recebe o foco logo depois de aparecer.
  const pendingFocus = useRef<PanelTarget>(undefined);
  // Linha do código a selecionar quando o código, oculto pelo "Ampliar desenho", aparecer.
  const pendingLine = useRef<number>(undefined);

  useEffect(() => {
    if (pendingLine.current !== undefined) {
      selectLine(pendingLine.current);
      pendingLine.current = undefined;
    }
    if (pendingFocus.current) {
      focusPanel(pendingFocus.current);
      pendingFocus.current = undefined;
    }
  });

  /**
   * Alt + Shift + 1, 2 ou 3 (Option no Mac) leva o foco ao painel de mesmo número, de qualquer
   * lugar. Usa a tecla física (event.code): no Mac, Option + Shift + número gera um símbolo.
   */
  useEffect(() => {
    const goToPanel = (event: KeyboardEvent) => {
      const target = PANEL_SHORTCUTS[event.code];
      if (!target || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) {
        return;
      }
      event.preventDefault();
      if (target === 'codigo' && enlargePreview) {
        pendingFocus.current = target;
        setEnlargePreview(false);
      } else if (target === 'desenho' && !showPreview) {
        pendingFocus.current = target;
        setShowPreview(true);
      } else {
        focusPanel(target);
      }
    };
    document.addEventListener('keydown', goToPanel);
    return () => document.removeEventListener('keydown', goToPanel);
    // Sem lista de dependências: reinscreve a cada renderização, para usar sempre o estado atual.
  });

  function focusPanel(target: PanelTarget) {
    if (target === 'codigo') {
      textareaRef.current?.focus();
      return;
    }
    if (target === 'desenho') {
      const area = document.getElementById(DIAGRAM_AREA_ID);
      if (area) {
        area.focus();
      } else {
        announce(`Não há desenho: ${missingDiagramReason}.`);
      }
      return;
    }
    const currentItem = document.querySelector<HTMLElement>(
      '[role="tree"] [role="treeitem"][tabindex="0"]',
    );
    if (currentItem) {
      currentItem.focus();
      return;
    }
    // Sem árvore: leva ao lugar onde dá para resolver (o editor vazio ou a lista de erros).
    if (isEmpty) {
      textareaRef.current?.focus();
      announce('Não há árvore: o editor está vazio. O foco está no editor.');
      return;
    }
    document.querySelector<HTMLElement>(`#${ERRORS_ID} button`)?.focus();
    announce('Não há árvore: corrija os erros de sintaxe. O foco está na lista de erros.');
  }

  function exportDescription() {
    if (!result.diagram) {
      announce(`Não há descrição para exportar: ${missingDiagramReason}.`);
      return;
    }
    downloadText(EXPORT_FILE_NAME, exportMarkdown(result.diagram), 'text/markdown;charset=utf-8');
    announce(`Descrição exportada: ${EXPORT_FILE_NAME}.`);
  }

  function togglePreview() {
    const next = !showPreview;
    setShowPreview(next);
    if (!next) {
      setEnlargePreview(false);
    }
    announce(
      next
        ? 'Visualização visível, abaixo da árvore.'
        : 'Visualização oculta. A árvore ocupa a coluna inteira.',
    );
  }

  function toggleEnlargePreview() {
    const next = !enlargePreview;
    setEnlargePreview(next);
    if (next) {
      setShowPreview(true);
    }
    announce(
      next
        ? 'Desenho ampliado. O código fica oculto e a árvore fica à esquerda.'
        : 'Desenho no tamanho normal. O código voltou a aparecer.',
    );
  }

  /** Pede confirmação antes de descartar código que a pessoa escreveu (o exemplo não conta). */
  function requestDiscard(action: DiscardAction) {
    if (source.trim() === '' || source === exampleDiagram) {
      runDiscard(action);
      return;
    }
    setPendingDiscard(action);
    // O leitor de tela já lê o diálogo; a voz própria lê para quem não usa leitor.
    if (voiceEnabled) {
      speak(`${DISCARD_TITLE} ${discardTexts[action].message}`, voiceRate);
    }
  }

  function runDiscard(action: DiscardAction) {
    if (action === 'clear') {
      clearCode();
    } else {
      loadExample();
    }
  }

  function clearCode() {
    setSource('');
    showResult(EMPTY_RESULT);
    textareaRef.current?.focus();
    announceAfterFocus('Editor limpo.');
  }

  function loadExample() {
    setSource(exampleDiagram);
    const next = parseCode(exampleDiagram);
    showResult(next);
    // Vindo do diálogo, o foco volta ao botão "Carregar exemplo".
    announceAfterFocus(`Exemplo carregado. ${describeParseResult(next)}`);
  }

  /**
   * Anuncia depois que o leitor de tela começou a ler o elemento que acabou de receber o foco.
   * Se o anúncio vier junto com a mudança de foco, o NVDA o descarta e só lê o elemento.
   */
  function announceAfterFocus(text: string) {
    window.setTimeout(() => announce(text), AFTER_FOCUS_DELAY_MS);
  }

  /**
   * urgent: pelo atalho no campo de código, o leitor de tela ainda está lendo o código, e um
   * anúncio educado seria descartado (observado no VoiceOver). O urgente interrompe a leitura.
   */
  function interpret(urgent = false) {
    const next = parseCode(source);
    showResult(next);
    announce(next === EMPTY_RESULT ? `${EMPTY_TEXT}.` : describeParseResult(next), urgent);
  }

  function showResult(next: ParseResult) {
    setResult(next);
    setVersion((current) => current + 1);
    setTreeFocus(undefined);
    setHighlight(undefined);
  }

  function goToCode(line: number | undefined) {
    if (line === undefined) {
      announce('Este item não tem uma linha no código.');
      return;
    }
    const lineText = source.split('\n')[line - 1]?.trim() ?? '';
    if (enlargePreview) {
      pendingLine.current = line;
      setEnlargePreview(false);
    } else {
      selectLine(line);
    }
    // Ao receber o foco, o VoiceOver lê o campo de código inteiro. O anúncio urgente, logo
    // depois, interrompe essa leitura e diz só a linha de destino.
    window.setTimeout(
      () => announce(forSpeech(`Linha ${line} do código: ${lineText}.`), true),
      AFTER_FOCUS_DELAY_MS,
    );
  }

  function selectLine(line: number, column?: number, length?: number) {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    const range = lineRange(source, line);
    const start = column === undefined ? range.start : range.start + column - 1;
    const end = column === undefined ? range.end : start + (length ?? 0);
    // Seleciona antes de focar: no instante do foco o trecho já está selecionado, e o VoiceOver
    // lê a seleção em vez do código inteiro. Repete depois, caso o navegador mova o cursor.
    textarea.setSelectionRange(start, end);
    textarea.focus();
    textarea.setSelectionRange(start, end);
  }

  return (
    <div className="flex min-h-screen flex-col bg-app text-fg lg:h-screen">
      {/* Primeira parada do Tab: some até receber foco (WCAG 2.4.1). */}
      <a
        href="#titulo-arvore"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded-sm focus:border-2 focus:border-accent focus:bg-raised focus:px-3 focus:py-1 focus:font-semibold focus:text-fg focus-ring"
        onClick={(event) => {
          event.preventDefault();
          focusPanel('arvore');
        }}
      >
        Ir para a árvore
      </a>
      <header className="flex items-center gap-4 border-b-2 border-line bg-raised px-6 py-3">
        <Logo />
        <div>
          <h1 className="text-2xl font-bold">ER Acessível</h1>
          <p className="text-muted">
            Atalhos: Alt+Shift+1, 2 e 3 vão aos painéis · Ctrl+Enter (Cmd+Enter no Mac) interpreta ·
            Enter segue relacionamento
          </p>
        </div>
      </header>

      {/* Três grupos: exibição, voz e ações (à direita). Ao quebrar a linha, cada grupo desce inteiro. */}
      <div className="flex flex-wrap items-center gap-x-8 gap-y-2 border-b-2 border-line bg-surface px-6 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <LabeledSelect
            label="Tema"
            value={theme}
            options={(Object.keys(themeNames) as Theme[]).map((option) => ({
              value: option,
              label: themeNames[option],
            }))}
            onChange={setTheme}
          />
          <ToggleButton pressed={showPreview} onClick={togglePreview}>
            Mostrar visualização
          </ToggleButton>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {speechSupported ? (
            <>
              <ToggleButton
                pressed={voiceEnabled}
                onClick={toggleVoice}
                describedBy={VOICE_HINT_ID}
              >
                Voz
              </ToggleButton>
              {/*
               * A voz própria fala junto com o leitor de tela e as duas disputam (tarefa 49).
               * Com a voz ligada, a dica dá lugar à velocidade, mas continua descrevendo o botão.
               */}
              <span id={VOICE_HINT_ID} className={voiceEnabled ? 'sr-only' : 'text-muted'}>
                Para quem não usa leitor de tela
              </span>
              {voiceEnabled && (
                <LabeledSelect
                  label="Velocidade"
                  value={String(voiceRate)}
                  options={SPEECH_RATES.map((rate) => ({
                    value: String(rate),
                    label: rateLabel(rate),
                  }))}
                  onChange={(value) => changeVoiceRate(Number(value))}
                />
              )}
              {voiceEnabled && missingPortugueseVoice && (
                <span className="text-muted">{MISSING_VOICE_TEXT}</span>
              )}
            </>
          ) : (
            <span className="text-muted">Voz indisponível neste navegador</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 lg:ml-auto">
          <button type="button" className={SECONDARY_BUTTON} onClick={exportDescription}>
            Exportar descrição (.md)
          </button>
          <ShortcutsDialog />
        </div>
      </div>

      <main
        className={`grid flex-1 grid-cols-1 bg-surface lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] ${
          showPreview && !enlargePreview
            ? 'lg:grid-rows-[minmax(0,3fr)_minmax(0,2fr)]'
            : 'lg:grid-rows-[minmax(0,1fr)]'
        }`}
      >
        {!enlargePreview && (
          <Panel
            number={1}
            titleId="titulo-codigo"
            title="Código do diagrama"
            className={`lg:overflow-y-auto lg:border-r-2 ${showPreview ? 'lg:row-span-2' : ''}`}
          >
            <DiagramEditor
              id={EDITOR_ID}
              value={source}
              hasErrors={hasErrors}
              describedBy={[
                EDITOR_HINT_ID,
                hasErrors && ERRORS_ID,
                (result.warnings ?? []).length > 0 && WARNINGS_ID,
              ]
                .filter(Boolean)
                .join(' ')}
              textareaRef={textareaRef}
              onChange={setSource}
              onSubmit={() => interpret(true)}
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="focus-ring rounded-sm border-2 border-accent bg-accent px-4 py-1.5 font-semibold text-accent-fg"
                onClick={() => interpret()}
              >
                Interpretar diagrama
              </button>
              <p id={EDITOR_HINT_ID} className="text-muted">
                ou Ctrl + Enter (Cmd + Enter no Mac) no campo
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className={SECONDARY_BUTTON}
                onClick={() => requestDiscard('clear')}
              >
                Limpar código
              </button>
              <button
                type="button"
                className={SECONDARY_BUTTON}
                onClick={() => requestDiscard('example')}
              >
                Carregar exemplo
              </button>
            </div>
            <ErrorList id={ERRORS_ID} errors={result.errors} onSelectLine={selectLine} />
            <ErrorList
              kind="warning"
              id={WARNINGS_ID}
              errors={result.warnings ?? []}
              onSelectLine={selectLine}
            />
          </Panel>
        )}

        <Panel
          number={2}
          titleId="titulo-arvore"
          title="Árvore semântica"
          className={enlargePreview ? 'lg:border-r-2' : showPreview ? 'lg:border-b-2' : ''}
        >
          {/* Lida pelo leitor de tela ao chegar na árvore (aria-describedby), onde a ajuda é útil. */}
          <p id={TREE_HINT_ID} className="sr-only">
            Use as setas para navegar. Seta para a direita abre um grupo. Enter em um relacionamento
            leva à outra entidade.
          </p>
          <div className="lg:min-h-0 lg:flex-1 lg:overflow-auto">
            {tree ? (
              <SemanticTree
                key={version}
                memory={treeMemory}
                onMemoryChange={setTreeMemory}
                tree={tree}
                labelledBy="titulo-arvore"
                describedBy={TREE_HINT_ID}
                onGoToCode={goToCode}
                onFocusChange={(focus) => {
                  setTreeFocus(focus);
                  if (focus) {
                    setHighlight(focus.reference);
                    if (voiceEnabled) {
                      speak(focus.text, voiceRate, TREE_SPEECH_DELAY_MS);
                    }
                  }
                }}
              />
            ) : (
              <p className="text-muted">
                {isEmpty ? `${EMPTY_TEXT}.` : 'Corrija os erros de sintaxe para ver a árvore.'}
              </p>
            )}
          </div>
        </Panel>

        {showPreview && (
          <Panel number={3} titleId="titulo-visualizacao" title="Visualização (SVG)">
            <DiagramPreview
              diagram={result.diagram}
              emptyText={isEmpty ? `${EMPTY_TEXT}.` : undefined}
              highlight={highlight}
              enlarged={enlargePreview}
              onToggleEnlarge={toggleEnlargePreview}
              onAnnounce={announce}
            />
          </Panel>
        )}
      </main>

      <ConfirmDialog
        open={pendingDiscard !== undefined}
        title={DISCARD_TITLE}
        message={pendingDiscard ? discardTexts[pendingDiscard].message : ''}
        confirmLabel={pendingDiscard ? discardTexts[pendingDiscard].confirmLabel : ''}
        onConfirm={() => {
          if (pendingDiscard) {
            runDiscard(pendingDiscard);
          }
          setPendingDiscard(undefined);
        }}
        onCancel={() => {
          if (voiceEnabled) {
            stopSpeaking();
          }
          setPendingDiscard(undefined);
        }}
      />

      <footer className="border-t-2 border-line bg-surface px-6 py-2">
        <p aria-hidden="true" className="font-semibold">
          {announcement.text}
        </p>
        {/* Sempre no DOM: o leitor de tela só anuncia mudanças em regiões que já existiam. */}
        <p role="status" aria-live="polite" className="sr-only">
          <span key={announcement.id}>{announcement.urgent ? '' : announcement.text}</span>
        </p>
        <p role="alert" className="sr-only">
          <span key={announcement.id}>{announcement.urgent ? announcement.text : ''}</span>
        </p>
        {/* Para quem enxerga: repete a narração do item focado. Não é aria-live, pois o leitor já lê o foco. */}
        <p className="text-muted">
          {treeFocus
            ? `Foco: ${treeFocus.text}`
            : !announcement.text && 'Interprete o código ou navegue pela árvore.'}
        </p>
      </footer>
    </div>
  );
}

interface PanelProps {
  readonly number: number;
  readonly titleId: string;
  readonly title: string;
  readonly className?: string;
  readonly children: ReactNode;
}

function Panel({ number, titleId, title, className = '', children }: PanelProps) {
  return (
    <section
      aria-labelledby={titleId}
      className={`flex flex-col gap-3 border-line p-4 lg:min-h-0 ${className}`}
    >
      <h2 id={titleId} className="text-lg font-bold">
        <span aria-hidden="true">Painel {number} · </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

type DiscardAction = 'clear' | 'example';
const DISCARD_TITLE = 'Descartar o código atual?';
const discardTexts: Readonly<Record<DiscardAction, { message: string; confirmLabel: string }>> = {
  clear: {
    message: 'O código que você escreveu será apagado. Não dá para desfazer.',
    confirmLabel: 'Apagar código',
  },
  example: {
    message: 'O código que você escreveu será substituído pelo exemplo. Não dá para desfazer.',
    confirmLabel: 'Substituir pelo exemplo',
  },
};

const EMPTY_RESULT: ParseResult = { errors: [] };
const EMPTY_TEXT = 'O editor está vazio: escreva ou cole um diagrama, ou ative "Carregar exemplo"';

/** Código vazio não é erro de sintaxe: só ainda não há diagrama. */
function parseCode(code: string): ParseResult {
  return code.trim() === '' ? EMPTY_RESULT : parseErDiagram(code);
}

const MISSING_VOICE_TEXT = 'Sem voz em português neste sistema: a fala usa a voz padrão';

/** Ex.: 1.25 → "1,25". Sem "x", que a voz leria como "xis". */
function rateLabel(rate: number): string {
  const number = rate.toLocaleString('pt-BR');
  if (rate === 1) {
    return `${number} (normal)`;
  }
  if (rate === SPEECH_RATES[0]) {
    return `${number} (mais lenta)`;
  }
  if (rate === SPEECH_RATES[SPEECH_RATES.length - 1]) {
    return `${number} (mais rápida)`;
  }
  return number;
}

function Logo() {
  return (
    <svg
      viewBox="0 0 44 32"
      className="h-10 w-12 shrink-0 text-accent"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden="true"
    >
      <circle cx="9" cy="7" r="5" />
      <circle cx="9" cy="25" r="5" />
      <circle cx="36" cy="16" r="5" fill="currentColor" />
      <path d="M14 9 31 15M14 23l17-6" />
    </svg>
  );
}

export default App;
