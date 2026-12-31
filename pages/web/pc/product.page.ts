import { expect, type Locator } from '@playwright/test';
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

  /**
   * 상품 상세 영상이 자동 재생되는지 확인한다.
   * 재생을 직접 시작하지 않고, 실제 재생 시간이 늘어나는지로 판단한다.
   */
  async expectVideoAutoPlaying() {
    const video = this.page.locator('main video').filter({ visible: true }).first();
    await expect(video, '상품 상세에 영상이 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    const read = () => video.evaluate(element => {
      const media = element as HTMLVideoElement;
      return { paused: media.paused, time: media.currentTime };
    });
    let result = { from: 0, to: 0 };
    await expect(async () => {
      const before = await read();
      await this.wait(2);
      const after = await read();
      expect(after.paused, '영상이 멈춰 있지 않아야 한다').toBe(false);
      expect(after.time - before.time, '영상 재생 시간이 늘어나야 한다').toBeGreaterThan(1);
      result = { from: before.time, to: after.time };
    }, '영상이 자동으로 재생되어야 한다').toPass({ timeout: 20_000, intervals: [500] });
    return result;
  }

  /** 편성표 탭 클릭 */
  async clickBroadcastSchedule() {
    const schedule = this.page.locator(PcLocators.main.onAirDisplay).locator(PcLocators.main.onAirSchedule);
    await schedule.scrollIntoViewIfNeeded();
    await schedule.click();
  }

  /** 상품 상세의 방송알림 버튼. 등록 전에는 '방송 알림', 등록 후에는 '알림 받는 중'으로 표시된다. */
  private broadcastNotificationButton(state: 'off' | 'on' | 'any' = 'any') {
    const name = { off: /^방송\s*알림$/, on: /^알림\s*받는\s*중$/, any: /^(?:방송\s*알림|알림\s*받는\s*중)$/ }[state];
    return this.page.getByRole('button', { name }).filter({ visible: true }).first();
  }

  /** 현재 상품의 방송알림이 이미 등록되어 있는지 반환 */
  async isBroadcastNotificationRegistered(): Promise<boolean> {
    await expect(this.broadcastNotificationButton(), '상품 상세에 방송알림 버튼이 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    return this.broadcastNotificationButton('on').isVisible();
  }

  /** 방송알림 버튼을 눌러 신청 팝업이 노출되는지 확인 */
  async openBroadcastNotificationModal() {
    await this.broadcastNotificationButton('off').click();
    await expect(this.page.getByRole('heading', { name: '방송 알림 등록', exact: true }), '방송알림 신청 팝업이 노출되어야 한다')
      .toBeVisible({ timeout: 10_000 });
    // 팝업 내용은 제목보다 늦게 표시된다.
    await expect(this.page.getByText('방송 시작 5분 전 알림이 발송됩니다.').filter({ visible: true }).first(), '방송알림 신청 내용이 표시되어야 한다')
      .toBeVisible({ timeout: 10_000 });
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
    // 함께 방송하는 상품·프로그램마다 스위치가 있고, 팝업보다 늦게 표시될 수 있다.
    const checkboxes = this.page.getByRole('checkbox', { name: '함께 알림등록', exact: true });
    await checkboxes.first().waitFor({ state: 'attached', timeout: 3_000 }).catch(() => {});
    for (const checkbox of await checkboxes.all()) {
      if (!await checkbox.isChecked()) continue;
      await checkbox.locator('xpath=..').click();
      await expect(checkbox).not.toBeChecked();
    }
  }

  /** 방송 알림 등록하기 버튼 클릭 */
  async clickBroadcastNotificationRegisterButton() {
    await this.click(PcLocators.product.broadcastNotificationRegisterButton);
  }

  /** 등록 완료 안내를 확인하고 내 방송알림 목록에 해당 상품이 있는지 확인. 목록에는 상세와 다른 상품명이 표시되어 상품코드로 비교한다. */
  async expectBroadcastNotificationRegistered(productId: string) {
    await expect(this.page.getByText('방송알림이 등록 되었습니다.').filter({ visible: true }).first(), '방송알림 등록 완료 안내')
      .toBeVisible({ timeout: 10_000 });
    await this.page.locator(PcLocators.product.myBroadcastNotificationButton).filter({ visible: true }).first().click();
    await expect(this.page, '내 방송알림 목록으로 이동해야 한다').toHaveURL(
      url => url.pathname === '/custord/mypage/auth/getBroadcastNotificationList', { timeout: 15_000 });
    const listUrl = this.page.url();
    const items = this.page.locator('main [class*="GetBroadcastNotificationList_item"]');
    await expect(items.first(), '방송알림 목록에 등록한 알림이 있어야 한다').toBeVisible({ timeout: 15_000 });
    const names: string[] = [];
    for (let i = 0; i < Math.min(await items.count(), 10); i++) {
      const item = items.nth(i);
      // 프로그램 알림은 상품 상세로 연결되지 않는다.
      if (await item.getByText('프로그램', { exact: true }).count()) continue;
      const title = item.locator('[class*="GetBroadcastNotificationList_title"]').first();
      const name = (await title.innerText()).trim();
      names.push(name);
      // 화면이 준비되기 전의 클릭은 무시될 수 있어 이동할 때까지 다시 누른다.
      await expect(async () => {
        if (this.page.url() === listUrl) await title.click({ timeout: 3_000 });
        await expect(this.page).not.toHaveURL(listUrl, { timeout: 3_000 });
      }, `방송알림 목록에서 상품 상세로 이동해야 한다: ${name}`).toPass({ timeout: 15_000, intervals: [500] });
      if (new URL(this.page.url()).pathname === `/display/product/${productId}`) return name;
      await this.goToUrl(listUrl);
      await expect(items.first()).toBeVisible({ timeout: 15_000 });
    }
    throw new Error(`방송알림 목록에서 등록한 상품(${productId})을 찾지 못했습니다. 목록: ${names.join(', ')}`);
  }

  /** 상품 상세에서 현재 상품의 방송알림만 해제한다. 다른 방송알림은 변경하지 않는다. */
  async removeBroadcastNotification() {
    await this.broadcastNotificationButton('on').click({ timeout: 15_000 });
    await expect(this.page.getByText('방송알림을 해제하시겠습니까?').filter({ visible: true }).first()).toBeVisible();
    await this.page.getByRole('button', { name: '알림 취소', exact: true }).filter({ visible: true }).first().click();
    await expect(this.broadcastNotificationButton('off'), '방송알림이 해제되어야 한다').toBeVisible({ timeout: 10_000 });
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

  /** 현재 상품이 좋아요 상태인지 반환 */
  async isProductLiked(): Promise<boolean> {
    const button = this.page.locator(PcLocators.product.productLikeButton);
    await expect(button, '상품 상세에 좋아요 버튼이 노출되어야 한다').toContainText(/좋아요 (?:추가|취소)/, { timeout: 15_000 });
    return ((await button.textContent()) ?? '').includes('좋아요 취소');
  }

  /** 현재 상품의 좋아요 상태를 지정한 값으로 맞춘다. */
  async setProductLiked(liked: boolean) {
    if (await this.isProductLiked() === liked) return;
    const button = this.page.locator(PcLocators.product.productLikeButton);
    await button.click();
    await expect(button, liked ? '좋아요가 추가되어야 한다' : '좋아요가 취소되어야 한다').toContainText(liked ? '좋아요 취소' : '좋아요 추가');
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

  /** 상품 상세의 탭을 눌러 선택되었는지 확인하고 해당 영역을 반환 */
  private async openProductTab(tabId: 'detailInfo' | 'purchaseInfo' | 'review' | 'qna', content: string): Promise<Locator> {
    const tab = this.page.locator(PcLocators.product.productTabs).locator(`[data-value="${tabId}"]`).first();
    const section = this.page.locator(content).first();
    await expect(async () => {
      await tab.click({ timeout: 3_000 });
      await expect(tab, '선택한 탭이 활성화되어야 한다').toHaveClass(/Tab_selected/, { timeout: 2_000 });
      await expect(section, '선택한 탭의 내용이 노출되어야 한다').toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 20_000, intervals: [500] });
    return section;
  }

  /** 상품 > 상세정보 탭: 상세 이미지가 실제로 표시되는지 확인하고 이미지 개수를 반환 */
  async expectProductDetailInfo(): Promise<number> {
    const section = await this.openProductTab('detailInfo', PcLocators.product.productDetailInfo);
    const images = section.locator('img');
    await expect.poll(() => images.evaluateAll(nodes => nodes.filter(node => {
      const image = node as HTMLImageElement;
      return image.complete && image.naturalWidth > 100 && image.getBoundingClientRect().height > 100;
    }).length), { timeout: 20_000, message: '상세정보 이미지가 표시되어야 한다' }).toBeGreaterThan(0);
    return images.count();
  }

  /** 상품 > 구매정보 탭: 현재 상품의 상품코드와 배송·교환/반품 정보가 표시되는지 확인 */
  async expectProductBuyInfo(productId: string) {
    const section = await this.openProductTab('purchaseInfo', PcLocators.product.productBuyInfo);
    await expect(section, '현재 상품의 상품코드가 표시되어야 한다').toContainText(new RegExp(`상품코드\\s*${productId}`), { timeout: 15_000 });
    await expect(section).toContainText('배송 정보');
    await expect(section).toContainText('교환/반품 정보');
  }

  /** 상품 > 상품평 탭: 첫 상품평 내용을 반환. 노출되는 상품평이 없으면 undefined */
  async readFirstProductReview(): Promise<string | undefined> {
    const section = await this.openProductTab('review', PcLocators.product.productReview);
    return this.readFirstPost(section, PcLocators.product.productReviewItem, /등록된 상품평이 없습니다|노출하지 않습니다/);
  }

  /** 상품 > 상품문의 탭: 첫 상품문의 내용을 반환. 등록된 문의가 없거나 식품·의료기기처럼 문의를 노출하지 않는 상품이면 undefined */
  async readFirstProductQna(): Promise<string | undefined> {
    const section = await this.openProductTab('qna', PcLocators.product.productQna);
    return this.readFirstPost(section, PcLocators.product.productQnaItem, /등록된 상품문의가 없습니다|노출하지 않습니다/);
  }

  private async readFirstPost(section: Locator, itemSelector: string, emptyText: RegExp): Promise<string | undefined> {
    const first = section.locator(itemSelector).filter({ hasText: /\d{4}[.-]\d{2}[.-]\d{2}/ }).first();
    const empty = section.getByText(emptyText).first();
    await expect(first.or(empty).first(), '등록된 글 또는 없음 안내가 표시되어야 한다').toBeVisible({ timeout: 15_000 });
    if (!await first.isVisible()) return undefined;
    await first.scrollIntoViewIfNeeded();
    return (await first.innerText()).replace(/\s+/g, ' ').trim();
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

  /** 구매 창을 열고 옵션을 선택한다. 구매하기 버튼이 없는 상품(상담·렌탈 등)이면 undefined를 반환한다. */
  private async openPurchaseOptions(): Promise<Locator | undefined> {
    const purchase = this.page.locator('main').getByRole('button', { name: /구매하기$/ })
      .or(this.page.locator(PcLocators.main.fixedProductBuyButton).getByRole('button', { name: /구매하기$/ }))
      .filter({ visible: true }).first();
    if (!await purchase.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) return undefined;
    const modal = await this.openPurchaseModal();
    await this.selectFirstEnabledOption();
    await modal.getByRole('button', { name: /구매하기$/ }).last().waitFor({ state: 'visible', timeout: 10_000 });
    return modal;
  }

  /** 상품 > 선물하기 버튼 클릭 (옵션 선택 포함). 선물하기 버튼이 없는 상품이면 false를 반환한다. */
  async clickProductGift(): Promise<boolean> {
    const modal = await this.openPurchaseOptions();
    if (!modal || !await modal.getByRole('button', { name: '선물', exact: true }).isVisible()) return false;
    await new MainPage(this.page).clickOnAirGiftButton();
    return true;
  }

  /** 선물하기 주문서 본문과 선택한 상품 확인 */
  async expectGiftOrderPage(productName: string) {
    await new MainPage(this.page).isGiftOrderPage();
    await this.expectOrderProduct(this.page.locator('main'), productName);
  }

  /** 주문서에 선택한 상품명이 표시되는지 공백을 무시하고 확인 */
  private async expectOrderProduct(area: Locator, productName: string) {
    const normalize = (text: string) => text.replace(/\s/g, '');
    await expect.poll(async () => normalize(await area.innerText()), {
      timeout: 15_000, message: `주문서에 선택한 상품이 표시되어야 한다: ${productName}`,
    }).toContain(normalize(productName));
  }

  /** 상품 이름 추출 */
  async getProductName(): Promise<string> {
    return (await this.getText(PcLocators.product.productName)).replace(/\s/g, '');
  }

  /** 상품 > 장바구니 담기 (옵션 선택 포함). 장바구니 버튼이 없는 상품(상담·바로구매 전용)이면 false를 반환한다. */
  async clickProductCart(): Promise<boolean> {
    const modal = await this.openPurchaseOptions();
    if (!modal) return false;
    const cart = modal.locator(PcLocators.main.onAirCartButton);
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

  /** 상품 > 구매하기 버튼 클릭 (옵션 선택 포함). 구매하기 버튼이 없는 상품이면 false를 반환한다. */
  async clickProductBuy(): Promise<boolean> {
    const modal = await this.openPurchaseOptions();
    if (!modal) return false;
    const confirm = modal.getByRole('button', { name: /구매하기$/ }).last();
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await this.page.waitForURL(url => url.pathname === '/' + PcLocators.urls.onAirBuyOrder, { timeout: 20_000, waitUntil: 'domcontentloaded' });
    return true;
  }

  /** 구매하기 주문서 본문과 선택한 상품 확인. 결제는 하지 않는다. */
  async expectBuyOrderPage(productName: string) {
    await new MainPage(this.page).isBuyOrderPage();
    await this.expectOrderProduct(this.page.locator('main').locator(PcLocators.main.orderItems).first(), productName);
  }
}
