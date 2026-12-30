import { test } from '../../fixtures/web/pc.fixture';
import { BasePage } from '../../pages/common/BasePage';
import { QuickSteps } from '../../steps/pc/quick.steps';
import { createRun } from '../../utils/step-runner';

test.use({ browserName: 'chromium', video: 'on', requiresAuth: false });

test('체크리스트 7번: 탭바 홈·카테고리·마이·TOP 이동 (PC)', async ({ page }) => {
  const steps = new QuickSteps(new BasePage(page));
  const run = createRun('PC Web', '체크리스트 7번', page);
  await run('카테고리 → 마이 → 홈 → TOP 연속 클릭', () => steps.verifyFixedNavigation(), true);
});
