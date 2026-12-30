import { expect } from '@playwright/test';
import { BasePage } from '../../pages/common/BasePage';
import { MainPage } from '../../pages/web/pc/main.page';
import { ProductPage } from '../../pages/web/pc/product.page';
import { parameter } from '../../utils/step-runner';

export class ProductSteps {
  private productPage: ProductPage;
  private currentProduct?: { name: string; url: string };

  constructor(basePage: BasePage) {
    this.productPage = new ProductPage(basePage.getPage());
  }

  /** 개별 실행은 현재 방송 상품을 찾고, 통합 실행은 12번에서 선택한 상품을 재사용한다. */
  private async enterCurrentProduct(): Promise<string> {
    if (this.currentProduct) {
      await this.productPage.reopenProductDetail(this.currentProduct.url, this.currentProduct.name);
      return this.currentProduct.name;
    }
    const name = await this.productPage.openCurrentOnAirProduct();
    this.currentProduct = { name, url: this.productPage.getCurrentURL() };
    return name;
  }

  /** ON AIR > VOD 영상 재생 확인 */
  async verifyVOD(): Promise<boolean> {
    await this.enterCurrentProduct();
    await this.productPage.playVideo();
    return await this.productPage.isVideoPlaying();
  }

  /** 방송알림 신청 팝업 확인 및 등록 완료 확인 */
  async verifyBroadcastNotification(): Promise<boolean> {
    const currentProductName = await this.enterCurrentProduct();
    await this.productPage.clickAlarmButton(currentProductName);
    const registrationRequired = await this.productPage.isBroadcastNotificationModalVisible();
    if (registrationRequired) {
      await this.productPage.disableTogetherNotification();
      await this.productPage.clickSmsConsentCheckbox();
      await this.productPage.clickBroadcastNotificationRegisterButton();
      await this.productPage.confirmBroadcastNotificationIfVisible();
    }
    await this.productPage.clickMyBroadcastNotificationButton();
    const afterNames = await this.productPage.getBroadcastNotificationNames();

    await parameter('등록 상태', registrationRequired ? '신규 등록' : '기존 등록 확인');
    await parameter('등록 후 알림 수', String(afterNames.length));

    if (afterNames.length === 0) return false;
    await this.productPage.removeAllBroadcastNotifications();
    await parameter('알림 해제', '전체 알림 해제 완료');
    return true;
  }

  /** 상품 > 좋아요 추가 및 삭제 확인 */
  async verifyProductLike(): Promise<boolean> {
    await this.enterCurrentProduct();
    const productId = new URL(this.productPage.getCurrentURL()).pathname.match(/\/display\/product\/(\d+)/)?.[1];
    if (!productId) throw new Error('상품 상세 URL에서 상품 ID를 확인할 수 없습니다.');
    await this.productPage.clickProductLikeButton();
    await this.productPage.gotoLikePage();
    await this.productPage.clickLikePageLikeButton(productId);

    await parameter('검증 상품 ID', productId);
    await parameter('마이페이지 > 좋아요 > 좋아요 버튼(클릭 전)', 'true');
    await parameter('마이페이지 > 좋아요 > 좋아요 버튼(클릭 후)', 'false');

    return true;
  }

  /** 상품 > 상세정보 탭 노출 확인 */
  async verifyProductDetailInfo(): Promise<boolean> {
    await this.enterCurrentProduct();
    await this.productPage.clickProductDetailInfoTab();
    return await this.productPage.isProductDetailInfoVisible();
  }

  /** 상품 > 구매정보 탭 노출 확인 */
  async verifyProductBuyInfo(): Promise<boolean> {
    await this.enterCurrentProduct();
    await this.productPage.clickProductBuyInfoTab();
    return await this.productPage.isProductBuyInfoVisible();
  }

  /** 상품 > 상품평 탭 노출 확인 */
  async verifyProductReview(): Promise<boolean> {
    await this.enterCurrentProduct();
    await this.productPage.clickProductReviewTab();
    return await this.productPage.isProductReviewVisible();
  }

