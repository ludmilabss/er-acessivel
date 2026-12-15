// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App, { TREE_SPEECH_DELAY_MS } from './App';
import { exampleDiagram } from './ui/lib/exampleDiagram';
import { installSpeechMock, removeSpeechMock } from './ui/speech/speechMock';

afterEach(() => {
  cleanup();
  removeSpeechMock();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

function setup() {
  const user = userEvent.setup();
  render(<App />);
  const editor = screen.getByRole('textbox', { name: 'Editor (sintaxe erDiagram do Mermaid)' });
  return { user, editor };
}

async function replaceCode(
  user: ReturnType<typeof userEvent.setup>,
  editor: HTMLElement,
  code: string,
) {
  await user.clear(editor);
  await user.click(editor);
  await user.paste(code);
}

describe('App', () => {
  it('mostra os três painéis e a árvore do diagrama de exemplo', () => {
    setup();

    for (const name of ['Código do diagrama', 'Árvore semântica', 'Visualização (SVG)']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy();
    }
    expect(
      screen.getByRole('tree', {
        name: 'Árvore semântica',
        description: /^Use as setas para navegar\./,
      }),
    ).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('já tem as regiões de aviso, vazias, desde a primeira renderização (tarefas 44 e 47)', () => {
    // Uma região criada junto com o texto não é lida: ela precisa existir antes do anúncio.
    setup();
    expect(screen.getByRole('status').textContent).toBe('');
    expect(screen.getByRole('alert').textContent).toBe('');
  });

  it('dá ao campo de código um nome diferente do título do painel', () => {
    const { editor } = setup();
    const heading = screen.getByRole('heading', { level: 2, name: 'Código do diagrama' });
    expect(editor.getAttribute('aria-labelledby')).toBeNull();
    expect(heading.textContent).not.toContain('Editor');
  });

  it('interpreta o código colado e anuncia o resultado na região aria-live', async () => {
    const { user, editor } = setup();

    await replaceCode(user, editor, 'erDiagram\n  ALUNO }o..o{ CURSO : cursa');
    await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));

    expect(screen.getByRole('status').textContent).toBe(
      'Diagrama interpretado. Diagrama ER com 2 entidades e 1 relacionamento. A árvore foi atualizada.',
    );
    expect(screen.getByRole('treeitem', { name: /^Entidade: ALUNO/ })).toBeTruthy();
  });

  it('interpreta com Ctrl + Enter sem sair do campo', async () => {
    const { user, editor } = setup();

    await replaceCode(user, editor, 'erDiagram\n  ALUNO }o..o{ CURSO : cursa');
    await user.keyboard('{Control>}{Enter}{/Control}');

    // Urgente: interrompe a leitura do campo de código, senão o VoiceOver descarta o anúncio.
    expect(screen.getByRole('alert').textContent).toMatch(/^Diagrama interpretado\./);
    expect(screen.getByRole('status').textContent).toBe('');
    expect(document.activeElement).toBe(editor);

    // Com Cmd + Enter (Mac), igual.
    await user.keyboard('{Meta>}{Enter}{/Meta}');
    expect(screen.getByRole('alert').textContent).toMatch(/^Diagrama interpretado\./);
  });

  it('descreve os erros em texto e leva o cursor até a linha do erro', async () => {
    const { user, editor } = setup();

    await replaceCode(user, editor, 'erDiagram\n  CLIENTE ||..o{ PEDIDO');
    await user.keyboard('{Control>}{Enter}{/Control}');

    expect(screen.getByRole('alert').textContent).toBe(
      '1 erro de sintaxe. Linha 2: O relacionamento precisa de um rótulo depois de "dois-pontos". Código E07.',
    );
    expect(editor.getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByRole('tree')).toBeNull();
    expect(screen.getByText('Corrija os erros de sintaxe para ver a árvore.')).toBeTruthy();

    const errorButton = screen.getByRole('button', {
      name: 'E07 Linha 2: O relacionamento precisa de um rótulo depois de "dois-pontos".',
    });
    await user.click(errorButton);
    const textarea = editor as HTMLTextAreaElement;
    expect(document.activeElement).toBe(textarea);
    expect(textarea.value.slice(textarea.selectionStart, textarea.selectionEnd)).toBe(
      '  CLIENTE ||..o{ PEDIDO',
    );
  });

  it('troca para o tema de alto contraste e lembra a escolha', async () => {
    const { user } = setup();
    expect(document.documentElement.dataset.theme).toBe('default');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Tema' }), 'Alto contraste');
    expect(document.documentElement.dataset.theme).toBe('contrast');

    cleanup();
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('contrast');
  });

  it('troca para o tema escuro e lembra a escolha', async () => {
    const { user } = setup();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Tema' }), 'Escuro');
    expect(document.documentElement.dataset.theme).toBe('dark');

    cleanup();
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('sem tema salvo, segue o modo escuro do sistema', () => {
    const matchMedia = vi.fn((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)',
    }));
    vi.stubGlobal('matchMedia', matchMedia);
    try {
      setup();
      expect(document.documentElement.dataset.theme).toBe('dark');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('sem tema salvo, pedir mais contraste vence o modo escuro', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true })),
    );
    try {
      setup();
      expect(document.documentElement.dataset.theme).toBe('contrast');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('mostra na barra de status a narração do item focado na árvore', async () => {
    const { user } = setup();

    screen.getByRole('treeitem', { name: /^Diagrama ER/ }).focus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByText(/^Foco: Entidade: CLIENTE\./)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));
    expect(screen.queryByText(/^Foco:/)).toBeNull();
  });

  it('oculta e mostra a visualização pelo botão de alternância, e lembra a escolha', async () => {
    const { user } = setup();
    const toggle = screen.getByRole('button', { name: 'Mostrar visualização' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('heading', { level: 2, name: 'Visualização (SVG)' })).toBeTruthy();

    await user.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('heading', { level: 2, name: 'Visualização (SVG)' })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(
      'Visualização oculta. A árvore ocupa a coluna inteira.',
    );
    expect(screen.getByRole('tree', { name: 'Árvore semântica' })).toBeTruthy();

    cleanup();
    render(<App />);
    expect(
      screen.getByRole('button', { name: 'Mostrar visualização' }).getAttribute('aria-pressed'),
    ).toBe('false');

    await user.click(screen.getByRole('button', { name: 'Mostrar visualização' }));
    expect(screen.getByRole('status').textContent).toBe('Visualização visível, abaixo da árvore.');
    expect(screen.getByRole('heading', { level: 2, name: 'Visualização (SVG)' })).toBeTruthy();
  });

  it('não recria a árvore ao alternar a visualização (o foco e os grupos abertos continuam)', async () => {
    const { user } = setup();
    const cliente = screen.getByRole('treeitem', { name: /^Entidade: CLIENTE/ });
    cliente.focus();
    await user.keyboard('{ArrowRight}');
    expect(cliente.getAttribute('aria-expanded')).toBe('true');

    await user.click(screen.getByRole('button', { name: 'Mostrar visualização' }));
    expect(
      screen.getByRole('treeitem', { name: /^Entidade: CLIENTE/ }).getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('destaca no desenho o item focado na árvore e mantém o destaque ao sair dela', async () => {
    const { user } = setup();
    const highlighted = () =>
      [...screen.getByRole('img').querySelectorAll('[data-highlighted]')].map(
        (element) => element.getAttribute('data-entity') ?? element.getAttribute('data-attribute'),
      );
    expect(highlighted()).toEqual([]);

    act(() => screen.getByRole('treeitem', { name: /^Entidade: PEDIDO/ }).focus());
    expect(highlighted()).toEqual(['PEDIDO']);

    // Num grupo da entidade ("Atributos (3)"), o destaque fica na própria entidade.
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'Atributos (3)' }));
    expect(highlighted()).toEqual(['PEDIDO']);

    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowDown}');
    expect(highlighted()).toEqual(['cliente_id']);

    await user.tab();
    expect(highlighted()).toEqual(['cliente_id']);

    await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));
    expect(highlighted()).toEqual([]);
  });

  it('amplia o desenho escondendo o código, sem reiniciar a árvore, e lembra a escolha', async () => {
    const { user } = setup();
    const enlarge = screen.getByRole('button', { name: 'Ampliar desenho' });
    expect(enlarge.getAttribute('aria-pressed')).toBe('false');

    const cliente = screen.getByRole('treeitem', { name: /^Entidade: CLIENTE/ });
    act(() => cliente.focus());
    await user.keyboard('{ArrowRight}');

    await user.click(enlarge);
    expect(enlarge.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('heading', { level: 2, name: 'Código do diagrama' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Visualização (SVG)' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(
      'Desenho ampliado. O código fica oculto e a árvore fica à esquerda.',
    );
    expect(
      screen.getByRole('treeitem', { name: /^Entidade: CLIENTE/ }).getAttribute('aria-expanded'),
    ).toBe('true');

    cleanup();
    render(<App />);
    expect(screen.queryByRole('heading', { level: 2, name: 'Código do diagrama' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Ampliar desenho' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Código do diagrama' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(
      'Desenho no tamanho normal. O código voltou a aparecer.',
    );
  });

  it('desliga a ampliação ao ocultar a visualização', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Ampliar desenho' }));
    expect(screen.queryByRole('heading', { level: 2, name: 'Código do diagrama' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Mostrar visualização' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Código do diagrama' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ampliar desenho' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Mostrar visualização' }));
    expect(
      screen.getByRole('button', { name: 'Ampliar desenho' }).getAttribute('aria-pressed'),
    ).toBe('false');
  });

  it('deixa "Ampliar desenho" a um Tab da árvore', async () => {
    const { user } = setup();
    act(() => screen.getByRole('treeitem', { name: /^Diagrama ER/ }).focus());
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ampliar desenho' }));
  });

  it('mostra os atalhos num diálogo, em frases contínuas, e devolve o foco ao fechar', async () => {
    const { user } = setup();
    const opener = screen.getByRole('button', { name: 'Atalhos de teclado' });
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Atalhos de teclado' });
    for (const group of ['Na árvore semântica', 'No campo de código', 'Na área do desenho']) {
      expect(screen.getByRole('heading', { level: 3, name: group })).toBeTruthy();
    }

    // Cada atalho é um único trecho de texto; as teclas desenhadas ficam escondidas do leitor.
    const shortcut = screen
      .getByText('Setas para cima e para baixo: item anterior e próximo')
      .closest('li')!;
    expect(shortcut.querySelector('[aria-hidden="true"]')?.textContent).toBe('↑↓');
    expect(shortcut.querySelector('span:not([aria-hidden])')!.childNodes).toHaveLength(1);
    // Risco R12: no Windows, Alt + Shift também pode trocar o idioma do teclado.
    expect(screen.getByText(/Alt \+ Shift também pode trocar o idioma/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('deixa a árvore logo depois do título do painel, sem atalhos no caminho', () => {
    setup();
    const panel = screen.getByRole('region', { name: 'Árvore semântica' });
    expect(panel.querySelector('details')).toBeNull();
    expect(screen.queryByText('Atalhos de teclado da árvore')).toBeNull();
  });

  it('começa com a voz desligada e não fala ao navegar', () => {
    const { synthesis } = installSpeechMock();
    setup();
    expect(screen.getByRole('button', { name: 'Voz' }).getAttribute('aria-pressed')).toBe('false');

    act(() => screen.getByRole('treeitem', { name: /^Entidade: CLIENTE/ }).focus());
    expect(synthesis.speak).not.toHaveBeenCalled();
  });

  it('com a voz ligada, fala o item focado na árvore e os anúncios, na velocidade escolhida', async () => {
    const speech = installSpeechMock();
    const { user } = setup();

    await user.click(screen.getByRole('button', { name: 'Voz' }));
    expect(speech.lastText()).toBe('Voz ligada.');
    expect(screen.getByRole('status').textContent).toBe('Voz ligada.');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Velocidade' }), '1,5');
    expect(speech.spoken.at(-1)).toMatchObject({ text: 'Velocidade 1,5.', rate: 1.5 });

    act(() => screen.getByRole('treeitem', { name: /^Entidade: ITEM PEDIDO/ }).focus());
    await waitFor(() =>
      expect(speech.spoken.at(-1)).toMatchObject({
        text: 'Entidade: ITEM PEDIDO. 3 atributos, 2 relacionamentos',
        rate: 1.5,
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));
    expect(speech.lastText()).toMatch(/^Diagrama interpretado\./);

    cleanup();
    render(<App />);
    expect(screen.getByRole('button', { name: 'Voz' }).getAttribute('aria-pressed')).toBe('true');
    expect((screen.getByRole('combobox', { name: 'Velocidade' }) as HTMLSelectElement).value).toBe(
      '1.5',
    );
  });

  it('ao passar rápido por vários itens da árvore, fala só o último (tarefa 49)', () => {
    localStorage.setItem('uml-acessivel:voz', 'true');
    const speech = installSpeechMock();
    setup();
    vi.useFakeTimers();
    try {
      for (const name of [/^Entidade: CLIENTE/, /^Entidade: PEDIDO/, /^Entidade: ITEM PEDIDO/]) {
        act(() => screen.getByRole('treeitem', { name }).focus());
      }
      // Cada item novo cala o anterior na hora, mas só fala depois que a pessoa para.
      expect(speech.synthesis.speak).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(TREE_SPEECH_DELAY_MS - 1));
      expect(speech.synthesis.speak).not.toHaveBeenCalled();

      act(() => vi.advanceTimersByTime(1));
      expect(speech.spoken.map((utterance) => utterance.text)).toEqual([
        'Entidade: ITEM PEDIDO. 3 atributos, 2 relacionamentos',
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Esc também cala o item da árvore que ainda ia ser falado', async () => {
    localStorage.setItem('uml-acessivel:voz', 'true');
    const speech = installSpeechMock();
    const { user } = setup();

    act(() => screen.getByRole('treeitem', { name: /^Entidade: CLIENTE/ }).focus());
    await user.keyboard('{Escape}');
    await new Promise((resolve) => setTimeout(resolve, TREE_SPEECH_DELAY_MS + 50));
    expect(speech.synthesis.speak).not.toHaveBeenCalled();
  });

  it('diz junto do botão Voz que ela é para quem não usa leitor de tela', () => {
    installSpeechMock();
    setup();
    expect(
      screen.getByRole('button', { name: 'Voz', description: 'Para quem não usa leitor de tela' }),
    ).toBeTruthy();
  });

  it('cala a voz com Esc e ao desligar', async () => {
    const speech = installSpeechMock();
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Voz' }));
    const cancels = speech.synthesis.cancel.mock.calls.length;

    speech.synthesis.speaking = true;
    await user.keyboard('{Escape}');
    expect(speech.synthesis.cancel.mock.calls.length).toBe(cancels + 1);

    await user.click(screen.getByRole('button', { name: 'Voz' }));
    expect(speech.synthesis.cancel.mock.calls.length).toBe(cancels + 2);
    expect(screen.getByRole('status').textContent).toBe('Voz desligada.');
    expect(screen.queryByRole('combobox', { name: 'Velocidade' })).toBeNull();
  });

  it('avisa quando o navegador não tem síntese de voz', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Voz' })).toBeNull();
    expect(screen.getByText('Voz indisponível neste navegador')).toBeTruthy();
  });

  it('avisa, de forma visível e falada, quando não há voz em português no sistema', async () => {
    const missing = 'Sem voz em português neste sistema: a fala usa a voz padrão';
    const speech = installSpeechMock();
    const { user } = setup();

    // No Chrome a lista de vozes chega depois do carregamento da página.
    act(() => speech.loadVoices([{ lang: 'en-US', name: 'Samantha' }]));
    await user.click(screen.getByRole('button', { name: 'Voz' }));

    expect(screen.getByText(missing)).toBeTruthy();
    expect(speech.lastText()).toBe(`Voz ligada. ${missing}.`);
  });

  it('não mostra o aviso quando há voz em português ou a lista de vozes ainda não carregou', async () => {
    const speech = installSpeechMock();
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Voz' }));
    expect(screen.queryByText(/Sem voz em português/)).toBeNull();

    act(() => speech.loadVoices([{ lang: 'pt-BR', name: 'Luciana' }]));
    expect(screen.queryByText(/Sem voz em português/)).toBeNull();
  });

  describe('ao reinterpretar (#34)', () => {
    const current = () =>
      screen.getAllByRole('treeitem').find((item) => item.getAttribute('tabindex') === '0');

    async function openClienteAttribute(user: ReturnType<typeof userEvent.setup>) {
      act(() => screen.getByRole('treeitem', { name: /^Entidade: CLIENTE/ }).focus());
      await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
      expect(document.activeElement).toBe(
        screen.getByRole('treeitem', { name: 'id: int, chave primária' }),
      );
    }

    it('mantém os grupos abertos e o item atual, sem tirar o foco de quem interpretou', async () => {
      const { user } = setup();
      await openClienteAttribute(user);

      const interpretButton = screen.getByRole('button', { name: 'Interpretar diagrama' });
      await user.click(interpretButton);

      expect(document.activeElement).toBe(interpretButton);
      expect(
        screen.getByRole('treeitem', { name: /^Entidade: CLIENTE/ }).getAttribute('aria-expanded'),
      ).toBe('true');
      expect(current()?.getAttribute('aria-label')).toBe('id: int, chave primária');
    });

    it('leva o item atual para o ancestral mais próximo quando ele some', async () => {
      const { user, editor } = setup();
      await openClienteAttribute(user);

      await replaceCode(user, editor, exampleDiagram.replaceAll('CLIENTE', 'CONSUMIDOR'));
      await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));
      expect(current()?.getAttribute('aria-label')).toBe('Entidades (4)');
    });

    it('volta ao estado de antes do erro depois de corrigir o código', async () => {
      const { user, editor } = setup();
      await openClienteAttribute(user);

      await replaceCode(user, editor, 'erDiagram\n  CLIENTE ||..o{ PEDIDO');
      await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));
      expect(screen.queryByRole('tree')).toBeNull();

      await replaceCode(user, editor, exampleDiagram);
      await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));
      expect(current()?.getAttribute('aria-label')).toBe('id: int, chave primária');
    });
  });

  describe('atalhos para os painéis (#33)', () => {
    const pressPanel = (user: ReturnType<typeof userEvent.setup>, number: 1 | 2 | 3) =>
      user.keyboard(`{Alt>}{Shift>}${number}{/Shift}{/Alt}`);

    it('não põe o foco em nada ao abrir a página (tarefa 48)', () => {
      setup();
      expect(document.activeElement).toBe(document.body);
    });

    it('tem "Ir para a árvore" como primeira parada de Tab, levando ao item atual', async () => {
      const { user } = setup();
      await user.tab();
      const skipLink = screen.getByRole('link', { name: 'Ir para a árvore' });
      expect(document.activeElement).toBe(skipLink);

      await user.keyboard('{Enter}');
      expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: /^Diagrama ER/ }));
    });

    it('vai para a árvore, o código e o desenho com Alt + Shift + 2, 1 e 3, de dentro do campo de código', async () => {
      const { user, editor } = setup();
      await user.click(editor);

      await pressPanel(user, 2);
      expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: /^Diagrama ER/ }));

      await pressPanel(user, 3);
      expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Área do diagrama' }));

      await pressPanel(user, 1);
      expect(document.activeElement).toBe(editor);
      expect((editor as HTMLTextAreaElement).value).toBe(exampleDiagram);
    });

    it('mostra o painel oculto antes de levar o foco até ele', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Ampliar desenho' }));
      await pressPanel(user, 1);
      expect(document.activeElement).toBe(
        screen.getByRole('textbox', { name: 'Editor (sintaxe erDiagram do Mermaid)' }),
      );

      await user.click(screen.getByRole('button', { name: 'Mostrar visualização' }));
      await pressPanel(user, 3);
      expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Área do diagrama' }));
    });

    it('leva à lista de erros quando não há árvore', async () => {
      const { user, editor } = setup();
      await replaceCode(user, editor, 'erDiagram\n  CLIENTE ||..o{ PEDIDO');
      await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));

      await pressPanel(user, 2);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /^E07/ }));
      expect(screen.getByRole('status').textContent).toBe(
        'Não há árvore: corrija os erros de sintaxe. O foco está na lista de erros.',
      );
    });
  });

  describe('da árvore para o código (#35)', () => {
    const clienteIdLine = exampleDiagram.split('\n').indexOf('    int cliente_id FK') + 1;

    async function focusClienteId(user: ReturnType<typeof userEvent.setup>) {
      act(() => screen.getByRole('treeitem', { name: /^Entidade: PEDIDO/ }).focus());
      await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowDown}');
      expect(document.activeElement).toBe(
        screen.getByRole('treeitem', { name: 'cliente id: int, chave estrangeira' }),
      );
    }

    it('Shift + Enter leva o cursor à linha do item no código e anuncia a linha', async () => {
      const { user, editor } = setup();
      await focusClienteId(user);

      await user.keyboard('{Shift>}{Enter}{/Shift}');
      const textarea = editor as HTMLTextAreaElement;
      expect(document.activeElement).toBe(textarea);
      expect(textarea.value.slice(textarea.selectionStart, textarea.selectionEnd)).toBe(
        '    int cliente_id FK',
      );
      // Anúncio urgente (interrompe a leitura do campo de código pelo leitor de tela).
      await waitFor(() =>
        expect(screen.getByRole('alert').textContent).toBe(
          `Linha ${clienteIdLine} do código: int cliente id FK.`,
        ),
      );
      expect(screen.getByRole('status').textContent).toBe('');

      // Volta para o mesmo item da árvore.
      await user.keyboard('{Alt>}{Shift>}2{/Shift}{/Alt}');
      expect(document.activeElement).toBe(
        screen.getByRole('treeitem', { name: 'cliente id: int, chave estrangeira' }),
      );
    });

    it('avisa quando o item não tem linha (grupos)', async () => {
      const { user } = setup();
      const group = screen.getByRole('treeitem', { name: 'Entidades (4)' });
      act(() => group.focus());

      await user.keyboard('{Shift>}{Enter}{/Shift}');
      expect(document.activeElement).toBe(group);
      expect(screen.getByRole('status').textContent).toBe('Este item não tem uma linha no código.');
    });

    it('mostra o código antes, se ele estiver oculto pelo "Ampliar desenho"', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Ampliar desenho' }));
      await focusClienteId(user);

      await user.keyboard('{Shift>}{Enter}{/Shift}');
      const textarea = screen.getByRole('textbox', {
        name: 'Editor (sintaxe erDiagram do Mermaid)',
      }) as HTMLTextAreaElement;
      expect(document.activeElement).toBe(textarea);
      expect(textarea.value.slice(textarea.selectionStart, textarea.selectionEnd)).toBe(
        '    int cliente_id FK',
      );
    });
  });

  describe('numeração das linhas do código', () => {
    it('mostra um número por linha, escondido do leitor de tela', async () => {
      const { user, editor } = setup();
      const gutter = screen.getByTestId('numeracao-linhas');

      expect(gutter.getAttribute('aria-hidden')).toBe('true');
      expect(editor.getAttribute('wrap')).toBe('off');

      await replaceCode(user, editor, 'erDiagram\n  CLIENTE\n  PEDIDO');
      expect(gutter.textContent).toBe('123');

      await user.keyboard('{Enter}  PRODUTO');
      expect(gutter.textContent).toBe('1234');
    });

    it('destaca o número da linha onde está o cursor', async () => {
      const { user, editor } = setup();
      await replaceCode(user, editor, 'erDiagram\n  CLIENTE\n  PEDIDO');
      const numbers = () => Array.from(screen.getByTestId('numeracao-linhas').children);

      expect(numbers()[2].className).toContain('font-semibold');

      (editor as HTMLTextAreaElement).setSelectionRange(0, 0);
      await user.keyboard('{ArrowRight}');
      expect(numbers()[0].className).toContain('font-semibold');
      expect(numbers()[2].className).not.toContain('font-semibold');
    });
  });

  describe('exportar descrição (#27)', () => {
    it('baixa a descrição em Markdown e anuncia o arquivo', async () => {
      const { user } = setup();
      let exported: Blob | undefined;
      Object.assign(URL, {
        createObjectURL: vi.fn((blob: Blob) => {
          exported = blob;
          return 'blob:diagrama';
        }),
        revokeObjectURL: vi.fn(),
      });
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      await user.click(screen.getByRole('button', { name: 'Exportar descrição (.md)' }));

      expect(click).toHaveBeenCalled();
      expect(exported?.type).toBe('text/markdown;charset=utf-8');
      const text = await exported!.text();
      expect(text).toMatch(/^# Diagrama ER\n\nDiagrama ER com 4 entidades e 3 relacionamentos\./);
      expect(text).toContain('### ITEM_PEDIDO');
      expect(screen.getByRole('status').textContent).toBe('Descrição exportada: diagrama-er.md.');
      click.mockRestore();
    });

    it('avisa que não há o que exportar quando o código tem erros', async () => {
      const { user, editor } = setup();
      await replaceCode(user, editor, 'erDiagram\n  CLIENTE ||..o{ PEDIDO');
      await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));

      await user.click(screen.getByRole('button', { name: 'Exportar descrição (.md)' }));
      expect(screen.getByRole('status').textContent).toBe(
        'Não há descrição para exportar: corrija os erros de sintaxe.',
      );
    });
  });

  it('ao ativar um erro com posição conhecida, seleciona só o trecho com problema (#29)', async () => {
    const { user, editor } = setup();
    await replaceCode(user, editor, 'erDiagram\n  CLIENTE {\n    int id XK\n  }');
    await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));

    await user.click(screen.getByRole('button', { name: /^E05/ }));
    const textarea = editor as HTMLTextAreaElement;
    expect(textarea.value.slice(textarea.selectionStart, textarea.selectionEnd)).toBe('XK');
  });

  it('mostra e anuncia o aviso de chave estrangeira sem relacionamento, mantendo a árvore (#30)', async () => {
    const { user, editor } = setup();
    await replaceCode(
      user,
      editor,
      'erDiagram\n  ITEM {\n    int id PK\n    int pedido_id FK\n  }',
    );
    await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));

    expect(screen.getByRole('tree')).toBeTruthy();
    const status = screen.getByRole('status').textContent ?? '';
    expect(status).toMatch(/^Diagrama interpretado\..* A árvore foi atualizada\. /);
    expect(status).toContain(
      '1 aviso: Linha 4: A entidade ITEM tem chave estrangeira (pedido id), mas não participa de nenhum relacionamento.',
    );
    expect(screen.getByRole('heading', { level: 3, name: '1 aviso' })).toBeTruthy();
    expect(editor.getAttribute('aria-describedby')).toContain('codigo-diagrama-avisos');

    await user.click(screen.getByRole('button', { name: /^W01/ }));
    const textarea = editor as HTMLTextAreaElement;
    expect(textarea.value.slice(textarea.selectionStart, textarea.selectionEnd)).toBe(
      '    int pedido_id FK',
    );
  });

  describe('salvar o diagrama, limpar e carregar exemplo', () => {
    const OWN_CODE = 'erDiagram\n  ALUNO }o..o{ CURSO : cursa';
    const EMPTY_TEXT =
      'O editor está vazio: escreva ou cole um diagrama, ou ative "Carregar exemplo".';

    it('reabre com o código da última visita, já interpretado', async () => {
      const { user, editor } = setup();
      await replaceCode(user, editor, OWN_CODE);
      cleanup();

      const { editor: reopened } = setup();
      expect((reopened as HTMLTextAreaElement).value).toBe(OWN_CODE);
      expect(screen.getByRole('treeitem', { name: /^Entidade: ALUNO/ })).toBeTruthy();
    });

    it('reabre vazio se a pessoa limpou o editor', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Limpar código' }));
      cleanup();

      const { editor } = setup();
      expect((editor as HTMLTextAreaElement).value).toBe('');
    });

    it('limpa sem perguntar quando o código é o exemplo, e leva o foco ao editor', async () => {
      const { user, editor } = setup();

      await user.click(screen.getByRole('button', { name: 'Limpar código' }));

      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect((editor as HTMLTextAreaElement).value).toBe('');
      expect(document.activeElement).toBe(editor);
      // Só depois de o leitor começar a ler o campo focado; junto com o foco, o NVDA descarta.
      expect(screen.getByRole('status').textContent).toBe('');
      await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Editor limpo.'));
    });

    it('com o editor vazio, não mostra erro: árvore e desenho explicam o que fazer', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Limpar código' }));

      expect(screen.queryByRole('heading', { name: /erro/ })).toBeNull();
      expect(screen.queryByRole('tree')).toBeNull();
      expect(screen.getAllByText(EMPTY_TEXT)).toHaveLength(2);
    });

    it('ao reabrir vazio, também não mostra erro', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Limpar código' }));
      cleanup();

      setup();
      expect(screen.queryByRole('heading', { name: /erro/ })).toBeNull();
      expect(screen.getAllByText(EMPTY_TEXT)).toHaveLength(2);
    });

    it('ao interpretar o editor vazio, avisa em vez de dar erro de sintaxe', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Limpar código' }));
      await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));

      expect(screen.getByRole('status').textContent).toBe(EMPTY_TEXT);
      expect(screen.queryByRole('heading', { name: /erro/ })).toBeNull();
    });

    it('com o editor vazio, Alt+Shift+2 leva ao editor e explica por quê', async () => {
      const { user, editor } = setup();
      await user.click(screen.getByRole('button', { name: 'Limpar código' }));
      (document.activeElement as HTMLElement).blur();

      await user.keyboard('{Alt>}{Shift>}2{/Shift}{/Alt}');

      expect(document.activeElement).toBe(editor);
      expect(screen.getByRole('status').textContent).toBe(
        'Não há árvore: o editor está vazio. O foco está no editor.',
      );
    });

    it('antes de apagar código próprio, abre um diálogo com o foco nele, e o Tab vai a Cancelar', async () => {
      const { user, editor } = setup();
      await replaceCode(user, editor, OWN_CODE);
      const clearButton = screen.getByRole('button', { name: 'Limpar código' });

      await user.click(clearButton);

      const dialog = screen.getByRole('alertdialog', {
        name: 'Descartar o código atual?',
        description: 'O código que você escreveu será apagado. Não dá para desfazer.',
      });
      // Foco no diálogo (não num botão): o leitor lê título e mensagem, e Enter não apaga nada.
      expect(document.activeElement).toBe(dialog);
      await user.keyboard('{Enter}');
      expect((editor as HTMLTextAreaElement).value).toBe(OWN_CODE);
      await user.tab();
      expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancelar' }));

      await user.keyboard('{Enter}');

      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect((editor as HTMLTextAreaElement).value).toBe(OWN_CODE);
      expect(document.activeElement).toBe(clearButton);
    });

    it('Esc cancela o diálogo e devolve o foco ao botão', async () => {
      const { user, editor } = setup();
      await replaceCode(user, editor, OWN_CODE);
      const exampleButton = screen.getByRole('button', { name: 'Carregar exemplo' });
      await user.click(exampleButton);

      await user.keyboard('{Escape}');

      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect((editor as HTMLTextAreaElement).value).toBe(OWN_CODE);
      expect(document.activeElement).toBe(exampleButton);
    });

    it('trata o fechamento pelo próprio navegador (evento cancel) como cancelar', async () => {
      const { user, editor } = setup();
      await replaceCode(user, editor, OWN_CODE);
      const clearButton = screen.getByRole('button', { name: 'Limpar código' });
      await user.click(clearButton);

      fireEvent(
        screen.getByRole('alertdialog'),
        new Event('cancel', { bubbles: false, cancelable: true }),
      );

      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect((editor as HTMLTextAreaElement).value).toBe(OWN_CODE);
      expect(document.activeElement).toBe(clearButton);
    });

    it('confirmar "Apagar código" limpa o editor e leva o foco a ele', async () => {
      const { user, editor } = setup();
      await replaceCode(user, editor, OWN_CODE);
      await user.click(screen.getByRole('button', { name: 'Limpar código' }));

      await user.click(screen.getByRole('button', { name: 'Apagar código' }));

      expect((editor as HTMLTextAreaElement).value).toBe('');
      expect(document.activeElement).toBe(editor);
    });

    it('com a voz ligada, fala o diálogo de confirmação', async () => {
      const mock = installSpeechMock();
      localStorage.setItem('uml-acessivel:voz', 'true');
      const { user, editor } = setup();
      await replaceCode(user, editor, OWN_CODE);

      await user.click(screen.getByRole('button', { name: 'Limpar código' }));

      expect(mock.lastText()).toBe(
        'Descartar o código atual? O código que você escreveu será apagado. Não dá para desfazer.',
      );
    });

    it('carrega o exemplo, interpreta e anuncia', async () => {
      const { user, editor } = setup();
      await replaceCode(user, editor, OWN_CODE);
      await user.click(screen.getByRole('button', { name: 'Interpretar diagrama' }));

      await user.click(screen.getByRole('button', { name: 'Carregar exemplo' }));
      const dialog = screen.getByRole('alertdialog', {
        description:
          'O código que você escreveu será substituído pelo exemplo. Não dá para desfazer.',
      });
      await user.click(within(dialog).getByRole('button', { name: 'Substituir pelo exemplo' }));

      expect((editor as HTMLTextAreaElement).value).toBe(exampleDiagram);
      expect(screen.getByRole('treeitem', { name: /^Entidade: CLIENTE/ })).toBeTruthy();
      // O foco volta ao botão "Carregar exemplo"; o anúncio vem depois, para o NVDA não descartá-lo.
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Carregar exemplo' }));
      expect(screen.getByRole('status').textContent).not.toMatch(/^Exemplo carregado/);
      await waitFor(() =>
        expect(screen.getByRole('status').textContent).toMatch(
          /^Exemplo carregado\. Diagrama interpretado\./,
        ),
      );
    });
  });
});
