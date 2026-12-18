import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// TC-003：AI 地图四档筛选（全部/delegate/collaborate/human），计数与 content-pack.json 的
// modules[].aiTier 现场统计一致；节点页显示 aiDoes/humanMust/verify/prompt 四栏；无命中显示空态。
const PACK_PATH = fileURLToPath(new URL('../../content-pack.json', import.meta.url));

interface PackModule {
  subject: string;
  module: string;
  aiTier: 'delegate' | 'collaborate' | 'human';
}

type Tier = PackModule['aiTier'];

const FILTER_KEYS: Array<'all' | Tier> = ['all', 'delegate', 'collaborate', 'human'];

function countByTier(modules: PackModule[]): Record<'all' | Tier, number> {
  const counts: Record<'all' | Tier, number> = { all: modules.length, delegate: 0, collaborate: 0, human: 0 };
  for (const item of modules) counts[item.aiTier] += 1;
  return counts;
}

async function cardTiers(page: Page): Promise<string[]> {
  return page
    .getByTestId('aimap-module-card')
    .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-tier') ?? ''));
}

test('ai map: 四档筛选计数与 content-pack 一致', async ({ page }) => {
  const pack = JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { modules: PackModule[] };
  const counts = countByTier(pack.modules);

  await page.goto('/#/ai-map');
  await expect(page.getByTestId('aimap-page')).toBeVisible();

  // 筛选容器恰好四个控件，计数来自每个模块 meta.json 的 aiTier
  const filter = page.getByTestId('aimap-filter');
  await expect(filter.getByRole('button')).toHaveCount(FILTER_KEYS.length);
  const labels: Record<string, string> = {
    all: '全部',
    delegate: 'AI 代劳',
    collaborate: '人机协作',
    human: '人独立完成',
  };
  for (const key of FILTER_KEYS) {
    await expect(page.getByTestId(`aimap-filter-${key}`)).toContainText(labels[key]);
    await expect(page.getByTestId(`aimap-count-${key}`)).toHaveText(String(counts[key]));
  }
  await expect(page.getByTestId('aimap-module-card')).toHaveCount(counts.all);

  // 逐档筛选：卡片数量与 data-tier 严格匹配现场统计
  for (const tier of ['delegate', 'collaborate', 'human'] as const) {
    await page.getByTestId(`aimap-filter-${tier}`).click();
    await expect(page.getByTestId(`aimap-filter-${tier}`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('aimap-module-card')).toHaveCount(counts[tier]);
    await expect(page.getByTestId('aimap-result-count')).toContainText(`${counts[tier]} 个模块`);
    const tiers = await cardTiers(page);
    expect(tiers.length).toBe(counts[tier]);
    expect(tiers.every((value) => value === tier)).toBe(true);
  }

  // 回到全部后下钻 c1 节点页：本节点人必须掌握卡（拓展讲解 + 必做/自检清单）与折叠的 AI 协作参考
  await page.getByTestId('aimap-filter-all').click();
  await expect(page.getByTestId('aimap-module-card')).toHaveCount(counts.all);
  await page.getByTestId('aimap-module-link-c1').click();
  await expect(page).toHaveURL(/\/subject\/communication\/module\/c1\/learn$/);
  const mastery = page.getByTestId('mastery-card');
  await expect(mastery).toHaveCount(1);
  await expect(mastery).toContainText('本节点人必须掌握');
  await expect(mastery.getByTestId('mastery-guide')).toBeVisible();
  await expect(mastery.getByTestId('mastery-human-must')).toBeVisible();
  await expect(mastery.getByTestId('mastery-verify')).toBeVisible();
  const aiRef = mastery.getByTestId('ai-collab-reference');
  await expect(aiRef).toContainText('AI 能做什么');
  await expect(aiRef).toContainText('复现提示词');
});

test('ai map: 筛选无命中时显示空态文案并可清除筛选', async ({ page }) => {
  // 构造仅一个 human 档模块的课程索引，点击 delegate 筛选即无命中
  await page.route('**/content/growth/curriculum.json', (route) =>
    route.fulfill({
      json: {
        version: 'empty-filter-fixture',
        subjects: [
          {
            id: 'communication',
            title: '职场沟通与谈判',
            modules: [
              {
                id: 'c1',
                seq: 1,
                title: '沟通问题自诊',
                code: 'C1',
                desc: '空态夹具',
                depth: 'standard',
                aiTier: 'human',
                weight: 1,
                passScore: 80,
                quizDrawSize: 10,
                contentStatus: 'full',
              },
            ],
          },
        ],
      },
    }),
  );
  await page.route('**/content/growth/communication/c1/meta.json', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        seq: 1,
        subjectId: 'communication',
        title: '沟通问题自诊',
        code: 'C1',
        desc: '空态夹具',
        depth: 'standard',
        aiTier: 'human',
        weight: 1,
        passScore: 80,
        contentStatus: 'full',
        quizDrawSize: 10,
      },
    }),
  );

  await page.goto('/#/ai-map');
  await expect(page.getByTestId('aimap-count-all')).toHaveText('1');
  await expect(page.getByTestId('aimap-count-delegate')).toHaveText('0');
  await expect(page.getByTestId('aimap-module-card')).toHaveCount(1);

  await page.getByTestId('aimap-filter-delegate').click();
  await expect(page.getByTestId('aimap-module-card')).toHaveCount(0);
  await expect(page.getByTestId('aimap-empty')).toContainText('没有匹配的模块：当前筛选下没有任何模块。');
  await expect(page.getByTestId('aimap-result-count')).toContainText('0 个模块');

  await page.getByTestId('aimap-clear').click();
  await expect(page.getByTestId('aimap-module-card')).toHaveCount(1);
  await expect(page.getByTestId('aimap-filter-all')).toHaveAttribute('aria-pressed', 'true');
});
