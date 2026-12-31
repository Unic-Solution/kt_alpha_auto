import { test } from '../../fixtures/web/pc.fixture';
import { LoginSteps } from '../../steps/pc/login.steps';
import { createRun } from '../../utils/step-runner';
import { assertAccountEnv } from '../../utils/account-env';

// 저장된 로그인 세션을 쓰지 않고 비로그인 상태로 시작한다. (기존 auth.json 세션은 로그아웃하지 않는다)
test.use({ requiresAuth: false, storageState: { cookies: [], origins: [] } });
test.beforeAll(() => assertAccountEnv());

test('[테스트케이스 11번] 상품 구매하기에서 일반 계정 로그인', async ({ sharedBasePage: basePage }) => {
  test.setTimeout(660_000);
  const loginSteps = new LoginSteps(basePage);
  await createRun('PC Web', '테스트케이스 11번', basePage.getPage())(
    '상품 구매하기에서 일반 계정 로그인',
    () => loginSteps.verifyBuyAndLogin(),
  );
});
