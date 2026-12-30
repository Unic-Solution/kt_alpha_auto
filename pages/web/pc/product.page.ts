import { expect } from '@playwright/test';
import { BasePage } from '../../common/BasePage';
import { PcLocators } from './locators';
import { MainPage } from './main.page';

export class ProductPage extends BasePage {

  /** 홈의 지금 방송중 상품 상세로 이동하고 상품명을 반환한다. */
  async openCurrentOnAirProduct(): Promise<string> {
    await this.goToHome();
    const section = this.page.locator(PcLocators.main.onAirDisplay);
    const title = section.locator(PcLocators.main.onAirTitle);
    await section.scrollIntoViewIfNeeded();
    await expect(title, '현재 방송 상품 링크가 노출되어야 한다').toBeVisible();
    const productName = (await title.innerText()).trim();
    const href = await title.getAttribute('href');
    expect(href, '현재 방송 상품 상세 경로').toMatch(/^\/display\/product\/\d+/);
    const isDetail = (url: URL) => url.pathname === new URL(href!, url).pathname;
    // 늦게 뜬 홈 팝업이 링크를 가리면 닫고 다시 누른다.
    await expect(async () => {
      if (!isDetail(new URL(this.page.url()))) {
        await this.closeModal(100);
        await title.click({ timeout: 3_000 });
      }
      await expect(this.page, '현재 방송 상품 상세로 이동해야 한다').toHaveURL(isDetail, { timeout: 5_000 });
    }).toPass({ timeout: 30_000, intervals: [500] });
    await this.closeModal();
    await expect(this.page.locator(PcLocators.product.productName), '현재 방송 상품 상세가 로딩되어야 한다')
      .toContainText(productName, { timeout: 15_000 });
    return productName;
  }

  /** 통합 테스트에서 처음 선택한 상품 상세로 다시 돌아온다. */
  async reopenProductDetail(url: string, productName: string) {
    const current = new URL(this.page.url());
    const target = new URL(url);
    if (current.pathname !== target.pathname || current.search !== target.search) await this.goToUrl(url);
    await this.closeModal();
    await expect(this.page.locator(PcLocators.product.productName), '12번에서 선택한 상품 상세가 로딩되어야 한다')
      .toContainText(productName, { timeout: 15_000 });
  }

  /** ON AIR 버튼 클릭 */
  async clickOnAirButton() {
    const button = this.page.locator(PcLocators.main.onAirButton).filter({ visible: true });
    if (await button.count()) await button.first().click();
    else await this.page.locator(PcLocators.main.onAirDisplay).scrollIntoViewIfNeeded();
  }

  /** ON AIR > 비디오 재생 */
  async playVideo() {
    const video = this.page.locator(`main video, ${PcLocators.product.onAirVideo}`).filter({ visible: true }).first();
    if (await video.count() && await video.evaluate(element => (element as HTMLVideoElement).paused)) {
      await video.evaluate(element => (element as HTMLVideoElement).play());
    }
    await this.wait(2);
  }

  /** 비디오 재생 여부 반환 (autoplay 속성 존재 여부) */
  async isVideoPlaying(): Promise<boolean> {
    const video = this.page.locator(`main video, ${PcLocators.product.onAirVideo}`).filter({ visible: true }).first();
    await video.waitFor({ state: 'visible' });
    return await video.evaluate(element => {
      const media = element as HTMLVideoElement;
      return !media.paused || media.autoplay;
    });
  }

  /** 편성표 탭 클릭 */
  async clickBroadcastSchedule() {
    const schedule = this.page.locator(PcLocators.main.onAirDisplay).locator(PcLocators.main.onAirSchedule);
    await schedule.scrollIntoViewIfNeeded();
    await schedule.click();
  }

