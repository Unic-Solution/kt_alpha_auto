import { expect } from '@playwright/test';
import { BasePage } from '../../common/BasePage';
import { CommonLocators } from '../../common/common.locators';
import { PcLocators } from './locators';

/** 마이쇼핑 메뉴의 이름과 이동 주소. 메뉴 개수와 순서는 로그인 상태에 따라 달라져 이름으로 찾는다. */
const MY_MENUS = {
  orderHistory: { name: '주문 내역', path: '/custord/mypage/order/auth/orderList' },
  claimHistory: { name: '취소/교환/반품', path: '/custord/mypage/claim/auth/claimSheet' },
  taxList: { name: '거래 증빙 서류 신청/조회', path: '/custord/mypage/tax/auth/taxList' },
  deliveryAddress: { name: '배송지 관리', path: '/custord/mypage/auth/deliveryAddress' },
  refundAccount: { name: '환불 계좌 관리', path: '/custord/mypage/auth/getRefundAccountList' },
  ticket: { name: '이용권 등록', path: '/custord/mypage/auth/pass' },
  broadcastNotification: { name: '방송 알림 설정', path: '/custord/mypage/auth/getBroadcastNotificationList' },
  simpleLogin: { name: '간편 로그인 연결', path: '/custord/mypage/auth/snsAccountLink' },
  modifyCustomerInfo: { name: '회원 정보 수정', path: '/custord/mypage/auth/modifyCustInfo' },
  benefit: { name: '혜택 관리', path: '/custord/mypage/auth/benefitsMgmt' },
  withdrawal: { name: '회원 탈퇴', path: '/custord/customer/auth/withdrawal' },
  cart: { name: '장바구니', path: '/custord/basket' },
  like: { name: '좋아요', path: '/display/shoppingHistory/product' },
  review: { name: '상품평', path: '/custord/mypage/auth/goodsAssessmentList' },
  recently: { name: '최근 본 상품', path: '/display/shoppingHistory/product' },
  inquiry: { name: '1:1 문의하기', path: '/custord/mypage/auth/personalInquiryForm' },
  inquiryList: { name: '문의 내역', path: '/custord/mypage/auth/getPersonalInquiryList' },
  notice: { name: '공지 사항', path: '/custord/customerCenter/getNoticeList' },
  faq: { name: '자주하는 질문', path: '/custord/customerCenter/getFaqList' },
} as const;

/** 본문 영역으로 노출을 확인하는 마이쇼핑 화면 */
const MY_CONTENTS = {
  orderHistory: PcLocators.my.orderList,
  claimHistory: PcLocators.my.orderList,
  taxList: PcLocators.my.taxListContent,
  deliveryAddress: PcLocators.my.deliveryAddressContent,
  refundAccount: PcLocators.my.refundAccountContent,
  ticket: PcLocators.my.ticketContent,
  simpleLogin: PcLocators.my.simpleLoginContent,
  modifyCustomerInfo: PcLocators.my.modifyCustomerInfoContent,
  benefit: PcLocators.my.benefitContent,
} as const;

export class MyPage extends BasePage {

  /** 마이 버튼 클릭 */
  async clickMyButton() {
    await this.goToHome();
    await this.click(PcLocators.my.myButton);
  }

  /** 홈 > 마이에서 이름이 일치하는 메뉴를 눌러 해당 화면으로 이동했는지 확인한다. */
  async openMenu(menu: keyof typeof MY_MENUS) {
    const { name, path } = MY_MENUS[menu];
    await this.clickMyButton();
    const pattern = new RegExp(`^\\s*${name.replace(/ /g, '\\s*')}`);
    const link = this.page.locator(PcLocators.my.menuList).getByRole('listitem').filter({ hasText: pattern }).locator('a').first();
    await expect(link, `마이쇼핑에 [${name}] 메뉴가 있어야 한다`).toBeVisible({ timeout: 15_000 });
    const left = (url: URL) => url.pathname === path || url.pathname === '/custord/loginPage';
    // 화면이 준비되기 전의 클릭은 무시될 수 있어 이동할 때까지 다시 누른다.
    await expect(async () => {
      if (!left(new URL(this.page.url()))) await link.click({ timeout: 3_000 });
      await expect(this.page, `[${name}] 화면으로 이동해야 한다`).toHaveURL(left, { timeout: 5_000 });
    }).toPass({ timeout: 30_000, intervals: [500] });
    if (new URL(this.page.url()).pathname !== path) throw new Error(`로그인이 만료되어 [${name}] 화면을 열 수 없습니다. 다시 로그인해 주세요.`);
  }

