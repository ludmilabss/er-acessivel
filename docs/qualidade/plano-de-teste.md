# Plano de teste — ER Acessível

## 1. Objetivo

Definir o que será testado, como e por quem, cobrindo o que já foi entregue até a Entrega 5 (fundação técnica, parser ER completo, árvore semântica, integração com React, navegação por teclado e temas). Este é o primeiro documento de qualidade formal do projeto: até aqui não havia plano de teste, matriz de risco nem casos de teste registrados, apesar de o time já manter testes de desenvolvedor em `src/**/*.test.ts`.

## 2. Escopo

### 2.1 Em escopo nesta rodada

- Parser de diagramas ER (`src/core/parser/parser.ts`), incluindo todos os códigos de erro E01–E14 da gramática e o novo aviso **W01** (atualizado) — chave estrangeira sem relacionamento, que não bloqueia a árvore.
- Modelo de dados e árvore semântica (`src/core/model.ts`, `src/core/semanticTree/semanticTree.ts`).
- Textos de narração (`src/core/narration/narration.ts`) e o anúncio de resultado da interpretação, incluindo avisos (`src/ui/speech/announcements.ts`).
- Navegação por teclado na árvore WAI-ARIA Treeview (`src/ui/tree/SemanticTree.tsx`, `src/ui/tree/treeNavigation.ts`), incluindo os novos atalhos Alt+Shift+1/2/3 (ir a um painel) e Shift+Enter (item da árvore → linha no código) **(atualizado)**.
- Integração com React: três painéis, editor de código, lista de erros/avisos, troca de tema (`src/App.tsx`).
- **(novo)** Código do diagrama salvo no navegador entre visitas, botões "Limpar código" e "Carregar exemplo", com confirmação num diálogo acessível antes de apagar código próprio (`src/App.tsx`, `src/ui/lib/preferences.ts`, `src/ui/components/ConfirmDialog.tsx`).
- **(atualizado)** Renderização SVG do diagrama, sincronizada com o foco da árvore, zoom de 50% a 400% e modo "Ampliar desenho" (RF05 — `src/ui/preview/DiagramPreview.tsx`, `src/ui/preview/diagramLayout.ts`).
- **(atualizado)** Narração por Web Speech API, com controle de velocidade (RF04 — `src/ui/speech/speech.ts`).
- **(atualizado)** Exportação da descrição do diagrama em Markdown (RF08 — `src/core/export/markdownExport.ts`).
- Temas Padrão, Escuro e Alto Contraste (`src/index.css`, `src/ui/lib/preferences.ts`), incluindo persistência da escolha.
- Validação de sintaxe e comunicação de erro em texto, com seleção do trecho exato do problema quando conhecido (RF09 — `src/ui/editor/ErrorList.tsx`, `src/ui/editor/DiagramEditor.tsx`) **(atualizado)**.
- Desempenho do parser (RNF02 — meta de 500 ms), já medido em [`docs/relatorio-desempenho.md`](../relatorio-desempenho.md), agora também no navegador (`src/bench/`).
- Checagem automatizada de acessibilidade com axe-core (estrutura e papéis ARIA) e medição automatizada do contraste das cores dos três temas (`tests/acessibilidade/contraste.test.ts`).

### 2.2 Fora de escopo nesta rodada (ainda não implementado ou não cobre esta fase)

- Sinais sonoros por tipo de cardinalidade (RF07) — retirados do escopo: a narração já diz o tipo do relacionamento.
- Diagramas de Sequência, Casos de Uso e Estado, tema Sépia — fora do MVP ER atual.
- Testes de usabilidade com usuários reais de leitor de tela — desejável, não bloqueante, conforme a proposta.
- Suporte a leitores de tela móveis (TalkBack/VoiceOver) — fora de escopo do projeto (RNF04).

### 2.3 Observação sobre o material de referência

A proposta de projeto e os cenários de persona descrevem diagramas de classes (heranças, métodos, composição/agregação). O que está implementado e documentado em `docs/gramatica-er.md` é o subconjunto `erDiagram` (entidade, atributo, cardinalidade, relacionamento). Os casos de teste deste plano usam a terminologia do produto real (entidade/atributo/relacionamento), adaptando os cenários de persona sem alterar a intenção original (ex.: o cenário de herança do Felipe passa a usar "Enter em um relacionamento leva à entidade de destino"). Esse desvio entre proposta e MVP está registrado na matriz de risco.

## 3. Estratégia de teste

| Camada | Técnica | Onde roda | Responsável |
|---|---|---|---|
| Núcleo (parser → árvore → narração) | Testes automatizados de ponta a ponta (cenário completo, caixa-preta sobre a API pública) | Vitest, em `tests/e2e/` | Vitória (escreve), time (mantém) |
| Núcleo (unidades) | Testes unitários já existentes | Vitest, em `src/core/**/*.test.ts` | Divaldo / time |
| Interface (comportamento) | Testes de componente (Testing Library) já existentes | Vitest + jsdom, em `src/**/*.test.tsx` | Ludmila / time |
| Interface (estrutura ARIA) | axe-core automatizado | Vitest + jsdom, `tests/acessibilidade/accessibility.test.tsx` | time |
| Interface (contraste de cor) | Razão de contraste calculada a partir das cores do CSS, nos três temas | Vitest, `tests/acessibilidade/contraste.test.ts` | time |
| Interface em navegador real | Foco ao carregar e recarregar, atalhos, fluxos do diálogo, fotografia da árvore de acessibilidade e axe-core com contraste, em Chromium, Firefox e WebKit | Playwright, em `tests/navegador/` (`npm run test:navegador`) | time |
| Interface (experiência real) | Roteiros manuais por persona | Chrome, Firefox, Edge (desktop) + NVDA (Windows) | Vitória |
| Desempenho | Benchmark automatizado (meta RNF02 < 500 ms) | Vitest, `src/core/fixtures/performance.test.ts` | Divaldo / time |