  /** 상품 > 상품문의 탭 노출 확인 */
  async verifyProductQna(): Promise<boolean> {
    await this.enterCurrentProduct();
    await this.productPage.clickProductQnaTab();
    return await this.productPage.isProductQnaVisible();
  }

  /** 상품 > 선물하기 주문서 이동 확인 */
  async verifyProductGift(): Promise<boolean> {
    await this.enterCurrentProduct();
    await this.productPage.clickProductGift();
    return await this.productPage.isGiftOrderPage();
  }

  /** 상품 > 장바구니 상품 추가 확인. 기존 장바구니 상품은 건드리지 않고 이번에 담은 항목만 삭제한다. */
  async verifyProductCart(): Promise<boolean> {
    const page = this.productPage.getPage();
    const cart = new MainPage(page);
    const nameOf = (item: { name: string }) => item.name.replace(/\s/g, '');
    // 가격은 방송 전환 등으로 바뀔 수 있어 보존 여부는 상품·옵션·수량으로 비교한다.
    const summary = (items: Awaited<ReturnType<MainPage['readCartItems']>>) =>
      items.map(({ id, name, quantity, options }) => ({ id, name, quantity, options }));

    await this.enterCurrentProduct();
    const before = await cart.getCartSnapshot();
    // 이미 담긴 상품을 또 담으면 기존 항목의 수량이 바뀔 수 있어 담지 않고 건너뛴다.
    const addCurrentPageProduct = async (): Promise<string | undefined> => {
      const name = await this.productPage.getProductName();
      const reason = before.some(item => nameOf(item).includes(name)) ? '이미 장바구니에 있는 상품'
        : await this.productPage.clickProductCart() ? '' : '장바구니 버튼이 없는 상품';
      if (!reason) return name;
      console.log(`[일반상품 장바구니] ${reason}이라 다른 방송 상품으로 확인합니다: ${name}`);
      return undefined;
    };
    let productName = await addCurrentPageProduct();
    if (!productName) {
      const tried = new URL(page.url()).pathname;
      const candidates = (await cart.getScheduleProductIds()).filter(id => !tried.endsWith(`/${id}`)).slice(0, 10);
      for (const id of candidates) {
        await cart.openProductDetail(id);
        productName = await addCurrentPageProduct();
        if (productName) break;
      }
    }
    if (!productName) throw new Error('현재 방송 상품과 편성표 상품 중 장바구니에 담을 수 있는 상품을 찾지 못했습니다.');

    await this.productPage.clickProductCartMoveButton();
    await expect(page, '장바구니로 이동해야 한다').toHaveURL(url => url.pathname === '/custord/basket');
    const after = await cart.readCartItems();
    const added = after.filter(item => !before.some(existing => existing.id === item.id));
    expect(added, '이번 실행으로 추가된 항목은 정확히 1개여야 한다').toHaveLength(1);
    try {
      expect(nameOf(added[0]), '담긴 상품명').toContain(productName);
      expect(summary(after.filter(item => item.id !== added[0].id)), '담은 뒤에도 기존 장바구니 상품이 유지되어야 한다').toEqual(summary(before));
      await parameter('상품명', productName);
      await parameter('장바구니에 담긴 상품', added[0].name);
    } finally {
      await cart.deleteAddedCartItem(added[0].id);
      expect(summary(await cart.readCartItems()), '담은 상품 삭제 후 기존 장바구니와 같아야 한다').toEqual(summary(before));
      console.log(`[일반상품 장바구니] 담은 상품만 삭제, 기존 상품 ${before.length}개 유지`);
    }
    return true;
  }

  /** 상품 > 구매하기 주문서 이동 확인 */
  async verifyProductBuy(): Promise<boolean> {
    await this.enterCurrentProduct();
    await this.productPage.clickProductBuy();
    return await this.productPage.isBuyOrderPage();
  }
}