  /** 방송알림 대상 상품명을 저장하고 알림 버튼 클릭 */
  async clickAlarmButton(expectedProductName?: string): Promise<string> {
    const normalize = (name: string) => name.replace(/\s+/g, ' ').trim();
    const detailButton = this.page.getByRole('button', { name: /^(?:방송\s*알림|알림\s*받는\s*중)$/ })
      .filter({ visible: true }).first();
    await detailButton.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
    if (await detailButton.isVisible()) {
      const productName = normalize(await this.page.locator(PcLocators.product.productName).innerText());
      if (expectedProductName) expect(productName).toContain(normalize(expectedProductName));
      if (!/알림\s*받는\s*중/.test(await detailButton.innerText())) await detailButton.click();
      return productName;
    }

    const buttons = this.page.locator(PcLocators.product.alarmButton);
    let button = buttons.last();
    if (expectedProductName) {
      const live = this.page.locator(PcLocators.main.liveBroadcast);
      const matchingProduct = live.locator(PcLocators.main.liveProduct).filter({
        has: this.page.getByRole('link', { name: expectedProductName, exact: true }),
      });
      await expect(matchingProduct, '현재 방송 상품이 편성표에 있어야 한다').toHaveCount(1);
      button = matchingProduct.locator(PcLocators.product.alarmButton);
    }
    const item = button.locator('xpath=ancestor::*[.//a[contains(@class,"OnAirProgram_title")]][1]');
    const productName = (await item.locator(PcLocators.main.liveProductTitle).innerText()).trim();
    await button.click();
    return productName;
  }

  /** 신규 방송알림 등록 팝업 노출 여부 */
  async isBroadcastNotificationModalVisible(): Promise<boolean> {
    const heading = this.page.getByRole('heading', { name: '방송 알림 등록', exact: true });
    await heading.waitFor({ state: 'visible', timeout: 2_000 }).catch(() => {});
    return heading.isVisible();
  }

  /** 광고성 SMS 수신 동의 스위치가 있으면 활성화 */
  async clickSmsConsentCheckbox() {
    const name = '(필수) 광고성 SMS 수신 동의';
    await expect(this.page.locator(PcLocators.product.broadcastNotificationRegisterButton)).toBeVisible();
    const checkbox = this.page.getByRole('checkbox', { name, exact: true });
    if (!await checkbox.count()) return;
    await expect(checkbox).toBeVisible();
    if (!await checkbox.isChecked()) await checkbox.locator('xpath=..').click();
    await expect(checkbox).toBeChecked();
  }

  /** 상품 알림만 검증하도록 함께 알림등록을 해제 */
  async disableTogetherNotification() {
    const checkbox = this.page.getByRole('checkbox', { name: '함께 알림등록', exact: true });
    if (!await checkbox.count() || !await checkbox.isChecked()) return;
    await checkbox.locator('xpath=..').click();
    await expect(checkbox).not.toBeChecked();
  }

  /** 방송 알림 등록하기 버튼 클릭 */
  async clickBroadcastNotificationRegisterButton() {
    await this.click(PcLocators.product.broadcastNotificationRegisterButton);
  }

  /** 방송알림 등록 결과 안내가 있으면 확인 */
  async confirmBroadcastNotificationIfVisible() {
    const confirm = this.page.getByText('확인', { exact: true }).filter({ visible: true }).last();
    await confirm.waitFor({ state: 'visible', timeout: 3_000 }).catch(() => {});
    if (await confirm.isVisible()) await confirm.click();
  }

  /** 방송 알림 등록 후 내 방송알림보기 버튼 클릭 */
  async clickMyBroadcastNotificationButton() {
    const button = this.page.locator(PcLocators.product.myBroadcastNotificationButton);
    if (await button.isVisible()) {
      await button.click();
      return;
    }
    await this.goToUrl(new URL(PcLocators.urls.myPage, this.page.url()).href);
    const link = this.page.getByRole('link', { name: '방송 알림 설정', exact: true });
    const heading = this.page.getByRole('heading', { name: '방송알림', exact: true, level: 1 });
    await expect(async () => {
      if (!await heading.isVisible()) await link.click();
      await expect(heading).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 15_000, intervals: [1_000] });
  }

