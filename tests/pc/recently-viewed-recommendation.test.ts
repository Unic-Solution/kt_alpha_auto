import { test } from '../../fixtures/web/pc.fixture';
import { MainSteps } from '../../steps/pc/main.steps';
import { createRun } from '../../utils/step-runner';

test.use({ requiresAuth: false });

test('[테스트케이스 41번] 홈 추천구좌', async ({ basePage }) => {
  const steps = new MainSteps(basePage);
  await createRun('PC Web', '테스트케이스 41번', basePage.getPage())(
    '상품 방문 → 홈 확장 구좌 하단 추천구좌 확인 → 활성 슬라이드 상품 선택 → 상세 이동 확인',
    () => steps.verifyHomeRecommendation(),
    true,
  );
});
