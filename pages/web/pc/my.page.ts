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

  /** 마이 > 나의 쇼핑 정보 관리 > 장바구니 탭 클릭 */
  async clickCartTab() {
    await this.click(PcLocators.my.cartTab);
  }

  /** 장바구니 노출 여부 반환 */
  async isCartContentVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.my.cartContent);
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 좋아요 탭 클릭 */
  async clickLikeTab() {
    await this.click(PcLocators.my.likeTab);
  }

  /** 좋아요 노출 여부 반환 */
  async isLikeContentVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.my.likeContent);
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 상품평 탭 클릭 */
  async clickReviewTab() {
    await this.click(PcLocators.my.reviewTab);
  }

  /** 상품평 노출 여부 반환 */
  async isReviewContentVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.my.reviewContent);
  }

  /** 마이 > 나의 쇼핑 정보 관리 > 최근 본 상품 탭 클릭 */
  async clickRecentlyTab() {
    await this.click(PcLocators.my.recentlyTab);
  }

  /** 최근 본 상품 노출 여부 반환 */
  async isRecentlyContentVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.my.recentlyContent);
  }

  /** 마이 > 고객 센터 > 1:1 문의하기 탭 클릭 */
  async clickInquiryTab() {
    await this.click(PcLocators.my.inquiryTab);
  }

  /** 1:1 문의하기 노출 여부 반환 */
  async isInquiryContentVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.my.inquiryContent);
  }

  /** 마이 > 고객 센터 > 문의 내역 탭 클릭 */
  async clickInquiryListTab() {
    await this.click(PcLocators.my.inquiryListTab);
  }

  /** 문의 내역 노출 여부 반환 */
  async isInquiryListContentVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.my.inquiryListContent);
  }

  /** 마이 > 고객 센터 > 공지 사항 탭 클릭 */
  async clickNoticeTab() {
    await this.click(PcLocators.my.noticeTab);
  }

  /** 공지 사항 노출 여부 반환 */
  async isNoticeContentVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.my.noticeContent);
  }

  /** 마이 > 고객 센터 > 자주하는 질문 탭 클릭 */
  async clickFaqTab() {
    await this.click(PcLocators.my.faqTab);
  }

  /** 자주하는 질문 노출 여부 반환 */
  async isFaqContentVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.my.faqContent);
  }
}
