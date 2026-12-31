import { test } from '../../fixtures/web/pc.fixture';
import { MainSteps } from '../../steps/pc/main.steps';
import { createRun } from '../../utils/step-runner';

test.use({ requiresAuth: false });

test('[테스트케이스 47번] 홈 전시구좌 추천구좌', async ({ basePage }) => {
  const steps = new MainSteps(basePage);
  await createRun('PC Web', '테스트케이스 47번', basePage.getPage())(
    '홈 상품 상세 → 뒤로가기 → 선택한 상품 하단 추천구좌 확인 → 추천 상품 상세 이동 확인',
    () => steps.verifyHomeDisplayRecommendation(),
    true,
  );
});