A suíte de ponta a ponta criada nesta entrega (`tests/e2e/`) não repete os testes unitários do parser: ela valida cenários completos — um diagrama real entra, e o resultado esperado é conferido em todas as camadas do núcleo (diagrama, árvore, narração, erro), do jeito que a interface realmente consome essa API.

## 4. Ambiente de teste

- **Automatizado:** Node.js LTS + Vitest 5, com jsdom. Comando: `npm test` (ou `npm run test:watch` durante o desenvolvimento). Em navegador de verdade: Playwright com Chromium, Firefox e WebKit, pelo comando `npm run test:navegador`.
- **Manual:** Chrome, Firefox e Edge atualizados, em desktop (conforme RNF04). Leitor de tela: NVDA (gratuito), no Windows, para os roteiros do Lucas.
- **Dados de teste:** o diagrama de exemplo embutido (`src/ui/lib/exampleDiagram.ts`) e diagramas específicos por caso, descritos em cada roteiro/teste.

## 5. Critérios de entrada

- Branch de origem (`feat/interface-arvore-navegavel`) compilando e com `npm test` e `npm run lint` passando.
- Build de desenvolvimento rodando localmente (`npm run dev`).

## 6. Critérios de saída

- Todos os casos de teste automatizados de `tests/e2e/` passando.
- Todos os roteiros manuais executáveis nesta fase (ver `docs/qualidade/casos-de-teste-frontend.md`) executados ao menos uma vez, com resultado registrado.
- Riscos da matriz com mitigação aplicada ou aceita explicitamente pelo time.
- RF07 registrado como retirado do escopo (CT-FE-17 cancelado).

## 7. Papéis

| Nome | Papel no projeto | Papel neste plano |
|---|---|---|
| Vitória Caroline | QA (áudio, teclado, acessibilidade) | Autora do plano, da matriz de risco, dos casos e dos testes de ponta a ponta |
| Ludmila Barbosa | Líder de projeto, front-end | Mantém testes de componente e interface |
| Divaldo Verçosa | Engenharia e arquitetura | Mantém testes unitários do núcleo e desempenho |

## 8. Itens testáveis (rastreabilidade)

| ID requisito | Descrição resumida | Prioridade | Status na Entrega 5 | Cobertura |
|---|---|---|---|---|
| RF01 | Entrada de diagrama em texto (Mermaid `erDiagram`) | Alta | Pronto | Automatizado (núcleo) + manual |
| RF02 | Árvore de navegação semântica HTML/ARIA | Alta | Pronto | Automatizado (núcleo + componente) |
| RF03 | Navegação completa por setas do teclado | Alta | Pronto | Automatizado (componente) + manual |
| RF04 | Narração por síntese de voz | Alta | **Pronto** (com aviso visível quando falta voz em português) | Automatizado (componente) + manual (CT-FE-12, CT-FE-13) |
| RF05 | Sincronização do foco com o SVG | Média | **Pronto** (zoom 50–400%, centralização suave, "ajustar à área") | Manual (CT-FE-09 a CT-FE-11) |
| RF06 | Alternância de temas visuais | Média | Pronto (Padrão/Escuro/Alto Contraste) | Automatizado + manual |
| RF07 | Sons por tipo de relacionamento | Baixa | Retirado do escopo | — |
| RF08 | Exportar estrutura em Markdown | Baixa | **Pronto** | Manual (CT-FE-18) |
| RF09 | Validação de sintaxe com erro textual/sonoro, mais aviso W01 (não bloqueante) | Alta | Pronto (textual, com seleção do trecho exato); sonoro depende de RF04 | Automatizado (núcleo) + manual (textual) |
| RNF01 | WCAG 2.2 AA | Alta | Em andamento | Automatizado (estrutura ARIA e contraste de cor) + manual (NVDA) |
| RNF02 | Parsing em menos de 500 ms | Alta | Atendido (ver relatório de desempenho) | Automatizado |
| RNF03 | Independência de mouse | Alta | Pronto | Manual (roteiro Lucas) |
| RNF04 | Compatibilidade Chrome/Firefox/Edge | Média | Em verificação | Manual |

## 9. Entregáveis desta rodada

- [`docs/qualidade/plano-de-teste.md`](plano-de-teste.md) (este documento)
- [`docs/qualidade/matriz-de-risco.md`](matriz-de-risco.md)
- [`docs/qualidade/casos-de-teste-frontend.md`](casos-de-teste-frontend.md)
- [`tests/e2e/interpretacao.test.ts`](../../tests/e2e/interpretacao.test.ts)
- [`tests/e2e/erros.test.ts`](../../tests/e2e/erros.test.ts)

> Um terceiro arquivo (`navegacao-semantica.test.ts`) foi escrito e depois removido: comparando
> teste a teste com a suíte do time, toda a cobertura que ele trazia (classificação de
> relacionamentos, autorrelacionamento, destino do Enter, chave composta) já existia em
> `src/core/parser/parser.test.ts`, `src/core/semanticTree/semanticTree.test.ts` e `src/core/narration/narration.test.ts`,
> em alguns casos com o diagrama idêntico. Por critério de qualidade do próprio conjunto de
> testes — evitar duplicidade que aumenta custo de manutenção sem aumentar proteção real —,
> optou-se por não manter esse arquivo.
