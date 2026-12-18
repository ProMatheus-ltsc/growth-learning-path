import { test, expect } from '@playwright/test';

// M-5：语音主观题在缺少录音能力时降级为文本作答并提示；能力可用时显示可用说明。
// 本页只做能力检测，不实际采集音频。
const VOICE_ITEM = 'c1-s2';

test('subjective voice: 缺少 MediaRecorder 时降级为文本并提示', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'MediaRecorder', { value: undefined, configurable: true });
  });
  await page.goto('/#/subject/communication/module/c1/subjective');
  await expect(page.getByTestId(`voice-mode-status-${VOICE_ITEM}`)).toContainText(
    '当前环境不支持录音，已降级为文本',
  );
  await page.getByTestId(`subjective-open-${VOICE_ITEM}`).click();
  await expect(page.getByTestId('voice-degraded-note')).toBeVisible();
  await expect(page.getByTestId('voice-degraded-note')).toContainText('已降级为文本作答');
  await expect.poll(() => warnings.join('\n')).toContain('[subjective] 录音能力不可用');
});

test('subjective voice: 录音能力可用时展示可用说明', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'MediaRecorder', {
      value: function MediaRecorderMock() {},
      configurable: true,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: () => Promise.reject(new Error('e2e mock')) },
      configurable: true,
    });
  });
  await page.goto('/#/subject/communication/module/c1/subjective');
  await expect(page.getByTestId(`voice-mode-status-${VOICE_ITEM}`)).toContainText('录音能力可用');
  await page.getByTestId(`subjective-open-${VOICE_ITEM}`).click();
  await expect(page.getByTestId('voice-supported-note')).toBeVisible();
  await expect(page.getByTestId('voice-supported-note')).toContainText('已检测到录音能力');
});
