import { expect, test, type Page } from '@playwright/test';

/** Tag e id do elemento com foco, para a mensagem de erro dizer onde o foco foi parar. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement;
    return element ? `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}` : '';
  });

test.describe('foco ao abrir a página (tarefa 48)', () => {
  test('ao carregar, o foco fica no documento e o primeiro Tab vai para "Ir para a árvore"', async ({
    page,
  }) => {
    await page.goto('/');
    expect(await focused(page)).toBe('body');

    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Ir para a árvore' })).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(page.getByRole('treeitem', { name: /^Diagrama ER/ })).toBeFocused();
  });

  test('ao recarregar depois de escrever no editor, o foco não volta ao editor', async ({
    page,
  }) => {
    await page.goto('/');
    const editor = page.getByRole('textbox', { name: 'Editor (sintaxe erDiagram do Mermaid)' });
    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' ');

    await page.reload();
    expect(await focused(page)).toBe('body');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Ir para a árvore' })).toBeFocused();
  });
});

test.describe('atalhos para os painéis', () => {
  test('Alt + Shift + 1, 2 e 3 levam ao código, à árvore e ao desenho', async ({ page }) => {
    await page.goto('/');

    await page.keyboard.press('Alt+Shift+Digit2');
    await expect(page.getByRole('treeitem', { name: /^Diagrama ER/ })).toBeFocused();

    await page.keyboard.press('Alt+Shift+Digit1');
    await expect(
      page.getByRole('textbox', { name: 'Editor (sintaxe erDiagram do Mermaid)' }),
    ).toBeFocused();

    await page.keyboard.press('Alt+Shift+Digit3');
    await expect(page.getByRole('region', { name: 'Área do diagrama' })).toBeFocused();
  });
});

test.describe('foco e avisos depois de limpar e carregar o exemplo (tarefas 44 e 47)', () => {
  const status = (page: Page) => page.getByRole('status');

  test('limpar o exemplo leva o foco ao editor e anuncia "Editor limpo."', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Limpar código' }).click();

    await expect(
      page.getByRole('textbox', { name: 'Editor (sintaxe erDiagram do Mermaid)' }),
    ).toBeFocused();
    await expect(status(page)).toHaveText('Editor limpo.');
  });

  test('com código próprio, o foco começa no diálogo, Tab vai a Cancelar, Esc devolve o foco, e "Substituir pelo exemplo" anuncia', async ({
    page,
  }) => {
    await page.goto('/');
    const editor = page.getByRole('textbox', { name: 'Editor (sintaxe erDiagram do Mermaid)' });
    await editor.fill('erDiagram\n  ALUNO }o..o{ CURSO : cursa');

    const clear = page.getByRole('button', { name: 'Limpar código' });
    await clear.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('alertdialog', { name: 'Descartar o código atual?' });
    await expect(dialog).toBeVisible();
    // No próprio diálogo: o VoiceOver lê título e mensagem; com o foco em Cancelar, só lia o botão.
    await expect(dialog).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(clear).toBeFocused();
    await expect(editor).toHaveValue('erDiagram\n  ALUNO }o..o{ CURSO : cursa');

    const loadExample = page.getByRole('button', { name: 'Carregar exemplo' });
    await loadExample.focus();
    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { name: 'Substituir pelo exemplo' }).click();

    await expect(dialog).toBeHidden();
    await expect(loadExample).toBeFocused();
    await expect(status(page)).toHaveText(/^Exemplo carregado\. Diagrama interpretado\./);
  });
});
