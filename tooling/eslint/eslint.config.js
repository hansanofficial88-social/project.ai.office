// Konfigurasi ESLint untuk apps/web (flat config). Dijalankan dari apps/web:
//   npm run lint   (lihat apps/web/package.json)
//
// Cakupan: aturan JS + typescript-eslint "recommended" (sintaksis, tanpa type-aware lint;
// typecheck tetap `tsc` TypeScript 7 di apps/web) + aturan klasik React Hooks.
//
// Sengaja TIDAK diaktifkan:
// - Aturan React Compiler di eslint-plugin-react-hooks v7 (set-state-in-effect, refs, immutability, ...):
//   proyek tidak memakai React Compiler, dan mutasi kamera/objek three.js di useFrame/useEffect adalah
//   pola resmi React Three Fiber. Mengaktifkannya berarti menulis ulang kode Fase 1/1.5/2 yang sudah lulus E2E.
// - eslint-plugin-react-refresh: hanya petunjuk hot-reload saat dev, bukan kebenaran program.
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', '.vitest/**', 'coverage/**'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    // Uji, konfigurasi, dan helper DB berjalan di Node. Baris hasil SQL bersifat dinamis, jadi `any` diizinkan di uji saja.
    files: ['tests/**/*.ts', '**/*.test.ts', '*.config.ts'],
    languageOptions: { globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
)
