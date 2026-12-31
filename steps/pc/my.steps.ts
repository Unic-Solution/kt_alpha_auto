import { BasePage } from '../../pages/common/BasePage';
import { MainPage } from '../../pages/web/pc/main.page';
import { MyPage } from '../../pages/web/pc/my.page';
import { ProductPage } from '../../pages/web/pc/product.page';
import { parameter } from '../../utils/step-runner';
import { ProductSteps } from './product.steps';
import { notifyManualAuth } from '../../utils/manual-auth';

export class MySteps {
  private myPage: MyPage;

  constructor(private basePage: BasePage) {
    this.myPage = new MyPage(basePage.getPage());
  }

  private async waitForManualAuthenticationIfNeeded() {
    if (!await this.myPage.isManualAuthenticationVisible()) return;
    await notifyManualAuth('PC', '본인인증');
    await this.myPage.waitForManualAuthentication();
  }

  /** 메뉴를 열고, 본인인증이 필요하면 사용자가 완료할 때까지(최대 5분) 기다린 뒤 본문을 확인한다. */
  private async verifyMenuWithAuthentication(menu: 'deliveryAddress' | 'modifyCustomerInfo' | 'benefit') {
    await this.myPage.openMenu(menu);
    const required = await this.myPage.isAuthenticationRequired(menu);
    await parameter('본인인증', required ? '수동 진행' : '기존 인증 유효');
    if (required) await notifyManualAuth('PC', '본인인증');
    await this.myPage.expectMenuContent(menu, required ? 300_000 : 15_000);
  }

  /** 나의 쇼핑 현황 > 주문 내역 확인 */
  async verifyOrderHistory(): Promise<boolean> {
    await this.myPage.openMenu('orderHistory');
    await this.myPage.expectMenuContent('orderHistory');
    return true;
  }

  /** 나의 쇼핑 현황 > 취소/교환/반품 내역 확인 */
  async verifyClaimHistory(): Promise<boolean> {
    await this.myPage.openMenu('claimHistory');
    await this.myPage.expectMenuContent('claimHistory');
    return true;
  }

  /** 나의 쇼핑 현황 > 거래 증빙 서류 신청/조회 확인 */
  async verifyTaxList(): Promise<boolean> {
    await this.myPage.openMenu('taxList');
    await this.myPage.expectMenuContent('taxList');
    return true;
  }

  /** 나의 쇼핑 정보 관리 > 배송지 관리 확인 */
  async verifyDeliveryAddress(): Promise<boolean> {
    await this.verifyMenuWithAuthentication('deliveryAddress');
    return true;
  }

  /** 나의 쇼핑 정보 관리 > 환불 계좌 관리 확인 */
  async verifyRefundAccount(): Promise<boolean> {
    await this.myPage.openMenu('refundAccount');
    await this.myPage.expectMenuContent('refundAccount');
    return true;
  }

  /** 나의 쇼핑 정보 관리 > 이용권 등록 확인 */
  async verifyTicket(): Promise<boolean> {
    await this.myPage.openMenu('ticket');
    await this.myPage.expectMenuContent('ticket');
    return true;
  }

  /** 나의 쇼핑 정보 관리 > 방송 알림 설정 확인 */
  async verifyBroadcastNotification(): Promise<boolean> {
    await this.myPage.openMenu('broadcastNotification');
    await this.myPage.expectBroadcastNotificationContent();
    return true;
  }

  /** 나의 쇼핑 정보 관리 > 간편 로그인 연결 확인 */
  async verifySimpleLogin(): Promise<boolean> {
    await this.myPage.openMenu('simpleLogin');
    await this.myPage.expectMenuContent('simpleLogin');
    return true;
  }

  /** 나의 쇼핑 정보 관리 > 회원 정보 수정 확인. 정보는 변경하지 않는다. */
  async verifyModifyCustomerInfo(): Promise<boolean> {
    await this.verifyMenuWithAuthentication('modifyCustomerInfo');
    return true;
  }

