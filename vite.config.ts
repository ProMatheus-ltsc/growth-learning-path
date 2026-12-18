import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// @shared/core 以仓库内置副本引用（file:vendor/shared-core）
// - alias: 指向 vendor/shared-core/src 目录（主入口 index.ts 与子路径 @shared/core/components/* 均可达）
// - dedupe: 共享 react 系列依赖，避免双实例（基座接入要求）
// - shared-core 内部 peerDeps 由本工程统一安装提供
export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@shared/core': fileURLToPath(new URL('./vendor/shared-core/src', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    dedupe: ['react', 'react-dom', 'react-router-dom', 'react-hook-form'],
  },
  server: {
    port: 5173,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
  // 单测只跑 tests/**/*.test.{mjs,ts,tsx}；tests/e2e/*.spec.ts 由 Playwright 执行，避免被 vitest 误跑
  test: {
    include: ['tests/**/*.test.{mjs,ts,tsx}'],
  },
});
