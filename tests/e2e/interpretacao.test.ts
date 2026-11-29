// Ponta a ponta: do texto colado até o anúncio lido pelo leitor de tela, para o diagrama
// que abre por padrão na aplicação.
import { describe, expect, it } from 'vitest';
import { parseErDiagram } from '../../src/core';
import { describeParseResult } from '../../src/ui/speech/announcements';
import { exampleDiagram } from '../../src/ui/lib/exampleDiagram';

describe('CT-E2E-01 · interpretação do diagrama de exemplo (ponta a ponta)', () => {
  it('anuncia o resultado como o leitor de tela vai ouvir (RF02, RF09)', () => {
    const result = parseErDiagram(exampleDiagram);

    expect(describeParseResult(result)).toBe(
      'Diagrama interpretado. Diagrama ER com 4 entidades e 3 relacionamentos. A árvore foi atualizada.',
    );
  });
});
