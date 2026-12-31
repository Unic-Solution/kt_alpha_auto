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

  /** 방송 중인 상품 상세 > 영상 자동 재생 확인 */
  async verifyVOD(): Promise<boolean> {
    const productName = await this.enterCurrentProduct();
    const played = await this.productPage.expectVideoAutoPlaying();
    const time = `${played.from.toFixed(1)}초 → ${played.to.toFixed(1)}초`;
    await parameter('상품명', productName);
    await parameter('영상 재생 시간', time);
    console.log(`[상품상세 VOD] 자동 재생 확인: ${productName} (${time})`);
    return true;
  }

  /** 방송알림 신청 팝업 노출 및 등록 완료 확인. 현재 상품의 알림만 다루고, 끝나면 원래 등록 상태로 되돌린다. */
  async verifyBroadcastNotification(): Promise<boolean> {
    const productName = await this.enterCurrentProduct();
    const detailUrl = this.productPage.getCurrentURL();
    const productId = this.currentProductId();
    const alreadyRegistered = await this.productPage.isBroadcastNotificationRegistered();
    // 이미 등록된 상품이면 신청 팝업을 볼 수 없으므로 해제한 뒤 다시 등록하고, 등록된 상태로 둔다.
    if (alreadyRegistered) await this.productPage.removeBroadcastNotification();

    await this.productPage.openBroadcastNotificationModal();
    await this.productPage.disableTogetherNotification();
    await this.productPage.clickSmsConsentCheckbox();
    let verified = false;
    try {
      await this.productPage.clickBroadcastNotificationRegisterButton();
      const listedName = await this.productPage.expectBroadcastNotificationRegistered(productId);
      await parameter('알림 목록에 표시된 이름', listedName);
      verified = true;
    } finally {
      if (!alreadyRegistered) {
        try {
          await this.productPage.reopenProductDetail(detailUrl, productName);
          await this.productPage.removeBroadcastNotification();
        } catch (error) {
          // 등록 확인에서 이미 실패했다면 원래 오류가 가려지지 않게 안내만 남긴다.
          if (verified) throw error;
          console.log(`[방송알림] 알림을 자동으로 해제하지 못했습니다. 직접 확인해 주세요: ${productName}`);
        }
      }
    }
    const state = alreadyRegistered ? '기존 등록 상품: 해제 후 다시 등록' : '신규 등록 후 해당 상품만 해제';
    await parameter('상품명', productName);
    await parameter('등록 처리', state);
    console.log(`[방송알림] 등록 확인: ${productName} (${state})`);
    return true;
  }

  private currentProductId(): string {
    const productId = new URL(this.productPage.getCurrentURL()).pathname.match(/\/display\/product\/(\d+)/)?.[1];
    if (!productId) throw new Error('상품 상세 URL에서 상품 ID를 확인할 수 없습니다.');
    return productId;
  }

  /** 상품 > 좋아요한 상품에 추가 및 삭제 확인. 끝나면 원래 좋아요 상태로 되돌린다. */
  async verifyProductLike(): Promise<boolean> {
    const productName = await this.enterCurrentProduct();
    const productId = this.currentProductId();
    const detailUrl = this.productPage.getCurrentURL();
    const originallyLiked = await this.productPage.isProductLiked();
    let verified = false;
    try {
      await this.productPage.setProductLiked(false);
      await this.productPage.setProductLiked(true);
      await this.productPage.gotoLikePage();
      await this.productPage.clickLikePageLikeButton(productId);
      verified = true;
    } finally {
      try {
        await this.productPage.reopenProductDetail(detailUrl, productName);
        await this.productPage.setProductLiked(originallyLiked);
      } catch (error) {
        // 이미 실패한 검증 오류가 가려지지 않게 안내만 남긴다.
        if (verified) throw error;
        console.log(`[상품 좋아요] 원래 상태로 되돌리지 못했습니다. 직접 확인해 주세요: ${productName}`);
      }
    }
    await parameter('검증 상품', `${productId} ${productName}`);
    await parameter('좋아요한 상품', '추가 확인 → 삭제 확인');
    await parameter('원래 좋아요 상태', originallyLiked ? '좋아요 (복원함)' : '좋아요 아님');
    return true;
  }

  /** 상품 > 상세정보 정상 노출 확인 */
  async verifyProductDetailInfo(): Promise<boolean> {
    await parameter('상품명', await this.enterCurrentProduct());
    await parameter('상세정보 이미지 개수', String(await this.productPage.expectProductDetailInfo()));
    return true;
  }

  /** 상품 > 구매정보 정상 노출 확인 */
  async verifyProductBuyInfo(): Promise<boolean> {
    await parameter('상품명', await this.enterCurrentProduct());
    const productId = this.currentProductId();
    await this.productPage.expectProductBuyInfo(productId);
    await parameter('구매정보 상품코드', productId);
    return true;
  }

  /** 현재 방송 상품에서 확인할 수 없으면(attempt가 false) 편성표의 다른 방송 상품으로 확인한다. */
  private async runOnBroadcastProduct(label: string, unavailable: string, attempt: () => Promise<boolean>) {
    let productName = await this.enterCurrentProduct();
    let productId = this.currentProductId();
    let done = await attempt();
    if (!done) {
      const main = new MainPage(this.productPage.getPage());
      const currentId = productId;
      const candidates = (await main.getScheduleProductIds()).filter(id => id !== currentId).slice(0, 15);
      for (const id of candidates) {
        console.log(`[${label}] ${unavailable} 상품이라 다른 방송 상품으로 확인합니다: ${productName}`);
        productName = await main.openProductDetail(id);
        productId = id;
        done = await attempt();
        if (done) break;
      }
    }
    if (!done) throw new Error(`[${label}] 현재 방송 상품과 편성표 상품이 모두 ${unavailable} 상품이라 확인하지 못했습니다.`);
    await parameter('확인한 상품', `${productId} ${productName}`);
    return { productId, productName };
  }

  private async verifyRegisteredPost(label: string, read: () => Promise<string | undefined>): Promise<boolean> {
    const product = await this.runOnBroadcastProduct(label, '노출되는 글이 없는', async () => Boolean(await read()));
    console.log(`[${label}] 노출 확인: ${product.productId} ${product.productName}`);
    return true;
  }

  /** 상품 > 등록된 상품평 정상 노출 확인 */
  async verifyProductReview(): Promise<boolean> {
    return this.verifyRegisteredPost('상품평', () => this.productPage.readFirstProductReview());
  }

  /** 상품 > 등록된 상품문의 정상 노출 확인 */
  async verifyProductQna(): Promise<boolean> {
    return this.verifyRegisteredPost('상품문의', () => this.productPage.readFirstProductQna());
  }

  /** 상품 > 선물하기 주문서 이동 및 선택한 상품 확인 */
  async verifyProductGift(): Promise<boolean> {
    const product = await this.runOnBroadcastProduct('선물하기', '선물하기 버튼이 없는', () => this.productPage.clickProductGift());
    await this.productPage.expectGiftOrderPage(product.productName);
    console.log(`[선물하기] 주문서 이동 확인: ${product.productId} ${product.productName}`);
    return true;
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

  /** 상품 > 구매하기 주문서 이동 및 선택한 상품 확인. 결제는 하지 않는다. */
  async verifyProductBuy(): Promise<boolean> {
    const product = await this.runOnBroadcastProduct('구매하기', '구매하기 버튼이 없는', () => this.productPage.clickProductBuy());
    await this.productPage.expectBuyOrderPage(product.productName);
    console.log(`[구매하기] 주문서 이동 확인: ${product.productId} ${product.productName}`);
    return true;
  }
}
