import { test } from '../../fixtures/web/pc.fixture';
import { MySteps } from '../../steps/pc/my.steps';
import { createRun } from '../../utils/step-runner';

export function defineMyTest(number: number, name: string, verify: (steps: MySteps) => Promise<boolean>) {
  test(`[테스트케이스 ${number}번] ${name}`, async ({ basePage }) => {
    // 본인인증이 필요한 화면은 사용자가 완료할 때까지 최대 5분 기다린다.
    test.setTimeout(420_000);
    const steps = new MySteps(basePage);
    await createRun('PC Web', `테스트케이스 ${number}번`, basePage.getPage())(name, () => verify(steps), true);
  });
}
