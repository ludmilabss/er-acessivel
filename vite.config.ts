import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    // Os testes em navegador de verdade rodam no Playwright (npm run test:navegador).
    exclude: [...configDefaults.exclude, 'tests/navegador/**'],
  },
});
