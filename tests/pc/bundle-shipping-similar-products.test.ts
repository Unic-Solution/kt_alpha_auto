import { test } from '../../fixtures/web/pc.fixture';
import { MainSteps } from '../../steps/pc/main.steps';
import { createRun } from '../../utils/step-runner';

test.use({ requiresAuth: false });

test('[테스트케이스 43번] 상품상세 묶음 배송 상품보기 후 추천구좌', async ({ basePage }) => {
  const steps = new MainSteps(basePage);
  await createRun('PC Web', '테스트케이스 43번', basePage.getPage())(
    '상품상세 → 묶음 배송 상품보기 → 뒤로가기 → 하단 추천 상품 선택 → 상세 이동 확인',
    () => steps.verifyBundleShippingAndSimilarProducts(),
    true,
  );
});