  /** 현재 방송알림 목록의 상품명 스냅샷 */
  async getBroadcastNotificationNames(): Promise<string[]> {
    return await this.page.locator('main [class*="GetBroadcastNotificationList_title"]').allTextContents();
  }

  /** 방송알림을 전체 해제하고 목록이 비었는지 확인 */
  async removeAllBroadcastNotifications() {
    const items = this.page.locator('main [class*="GetBroadcastNotificationList_item"]');
    await this.page.getByRole('button', { name: '전체 알림 해제', exact: true }).click();

    const confirm = this.page.getByRole('button', { name: /^(?:확인|해제)$/, exact: true })
      .filter({ visible: true }).last();
    await confirm.waitFor({ state: 'visible', timeout: 1_500 }).catch(() => {});
    if (await confirm.isVisible()) await confirm.click();

    await expect(items, '전체 해제 후 방송알림 목록이 비어야 한다').toHaveCount(0, {
      timeout: 10_000,
    });
    await expect(this.page.getByText('등록된 방송 알림 내역이 없습니다.', { exact: true })).toBeVisible();
  }

  /** MD's Pick 상품 영역으로 스크롤 */
  async scrollToProduct() {
    await this.scrollIntoView(PcLocators.product.mdsPickSection);
  }

  /** 홈으로 이동 후 임의 상품 클릭 */
  async clickProduct() {
    await this.goToHome();
    await this.scrollToProduct();
    await this.click(PcLocators.product.mdsPickProduct, true);
  }

  /** 상품 > 좋아요(하트) 버튼 클릭 */
  async clickProductLikeButton() {
    const button = this.page.locator(PcLocators.product.productLikeButton);
    await expect(button).toBeVisible();
    if ((await button.textContent())?.includes('좋아요 취소')) {
      await button.click();
      await expect(button).toContainText('좋아요 추가');
    }
    await button.click();
    await expect(button).toContainText('좋아요 취소');
  }

  /** 마이페이지 > 좋아요 탭으로 이동 */
  async gotoLikePage() {
    await this.goToUrl(PcLocators.urls.myLikePage);
  }

  private likePageProduct(productId: string) {
    return this.page.locator(`${PcLocators.main.recentlyViewedProduct}[data-product-id="${productId}"]`);
  }

  /** 마이페이지 > 좋아요 탭 > 해당 상품의 좋아요 버튼 클릭 */
  async clickLikePageLikeButton(productId: string) {
    const product = this.likePageProduct(productId);
    const button = product.locator('button[class*="ProductItem_btnLike"]');
    await expect(button, '추가한 상품의 좋아요 취소 버튼이 노출되어야 한다').toBeVisible();
    await button.click();
    await expect(product, '좋아요 취소 후 해당 상품이 목록에서 사라져야 한다').toBeHidden({ timeout: 5_000 });
  }

  /** 상품 > 상세정보 탭 클릭 */
  async clickProductDetailInfoTab() {
    await this.click(PcLocators.product.productDetailInfoTab);
  }

