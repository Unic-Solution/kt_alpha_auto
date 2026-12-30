import { test } from '../../fixtures/web/pc.fixture';
import { MainSteps } from '../../steps/pc/main.steps';
import { createRun } from '../../utils/step-runner';

test.use({ requiresAuth: false });

test('[테스트케이스 42번] 상품상세 추천구좌', async ({ basePage }) => {
  const steps = new MainSteps(basePage);
  await createRun('PC Web', '테스트케이스 42번', basePage.getPage())(
    '상품상세 → 추천구좌 2종 확인 → 각 추천 상품 선택 → 상세 이동 확인',
    () => steps.verifyProductDetailRecommendation(),
    true,
  );
});
