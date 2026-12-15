import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const THEMES = ['Padrão', 'Escuro', 'Alto contraste'] as const;

// No navegador o CSS é o de verdade, então aqui o axe-core também mede o contraste,
// que fica desligado nos testes em jsdom.
test.describe('axe-core no navegador, com contraste', () => {
  for (const theme of THEMES) {
    test(`não tem violações WCAG 2.2 AA no tema ${theme}`, async ({ page }) => {
      await page.goto('/');
      await page.getByRole('combobox', { name: 'Tema' }).selectOption({ label: theme });

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        // Regra experimental do axe: num treeitem aberto ela soma o texto dos filhos ao texto
        // visível e acusa os grupos abertos. A WCAG 2.5.3 é conferida linha a linha em
        // src/ui/tree/SemanticTree.test.tsx ("começa o nome lido pelo texto visível").
        .disableRules(['label-content-name-mismatch'])
        .analyze();
      expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual(
        [],
      );
    });
  }
});
