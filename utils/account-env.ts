const REQUIRED = ['LOGIN_ID', 'LOGIN_PW', 'NAME', 'YEAR', 'MONTH', 'DAY', 'PHONE_NUMBER'];

/** 계정을 사용하는 테스트에서만 호출한다. 로그인이 필요 없는 테스트는 .env 없이 실행할 수 있다. */
export function assertAccountEnv(): void {
  const missing = REQUIRED.filter(key => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`필수 환경변수 누락: ${missing.join(', ')} (.env 파일을 확인해 주세요)`);
  }
}
