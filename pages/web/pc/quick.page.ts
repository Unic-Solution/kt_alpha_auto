import { expect } from '@playwright/test';
import { CommonLocators } from '../../common/common.locators';
import { BasePage } from '../../common/BasePage';
import { PcLocators } from './locators';

export class QuickPage extends BasePage {

  async goToHome() {
    const url = new URL(CommonLocators.urls.homePage);
    url.searchParams.set('currentChannel', 'alpha');
    await this.goToUrl(url.href);
    await this.closeModal();
  }

  /** 고정 메뉴를 누르고 도착을 확인한다. 늦게 뜬 홈 팝업이 가리거나 초기 로딩 중 클릭이 유실되면 다시 누른다. */
  private async clickFixedMenu(role: 'button' | 'link', name: string, expectArrived: () => Promise<void>) {
    const item = this.page.locator(PcLocators.quick.fixedMenu).getByRole(role, { name, exact: true });
    await expect(item).toHaveCount(1);
    await expect(async () => {
      await this.closeModal(100);
      await expect(item).toBeVisible({ timeout: 3_000 });
      await expect(item).toBeInViewport({ timeout: 1_000 });
      await item.click({ timeout: 3_000 });
      await expectArrived();
    }).toPass({ timeout: 30_000, intervals: [500] });
  }

  async verifyFixedHome(): Promise<boolean> {
    await this.clickFixedMenu('link', '홈', () => expect(this.page).toHaveURL(
      url => url.pathname === '/' && url.searchParams.get('gnbMenuId') === 'G000000004', { timeout: 10_000 }));
    await this.closeModal();
    await expect(this.page.locator(PcLocators.main.onAirDisplay)).toBeVisible();
    return true;
  }

  async verifyFixedCategory(): Promise<boolean> {
    const modal = this.page.locator(PcLocators.quick.categoryModal);
    await this.clickFixedMenu('button', '카테고리', () => expect(modal, '카테고리 화면이 열려야 한다').toBeVisible({ timeout: 5_000 }));
    await expect(modal.getByRole('heading', { name: '카테고리', level: 3, exact: true })).toBeVisible();
    await expect(modal.locator(PcLocators.quick.categoryLinks).first()).toBeVisible();
    await expect(modal.locator(PcLocators.quick.categoryLinks).first()).toHaveAttribute('href', /\/display\/display\/displayCategoryTemplate\?ctgrCdId=\d+/);
    await modal.getByRole('button', { name: '닫기', exact: true }).click();
    await expect(modal).toBeHidden();
    return true;
  }

  /** 마이 화면은 로그인하지 않아도 열리므로 로그인 여부와 관계없이 이동과 본문을 확인한다. */
  async verifyFixedMy(): Promise<boolean> {
    await this.clickFixedMenu('link', '마이', () => expect(this.page).toHaveURL(
      url => url.pathname === PcLocators.urls.myPage, { timeout: 10_000 }));
    await expect(this.page.locator(PcLocators.my.menuList), '마이쇼핑 메뉴가 노출되어야 한다').toBeVisible({ timeout: 10_000 });
    return true;
  }

  async verifyFixedTop(): Promise<boolean> {
    const before = this.page.url();
    const top = this.page.locator(PcLocators.quick.topButton);
    await expect(async () => {
      await this.closeModal(100);
      await this.page.evaluate(() => window.scrollTo(0, 2000));
      await expect.poll(() => this.page.evaluate(() => window.scrollY), { timeout: 3_000 }).toBeGreaterThan(1000);
      await expect(top).toBeVisible({ timeout: 2_000 });
      await expect(top).toBeInViewport({ timeout: 1_000 });
      await top.click({ timeout: 3_000 });
      await expect.poll(() => this.page.evaluate(() => window.scrollY), { message: 'TOP 클릭 후 실제 최상단 이동', timeout: 5_000 }).toBe(0);
    }).toPass({ timeout: 30_000, intervals: [500] });
    await expect(this.page).toHaveURL(before);
    return true;
  }

  /** ON AIR 버튼 클릭 */
  async clickOnAirButton() {
    await this.click(PcLocators.main.onAirButton);
  }

  /** ON AIR 모달 img 노출 여부 반환 */
  async isOnAirModalImgVisible(): Promise<boolean> {
    return await this.isVisible(PcLocators.quick.onAirModalImg);
  }

  /** ON AIR > 바로구매 버튼 Text 추출 */
  async getDirectBuyButtonText(): Promise<string> {
    return await this.getText(PcLocators.quick.onAirDirectBuyButton);
  }

  /** ON AIR > 바로구매 버튼 클릭 */
  async clickDirectBuyButton() {
    await this.click(PcLocators.quick.onAirDirectBuyButton);
  }

  /** ON AIR > 바로구매 > 옵션 선택 (중첩 옵션박스 대응) */
  async selectFirstEnabledOption() {
    let prevCount = 0;

    while (true) {
      const count = await this.count(PcLocators.product.optionBox);
      if (count === 0 || count === prevCount) return;
      prevCount = count;
      await this.clickFirstEnabled(PcLocators.main.onAirDirectBuySecondOption);
    }
  }

  /** ON AIR > 바로구매 > 옵션 선택까지 수행 */
  async selectOnAirOption(): Promise<boolean> {
    await this.goToHome();
    await this.clickOnAirButton();
    const text = await this.getDirectBuyButtonText();
    await this.clickDirectBuyButton();
    if (text === "상담 신청") return false;
    await this.selectFirstEnabledOption();
    return true;
  }

  /** ON AIR > 선물하기 버튼 클릭 */
  async clickOnAirGiftButton() {
    await this.click(PcLocators.main.onAirGiftButton);
  }

  /** 선물하기 주문서 페이지 URL 확인 */
  async isGiftOrderPage(): Promise<boolean> {
    return this.urlContains(PcLocators.urls.onAirGiftOrder);
  }

  /** ON AIR 상품 이름 추출 */
  async getOnAirProductName(): Promise<string> {
    return (await this.getText(PcLocators.quick.onAirProductName)).replace(/\s/g, '');
  }

  /** ON AIR > 장바구니 버튼 클릭 (버튼 없으면 false 반환) */
  async clickOnAirCartButton(): Promise<boolean> {
    const exists = await this.isVisible(PcLocators.main.onAirCartButton);

    if (!exists) return false;

    await this.click(PcLocators.main.onAirCartButton);
    return true;
  }

  /** ON AIR > 장바구니 > 바로가기 버튼 클릭 */
  async clickOnAirCartMoveButton() {
    await this.click(PcLocators.main.onAirCartMoveButton);
  }

  /** 장바구니 상품 이름 추출 */
  async getCartProductName(): Promise<string> {
    return (await this.getText(PcLocators.main.cartProductName)).replace(/\s/g, '');
  }

  /** 장바구니 선택 삭제 버튼 클릭 (dialog 자동 수락) */
  async clickCartDeleteButton() {
    this.page.once('dialog', dialog => dialog.accept());
    await this.click(PcLocators.main.cartDeleteButton);
  }

  /** ON AIR > 구매하기 버튼 클릭 */
  async clickOnAirBuyButton() {
    await this.click(PcLocators.main.onAirBuyButton);
  }

  /** 구매하기 주문서 페이지 URL 확인 */
  async isBuyOrderPage(): Promise<boolean> {
    return this.urlContains(PcLocators.urls.onAirBuyOrder);
  }
}
