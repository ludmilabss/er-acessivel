import { expect, test } from '@playwright/test';

/**
 * Fotografia da árvore de acessibilidade com o diagrama de exemplo: papéis, nomes, níveis e
 * grupos abertos. Uma mudança sem querer no que o leitor de tela lê faz este teste falhar.
 * Se a mudança foi de propósito, atualize com: npx playwright test --update-snapshots
 */
test('a árvore semântica do exemplo mantém nomes, papéis e níveis (E1, E3)', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Alt+Shift+Digit2');
  // Abre ITEM_PEDIDO e o grupo de atributos dele.
  const itemPedido = page.getByRole('treeitem', { name: /^Entidade: ITEM PEDIDO/ });
  await itemPedido.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');

  await expect(page.getByRole('tree', { name: 'Árvore semântica' })).toMatchAriaSnapshot(`
    - tree "Árvore semântica":
      - treeitem "Diagrama ER com 4 entidades e 3 relacionamentos" [expanded] [level=1]:
        - group:
          - treeitem "Entidades (4)" [expanded] [level=2]:
            - group:
              - 'treeitem "Entidade: CLIENTE. 3 atributos, 1 relacionamento" [level=3]'
              - 'treeitem "Entidade: PEDIDO. 3 atributos, 2 relacionamentos" [level=3]'
              - 'treeitem "Entidade: ITEM PEDIDO. 3 atributos, 2 relacionamentos" [expanded] [level=3]':
                - group:
                  - treeitem "Atributos (3)" [expanded] [level=4]:
                    - group:
                      - 'treeitem "pedido id: int, chave primária e chave estrangeira" [level=5]'
                      - 'treeitem "produto id: int, chave primária e chave estrangeira" [level=5]'
                      - 'treeitem "quantidade: int" [level=5]'
                  - treeitem "Relacionamentos (2)" [level=4]
              - 'treeitem "Entidade: PRODUTO. 3 atributos, 1 relacionamento" [level=3]'
          - treeitem "Relacionamentos (3)" [expanded] [level=2]:
            - group:
              - 'treeitem "CLIENTE, exatamente um, faz PEDIDO, zero ou muitos. Relacionamento um para muitos. Não identificador: cada entidade tem identificação própria" [level=3]'
              - 'treeitem "PEDIDO, exatamente um, contem ITEM PEDIDO, um ou muitos. Relacionamento um para muitos. Identificador: ITEM PEDIDO depende de PEDIDO para ser identificada" [level=3]'
              - 'treeitem "PRODUTO, exatamente um, aparece em ITEM PEDIDO, zero ou muitos. Relacionamento um para muitos. Identificador: ITEM PEDIDO depende de PRODUTO para ser identificada" [level=3]'
  `);
});