  /** 마이쇼핑 화면의 본문이 노출되는지 확인한다. */
  async expectMenuContent(menu: keyof typeof MY_CONTENTS, timeout = 15_000) {
    await expect(this.page.locator(MY_CONTENTS[menu]).first(), `[${MY_MENUS[menu].name}] 본문이 노출되어야 한다`).toBeVisible({ timeout });
    expect(new URL(this.page.url()).pathname, `[${MY_MENUS[menu].name}] 화면이어야 한다`).toBe(MY_MENUS[menu].path);
  }

  /** 본인인증 화면과 본문 중 먼저 나타나는 쪽을 기다려, 본인인증이 필요한지 반환한다. */
  async isAuthenticationRequired(menu: 'deliveryAddress' | 'modifyCustomerInfo' | 'benefit'): Promise<boolean> {
    const content = this.page.locator(MY_CONTENTS[menu]).first();
    const authentication = this.page.getByRole('heading', { name: '휴대폰번호', exact: true, level: 5 })
      .or(this.page.getByRole('button', { name: '인증 요청', exact: true }))
      .or(this.page.locator(CommonLocators.modal.modal))
      .filter({ visible: true }).first();
    await expect(content.or(authentication).filter({ visible: true }).first(),
      `본인인증 화면 또는 [${MY_MENUS[menu].name}] 본문이 노출되어야 한다`).toBeVisible({ timeout: 20_000 });
    return !await content.isVisible();
  }