  /** 나의 쇼핑 정보 관리 > 혜택 관리 확인 */
  async verifyBenefit(): Promise<boolean> {
    await this.verifyMenuWithAuthentication('benefit');
    return await this.myPage.isBenefitContentVisible();
  }

  /** 나의 쇼핑 정보 관리 > 회원 탈퇴 본인인증 화면 이동 확인 */
  async verifyWithdrawal(): Promise<boolean> {
    await this.myPage.openMenu('withdrawal');
    if (await this.myPage.isWithdrawalContentVisible(2).catch(() => false)) {
      await parameter('본인인증 상태', '기존 인증 유효');
      return true;
    }
    const authVisible = await this.myPage.isWithdrawalAuthVisible();
    await parameter('본인인증 화면', authVisible ? '정상 노출' : '진입 실패');
    if (!authVisible) return false;
    await notifyManualAuth('PC', '본인인증');
    const contentVisible = await this.myPage.isWithdrawalContentVisible();
    await parameter('탈퇴 안내 화면', contentVisible ? '정상 노출' : '노출 실패');
    return contentVisible;
  }

  /** 나의 쇼핑 활동 > 장바구니에 담긴 상품 확인. 비어 있으면 상품을 담아 확인하고 그 상품만 삭제한다. */
  async verifyCart(): Promise<boolean> {
    await this.myPage.openMenu('cart');
    const items = await new MainPage(this.basePage.getPage()).readCartItems();
    await parameter('장바구니 상품 개수', String(items.length));
    if (!items.length) {
      console.log('[장바구니] 비어 있어 상품을 담아 노출을 확인합니다.');
      return new ProductSteps(this.basePage).verifyProductCart();
    }
    return true;
  }

  /** 나의 쇼핑 활동 > 좋아요: 쇼핑 히스토리 화면 확인 */
  async verifyLike(): Promise<boolean> {
    await this.myPage.openMenu('like');
    await parameter('좋아요한 상품 개수', String(await this.myPage.expectLikeContent()));
    return true;
  }

  /** 나의 쇼핑 활동 > 상품평: 등록가능/등록 완료 상품평 확인 */
  async verifyReview(): Promise<boolean> {
    await this.myPage.openMenu('review');
    const counts = await this.myPage.expectReviewContent();
    await parameter('상품평', `등록가능 ${counts.available}개, 등록 완료 ${counts.complete}개`);
    return true;
  }

  /** 나의 쇼핑 활동 > 최근 본 상품: 상품을 하나 본 뒤 날짜별 노출 확인 */
  async verifyRecently(): Promise<boolean> {
    const productPage = new ProductPage(this.basePage.getPage());
    const productName = await productPage.openCurrentOnAirProduct();
    const productId = new URL(productPage.getCurrentURL()).pathname.split('/').pop()!;
    await this.myPage.openMenu('recently');
    const days = await this.myPage.expectRecentlyContent(productId);
    await parameter('방금 본 상품', `${productId} ${productName}`);
    await parameter('표시된 날짜', days.join(', '));
    console.log('[최근 본 상품] 표시된 날짜:', days.join(', '));
    return true;
  }

  /** 고객 센터 > 1:1 문의하기 */
  async verifyInquiry(): Promise<boolean> {
    await this.myPage.openMenu('inquiry');
    await this.myPage.expectInquiryContent();
    return true;
  }

  /** 고객 센터 > 문의 내역 */
  async verifyInquiryList(): Promise<boolean> {
    await this.myPage.openMenu('inquiryList');
    await this.myPage.expectInquiryListContent();
    return true;
  }

  /** 고객 센터 > 공지 사항 */
  async verifyNotice(): Promise<boolean> {
    await this.myPage.openMenu('notice');
    await parameter('첫 공지', await this.myPage.expectNoticeContent());
    return true;
  }

  /** 고객 센터 > 자주하는 질문 */
  async verifyFaq(): Promise<boolean> {
    await this.myPage.openMenu('faq');
    await parameter('첫 질문', await this.myPage.expectFaqContent());
    return true;
  }
}
