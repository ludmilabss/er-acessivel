// Mede o contraste das cores de cada tema, lidas direto de src/index.css. O axe-core não mede
// contraste no jsdom; este teste cobre essa lacuna para as combinações que a interface usa.
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { themeNames, type Theme } from '../../src/ui/lib/preferences';

// Lido do disco: no Vitest, importar um .css (mesmo com ?raw) devolve um texto vazio.
const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf-8');

type Palette = Record<string, string>;

function readVariables(block: string): Palette {
  const palette: Palette = {};
  for (const [, name, value] of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    palette[name] = value;
  }
  return palette;
}

function readPalettes(): Record<Theme, Palette> {
  const base = readVariables(/:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '');
  const palettes = { default: base } as Record<Theme, Palette>;
  for (const [, theme, block] of css.matchAll(/:root\[data-theme='(\w+)'\]\s*\{([^}]*)\}/g)) {
    palettes[theme as Theme] = { ...base, ...readVariables(block) };
  }
  return palettes;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste da WCAG 2.2, de 1 a 21. */
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const BACKGROUNDS = ['app-bg', 'surface', 'raised'];

/** Combinações usadas na interface: cor da frente, fundos em que aparece e mínimo exigido. */
const PAIRS: readonly {
  front: string;
  backgrounds: readonly string[];
  kind: 'texto' | 'gráfico';
}[] = [
  { front: 'fg', backgrounds: BACKGROUNDS, kind: 'texto' },
  { front: 'muted', backgrounds: BACKGROUNDS, kind: 'texto' },
  { front: 'accent', backgrounds: ['surface', 'raised'], kind: 'texto' },
  { front: 'accent-fg', backgrounds: ['accent'], kind: 'texto' },
  { front: 'danger', backgrounds: ['danger-bg'], kind: 'texto' },
  { front: 'focus', backgrounds: BACKGROUNDS, kind: 'gráfico' },
  { front: 'line', backgrounds: BACKGROUNDS, kind: 'gráfico' },
];

/** WCAG 1.4.3 (texto, AA), 1.4.6 (texto, AAA, meta do alto contraste) e 1.4.11 (gráficos). */
function minimum(theme: Theme, kind: 'texto' | 'gráfico'): number {
  if (kind === 'gráfico') {
    return 3;
  }
  return theme === 'contrast' ? 7 : 4.5;
}

const palettes = readPalettes();

describe('contraste das cores dos temas (WCAG 2.2)', () => {
  it('todo tema do seletor tem cores definidas no CSS', () => {
    expect(Object.keys(palettes).sort()).toEqual(Object.keys(themeNames).sort());
  });

  for (const theme of Object.keys(themeNames) as Theme[]) {
    describe(themeNames[theme], () => {
      for (const { front, backgrounds, kind } of PAIRS) {
        for (const background of backgrounds) {
          const required = minimum(theme, kind);
          it(`${front} sobre ${background}: ${kind}, mínimo ${required}:1`, () => {
            const palette = palettes[theme];
            expect(palette[front], `--${front} não definida`).toMatch(/^#/);
            expect(palette[background], `--${background} não definida`).toMatch(/^#/);
            expect(contrast(palette[front], palette[background])).toBeGreaterThanOrEqual(required);
          });
        }
      }
    });
  }
});
