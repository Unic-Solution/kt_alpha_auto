import { test } from '../../fixtures/web/pc.fixture';
import { MainSteps } from '../../steps/pc/main.steps';
import { createRun } from '../../utils/step-runner';

test.use({ requiresAuth: false });

test('[테스트케이스 45번] 검색 추천구좌', async ({ basePage }) => {
  const steps = new MainSteps(basePage);
  await createRun('PC Web', '테스트케이스 45번', basePage.getPage())(
    '검색 완료 → 추천구좌 확인 → 상품 선택 → 상세 이동 확인',
    () => steps.verifyPopularSearchBroadcastProducts(),
    true,
  );
});
