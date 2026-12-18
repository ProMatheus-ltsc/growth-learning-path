import { defineConfig, devices } from '@playwright/test';

// c1 真实切片 E2E：从 index.html 真实入口走通「首页选路径 → 学习 → 测验 → 主观 → 任务 → 里程碑」。
// 内容为构建期静态 JSON（content:build 产出），进度写浏览器 IndexedDB；无外部服务依赖。
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  outputDir: 'test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 90_000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // macOS 下 vite preview 默认只绑定 localhost(::1)，显式 --host 127.0.0.1 以匹配 baseURL/url
    command:
      'npm run content:build && npm run build && npm run preview -- --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