  /** 상품 > 상세정보 노출 여부 반환 */
  async isProductDetailInfoVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.product.productDetailInfo);
  }

  /** 상품 > 구매정보 탭 클릭 */
  async clickProductBuyInfoTab() {
    await this.click(PcLocators.product.productBuyInfoTab);
  }

  /** 상품 > 구매정보 노출 여부 반환 */
  async isProductBuyInfoVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.product.productBuyInfo);
  }

  /** 상품 > 상품평 탭 클릭 */
  async clickProductReviewTab() {
    await this.click(PcLocators.product.productReviewTab);
  }

  /** 상품 > 상품평 노출 여부 반환 */
  async isProductReviewVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.product.productReview);
  }

  /** 상품 > 상품문의 탭 클릭 */
  async clickProductQnaTab() {
    await this.click(PcLocators.product.productQnaTab);
  }

  /** 상품 > 상품문의 노출 여부 반환 */
  async isProductQnaVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.product.productQna);
  }

  /** 옵션 선택 (중첩 옵션박스 대응) */
  async selectFirstEnabledOption() {
    let prevCount = 0;

    while (true) {
      const count = await this.count(PcLocators.product.optionBox);
      if (count === 0 || count === prevCount) break;
      prevCount = count;
      await this.clickFirstEnabled(PcLocators.main.onAirDirectBuyFirstOption);
    }
    await new MainPage(this.page).selectFreeGiftIfNeeded();
  }

  /** 상품 > 선물하기 버튼 클릭 (옵션 선택 포함) */
  async clickProductGift() {
    await this.click(PcLocators.main.onAirGiftButton);
    await this.selectFirstEnabledOption();
    await this.lastClick(PcLocators.main.onAirGiftButton);
  }

  /** 선물하기 주문서 페이지 URL 확인 */
  async isGiftOrderPage(): Promise<boolean> {
    return this.urlContains(PcLocators.urls.onAirGiftOrder);
  }

  /** 상품 이름 추출 */
  async getProductName(): Promise<string> {
    return (await this.getText(PcLocators.product.productName)).replace(/\s/g, '');
  }

  /** 상품 > 장바구니 담기 (옵션 선택 포함). 장바구니 버튼이 없는 상품(상담·바로구매 전용)이면 false를 반환한다. */
  async clickProductCart(): Promise<boolean> {
    const purchase = this.page.locator('main').getByRole('button', { name: /구매하기$/ })
      .or(this.page.locator(PcLocators.main.fixedProductBuyButton).getByRole('button', { name: /구매하기$/ }))
      .filter({ visible: true }).first();
    if (!await purchase.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) return false;
    const modal = await this.openPurchaseModal();
    await this.selectFirstEnabledOption();
    const cart = modal.locator(PcLocators.main.onAirCartButton);
    await modal.getByRole('button', { name: /구매하기$/ }).last().waitFor({ state: 'visible', timeout: 10_000 });
    if (!await cart.isVisible()) return false;
    await cart.click();
    await expect(this.page.getByText('장바구니에 상품이 담겼습니다.', { exact: true }), '장바구니 담기 완료 안내').toBeVisible();
    return true;
  }

  /** 상품 > 장바구니 > 바로가기 버튼 클릭 */
  async clickProductCartMoveButton() {
    await this.click(PcLocators.main.onAirCartMoveButton);
  }

  /** 상품 상세의 구매하기 버튼으로 구매 옵션 창을 연다. */
  private async openPurchaseModal() {
    const modal = this.page.locator(PcLocators.main.purchaseModal);
    const fixedButton = this.page.locator(PcLocators.main.fixedProductBuyButton)
      .getByRole('button', { name: /구매하기$/ }).filter({ visible: true }).first();
    const regularButton = this.page.locator('main [class*="ButtonPurchase_wrap"]')
      .getByRole('button', { name: /구매하기$/ }).filter({ visible: true }).first();
    await expect(async () => {
      if (!await modal.isVisible()) {
        const button = await fixedButton.isVisible() ? fixedButton : regularButton;
        await button.click();
      }
      await expect(modal, '구매 옵션 모달이 열려야 한다').toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 15_000, intervals: [1_000] });
    return modal;
  }

  /** 상품 > 구매하기 버튼 클릭 (옵션 선택 포함) */
  async clickProductBuy() {
    const modal = await this.openPurchaseModal();
    await this.selectFirstEnabledOption();
    const confirm = modal.getByRole('button', { name: /구매하기$/ }).last();
    await expect(confirm).toBeVisible();
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await this.page.waitForURL(url => url.pathname === '/' + PcLocators.urls.onAirBuyOrder, { timeout: 20_000, waitUntil: 'domcontentloaded' });
  }

  /** 구매하기 주문서 페이지 URL 확인 */
  async isBuyOrderPage(): Promise<boolean> {
    const loaded = await new MainPage(this.page).isBuyOrderPage();
    await this.wait(2);
    return loaded;
  }
}
