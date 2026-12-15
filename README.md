# ER Acessível

[![CI](https://github.com/ludmilabss/er-acessivel/actions/workflows/ci.yml/badge.svg)](https://github.com/ludmilabss/er-acessivel/actions/workflows/ci.yml)

Plataforma web para interpretar e navegar **diagramas Entidade-Relacionamento (ER)** por teclado e leitor de tela, pensada para pessoas com deficiência visual (cegueira total e baixa visão) ou sensibilidade à luz.

> Projeto acadêmico (TCC) em desenvolvimento.

## O problema

Ferramentas tradicionais de diagramação dependem de imagens e desenhos vetoriais estáticos. Para quem usa leitor de tela, um diagrama vira apenas "imagem, 800 por 600 pixels". Para quem tem baixa visão ou fotofobia, fundos brancos intensos e zoom que quebra o layout tornam a leitura cansativa ou impossível.

## A solução

O usuário escreve ou cola o diagrama em texto (sintaxe `erDiagram` do Mermaid) e o sistema gera duas saídas sincronizadas:

- **Árvore semântica navegável** pelo teclado, compatível com leitores de tela (padrão WAI-ARIA Treeview) e com narração por síntese de voz.
- **Diagrama visual em SVG**, com alto contraste, zoom de até 400% e indicador de foco expandido.

## Funcionalidades (MVP)

- Entrada de diagramas ER em código textual, interpretado com o botão ou Ctrl + Enter (Cmd + Enter no Mac)
- O código fica salvo no navegador e volta ao reabrir a página; na primeira visita, abre um diagrama de exemplo. Botões para limpar o código e recarregar o exemplo, com confirmação antes de apagar código próprio
- Árvore de navegação semântica em HTML/ARIA (entidades, atributos e relacionamentos), no padrão WAI-ARIA Treeview
- Navegação completa por teclado, sem uso de mouse: setas na árvore, Enter segue um relacionamento até a outra entidade, Shift + Enter vai à linha do item no código, Alt + Shift + 1, 2 e 3 vão aos painéis
- Narração das propriedades e relacionamentos do elemento focado, pelo leitor de tela e por voz própria opcional (Web Speech API), com velocidade ajustável
- Diagrama em SVG sincronizado com a árvore: o item focado fica destacado no desenho
- Zoom do desenho de 50% a 400% e opção de ampliar o desenho
- Temas visuais: Padrão, Escuro (contraste moderado, para fotofobia) e Alto Contraste (amarelo sobre preto); sem tema salvo, segue a preferência de contraste e de modo escuro do sistema
- Validação de sintaxe com erros comunicados em texto e anunciados (código, linha e motivo); o editor seleciona o trecho com problema
- Avisos que não bloqueiam (ex.: chave estrangeira em entidade sem relacionamento)
- Exportação da descrição do diagrama em Markdown

> Os sinais sonoros por tipo de cardinalidade, previstos no início, foram retirados: a narração já diz o tipo do relacionamento, e o som não acrescentava informação.

## Tecnologias

- TypeScript e React (Vite)
- Tailwind CSS
- Parser próprio para um subconjunto do `erDiagram` do Mermaid
- Web Speech API (`window.speechSynthesis`)
- Vitest, Testing Library e axe-core para testes; Playwright para testes em navegador de verdade (Chromium, Firefox e WebKit)

## Acessibilidade

O projeto segue a **WCAG 2.2, nível AA** como base obrigatória. Os testes combinam verificação automatizada (axe-core) e testes manuais com os leitores de tela NVDA e VoiceOver. Navegadores suportados nesta fase: Chrome, Firefox, Edge e Safari, em desktop. Os critérios de pronto e a checklist de acessibilidade estão na [Definition of Done](docs/definition-of-done.md).

## Como rodar o projeto

Pré-requisitos: [Node.js](https://nodejs.org/) (versão LTS) e Git.

```bash
git clone https://github.com/ludmilabss/er-acessivel.git
cd er-acessivel
npm install
npm run dev
```

Depois, abra o endereço que aparece no terminal (geralmente <http://localhost:5173>).

Outros comandos:

| Comando | O que faz |
|---|---|
| `npm run lint` | Verifica o código com ESLint, incluindo regras de acessibilidade (jsx-a11y) |
| `npm run format` | Formata o código com Prettier |
| `npm run format:check` | Só confere a formatação, sem alterar |
| `npm test` | Roda os testes uma vez (Vitest) |
| `npm run test:watch` | Roda os testes e repete a cada alteração |
| `npm run test:navegador` | Gera o build e roda os testes em Chromium, Firefox e WebKit (Playwright). Na primeira vez, instale os navegadores com `npx playwright install --with-deps chromium firefox webkit` |
| `npm run build` | Checa os tipos e gera a versão de produção em `dist/` |
| `npm run preview` | Abre localmente a versão gerada pelo build |
| `npm run bench:build` e `npm run bench:preview` | Gera e abre a página que mede o desempenho no navegador (`/bench.html`) |

> O `eslint-plugin-jsx-a11y` ainda não tem suporte oficial ao ESLint 10. Por isso, ele foi liberado pelo campo `overrides` do `package.json`.

## Estrutura do repositório

```text
er-acessivel/
├── docs/
│   ├── gramatica-er.md          # Sintaxe erDiagram aceita, erros e avisos
│   ├── parser-tecnico.md        # Documentação técnica do núcleo
│   ├── relatorio-desempenho.md  # Medições (Node e navegador) contra a meta de 500 ms
│   ├── definition-of-done.md    # Critérios de pronto e checklist de acessibilidade
│   └── qualidade/               # Plano de teste, matriz de risco e casos de teste manuais
├── public/                      # Arquivos estáticos (favicon)
├── src/
│   ├── core/                    # Núcleo em TypeScript puro (sem React)
│   │   ├── index.ts             # API pública: a interface importa o núcleo só por aqui
│   │   ├── model.ts             # Tipos do diagrama, erros e avisos
│   │   ├── parser/              # Interpretação do texto erDiagram
│   │   ├── semanticTree/        # Árvore semântica navegável
│   │   ├── narration/           # Textos lidos pelo leitor de tela e pela voz
│   │   ├── export/              # Exportação da descrição em Markdown
│   │   └── fixtures/            # Diagramas de exemplo e de desempenho, com seus testes
│   ├── ui/                      # Interface em React
│   │   ├── editor/              # Editor de código e lista de erros
│   │   ├── tree/                # Árvore WAI-ARIA e navegação por teclado
│   │   ├── preview/             # Desenho em SVG, layout e zoom
│   │   ├── speech/              # Voz, pronúncia e anúncios no aria-live
│   │   ├── components/          # Componentes comuns (seletor, botão alternável, diálogo de atalhos)
│   │   └── lib/                 # Preferências, download e diagrama de exemplo
│   ├── bench/                   # Página de medição de desempenho no navegador
│   ├── App.tsx                  # Componente raiz: painéis, barra de ferramentas e anúncios
│   ├── main.tsx                 # Ponto de entrada da aplicação
│   └── index.css                # Tailwind CSS e as cores dos temas
├── tests/
│   ├── e2e/                     # Cenários completos sobre a API pública do núcleo
│   └── acessibilidade/          # axe-core sobre a aplicação inteira
├── bench.html                   # Página do benchmark
├── eslint.config.js
├── vite.config.ts
└── package.json
```

Os testes unitários e de componente ficam ao lado do arquivo que testam (`parser.ts` e `parser.test.ts` na mesma pasta). Em `tests/` ficam só os testes que atravessam o projeto inteiro.

A regra central é que **nada em `core/` importa React**. Assim, o parser e o modelo podem ser testados de forma isolada e reaproveitados. Os detalhes estão na [documentação técnica](docs/parser-tecnico.md).

## Equipe

| Nome | Papel |
|---|---|
| Ludmila Barbosa | Líder de projeto e desenvolvedora front-end |
| Divaldo Verçosa | Engenheiro de software e arquitetura |
| Vitória Caroline | QA (síntese de áudio, navegação por teclado e testes de acessibilidade) |

## Fluxo de trabalho

Trabalhamos com Scrum/Kanban, em sprints de 15 dias. Cada sprint termina com um encontro e uma apresentação do andamento. O acompanhamento é feito no quadro do projeto, com as milestones **Entrega 2 a 6**.

### Branches

Toda mudança sai de uma branch a partir da `main`, com o formato `tipo/descricao-curta`:

- `feat/parser-entidades`
- `fix/foco-teclado`
- `docs/gramatica-er`
- `chore/projeto-base`

### Commits e Pull Requests

Mensagens e títulos de PR seguem o padrão `tipo: descrição curta (#issue)`:

- `feat`: funcionalidade nova
- `fix`: correção de erro
- `docs`: documentação
- `test`: testes e exemplos de teste
- `chore`: configuração, CI e ferramentas
- `refactor`: reorganização de código sem mudar o comportamento

Exemplo: `feat: implementa parser de entidades e atributos (#5)`

### Integração contínua

A cada pull request e a cada push na `main`, o GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) instala o projeto do zero e roda `npm run lint`, `npm run format:check`, `npm test`, `npm run build` e `npm run bench:build`, e, num job à parte, `npm run test:navegador` nos três navegadores. Se algum falhar, o PR mostra um ❌ e o log aponta o comando e o erro. Para reproduzir antes de abrir o PR, rode os mesmos comandos localmente.

Regras:

- A `main` é protegida: nada entra sem Pull Request
- Todo PR precisa de pelo menos 1 aprovação de outra pessoa da equipe
- Um PR para cada issue, sempre que possível
- O modelo de PR traz o checklist de acessibilidade para mudanças na interface

### Definition of Done

Uma tarefa só é considerada pronta quando atende à nossa [Definition of Done](docs/definition-of-done.md), que inclui a checklist de acessibilidade. O modelo de PR traz a mesma checklist.

## Cronograma

| Entrega | Data | Foco |
|---|---|---|
| 2 | 13/10/2026 | Projeto base e parser de entidades |
| 3 | 27/10/2026 | Relacionamentos, cardinalidades e árvore semântica |
| 4 | 10/11/2026 | Integração com React e navegação por teclado |
| 5 | 24/11/2026 | SVG, temas e síntese de voz |
| 6 | 08/12/2026 | Exportação, testes de acessibilidade e fechamento |

## Licença

Distribuído sob a licença MIT.