  /** 방송 알림 설정 본문 확인 */
  async expectBroadcastNotificationContent() {
    await expect(this.page.getByRole('heading', { name: '방송알림', exact: true, level: 1 })).toBeVisible({ timeout: 15_000 });
    await expect(this.page.getByRole('button', { name: '방송 편성표 보기', exact: true })).toBeVisible();
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 회원 정보 수정 > 본인인증 > 이름 입력 */
  async fillName(name: string) {
    await this.pressSequentially(PcLocators.my.nameInput, name)
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 회원 정보 수정 > 본인인증 > 동의하고 다음 버튼 클릭 */
  async clickNextButton() {
    await this.click(PcLocators.my.nextButton)
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 회원 정보 수정 > 본인인증 > 성별 (남) 클릭 */
  async clickMaleButton() {
    await this.click(PcLocators.my.maleButton)
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 회원 정보 수정 > 본인인증 > 생년월일 (연도) 입력 */
  async fillYear(year: string) {
    await this.pressSequentially(PcLocators.my.yearInput, year)
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 회원 정보 수정 > 본인인증 > 생년월일 (월) 입력 */
  async fillMonth(month: string) {
    await this.pressSequentially(PcLocators.my.monthInput, month)
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 회원 정보 수정 > 본인인증 > 생년월일 (일) 입력 */
  async fillDay(day: string) {
    await this.pressSequentially(PcLocators.my.dayInput, day)
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 회원 정보 수정 > 본인인증 > 통신사 (KT) 클릭 */
  async clickKtAgencyButton() {
    await this.click(PcLocators.my.ktAgencyButton)
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 회원 정보 수정 > 본인인증 > 휴대폰 번호 입력 */
  async fillPhoneNumber(phoneNumber: string) {
    await this.pressSequentially(PcLocators.my.phoneNumberInput, phoneNumber)
  }

  /** 마이페이지 하위 화면의 휴대폰 본인인증 필요 여부 */
  async isManualAuthenticationVisible(): Promise<boolean> {
    return await this.page.getByRole('button', { name: '인증 요청', exact: true }).isVisible();
  }

  /** 사용자가 휴대폰 본인인증을 완료해 인증 요청 화면이 사라질 때까지 대기 */
  async waitForManualAuthentication(timeout = 300) {
    await this.page.getByRole('button', { name: '인증 요청', exact: true })
      .waitFor({ state: 'hidden', timeout: timeout * 1000 });
  }

  /** 혜택 관리 본문 노출 확인 */
  async isBenefitContentVisible(): Promise<boolean> {
    const content = this.page.locator(PcLocators.my.benefitContent);
    await expect(content).toBeVisible();
    await expect(content.getByRole('heading', { name: '맞춤형 상품·혜택 안내', exact: true })).toBeVisible();
    await expect(content.getByRole('heading', { name: '광고성 정보 수신 동의', exact: true })).toBeVisible();
    await expect(content.getByRole('heading', { name: 'KT 멤버십 인증', exact: true })).toBeVisible();
    return true;
  }

  /** 회원 탈퇴 본인인증 진입 화면이 완전히 노출됐는지 확인 */
  async isWithdrawalAuthVisible(): Promise<boolean> {
    await this.waitForURLContains('/custord/customer/auth/withdrawal');
    return await this.isVisible(PcLocators.my.withdrawalTitle)
      && await this.isVisible(PcLocators.my.withdrawalPhoneTitle);
  }

  /** 본인인증 후 회원 탈퇴 안내 화면 전체 노출을 기다려 확인 */
  async isWithdrawalContentVisible(timeout = 300): Promise<boolean> {
    await this.waitForElement(PcLocators.my.withdrawalGuideTitle, timeout);
    return await this.isVisible(PcLocators.my.withdrawalReasonButton)
      && await this.isVisible(PcLocators.my.withdrawalConsent)
      && await this.isVisible(PcLocators.my.withdrawalSubmitButton);
  }

  private async expectTitle(name: string) {
    await expect(this.page.getByRole('heading', { name, exact: true, level: 1 }), `[${name}] 제목이 노출되어야 한다`).toBeVisible({ timeout: 15_000 });
  }

  private tab(name: string | RegExp) {
    return this.page.locator('main').getByRole('tab', { name }).first();
  }

  /** 탭을 눌러 선택되었는지 확인한다. */
  private async selectTab(name: string | RegExp) {
    const tab = this.tab(name);
    await expect(async () => {
      await tab.click({ timeout: 3_000 });
      await expect(tab, '선택한 탭이 활성화되어야 한다').toHaveClass(/Tab_selected/, { timeout: 2_000 });
    }).toPass({ timeout: 15_000, intervals: [500] });
  }

  /** 쇼핑 히스토리 > 좋아요 화면 확인. 좋아요한 상품 개수를 반환한다. */
  async expectLikeContent(): Promise<number> {
    await this.expectTitle('쇼핑 히스토리');
    await expect(this.tab('좋아요'), '좋아요 탭이 선택되어야 한다').toHaveClass(/Tab_selected/);
    const content = this.page.locator(PcLocators.my.likeContent);
    await expect(content.or(this.page.locator('main').locator(PcLocators.my.noData)).first(), '좋아요 화면이 노출되어야 한다')
      .toBeVisible({ timeout: 15_000 });
    return content.locator('[data-product-id]').count();
  }

  /** 등록가능·등록 완료 상품평 탭을 각각 확인한다. 탭에 표시된 개수가 있으면 상품도 노출되어야 한다. */
  async expectReviewContent(): Promise<{ available: number; complete: number }> {
    await this.expectTitle('상품평 쓰기');
    const check = async (name: RegExp, item: string) => {
      await this.selectTab(name);
      const label = await this.tab(name).innerText();
      expect(label, '상품평 탭에 개수가 표시되어야 한다').toMatch(/\(\d+\)/);
      const count = Number(label.match(/\((\d+)\)/)![1]);
      if (!count) return count;
      const first = this.page.locator(item).first();
      // 등록 완료 상품평은 기본으로 최근 3개월만 보여 주므로 없으면 전체 기간으로 확인한다.
      const all = this.page.locator('[class*="GiftShowReviewComplete_term"]').getByText('전체', { exact: true }).first();
      await first.waitFor({ state: 'visible', timeout: 7_000 }).catch(() => {});
      if (!await first.isVisible() && await all.isVisible()) await all.click();
      await expect(first, `[${label}] 탭에 상품이 노출되어야 한다`).toBeVisible({ timeout: 10_000 });
      return count;
    };
    return {
      available: await check(/^등록\s*가능 상품평/, PcLocators.my.reviewAvailableItem),
      complete: await check(/^등록\s*완료 상품평/, PcLocators.my.reviewCompleteItem),
    };
  }

  /** 최근 본 상품이 날짜별로 묶여 노출되고, 방금 본 상품이 '오늘'에 있는지 확인한다. 날짜 목록을 반환한다. */
  async expectRecentlyContent(viewedProductId: string): Promise<string[]> {
    await this.expectTitle('쇼핑 히스토리');
    await expect(this.tab('최근 본 상품'), '최근 본 상품 탭이 선택되어야 한다').toHaveClass(/Tab_selected/);
    const groups = this.page.locator(PcLocators.my.recentlyGroup);
    const today = groups.filter({ has: this.page.locator(PcLocators.my.recentlyDayLabel).getByText('오늘', { exact: true }) });
    await expect(today.locator(`[data-product-id="${viewedProductId}"]`).first(), "방금 본 상품이 '오늘'에 노출되어야 한다")
      .toBeVisible({ timeout: 15_000 });
    const days: string[] = [];
    for (const group of await groups.all()) {
      const day = (await group.locator(PcLocators.my.recentlyDayLabel).first().innerText()).trim();
      expect(day, '날짜가 표시되어야 한다').not.toBe('');
      expect(await group.locator('[data-product-id]').count(), `[${day}]에 본 상품이 있어야 한다`).toBeGreaterThan(0);
      days.push(day);
    }
    expect(new Set(days).size, '같은 날짜는 한 번만 표시되어야 한다').toBe(days.length);
    return days;
  }

  /** 1:1 문의 작성 화면 확인. 문의는 등록하지 않는다. */
  async expectInquiryContent() {
    await this.expectTitle('1:1 문의');
    const form = this.page.locator(PcLocators.my.inquiryContent);
    await expect(form.getByRole('button', { name: '서비스를 선택해 주세요.' })).toBeVisible({ timeout: 15_000 });
    await expect(form.getByRole('button', { name: '문의 유형을 선택해 주세요.' })).toBeVisible();
    await expect(form.getByPlaceholder('문의(최대 300자)')).toBeVisible();
    await expect(this.page.getByRole('button', { name: '등록하기', exact: true })).toBeVisible();
  }

  /** 1:1문의 답변·상품문의 답변 탭에 내역 또는 내역 없음 안내가 노출되는지 확인한다. */
  async expectInquiryListContent() {
    await this.expectTitle('문의 내역');
    const content = this.page.locator(PcLocators.my.inquiryListContent);
    for (const name of ['1:1문의 답변', '상품문의 답변']) {
      await this.selectTab(name);
      await expect(content.locator(PcLocators.my.noData).or(content.locator('[class*="AccordionBox_item"]')).first(),
        `[${name}] 내역 또는 내역 없음 안내가 노출되어야 한다`).toBeVisible({ timeout: 15_000 });
    }
  }

  /** 공지 사항 목록 확인. 첫 공지의 날짜와 제목을 반환한다. */
  async expectNoticeContent(): Promise<string> {
    await this.expectTitle('공지 사항');
    const first = this.page.locator(PcLocators.my.accordionItem).first();
    await expect(first, '공지의 날짜와 제목이 노출되어야 한다').toContainText(/\d{4}-\d{2}-\d{2}\s*\S/, { timeout: 15_000 });
    return (await first.innerText()).replace(/\s+/g, ' ').trim();
  }

  /** FAQ 검색창과 질문 목록 확인. 첫 질문을 반환한다. */
  async expectFaqContent(): Promise<string> {
    await this.expectTitle('FAQ');
    await expect(this.page.getByPlaceholder('궁금한 내용')).toBeVisible();
    const first = this.page.locator(PcLocators.my.accordionItem).first();
    await expect(first, '질문이 노출되어야 한다').toContainText(/\S/, { timeout: 15_000 });
    return (await first.innerText()).replace(/\s+/g, ' ').trim();
  }
}
