import { expect, test, type Locator } from '@playwright/test';
import { CommonLocators } from '../../common/common.locators';
import { BasePage } from '../../common/BasePage';
import { PcLocators } from './locators';

export class MainPage extends BasePage {
  private selectedOptionTexts: string[] = [];

  /** 옵션을 구성요소로 나누고 화면에만 붙는 판매 단위 토큰을 제외한다. */
  private normalizeOptions(options: string[]): string[] {
    return options
      .flatMap(option => option.split('/'))
      .map(option => option.replace(/\s+/g, ' ').trim())
      .filter(option => option.length > 0 && option !== '세트');
  }

  /** 홈에서 화면을 내려 GNB를 노출시키고 메뉴를 누른다. 화면이 준비되기 전이거나 늦게 뜬 팝업이 가리면 다시 시도한다. */
  private async openGnbMenu(name: string, gnbMenuId: string) {
    await this.goToHome();
    const nav = this.page.locator(PcLocators.main.gnb);
    const menu = nav.getByRole('button', { name: new RegExp(`${name}$`) });
    await expect(async () => {
      await this.closeModal(100);
      if (new URL(this.page.url()).searchParams.get('gnbMenuId') !== gnbMenuId) {
        await this.page.evaluate(() => window.scrollTo(0, 1600));
        await expect.poll(() => this.page.evaluate(() => window.scrollY), { timeout: 3_000 }).toBeGreaterThan(300);
        await this.page.waitForTimeout(400);
        await this.page.evaluate(() => window.scrollBy(0, -300));
        await expect(nav, '스크롤 후 GNB가 노출되어야 한다').toBeInViewport({ timeout: 2_000 });
        await menu.click({ timeout: 3_000 });
      }
      await expect(this.page, `${name} 메뉴로 이동해야 한다`).toHaveURL(url => url.searchParams.get('gnbMenuId') === gnbMenuId, { timeout: 5_000 });
      await expect(menu, `${name} 메뉴가 선택되고 본문 로딩이 끝나야 한다`).toHaveClass(/Header_active/, { timeout: 10_000 });
    }).toPass({ timeout: 45_000, intervals: [500] });
    await this.closeModal(500);
  }

  private async goToBenefitsPage() {
    await this.openGnbMenu('혜택/이벤트', 'G000000022');
    await expect(this.page.getByRole('heading', { name: '지금 주목할 혜택&기획전', exact: true }), '혜택/이벤트 페이지 본문이 노출되어야 한다')
      .toBeVisible({ timeout: 15_000 });
  }

  /** 기획전(프로모션) 페이지의 주소·제목·본문 이미지를 확인하고 제목을 반환한다. */
  private async expectPromotionPage(label: string): Promise<string> {
    await expect(this.page, `${label} 페이지로 이동해야 한다`)
      .toHaveURL(url => url.pathname.startsWith('/display/specialplan/') && !!url.searchParams.get('spdpId'), { timeout: 15_000 });
    await this.closeModal(500);
    const title = this.page.getByRole('heading', { level: 1 }).filter({ hasText: /\S/ }).filter({ hasNotText: /^logo$/i }).first();
    await expect(title, `${label} 페이지 제목이 노출되어야 한다`).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => this.page.locator('main img').evaluateAll(images => images.some(element => {
      const image = element as HTMLImageElement;
      return image.complete && image.naturalWidth > 0 && image.offsetWidth >= 100;
    })), { message: `${label} 본문 이미지가 노출되어야 한다`, timeout: 15_000 }).toBe(true);
    await test.info().attach(`${label} 페이지`, { body: await this.page.screenshot(), contentType: 'image/png' });
    return (await title.innerText()).replace(/\s+/g, ' ').trim();
  }

  /** GNB 전체 순회 - 실행 시점에 노출된 메뉴를 읽어 각 항목의 이동과 본문 노출을 확인한다. */
  async isAllNavItemsVisible(): Promise<{ index: number; name: string; isVisible: boolean }[]> {
    const nav = this.page.locator(PcLocators.main.gnb);
    const buttons = this.page.locator(PcLocators.main.gnbButtons);
    const slides = this.page.locator(PcLocators.main.gnbSlides);
    const results: { index: number; name: string; isVisible: boolean }[] = [];
    // 운영 메뉴는 수시로 바뀌므로 개수·이름·ID를 고정하지 않고, 메뉴와 본문 슬라이드가 1:1인지로 로딩 완료를 판단한다.
    await expect(async () => {
      const count = await buttons.count();
      expect(count, 'GNB 메뉴가 하나 이상 있어야 한다').toBeGreaterThan(0);
      expect(await slides.count(), 'GNB 메뉴와 본문 슬라이드 수가 같아야 한다').toBe(count);
    }).toPass({ timeout: 15_000, intervals: [500] });
    const menuCount = await buttons.count();
    const visitedMenuIds = new Set<string>();
    console.log(`[GNB] 현재 메뉴 ${menuCount}개 확인`);

    // 최상단의 숨김 상태와 스크롤 후 실제 화면 내 노출을 구분한다.
    await this.page.evaluate(() => window.scrollTo(0, 0));
    await expect(nav).toBeHidden();
    for (let index = 0; index < menuCount; index++) {
      // 홈 팝업이 늦게 떠서 화면을 덮으면 GNB가 숨겨지므로, 팝업을 닫고 스크롤 동작을 다시 한다.
      await expect(async () => {
        await this.closeModal(100);
        await this.page.evaluate(() => window.scrollTo(0, 1600));
        await expect.poll(() => this.page.evaluate(() => window.scrollY), { timeout: 3_000 }).toBeGreaterThan(300);
        await this.page.waitForTimeout(400);
        await this.page.evaluate(() => window.scrollBy(0, -300));
        await expect(nav, '스크롤 후 GNB가 노출되어야 한다').toBeVisible({ timeout: 2_000 });
        await expect(nav).toBeInViewport({ timeout: 1_000 });
      }).toPass({ timeout: 20_000, intervals: [500] });
      await this.closeModal(500);
      const button = buttons.nth(index);
      const name = (await button.innerText()).replace(/\s+/g, ' ');
      console.log(`[GNB ${index + 1}] ${name} 클릭`);
      await expect(async () => {
        await this.closeModal(500);
        await expect(this.page.locator('[class*="Dimmed_open"]')).toBeHidden({ timeout: 1_000 });
        await button.click({ timeout: 3_000 });
      }).toPass({ timeout: 10_000, intervals: [500] });
      await expect(this.page).toHaveURL(url => /^G\d+$/.test(url.searchParams.get('gnbMenuId') ?? ''));
      // 본문을 불러오는 동안에는 선택 상태 대신 로딩 상태가 표시된다.
      await expect(button, `${name} 메뉴의 본문 로딩이 끝나고 선택 상태가 되어야 한다`).toHaveClass(/Header_active/, { timeout: 20_000 });
      const slide = slides.nth(index);
      await expect(slide).toHaveClass(/swiper-slide-active/);
      await expect(slide).toBeInViewport();
      await expect(slide).not.toHaveText('');
      await this.closeModal();
      // 이동 중에는 URL이 잠시 다른 메뉴를 가리킬 수 있으므로, 전환이 끝난 뒤 메뉴마다 목적지가 다른지 확인한다.
      const menuId = new URL(this.page.url()).searchParams.get('gnbMenuId') ?? '';
      expect([...visitedMenuIds], `${name} 메뉴가 앞선 메뉴와 같은 목적지(${menuId})로 이동했다`).not.toContain(menuId);
      visitedMenuIds.add(menuId);
      console.log(`[GNB ${index + 1}] 목적지·선택 상태·본문 노출 확인: ${this.page.url()}`);
      results.push({ index, name, isVisible: true });
    }
    // 최상단 GNB 숨김 요구사항은 홈 화면에 적용한다.
    await this.goToHome();
    await this.page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => this.page.evaluate(() => window.scrollY)).toBe(0);
    await expect(nav).toBeHidden();
    return results;
  }

  /** 홈 > ON AIR(지금 방송중) 정상 노출 확인 */
  async isOnAirDisplayVisible(): Promise<boolean> {
    await expect(this.page.locator(PcLocators.main.onAirDisplay)).toBeVisible();
    return true;
  }

  /** 홈 ON AIR의 편성표 버튼으로 이동한다. 늦게 뜬 홈 팝업이 버튼을 가리면 닫고 다시 누른다. */
  private async openScheduleFromOnAir() {
    const button = this.page.locator(PcLocators.main.onAirDisplay).locator(PcLocators.main.onAirSchedule);
    const isSchedule = (url: URL) => url.searchParams.get('gnbMenuId') === 'G000000002';
    await expect(async () => {
      if (!isSchedule(new URL(this.page.url()))) {
        await this.closeModal(100);
        await button.click({ timeout: 3_000 });
      }
      await expect(this.page, '편성표로 이동해야 한다').toHaveURL(isSchedule, { timeout: 5_000 });
    }).toPass({ timeout: 30_000, intervals: [500] });
  }

  /** ON AIR 구좌는 상태에 따라 상품 이미지(1장 이상) 또는 방송 영상을 표시하므로, 표시 중인 쪽의 로딩을 확인한다. */
  private async expectOnAirMediaLoaded(productName: string) {
    const section = this.page.locator(PcLocators.main.onAirDisplay);
    const image = section.locator(PcLocators.main.onAirImage).filter({ visible: true }).first();
    const video = section.locator(PcLocators.main.onAirVideoThumb).filter({ visible: true }).first();
    // 확인하는 도중 이미지에서 영상으로 바뀔 수 있어 표시 상태부터 다시 확인한다.
    await expect(async () => {
      await expect(image.or(video).first(), 'ON AIR 상품 이미지 또는 방송 영상이 노출되어야 한다').toBeVisible({ timeout: 3_000 });
      if (await image.isVisible()) {
        const alt = (await image.getAttribute('alt', { timeout: 1_000 }))?.replace(/\s+/g, ' ').trim();
        expect(alt, 'ON AIR 상품명과 이미지 대체 텍스트가 일치해야 한다').toBe(productName);
        expect(await image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0, undefined, { timeout: 1_000 }),
          'ON AIR 상품 이미지가 정상 로딩되어야 한다').toBe(true);
        return;
      }
      const posterLoaded = await video.evaluate(async node => {
        const src = getComputedStyle(node).backgroundImage.match(/^url\("(.+)"\)$/)?.[1];
        if (!src) return false;
        const poster = new Image();
        poster.src = src;
        return poster.decode().then(() => poster.naturalWidth > 0, () => false);
      }, undefined, { timeout: 3_000 });
      expect(posterLoaded, 'ON AIR 방송 영상의 대표 이미지가 정상 로딩되어야 한다').toBe(true);
    }).toPass({ timeout: 20_000, intervals: [500] });
  }

  /** 홈 확장 구좌에서 실제 표시되는 상품 정보와 이미지·영상 로딩을 검증한다. */
  async getOnAirProductInfo() {
    const section = this.page.locator(PcLocators.main.onAirDisplay);
    await expect(section).toHaveCount(1);
    await section.scrollIntoViewIfNeeded();
    await expect(section).toBeInViewport();
    await expect(section.locator(PcLocators.main.onAirHeading)).toHaveText('지금 방송중');
    const title = section.locator(PcLocators.main.onAirTitle);
    await expect(title).toBeVisible();
    await expect(title).toHaveText(/\S/);
    await expect(title).toHaveAttribute('href', /\/display\/product\/\d+(?:[?]|$)/);
    const name = (await title.innerText()).replace(/\s+/g, ' ').trim();
    const productId = (await title.getAttribute('href'))!.match(/\/product\/(\d+)/)![1];
    await this.expectOnAirMediaLoaded(name);
    const price = section.locator(PcLocators.main.onAirPrice);
    await expect(price).toBeVisible();
    await expect(price).toHaveText(/[\d,]+원/);
    const amount = Number((await price.innerText()).replace(/\D/g, ''));
    expect(amount, 'ON AIR 상품 가격').toBeGreaterThan(0);
    await expect(section.locator(PcLocators.main.onAirTimer)).toHaveText(/\d{2}\s*:\s*\d{2}/);
    return { productId, name, amount };
  }

  /** 편성표의 live 방송 안에서 해당 상품 정보를 읽는다. */
  async getLiveScheduleProductInfo(productId: string) {
    expect(productId).toMatch(/^\d+$/);
    await this.openScheduleFromOnAir();
    const live = this.page.locator(PcLocators.main.liveBroadcast);
    await expect(live.first(), '편성표에 현재 방송이 있어야 한다').toBeVisible();
    const product = live.locator(PcLocators.main.liveProduct).filter({
      has: this.page.locator(`[data-product-id="${productId}"]`),
    });
    await expect(product, '홈 ON AIR 상품이 현재 방송 상품이어야 한다').toHaveCount(1);
    await product.scrollIntoViewIfNeeded();
    await expect(product).toBeInViewport();
    const title = product.locator(PcLocators.main.liveProductTitle);
    const price = product.locator(PcLocators.main.liveProductPrice);
    await expect(title).toBeVisible();
    await expect(price).toBeVisible();
    return {
      productId: await product.locator('[data-product-id]').getAttribute('data-product-id'),
      name: (await title.innerText()).trim(),
      amount: Number((await price.innerText()).replace(/\D/g, '')),
    };
  }

  /** 홈의 이전·다음 방송 카드와 실제 로딩된 상품 정보를 읽는다. */
  async getAdjacentBroadcastCards() {
    const section = this.page.locator(PcLocators.main.onAirDisplay);
    const cards = section.locator(PcLocators.main.adjacentCards);
    await expect(cards, '이전·다음 방송 카드가 각각 하나씩 있어야 한다').toHaveCount(2);
    const result = [];
    for (let index = 0; index < 2; index++) {
      const card = cards.nth(index);
      await card.scrollIntoViewIfNeeded();
      await expect(card).toBeInViewport();
      const title = card.locator(PcLocators.main.adjacentName);
      const time = card.locator(PcLocators.main.adjacentTime)
        .or(card.getByText(/^(?:[01]\d|2[0-3]):[0-5]\d$/, { exact: true })).first();
      const price = card.locator(PcLocators.main.adjacentPrice);
      const link = card.locator(PcLocators.main.adjacentLink);
      await expect(title).toBeVisible();
      await expect(title).toHaveText(/\S/);
      await expect(price).toBeVisible();
      await expect(price).toHaveText(/^(?:[\d,]+원|상담(?: 신청)? 상품)$/);
      await expect(link).toHaveAttribute('href', /^\/display\/product\/\d+(?:[?]|$)/);
      const name = (await title.innerText()).replace(/\s+/g, ' ').trim();
      const image = card.locator('img');
      await expect(image).toBeVisible();
      await expect.poll(async () => (await image.getAttribute('alt'))?.replace(/\s+/g, ' ').trim(), {
        message: '이전·다음 방송 상품명과 이미지 대체 텍스트가 일치해야 한다',
      }).toBe(name);
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
        { message: '이전·다음 방송 상품 이미지 로딩', timeout: 10_000 }).toBe(true);
      const href = (await link.getAttribute('href'))!;
      const timeText = await time.isVisible() ? (await time.innerText()).trim() : undefined;
      result.push({ direction: index === 0 ? '이전 방송' : '다음 방송', index,
        productId: href.match(/\/product\/(\d+)/)![1], name, time: timeText,
        price: (await price.innerText()).trim() });
    }
    return result;
  }

  /** 홈 편성표 버튼으로 이동하고 현재 방송 앞뒤의 대표 상품·시각을 읽는다. */
  async getAdjacentScheduleProducts() {
    await this.openScheduleFromOnAir();
    const broadcasts = this.page.locator(PcLocators.main.broadcasts);
    await expect(this.page.locator(PcLocators.main.liveBroadcast)).toHaveCount(1);
    const liveIndex = await broadcasts.evaluateAll(nodes => nodes.findIndex(n => n.getAttribute('data-broadcast-state') === 'live'));
    expect(liveIndex, '이전 방송이 있어야 한다').toBeGreaterThan(0);
    expect(liveIndex, '다음 방송이 있어야 한다').toBeLessThan(await broadcasts.count() - 1);
    const result = [];
    for (const index of [liveIndex - 1, liveIndex + 1]) {
      const broadcast = broadcasts.nth(index);
      const product = broadcast.locator(PcLocators.main.liveProduct).first();
      await expect(product).toBeVisible();
      const heading = await broadcast.locator(PcLocators.main.broadcastHeading).innerText();
      const time = heading.match(/(\d{2}:\d{2})\s*~/)?.[1];
      expect(time, '편성표 방송 시작 시각').toBeTruthy();
      const productId = await product.locator('[data-product-id]').getAttribute('data-product-id');
      expect(productId).toMatch(/^\d+$/);
      result.push({ productId: productId!, name: (await product.locator(PcLocators.main.liveProductTitle).innerText()).replace(/\s+/g, ' ').trim(), time });
    }
    return result;
  }

  async verifyAdjacentProductPage(card: { index: number; productId: string; name: string; time?: string }) {
    await this.goToHome();
    const item = this.page.locator(PcLocators.main.onAirDisplay).locator(PcLocators.main.adjacentCards).nth(card.index);
    await expect(item.locator(PcLocators.main.adjacentName), '방송 전환 여부 확인').toHaveText(card.name);
    if (card.time) await expect(item.locator(PcLocators.main.adjacentTime)).toHaveText(card.time);
    await expect(item.locator(PcLocators.main.adjacentLink)).toHaveAttribute('href', new RegExp(`^/display/product/${card.productId}(?:[?]|$)`));
    await item.locator(PcLocators.main.adjacentLink).click();
    await expect(this.page).toHaveURL(url => url.pathname === `/display/product/${card.productId}`);
    await this.closeModal();
    await expect(this.page.locator(PcLocators.product.productName).first()).toContainText(card.name);
  }

  /** 홈 > ON AIR(지금 방송중) > 바로구매 버튼 클릭 */
  async clickDirectBuyButton() {
    // 초기 라우팅 완료 후 클릭해야 hydration 중 클릭이 유실되지 않는다.
    await expect(this.page).toHaveURL(url => url.searchParams.get('gnbMenuId') === 'G000000004');
    const button = this.page.locator(PcLocators.main.onAirDirectBuyButton);
    await button.scrollIntoViewIfNeeded();
    const modal = this.page.locator(PcLocators.main.purchaseModal);
    // 지연 홈 팝업이나 초기 hydration이 클릭을 막으면 팝업 정리부터 다시 수행한다.
    await expect(async () => {
      if (!await modal.isVisible()) {
        await this.closeModal(500);
        await button.click({ timeout: 3_000 });
      }
      await expect(modal).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000, intervals: [1_000] });
  }

  /** 현재 방송 대표 상품을 선택하고 필요한 옵션을 순서대로 선택한다. */
  async selectFirstEnabledOption(productName?: string) {
    const modal = this.page.locator(PcLocators.main.purchaseModal);
    const giftButton = modal.getByRole('button', { name: '선물', exact: true });
    this.selectedOptionTexts = [];
    for (let depth = 0; depth < 10; depth++) {
      if (await giftButton.isVisible()) {
        await this.selectFreeGiftIfNeeded();
        await expect(giftButton).toBeEnabled();
        return;
      }
      const products = modal.locator(PcLocators.main.purchaseProduct).filter({ visible: true });
      if (await products.count() > 0) {
        const product = productName ? products.filter({ hasText: productName }) : products.first();
        await expect(product).toHaveCount(1);
        await product.click();
      } else {
        const option = modal.locator(PcLocators.main.purchaseOption).filter({ visible: true }).first();
        await expect(option, '선택 가능한 상품 옵션이 있어야 한다').toBeVisible();
        this.selectedOptionTexts.push((await option.innerText()).replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').trim());
        await option.click();
      }
      await expect.poll(async () => Number(await giftButton.isVisible()) +
        await modal.locator(PcLocators.main.purchaseProduct).filter({ visible: true }).count() +
        await modal.locator(PcLocators.main.purchaseOption).filter({ visible: true }).count(),
      { message: '다음 상품 옵션 또는 선물 버튼이 노출되어야 한다' }).toBeGreaterThan(0);
    }
    throw new Error('상품 옵션 선택이 10단계 안에 완료되지 않았습니다.');
  }

  /** 선택 상품에 필수 사은품이 있으면 첫 번째 활성 사은품을 적용한다. */
  async selectFreeGiftIfNeeded() {
    const trigger = this.page.locator(PcLocators.main.purchaseModal)
      .locator(PcLocators.main.freeGiftTrigger).filter({ visible: true }).first();
    await trigger.waitFor({ state: 'visible', timeout: 1_000 }).catch(() => {});
    if (!await trigger.isVisible()) return;

    await trigger.click();
    const modal = this.page.locator(PcLocators.main.freeGiftModal).last();
    await expect(modal, '사은품 선택 팝업이 노출되어야 한다').toBeVisible();
    await modal.locator(PcLocators.main.freeGiftSelect).click();
    const option = modal.locator(PcLocators.main.freeGiftOption).filter({ visible: true }).first();
    await expect(option, '선택 가능한 사은품이 있어야 한다').toBeVisible();
    await option.click();
    await modal.getByRole('button', { name: '사은품 선택하기', exact: true }).click();
    await expect(modal, '사은품 선택 후 팝업이 닫혀야 한다').toBeHidden();
  }

  async selectOnAirOption(allowScheduleFallback = false) {
    await this.goToHome();
    const price = this.page.locator(PcLocators.main.onAirDisplay).locator(PcLocators.main.onAirPrice);
    await expect(price).toBeVisible();
    const canBuy = !(await price.innerText()).includes('상담') &&
      await this.page.locator(PcLocators.main.onAirDirectBuyButton).getByText('바로구매', { exact: true }).isVisible();
    if (allowScheduleFallback && !canBuy) return this.selectSchedulePurchaseOption();
    expect(canBuy, '현재 ON AIR가 바로 구매 가능한 일반 상품이어야 한다').toBe(true);
    const product = await this.getOnAirProductInfo();
    await this.clickDirectBuyButton();
    await this.selectFirstEnabledOption(product.name);
    return { ...product, source: '홈 ON AIR' };
  }

  /** 상담 방송 등 홈에서 구매할 수 없으면 가장 가까운 이전 일반 방송을 선택한다. */
  async selectSchedulePurchaseOption() {
    console.log('[구매하기] 홈 ON AIR에서 바로 구매할 수 없어 편성표로 전환합니다.');
    await this.openScheduleFromOnAir();
    const broadcasts = this.page.locator(PcLocators.main.broadcasts);
    await expect(broadcasts.first()).toBeAttached();
    const states = await broadcasts.evaluateAll(nodes => nodes.map(n => n.getAttribute('data-broadcast-state')));
    const liveIndex = states.indexOf('live');
    expect(liveIndex, '편성표 현재 방송 위치').toBeGreaterThanOrEqual(0);
    const indices = [...Array(liveIndex).keys()].reverse().concat(
      Array.from({ length: states.length - liveIndex - 1 }, (_, i) => liveIndex + i + 1));
    for (const index of indices) {
      const broadcast = broadcasts.nth(index);
      const buy = broadcast.getByRole('button', { name: '바로구매', exact: true }).first();
      if (!await buy.isVisible() || !await buy.isEnabled()) continue;
      const info = broadcast.locator(PcLocators.main.liveProduct).first();
      const productId = await info.locator('[data-product-id]').getAttribute('data-product-id');
      expect(productId).toMatch(/^\d+$/);
      const name = (await info.locator(PcLocators.main.liveProductTitle).innerText()).trim();
      const amount = Number((await info.locator(PcLocators.main.liveProductPrice).innerText()).replace(/\D/g, ''));
      expect(amount).toBeGreaterThan(0);
      await buy.scrollIntoViewIfNeeded();
      await buy.click();
      await expect(this.page.locator(PcLocators.main.purchaseModal)).toBeVisible({ timeout: 20_000 });
      await this.selectFirstEnabledOption(name);
      return { productId: productId!, name, amount, source: '편성표' };
    }
    throw new Error('편성표에 바로 구매 가능한 일반 상품이 없습니다.');
  }

  async clickOnAirGiftButton() {
    const modal = this.page.locator(PcLocators.main.purchaseModal);
    const button = modal.getByRole('button', { name: '선물', exact: true });
    await expect(button).toBeVisible();
    await expect(button).toBeEnabled();
    await button.scrollIntoViewIfNeeded();
    await expect(async () => {
      if (new URL(this.page.url()).pathname !== '/' + PcLocators.urls.onAirGiftOrder) {
        await button.click();
      }
      await expect(this.page).toHaveURL(
        url => url.pathname === '/' + PcLocators.urls.onAirGiftOrder,
        { timeout: 5_000 },
      );
    }).toPass({ timeout: 20_000, intervals: [1_000] });
  }

  /** 로그인 화면이 아닌 실제 선물하기 주문서 본문과 상품을 확인한다. */
  async isGiftOrderPage(productName?: string): Promise<boolean> {
    await expect(this.page, '선물하기 주문서 URL로 이동해야 한다').toHaveURL(
      url => url.pathname === '/' + PcLocators.urls.onAirGiftOrder,
      { timeout: 20_000 },
    );
    const main = this.page.locator('main');
    await expect(main).toBeVisible();
    await expect(this.page.getByRole('heading', { name: '선물하기', exact: true, level: 1 })).toBeVisible();
    await expect(main.getByRole('heading', { name: '발송정보', exact: true })).toBeVisible();
    await expect(main.getByRole('heading', { name: '메시지 카드', exact: true })).toBeVisible();
    if (productName) await expect(main.getByText(productName, { exact: true }).first()).toBeVisible();
    return true;
  }

  /** ON AIR 상품 이름 추출 */
  async getOnAirProductName(): Promise<string> {
    return (await this.getText(PcLocators.main.onAirProductName)).replace(/\s/g, '');
  }

  /** ON AIR 구매 모달의 장바구니 버튼 노출 여부 */
  async isOnAirCartButtonVisible(): Promise<boolean> {
    return this.page.locator(PcLocators.main.purchaseModal).locator(PcLocators.main.onAirCartButton).isVisible();
  }

  /** ON AIR > 장바구니 버튼 클릭 및 담기 완료 확인 */
  async clickOnAirCartButton() {
    const button = this.page.locator(PcLocators.main.purchaseModal).locator(PcLocators.main.onAirCartButton);
    await expect(button).toBeVisible();
    await expect(button).toBeEnabled();
    await button.click();
    await expect(this.page.getByText('장바구니에 상품이 담겼습니다.', { exact: true })).toBeVisible();
  }

  /** ON AIR > 장바구니 > 바로가기 버튼 클릭 */
  async clickOnAirCartMoveButton() {
    await this.click(PcLocators.main.onAirCartMoveButton);
  }

  /** 장바구니 상품 이름 추출 */
  async getSelectedCartOptions() {
    const modal = this.page.locator(PcLocators.main.purchaseModal);
    const quantity = modal.locator(PcLocators.main.selectedQuantity);
    await expect(quantity).toHaveCount(1);
    const count = Number(await quantity.inputValue());
    expect(count, '선택 수량').toBeGreaterThan(0);
    const visibleOptions = (await modal.locator(PcLocators.main.selectedOptions).allTextContents())
      .map(s => s.replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const options = visibleOptions.length ? visibleOptions : this.selectedOptionTexts;
    return { quantity: count, options: this.normalizeOptions(options) };
  }

  /** 화면이 빈 상태인지 목록 로딩이 끝난 상태인지 확인한 뒤 행을 읽는다. */
  async readCartItems() {
    const rows = this.page.locator(PcLocators.main.cartItems);
    await expect.poll(async () => await rows.count() > 0 ||
      await this.page.getByText(PcLocators.main.cartEmptyText, { exact: true }).isVisible(),
    { message: '장바구니 목록 또는 빈 장바구니 안내가 표시되어야 한다' }).toBe(true);
    const result = [];
    for (const row of await rows.all()) {
      const id = await row.locator('input[type="checkbox"]').getAttribute('value');
      expect(id, '장바구니 행 식별자').toMatch(/^\d+$/);
      const name = (await row.locator(PcLocators.main.cartItemName).innerText()).replace('[TV상품]', '').trim();
      const options = (await row.locator(PcLocators.main.cartItemOptions).allTextContents()).map(s => s.trim());
      const quantityText = options.find(s => /수량\s*:/.test(s));
      expect(quantityText, '장바구니 수량 표시').toMatch(/수량\s*:\s*\d+개/);
      result.push({ id: id!, name, quantity: Number(quantityText!.match(/:\s*(\d+)/)![1]),
        options: this.normalizeOptions(options.filter(s => !/수량\s*:/.test(s))),
        amount: Number((await row.locator(PcLocators.main.cartItemPrice).innerText()).replace(/\D/g, '')) });
    }
    return result;
  }

  async getCartSnapshot() {
    const cart = await this.page.context().newPage();
    try {
      await cart.goto(new URL('/custord/basket', this.page.url()).href);
      return await new MainPage(cart).readCartItems();
    } finally { await cart.close(); }
  }

  /** 상품명 링크의 실제 목적지 상품 코드도 확인한다. */
  async verifyCartProductId(id: string, productId: string) {
    const row = this.page.locator(PcLocators.main.cartItems).filter({ has: this.page.locator(`input[value="${id}"]`) });
    await row.locator(PcLocators.main.cartItemName).click();
    await expect(this.page).toHaveURL(url => url.pathname === `/display/product/${productId}`);
    await this.page.goBack();
    await expect(this.page).toHaveURL(url => url.pathname === '/custord/basket');
    await expect(row).toBeVisible();
  }

  /** 담기 전에는 없었던 행만 삭제한다. 전체 선택 삭제를 사용하지 않는다. */
  async deleteAddedCartItem(id: string) {
    expect(id).toMatch(/^\d+$/);
    const row = this.page.locator(PcLocators.main.cartItems).filter({ has: this.page.locator(`input[value="${id}"]`) });
    await expect(row).toHaveCount(1);
    const dialog = this.page.waitForEvent('dialog').then(async confirmation => {
      const message = confirmation.message();
      if (message === '선택한 상품을 삭제하시겠습니까?') await confirmation.accept();
      else await confirmation.dismiss();
      expect(message).toBe('선택한 상품을 삭제하시겠습니까?');
    });
    await Promise.all([dialog, row.locator(PcLocators.main.cartItemDelete).click()]);
    await expect(row).toHaveCount(0);
  }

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
    const button = this.page.locator(PcLocators.main.purchaseModal).locator(PcLocators.main.onAirBuyButton);
    await expect(button).toBeVisible();
    await expect(button).toBeEnabled();
    await button.click();
    await expect(this.page).toHaveURL(url => ['/custord/loginPage', '/' + PcLocators.urls.onAirBuyOrder].includes(url.pathname));
    await expect(this.page, '로그인이 만료되었습니다. 재로그인 후 테스트를 다시 실행해 주세요.').toHaveURL(
      url => url.pathname === '/' + PcLocators.urls.onAirBuyOrder,
    );
    return '회원 주문';
  }

  /** 주문서 URL뿐 아니라 실제 본문과 주문상품 상세를 검증한다. */
  async isBuyOrderPage(expected?: { name: string; quantity: number; options: string[]; amount: number }): Promise<boolean> {
    await expect(this.page).toHaveURL(url => url.pathname === '/' + PcLocators.urls.onAirBuyOrder, { timeout: 20_000 });
    const main = this.page.locator('main');
    await expect(main).toBeVisible();
    const items = main.locator(PcLocators.main.orderItems);
    if (!await items.first().isVisible()) await main.locator(PcLocators.main.orderSummary).click();
    await expect(items).toHaveCount(1);
    await expect(items).toBeVisible();
    await items.scrollIntoViewIfNeeded();
    const title = items.locator(PcLocators.main.orderProductName);
    const price = items.locator(PcLocators.main.orderProductPrice);
    await expect(title).toBeVisible();
    await expect(price).toBeVisible();
    if (expected) {
      await expect(title).toHaveText(expected.name);
      const details = (await items.locator(PcLocators.main.orderProductOptions).allTextContents()).map(s => s.trim());
      const quantityText = details.find(s => /\d+개$/.test(s));
      expect(quantityText, '주문상품 수량').toBeTruthy();
      expect(Number(quantityText!.match(/(\d+)개$/)![1]), '주문상품 수량 일치').toBe(expected.quantity);
      const options = this.normalizeOptions(details.map(s => s.replace(/\s*\d+개$/, '').trim()).filter(Boolean));
      expect(options, '주문상품 옵션 일치').toEqual(expected.options);
      expect(Number((await price.innerText()).replace(/\D/g, '')), '주문상품 금액 일치').toBe(expected.amount * expected.quantity);
    }
    await expect(main.getByRole('button', { name: /결제하기$/ })).toBeVisible();
    return true;
  }

  /** 카테고리 화면을 열어 첫 1depth로 이동한다. 늦게 뜬 홈 팝업이 가리면 닫고 처음부터 다시 연다. */
  async openFirstCategory() {
    const modal = this.page.locator(PcLocators.main.categoryModal);
    const link = modal.locator(PcLocators.main.categoryOneDepthLink).first();
    let result = { name: '', id: '' };
    await expect(async () => {
      await this.closeModal(100);
      await this.page.locator(PcLocators.main.categoryButton).click({ timeout: 3_000 });
      await expect(link, '카테고리 1depth 목록이 노출되어야 한다').toBeVisible({ timeout: 5_000 });
      const href = await link.getAttribute('href', { timeout: 1_000 });
      const id = new URL(href!, this.page.url()).searchParams.get('ctgrCdId') ?? '';
      expect(id, '1depth 카테고리 ID').toMatch(/^\d+$/);
      result = { name: (await link.innerText()).trim(), id };
      await link.click({ timeout: 3_000 });
      await expect(this.page).toHaveURL(url => url.pathname.endsWith('/displayCategoryTemplate') && url.searchParams.get('ctgrCdId') === id, { timeout: 10_000 });
    }).toPass({ timeout: 45_000, intervals: [500] });
    return result;
  }

  /** 상품 개수 추출 */
  async extractProductQuantity(): Promise<number | false> {
    const text = await this.getText(PcLocators.main.productQuantity);
    return this.extractNumber(text);
  }

  /** 카테고리 1·2·3depth와 전체 필터·정렬의 실제 이동·결과를 검증한다. */
  async verifyCategoryAndFilter() {
    const depth1 = await this.openFirstCategory();
    const subCategories = this.page.locator(PcLocators.main.subCategoryButton);

    // 1depth 화면의 하위 메뉴가 2depth이다.
    const depth2 = subCategories.first();
    await expect(depth2, '카테고리 2depth 목록이 노출되어야 한다').toBeVisible();
    const depth2Name = (await depth2.innerText()).trim();
    await depth2.click();
    await expect(this.page).toHaveURL(url => url.pathname.endsWith('/categoryDetail') && url.searchParams.get('upperCtgrCdId') === depth1.id);
    const depth2Id = new URL(this.page.url()).searchParams.get('ctgrCdId');
    expect(depth2Id, '2depth 카테고리 ID').toMatch(/^\d+$/);

    // 2depth 화면의 하위 메뉴는 '전체'가 선택된 상태이며, 그다음 항목부터 3depth이다.
    await expect(subCategories.first()).toHaveText('전체');
    await expect(subCategories.first()).toHaveClass(/SubCategoryMenu_active/);
    await expect(this.page.locator(PcLocators.main.categoryProducts).filter({ visible: true }).first(), '2depth 상품 목록').toBeVisible();
    let depth2Quantity = 0;
    await expect.poll(async () => depth2Quantity = Number(await this.extractProductQuantity()), {
      message: '2depth 상품 수가 표시되어야 한다', timeout: 15_000,
    }).toBeGreaterThan(0);
    const depth3 = subCategories.nth(1);
    await expect(depth3, '카테고리 3depth 목록이 노출되어야 한다').toBeVisible();
    const depth3Name = (await depth3.innerText()).trim();
    await depth3.click();
    await expect(this.page).toHaveURL(url => url.pathname.endsWith('/categoryDetail') && url.searchParams.get('upperCtgrCdId') === depth2Id
      && /^\d+$/.test(url.searchParams.get('ctgrCdId') ?? ''));
    await expect(subCategories.filter({ hasText: depth3Name }).and(this.page.locator('[class*="SubCategoryMenu_active"]')),
      '선택한 3depth가 활성화되어야 한다').toHaveText(depth3Name);
    // 이동 직후에는 2depth의 상품 수가 남아 있으므로 3depth의 상품 수로 바뀔 때까지 기다린다.
    let beforeQuantity = 0;
    await expect.poll(async () => {
      beforeQuantity = Number(await this.extractProductQuantity());
      return beforeQuantity > 0 && beforeQuantity < depth2Quantity;
    }, { message: `3depth 상품 수가 1개 이상, 2depth(${depth2Quantity}개) 미만이어야 한다`, timeout: 15_000 }).toBe(true);
    let quantity = beforeQuantity;
    // 화면이 갱신되기 전의 이전 개수를 읽지 않도록 기대 조건을 만족할 때까지 기다린다.
    const expectQuantity = async (name: string, matches: (count: number) => boolean, expected: string) => {
      await expect.poll(async () => {
        const count = Number(await this.extractProductQuantity());
        if (count > 0 && matches(count)) { quantity = count; return true; }
        return `${count}개`;
      }, { message: `${name} 필터 결과 상품 수: ${expected}`, timeout: 15_000 }).toBe(true);
      quantities.push(`${name} ${quantity}개`);
    };
    const quantities: string[] = [];
    const products = () => this.page.locator(PcLocators.main.categoryProducts).filter({ visible: true });
    const expectProducts = async () => {
      await expect(products().first(), '필터·정렬 결과 상품').toBeVisible();
      return (await products().allTextContents()).slice(0, 10).map(text => text.replace(/\s+/g, ' ').trim());
    };

    await this.page.locator(PcLocators.main.firstFilterButton).click();
    await expect(this.page).toHaveURL(url => url.searchParams.get('onAirSale') === 'Y');
    await expectProducts();
    await expectQuantity('TV쇼핑', count => count < beforeQuantity, `적용 전 ${beforeQuantity}개보다 적어야 한다`);

    const modalFilter = async (trigger: string, select: (modal: ReturnType<typeof this.page.locator>) => Promise<void>, parameter: string, value: RegExp) => {
      await this.page.getByRole('button', { name: trigger, exact: true }).click();
      const modal = this.page.locator(PcLocators.main.filterModal);
      await expect(modal).toBeVisible();
      await select(modal);
      // 팝업이 안내한 결과 개수가 더 바뀌지 않을 때 적용하고, 목록의 개수와 같은지 확인한다.
      const apply = modal.getByRole('button', { name: /개의 상품보기$/ });
      let promised = -1;
      await expect.poll(async () => {
        const previous = promised;
        promised = Number((await apply.innerText()).replace(/\D/g, ''));
        return promised === previous;
      }, { message: `${trigger} 필터 결과 개수 안내`, intervals: [1_000], timeout: 15_000 }).toBe(true);
      const before = quantity;
      expect(promised, `${trigger} 필터 결과는 적용 전(${before}개) 이하여야 한다`).toBeLessThanOrEqual(before);
      await apply.click();
      await expect(this.page).toHaveURL(url => value.test(url.searchParams.get(parameter) ?? ''));
      await expectProducts();
      await expectQuantity(trigger, count => count === promised, `팝업이 안내한 ${promised}개와 같아야 한다`);
    };
    await modalFilter('혜택', async modal => {
      await modal.getByRole('button', { name: '무료배송', exact: true }).click();
    }, 'benefits', /is_free_shipping/);
    // 가격 구간 버튼은 상품 구성에 따라 바뀌므로 직접입력으로 2천원~8만원을 고정 적용한다.
    const [minPrice, maxPrice] = [2_000, 80_000];
    const priceRange = `${minPrice.toLocaleString('ko-KR')}원 ~ ${maxPrice.toLocaleString('ko-KR')}원`;
    await modalFilter('가격', async modal => {
      const inputs = modal.locator('input');
      await expect(inputs, '최소·최대 가격 입력란').toHaveCount(2);
      await inputs.nth(0).fill(String(minPrice));
      await inputs.nth(1).fill(String(maxPrice));
      await modal.getByRole('button', { name: '적용', exact: true }).click();
      await expect(modal.getByRole('button', { name: priceRange }), '입력한 가격 조건이 선택되어야 한다').toBeVisible();
    }, 'filters', new RegExp(`btw(?:%24|\\$)${minPrice}(?:%24|\\$)${maxPrice}$`));
    // 재검색어는 현재 목록에 있는 상품명에서 고른다.
    const title = await this.page.locator(PcLocators.main.categoryProducts).filter({ visible: true }).first()
      .locator(PcLocators.main.searchProductTitle).innerText();
    const keyword: string | undefined = (title.match(/[가-힣]{2,}/g) ?? []).sort((a, b) => b.length - a.length)[0];
    expect(keyword, `상품명에서 재검색어를 찾아야 한다: ${title}`).toBeTruthy();
    await modalFilter('결과 내 재검색', async modal => {
      await modal.locator('input').fill(keyword!);
      await modal.getByRole('button', { name: '추가', exact: true }).click();
    }, 'oquery', new RegExp(`^${keyword}$`));

    const sorts = [
      ['인기순', null],
      ['신상품순', 'created_at_desc'],
      ['낮은 가격순', 'sale_price_asc'],
      ['높은 가격순', 'sale_price_desc'],
      ['할인율 높은순', 'user_group_price_discount_rate_desc'],
      ['상품평순', 'review_score_desc'],
    ] as const;
    for (const [name, code] of sorts) {
      const sortTrigger = this.page.getByRole('button', {
        name: /^(?:인기순|신상품순|낮은 가격순|높은 가격순|할인율 높은순|상품평순)$/,
      }).filter({ visible: true }).first();
      await expect(sortTrigger, '현재 선택된 정렬 버튼이 노출되어야 한다').toBeVisible();
      await sortTrigger.click();
      const options = this.page.locator(PcLocators.main.sortOptions);
      for (const [optionName] of sorts) {
        await expect(options.filter({ hasText: new RegExp(`^${optionName}$`) })).toHaveCount(1);
      }
      await options.filter({ hasText: new RegExp(`^${name}$`) }).click();
      await expect(this.page.getByRole('button', { name, exact: true }).filter({ visible: true }).first(),
        `${name} 정렬이 선택되어야 한다`).toBeVisible();
      if (code) await expect(this.page, `${name} 정렬이 적용되어야 한다`).toHaveURL(url => url.searchParams.get('sort') === code);
      await expectProducts();
    }
    return { depth1Name: depth1.name, depth2Name, depth3Name, depth2Id, beforeQuantity, filters: ['TV쇼핑', '혜택-무료배송', `가격-${priceRange}`, `결과 내 재검색-${keyword}`], quantities, sorts: sorts.map(([name]) => name), url: this.page.url() };
  }

  /** 검색 버튼 클릭 */
  async clickSearchButton() {
    const button = this.page.locator(PcLocators.main.searchButton).first();
    const isSearch = (url: URL) => url.pathname.endsWith('/display/search/search');
    // 늦게 뜬 홈 팝업이 버튼을 가리면 닫고 다시 누른다.
    await expect(async () => {
      if (!isSearch(new URL(this.page.url()))) {
        await this.closeModal(100);
        await button.click({ timeout: 3_000 });
      }
      await expect(this.page, '검색 화면으로 이동해야 한다').toHaveURL(isSearch, { timeout: 5_000 });
    }).toPass({ timeout: 30_000, intervals: [500] });
  }

  private popularWordButtons() {
    return this.page.getByRole('list')
      .filter({ has: this.page.getByRole('button', { name: /^1\s+\S/ }) })
      .first().getByRole('button');
  }

  private async popularWord(button: ReturnType<typeof this.page.locator>) {
    return (await button.innerText()).replace(/^\s*\d+\s*/, '').trim();
  }

  /** 첫 번째 인기 검색어를 선택하고 검색 결과 이동을 확인한다. */
  async clickPopularWord(): Promise<string> {
    const buttons = this.popularWordButtons();
    await expect(buttons.first(), '인기 검색어가 노출되어야 한다').toBeVisible();
    expect(await buttons.count(), '인기 검색어 개수').toBeGreaterThan(0);
    const word = await this.popularWord(buttons.first());
    expect(word, '인기 검색어').not.toBe('');
    await buttons.first().click();
    await expect(this.page).toHaveURL(url => url.pathname.endsWith('/display/search/result') && url.searchParams.get('query') === word);
    return word;
  }

  /** 검색 결과 상품을 클릭하고 상품 상세 페이지 이동을 확인한다. */
  async clickSearchProduct() {
    const product = this.page.locator(PcLocators.main.searchResults).filter({ visible: true }).first();
    await expect(product, '검색 결과 상품이 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    const productId = await product.getAttribute('data-product-id');
    expect(productId).toMatch(/^\d+$/);
    await product.locator(PcLocators.main.searchProduct).click();
    await expect(this.page).toHaveURL(url => url.pathname === `/display/product/${productId}`);
    await this.page.waitForLoadState('domcontentloaded');
    await expect(this.page.locator(PcLocators.product.productName), '상품 상세 화면이 로딩되어야 한다').toBeVisible({ timeout: 15_000 });
    const images = this.page.locator(PcLocators.product.productImage).filter({ visible: true });
    await expect(images.first(), '상품 상세 이미지가 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => images.evaluateAll(elements =>
      elements.length > 0 && elements.every(element => {
        const image = element as HTMLImageElement;
        return image.complete && image.naturalWidth > 0;
      })), { message: '상품 상세 이미지가 모두 로딩되어야 한다', timeout: 15_000 }).toBe(true);
    return { productId, url: this.page.url() };
  }

  /** 인기 검색어 결과의 방송 상품 구좌를 확인한다. */
  async verifyPopularSearchBroadcastProducts() {
    await this.goToHome();
    await this.clickSearchButton();
    const buttons = this.popularWordButtons();
    await expect(buttons.first(), '인기 검색어가 노출되어야 한다').toBeVisible();
    const wordCount = await buttons.count();
    expect(wordCount, '인기 검색어가 한 개 이상 노출되어야 한다').toBeGreaterThan(0);

    let popularWord = '';
    let heading = this.page.getByRole('heading', { name: /방송 상품$/ }).first();
    for (let index = 0; index < wordCount; index++) {
      const currentButton = this.popularWordButtons().nth(index);
      const word = await this.popularWord(currentButton);
      await currentButton.click();
      // 검색 결과가 아니라 기획전으로 이동하는 인기 검색어도 있어 다음 검색어로 확인한다.
      const searched = await this.page.waitForURL(url => url.pathname.endsWith('/display/search/result'), { timeout: 10_000 })
        .then(() => true, () => false);
      heading = this.page.getByRole('heading', { name: /방송 상품$/ }).first();
      if (searched) await heading.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
      if (searched && await heading.isVisible()) {
        popularWord = word;
        break;
      }
      await this.goToHome();
      await this.clickSearchButton();
    }
    expect(popularWord, '인기 검색어 결과 중 방송 상품 구좌가 있는 검색어가 있어야 한다').not.toBe('');
    await expect(heading, '방송 상품 구좌 제목에 선택한 인기 검색어가 표시되어야 한다').toContainText(popularWord);
    await heading.scrollIntoViewIfNeeded();
    const section = heading.locator('xpath=ancestor::div[contains(@class,"SearchResult_topLineBox")][1]');
    const products = section.locator(PcLocators.main.searchResults);
    await expect(products.first(), '방송 상품 구좌에 상품이 한 개 이상 노출되어야 한다')
      .toBeVisible({ timeout: 15_000 });
    const productCount = await products.count();
    return { popularWord, productCount, selected: await this.selectRecommendedProduct(products, '검색 결과 방송 상품') };
  }

  /** 빈 장바구니의 인기 상품 추천 구좌를 확인하고 추천 상품을 선택해 상세로 이동한다. 장바구니 상품은 삭제하지 않는다. */
  async verifyEmptyCartPopularProducts() {
    await this.goToHome();
    const cartButton = this.page.locator(PcLocators.main.headerCartButton).filter({ visible: true }).first();
    // 늦게 뜬 홈 팝업이 버튼을 가리면 닫고 다시 누른다.
    await expect(async () => {
      if (new URL(this.page.url()).pathname !== '/custord/basket') {
        await this.closeModal(100);
        await cartButton.click({ timeout: 3_000 });
      }
      await expect(this.page, '장바구니로 이동해야 한다').toHaveURL(url => url.pathname === '/custord/basket', { timeout: 5_000 });
    }).toPass({ timeout: 30_000, intervals: [500] });
    await expect(this.page.getByText(PcLocators.main.cartEmptyText, { exact: true }), '장바구니가 비어 있어야 한다')
      .toBeVisible({ timeout: 15_000 });

    const heading = this.page.getByRole('heading', { name: '지금 많은 고객님이 구매하는 상품', exact: true });
    await expect(heading, '빈 장바구니에 인기 상품 추천 구좌가 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    await heading.scrollIntoViewIfNeeded();
    const section = heading.locator('xpath=ancestor::*[.//*[contains(@class,"ProductItem_box")]][1]');
    const products = section.locator(PcLocators.main.searchResults);
    await expect(products.first(), '인기 상품 추천 구좌에 상품이 한 개 이상 노출되어야 한다')
      .toBeVisible({ timeout: 15_000 });
    const productCount = await products.count();
    return { productCount, selected: await this.selectRecommendedProduct(products, '빈 장바구니 인기 상품') };
  }

  /** 홈을 조금씩 내리며 요소를 찾는다. 빠르게 내리면 구좌가 로딩되기 전에 지나치므로 한 화면보다 적게 움직인다. */
  private async scrollHomeUntilVisible(target: Locator, message: string, timeout = 60_000) {
    await expect(async () => {
      await this.closeModal(100);
      if (!await target.isVisible()) {
        await this.page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
        await this.page.waitForTimeout(500);
      }
      await expect(target, message).toBeVisible({ timeout: 300 });
    }).toPass({ timeout, intervals: [100] });
    await target.scrollIntoViewIfNeeded();
  }

  /** 홈 전시구좌의 상품 상세에 들어갔다가 뒤로가기 후, 선택한 상품 아래의 추천구좌와 추천 상품 상세 이동을 확인한다. */
  async verifyHomeDisplayRecommendation() {
    await this.goToHome();
    // 상품이 목록으로 펼쳐진 전시구좌 중 가장 먼저 나오는 구좌를 쓴다. '고객님…' 맞춤 구좌는 돌아올 때마다 상품이 바뀌므로 제외한다.
    const listed = this.page.locator(PcLocators.main.homeListedProduct).first();
    await this.scrollHomeUntilVisible(listed, '홈 전시구좌에 상품이 노출되어야 한다');
    const productId = await listed.getAttribute('data-product-id');
    expect(productId, '선택한 상품 ID').toMatch(/^\d+$/);
    const productName = (await listed.locator(PcLocators.main.searchProductTitle).innerText())
      .replace(/\s+/g, ' ').trim().replace(/^\[TV[^\]]*\]\s*/, '');
    const sectionName = (await listed.locator('xpath=ancestor::div[contains(@class,"displayWrap")][1]')
      .locator('h1,h2,h3').first().innerText()).split('\n')[0].trim();
    await expect(async () => {
      await this.closeModal(100);
      await listed.locator(PcLocators.main.searchProduct).click({ timeout: 3_000 });
      await expect(this.page, '선택한 상품의 상세로 이동해야 한다')
        .toHaveURL(url => url.pathname === `/display/product/${productId}`, { timeout: 7_000 });
    }).toPass({ timeout: 30_000, intervals: [500] });
    await expect(this.page.locator(PcLocators.product.productName).first(), '선택한 상품 상세가 노출되어야 한다')
      .toContainText(productName, { timeout: 15_000 });
    await this.page.waitForTimeout(2_000);

    await this.page.goBack({ waitUntil: 'domcontentloaded' });
    await expect(this.page, '뒤로가기로 홈에 돌아와야 한다').toHaveURL(url => url.pathname === '/', { timeout: 15_000 });
    // 뒤로가기 후에도 홈 팝업이 다시 뜬다.
    await this.closeModal();
    const visited = this.page.locator(`${PcLocators.main.homeListedProduct}[@data-product-id="${productId}"]`).first();
    // 이전 스크롤 위치가 복원되면 상품이 바로 보인다. 보이지 않으면 맨 위에서부터 다시 찾는다.
    if (!await visited.waitFor({ state: 'visible', timeout: 7_000 }).then(() => true, () => false)) {
      await this.page.evaluate(() => window.scrollTo(0, 0));
    }
    await this.scrollHomeUntilVisible(visited, '선택한 상품이 뒤로가기 후에도 노출되어야 한다');

    const name = '방금 본 상품과 비슷한 상품';
    const recommendation = visited.locator('xpath=ancestor::div[contains(@class,"displayWrap")][1]')
      .locator(PcLocators.main.homeRecommendation)
      .filter({ has: this.page.getByRole('heading', { name, exact: true }) });
    await expect(recommendation, '선택한 상품이 있는 구좌에 추천구좌가 하나 노출되어야 한다').toHaveCount(1, { timeout: 15_000 });
    await recommendation.scrollIntoViewIfNeeded();
    const visitedBox = await visited.boundingBox();
    const recommendationBox = await recommendation.boundingBox();
    expect(recommendationBox!.y, '추천구좌는 선택한 상품 아래에 있어야 한다').toBeGreaterThanOrEqual(visitedBox!.y + visitedBox!.height - 1);
    await this.closeModal(100);
    const selected = await this.selectRecommendedProduct(recommendation.locator(PcLocators.main.searchResults), name);
    return { sectionName, productId: productId!, productName, selected };
  }

  /** 상품 상세 페이지 이동 확인 */
  async isProductDetailPage(): Promise<boolean> {
    return this.urlContains(PcLocators.urls.productDetail);
  }

  /** 카테고리 화면을 열어 랭킹 상위 상품을 순위대로 읽는다. 늦게 뜬 홈 팝업이 가리면 닫고 다시 연다. */
  private async getTopRankedProducts(limit: number) {
    await this.goToHome();
    const ranking = this.page.locator(PcLocators.main.categoryRanking)
      .filter({ has: this.page.getByRole('heading', { name: '랭킹', exact: true, level: 2 }) });
    const products = ranking.locator(PcLocators.main.searchResults);
    await expect(async () => {
      await this.closeModal(100);
      const button = this.page.locator(PcLocators.main.categoryButton);
      if (!await button.isVisible()) {
        console.log('[홈] 카테고리 버튼이 없어 홈을 다시 엽니다.');
        await this.goToHome();
      }
      await button.click({ timeout: 3_000 });
      await expect(products.first(), '카테고리의 랭킹 상품이 노출되어야 한다').toBeVisible({ timeout: 5_000 });
      await expect(products.first()).toHaveAttribute('data-product-id', /^\d+$/, { timeout: 5_000 });
    }).toPass({ timeout: 45_000, intervals: [500] });
    const result = [];
    for (let index = 0; index < Math.min(limit, await products.count()); index++) {
      const product = products.nth(index);
      const id = await product.getAttribute('data-product-id');
      expect(id, `랭킹 ${index + 1}번째 상품 ID`).toMatch(/^\d+$/);
      const name = (await product.locator(PcLocators.main.searchProductTitle).innerText()).replace(/\s+/g, ' ').trim();
      result.push({ id: id!, name });
    }
    return result;
  }

  /** 홈 편성표에서 상담 상품을 제외한 방송 상품의 상품코드를 순서대로 읽는다. */
  async getScheduleProductIds(): Promise<string[]> {
    await this.goToHome();
    await this.openScheduleFromOnAir();
    const products = this.page.locator(PcLocators.main.broadcasts).locator('[data-product-id]');
    await expect(products.first(), '편성표에 방송 상품이 있어야 한다').toBeAttached({ timeout: 15_000 });
    const ids = await products.evaluateAll(nodes => nodes
      .filter(node => /[\d,]+\s*원/.test(node.textContent ?? '') && !/상담|렌탈/.test(node.textContent ?? ''))
      .map(node => node.getAttribute('data-product-id') ?? ''));
    return [...new Set(ids.filter(id => /^\d+$/.test(id)))];
  }

  /** 상품코드로 상세를 열고 상품명이 표시될 때까지 기다린다. */
  async openProductDetail(productId: string): Promise<string> {
    await this.goToUrl(new URL(`/display/product/${productId}`, CommonLocators.urls.homePage).href);
    await this.closeModal(500);
    await expect(this.page, `상품코드 ${productId} 상세가 열려야 한다`).toHaveURL(url => url.pathname === `/display/product/${productId}`);
    const productName = this.page.locator(PcLocators.product.productName).first();
    await expect(productName, `상품코드 ${productId} 상품명이 노출되어야 한다`).toHaveText(/\S/, { timeout: 15_000 });
    return (await productName.innerText()).replace(/\s+/g, ' ').trim();
  }

  /** 화면을 내리면 지연 로딩되는 추천 구좌의 제목이 보일 때까지 이동한다. */
  private async scrollToRecommendation(heading: Locator, name: string, timeout = 20_000) {
    await expect(async () => {
      if (!await heading.isVisible()) {
        await this.page.evaluate(() => window.scrollBy(0, Math.max(window.innerHeight * 0.8, 600)));
        await this.page.waitForTimeout(300);
      }
      await expect(heading, `'${name}' 추천 구좌가 노출되어야 한다`).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout, intervals: [300] });
    await heading.scrollIntoViewIfNeeded();
  }

  /** 상품 상세의 추천 구좌로 이동한다. 같은 상품도 간헐적으로 구좌가 빠진 채 열리므로 새로고침해 다시 확인하고 기록을 남긴다. */
  private async scrollToDetailRecommendation(name: string, reloads = 2) {
    const heading = this.page.getByRole('heading', { name, exact: true, level: 3 });
    for (let attempt = 0; ; attempt++) {
      try {
        await this.scrollToRecommendation(heading, name, 10_000);
        break;
      } catch (error) {
        if (attempt >= reloads) throw error;
        const description = `${new URL(this.page.url()).pathname} '${name}' 구좌 미노출로 새로고침 ${attempt + 1}회`;
        console.log(`[추천구좌] ${description}`);
        test.info().annotations.push({ type: '추천구좌 미노출', description });
        await this.page.reload({ waitUntil: 'domcontentloaded' });
        await this.closeModal(500);
      }
    }
    return heading.locator('xpath=ancestor::div[contains(@class,"ProductSwiperList_wrap")][1]').locator(PcLocators.main.searchResults);
  }

  /** 추천 구좌의 첫 상품을 선택하고 해당 상품 상세가 정상 노출되는지 확인한다. */
  private async selectRecommendedProduct(products: Locator, name: string) {
    const product = products.first();
    await expect(product, `'${name}' 구좌에 추천 상품이 한 개 이상 있어야 한다`).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => product.locator('img').first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), {
      message: `'${name}' 추천 상품 이미지가 로딩되어야 한다`, timeout: 15_000,
    }).toBe(true);
    const count = await products.count();
    const productId = await product.getAttribute('data-product-id');
    expect(productId, '추천 상품 ID').toMatch(/^\d+$/);
    // 카드에는 상세 상품명에 없는 '[TV상품]' 머리말이 붙을 수 있다.
    const productName = (await product.locator(PcLocators.main.searchProductTitle).innerText())
      .replace(/\s+/g, ' ').trim().replace(/^\[TV[^\]]*\]\s*/, '');
    expect(productName, '추천 상품명').toBeTruthy();
    await test.info().attach(`${name} 추천 구좌`, { body: await this.page.screenshot(), contentType: 'image/png' });

    await product.locator(PcLocators.main.searchProduct).click();
    await expect(this.page, '선택한 추천 상품의 상세로 이동해야 한다')
      .toHaveURL(url => url.pathname === `/display/product/${productId}`, { timeout: 15_000 });
    await expect(this.page.locator(PcLocators.product.productName).first(), '추천 상품 상세가 정상 노출되어야 한다')
      .toContainText(productName, { timeout: 15_000 });
    return { section: name, count, productId: productId!, productName };
  }

  /** 상품 방문 후 홈 확장 구좌 바로 아래의 추천 구좌를 확인하고, 활성 슬라이드의 최근 본 상품을 선택해 상세로 이동한다. */
  async verifyHomeRecentlyViewedRecommendation() {
    const [viewed] = await this.getTopRankedProducts(1);
    await this.openProductDetail(viewed.id);
    await this.page.waitForTimeout(2_000);

    await this.goToHome();
    const quickRecentImage = this.page.locator(PcLocators.main.recentQuickList).locator('li img').first();
    await expect.poll(async () => (await quickRecentImage.getAttribute('alt'))?.replace(/\s+/g, ' ').trim(), {
      message: '방문한 상품이 최근 본 상품 첫 번째에 표시되어야 한다', timeout: 15_000,
    }).toBe(viewed.name);

    const name = '최근 본 상품과 비슷한 상품이에요';
    const heading = this.page.getByRole('heading', { name, exact: true });
    await this.scrollToRecommendation(heading, name);
    const onAirBox = await this.page.locator(PcLocators.main.onAirDisplay).boundingBox();
    const headingBox = await heading.boundingBox();
    expect(headingBox!.y, '추천 구좌는 ON AIR 확장 구좌 아래에 있어야 한다').toBeGreaterThanOrEqual(onAirBox!.y + onAirBox!.height);

    const section = heading.locator('xpath=ancestor::div[contains(@class,"displayWrap")][1]');
    const products = section.locator(PcLocators.main.searchResults);
    const badge = this.page.locator(PcLocators.main.recentlyViewedBadge).filter({ hasText: /^최근 본 상품$/ });
    await expect(products.first(), '추천 구좌에 상품이 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    // 방문한 상품이 먼저 표시되고 비슷한 상품은 이어서 로딩된다.
    await expect.poll(() => products.count(), {
      message: '최근 본 상품 외에 비슷한 추천 상품이 있어야 한다', timeout: 15_000,
    }).toBeGreaterThan(1);
    const count = await products.count();
    // swiper-wrapper의 id는 접속마다 바뀌므로 구좌 안의 활성 슬라이드로 찾는다.
    const activeCard = section.locator('.swiper-slide-active').locator(PcLocators.main.searchResults);
    await expect(activeCard, '활성 슬라이드에 상품이 하나 있어야 한다').toHaveCount(1);
    await expect(activeCard, '활성 슬라이드는 방문한 상품이어야 한다').toHaveAttribute('data-product-id', viewed.id);
    await expect(activeCard.locator(badge), '최근 본 상품 태그가 노출되어야 한다').toBeVisible();
    return { viewed, count, selected: await this.selectRecommendedProduct(activeCard, name) };
  }

  /** 상품 상세의 추천 구좌를 확인하고 구좌마다 추천 상품을 선택해 상세로 이동한다. */
  async verifyProductDetailRecommendations() {
    const names = ['다른 고객이 많이 봤어요', '비슷한 상품을 추천해요!'];
    // 상품에 따라 추천 데이터가 없을 수 있어, 랭킹 상위 상품 중 추천 구좌가 모두 있는 상품으로 확인한다.
    const candidates = await this.getTopRankedProducts(5);
    for (const candidate of candidates) {
      await this.openProductDetail(candidate.id);
      try {
        for (const name of names) await this.scrollToDetailRecommendation(name, 1);
      } catch {
        console.log(`[상품상세 추천구좌] ${candidate.id} 추천 구좌가 모두 노출되지 않아 다음 상품으로 확인합니다.`);
        continue;
      }
      const recommended = [];
      for (const name of names) {
        if (recommended.length) await this.openProductDetail(candidate.id);
        recommended.push(await this.selectRecommendedProduct(await this.scrollToDetailRecommendation(name), name));
      }
      return { product: candidate, recommended };
    }
    throw new Error(`랭킹 상위 ${candidates.length}개 상품의 상세에서 추천 구좌(${names.join(', ')})를 모두 찾지 못했습니다.`);
  }

  /** 지정한 상품 상세에서 묶음 배송 상품보기 후 뒤로가기하고, 하단 추천 구좌의 상품을 선택해 상세 이동을 검증한다. */
  async verifyBundleShippingAndSimilarProducts(productId: string) {
    const isProduct = (id: string) => (url: URL) => url.pathname === `/display/product/${id}`;
    const productName = this.page.locator(PcLocators.product.productName).first();
    const name = await this.openProductDetail(productId);

    const bundleButton = this.page.getByRole('button', { name: '묶음 배송 상품보기', exact: true });
    const bundleHeading = this.page.getByRole('heading', { name: '묶음 배송 BEST 상품', exact: true, level: 3 });
    const isBundlePage = (url: URL) => url.searchParams.get('type') === 'bundledProducts' && url.searchParams.get('prdId') === productId;
    // 초기 로딩 중에는 클릭이 유실될 수 있어 이동할 때까지 다시 누른다.
    await expect(async () => {
      if (!isBundlePage(new URL(this.page.url()))) await bundleButton.click({ timeout: 5_000 });
      await expect(this.page, '묶음 배송 상품 화면으로 이동해야 한다').toHaveURL(isBundlePage, { timeout: 5_000 });
    }).toPass({ timeout: 30_000, intervals: [500] });
    await expect(bundleHeading, '묶음 배송 상품 화면이 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    const bundleProducts = bundleHeading.locator('xpath=ancestor::div[contains(@class,"BundleProduct_topLineBox")][1]')
      .locator(PcLocators.main.searchResults);
    await expect(bundleProducts.first(), '묶음 배송 상품이 한 개 이상 있어야 한다').toBeVisible({ timeout: 15_000 });
    const bundleProductCount = await bundleProducts.count();

    await this.page.goBack();
    await expect(this.page, '선택한 상품 상세로 돌아와야 한다').toHaveURL(isProduct(productId));
    await expect(productName).toContainText(name, { timeout: 15_000 });

    const similarName = '비슷한 상품을 추천해요!';
    const similarProducts = await this.scrollToDetailRecommendation(similarName);
    return { productId, name, bundleProductCount, recommended: await this.selectRecommendedProduct(similarProducts, similarName) };
  }

  /** 카테고리 상품 상세 방문 후 카테고리 메인의 개인화 추천 구좌를 확인한다. */
  async verifyCategoryRecommendationAfterProductVisit() {
    const alphaHome = new URL('/', this.page.url());
    alphaHome.searchParams.set('currentChannel', 'alpha');
    await this.goToUrl(alphaHome.href);
    await this.closeModal();

    const openCategory = async () => {
      const button = this.page.getByRole('button', { name: '카테고리', exact: true }).filter({ visible: true }).first();
      await expect(button).toBeVisible();
      await button.click();
      await expect(this.page.locator('[class*="Category_categoryList"] a').first(), '상세 카테고리가 노출되어야 한다')
        .toBeVisible();
    };

    await openCategory();
    const category = this.page.locator('[class*="Category_categoryList"] a').first();
    const categoryName = (await category.locator('[class*="Category_title"]').innerText()).trim();
    await category.click();
    const categoryHeading = this.page.getByRole('heading', { name: new RegExp(`${categoryName} BEST 100`), level: 2 });
    await expect(categoryHeading, '선택한 상세 카테고리 상품 목록이 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    const categoryPage = this.page.locator('[class*="CategoryPage_wrap"]');
    const product = categoryPage.locator(
      `${PcLocators.main.recentlyViewedProduct}[data-product-id]:not([data-product-id^="skeleton-"])`,
    ).first();
    await expect(product, '상세 카테고리에 상품이 있어야 한다').toBeVisible();
    const productId = await product.getAttribute('data-product-id');
    expect(productId, '카테고리 상품 ID').toMatch(/^\d+$/);
    const productName = (await product.locator(PcLocators.main.searchProductTitle).innerText()).trim();
    await product.locator(PcLocators.main.searchProduct).click();
    await expect(this.page).toHaveURL(url => url.pathname === `/display/product/${productId}`);
    const detailImages = this.page.locator('main img').filter({ visible: true });
    await expect(detailImages.first(), '카테고리 상품 상세 이미지가 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => detailImages.evaluateAll(images => images.length > 0 && images.every(element => {
      const image = element as HTMLImageElement;
      return image.complete && image.naturalWidth > 0;
    })), { message: '카테고리 상품 상세 이미지가 모두 로딩되어야 한다', timeout: 15_000 }).toBe(true);
    await this.page.waitForTimeout(2_000);

    await this.page.goBack();
    await expect(categoryHeading, '선택했던 상세 카테고리 화면으로 돌아와야 한다').toBeVisible({ timeout: 15_000 });
    await openCategory();
    const recommendationHeading = this.page.getByRole('heading', { name: '당신을 위한 추천 상품', exact: true, level: 2 });
    await expect(async () => {
      if (!await recommendationHeading.isVisible()) {
        await this.page.evaluate(() => window.scrollBy(0, Math.max(window.innerHeight * 0.8, 600)));
        await this.page.waitForTimeout(300);
      }
      await expect(recommendationHeading).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 20_000, intervals: [300] });
    await recommendationHeading.scrollIntoViewIfNeeded();
    const recommendation = recommendationHeading.locator('xpath=ancestor::div[contains(@class,"Category_recommend")][1]');
    const recommendedProducts = recommendation.locator(PcLocators.main.recentlyViewedProduct);
    await expect(recommendedProducts.first(), '당신을 위한 추천 상품이 한 개 이상 노출되어야 한다')
      .toBeVisible({ timeout: 20_000 });
    const recommendationCount = await recommendedProducts.count();
    expect(recommendationCount, '당신을 위한 추천 상품이 한 개 이상 있어야 한다').toBeGreaterThan(0);
    const images = recommendedProducts.locator('img').filter({ visible: true });
    await expect(images.first(), '추천 상품 이미지가 노출되어야 한다').toBeVisible();
    await expect.poll(async () => images.evaluateAll(items => items.length > 0 && items.every(element => {
      const image = element as HTMLImageElement;
      return image.complete && image.naturalWidth > 0;
    })), { message: '추천 상품 이미지가 로딩되어야 한다', timeout: 15_000 }).toBe(true);
    await this.page.waitForTimeout(2_000);
    return { categoryName, productId: productId!, productName, recommendationCount };
  }

  /** GNB로 편성표에 들어가 TV·TV+ 탭을 바꿀 때마다 지금 방송 중 상품이 화면 상단에 노출되는지 확인한다. */
  async verifyScheduleChannelTabs() {
    await this.openGnbMenu('편성표', 'G000000002');
    const tabs = this.page.locator(PcLocators.main.scheduleChannelTabs);
    await expect(tabs, '편성표에 TV와 TV+ 탭이 있어야 한다').toHaveCount(2, { timeout: 15_000 });
    const results: { tab: string; broadcastId: string; productName: string; top: number }[] = [];
    // 처음에는 TV가 선택되어 있으므로 TV+로 바꾼 뒤 TV로 돌아와 두 방향의 탭 변경을 모두 확인한다.
    for (const name of ['TV+', 'TV']) {
      const tab = tabs.filter({ hasText: new RegExp(`^${name.replace('+', '\\+')}$`) });
      await expect(async () => {
        await this.closeModal(100);
        await tab.click({ timeout: 3_000 });
        await expect(tab, `${name} 탭이 선택되어야 한다`).toHaveClass(/LiveTimeLine_active/, { timeout: 3_000 });
      }).toPass({ timeout: 15_000, intervals: [500] });
      const live = this.page.locator(PcLocators.main.liveBroadcast);
      await expect(live, `${name} 탭에 지금 방송 중인 편성이 하나 있어야 한다`).toHaveCount(1, { timeout: 15_000 });
      const title = live.locator(PcLocators.main.liveProduct).first().locator(PcLocators.main.liveProductTitle);
      await expect(title, `${name} 탭의 현재 방송 상품명이 노출되어야 한다`).toHaveText(/\S/, { timeout: 15_000 });
      // 탭을 바꾸면 사이트가 방송 중 상품을 상단으로 옮긴다. 테스트가 직접 스크롤하지 않고 그 위치를 확인한다.
      const topOf = async () => Math.round((await live.boundingBox())?.y ?? -1);
      await expect(async () => {
        const top = await topOf();
        expect(top, `${name} 탭의 방송 중 상품이 화면 상단에 있어야 한다`).toBeGreaterThanOrEqual(0);
        expect(top, `${name} 탭의 방송 중 상품이 화면 상단에 있어야 한다`).toBeLessThan(await this.page.evaluate(() => window.innerHeight / 2));
      }).toPass({ timeout: 10_000, intervals: [300] });
      await expect(title).toBeInViewport();
      await test.info().attach(`${name} 현재 방송`, { body: await this.page.screenshot(), contentType: 'image/png' });
      results.push({ tab: name, broadcastId: (await live.getAttribute('data-broadcast-id'))!,
        productName: (await title.innerText()).replace(/\s+/g, ' ').trim(), top: await topOf() });
    }
    expect(results[0].broadcastId, '탭을 바꾸면 해당 채널의 편성으로 바뀌어야 한다').not.toBe(results[1].broadcastId);
    return results;
  }

  /** 혜택/이벤트의 혜택&기획전으로 이동한다. */
  async verifyBenefitSpecialPlan() {
    await this.goToBenefitsPage();
    const benefitUrl = this.page.url();

    const heading = this.page.getByRole('heading', { name: '지금 주목할 혜택&기획전', exact: true });
    await expect(heading, '지금 주목할 혜택&기획전 구좌가 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    await heading.scrollIntoViewIfNeeded();
    const section = heading.locator('xpath=ancestor::div[contains(@class,"displayWrap")][1]');
    // 배너에는 매장 등 기획전이 아닌 것도 섞일 수 있어 이름에 '기획전'이 있는 배너를 우선 선택한다.
    const banners = section.locator('.swiper-slide-active a[class*="ImageBanner_item"]').filter({ visible: true });
    await expect(banners.first(), '혜택&기획전 배너가 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    const planBanner = banners.filter({ has: this.page.locator('img[alt*="기획전"]') }).first();
    const target = await planBanner.count() ? planBanner : banners.first();
    await expect(target, '현재 활성화된 혜택&기획전 배너가 노출되어야 한다').toBeVisible();
    const bannerName = await target.locator('img').getAttribute('alt');
    expect(bannerName, '기획전 배너명').toBeTruthy();
    await target.click();
    const pageTitle = await this.expectPromotionPage('기획전');
    return { benefitUrl, specialPlanUrl: this.page.url(), bannerName: bannerName!, pageTitle };
  }

  /** 혜택/이벤트의 오늘의 혜택 배너를 통해 기획전으로 이동한다. */
  async verifyTodayBenefit() {
    await this.goToBenefitsPage();
    const benefitUrl = this.page.url();
    const section = this.page.locator('main .today-benefit-wrap');
    await expect(async () => {
      if (!await section.isVisible()) {
        await this.page.evaluate(() => window.scrollBy(0, Math.max(window.innerHeight * 0.8, 600)));
        await this.page.waitForTimeout(300);
      }
      await expect(section.getByText('오늘의 혜택', { exact: true })).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 30_000, intervals: [300] });
    await section.scrollIntoViewIfNeeded();

    const target = section.locator('a.today-benefit-banner').first();
    await expect(target, '오늘의 혜택 배너가 노출되어야 한다').toBeVisible();
    await target.scrollIntoViewIfNeeded();
    await expect(target).toBeInViewport();
    const title = target.locator('.today-benefit-title');
    const benefitText = await title.isVisible() ? await title.innerText() : await target.innerText();
    const benefitName = benefitText.replace(/\s+/g, ' ').trim();
    const image = target.locator('img');
    await expect.poll(() => image.evaluate(img => (img as HTMLImageElement).naturalWidth),
      { message: '오늘의 혜택 배너 이미지가 로딩되어야 한다', timeout: 15_000 }).toBeGreaterThan(0);
    const planId = new URL((await target.getAttribute('href'))!, this.page.url()).searchParams.get('spdpId');
    await target.click();

    const pageTitle = await this.expectPromotionPage('오늘의 혜택');
    expect(new URL(this.page.url()).searchParams.get('spdpId'), '선택한 오늘의 혜택의 기획전이 열려야 한다').toBe(planId);
    return { benefitUrl, specialPlanUrl: this.page.url(), benefitName, pageTitle };
  }

  /** 혜택/이벤트의 이달의 카드 혜택 페이지로 이동한다. */
  async verifyMonthlyCardBenefits() {
    await this.goToBenefitsPage();
    const heading = this.page.getByRole('heading', { name: '이달의 카드 혜택', exact: true });
    await expect(async () => {
      if (!await heading.isVisible()) {
        await this.page.evaluate(() => window.scrollBy(0, Math.max(window.innerHeight * 0.8, 600)));
        await this.page.waitForTimeout(300);
      }
      await expect(heading).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 30_000, intervals: [300] });
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeInViewport();

    const section = heading.locator('xpath=ancestor::div[@data-dp-crn-no="0011"][1]');
    const cards = section.locator('button[class*="BenefitIconSwiper_item"]');
    const cardCount = await cards.count();
    expect(cardCount, '카드 혜택이 한 개 이상 노출되어야 한다').toBeGreaterThan(0);
    await expect(cards.first()).toBeVisible();
    const images = cards.locator('img');
    await expect(images, '노출된 카드마다 이미지가 있어야 한다').toHaveCount(cardCount);
    await expect.poll(() => images.evaluateAll(items => items.every(item => {
      const image = item as HTMLImageElement;
      return image.complete && image.naturalWidth > 0;
    })), { message: '카드 혜택 이미지가 모두 로딩되어야 한다', timeout: 15_000 }).toBe(true);

    const target = cards.filter({ visible: true }).first();
    await target.scrollIntoViewIfNeeded();
    await expect(target).toBeInViewport();
    await target.click();
    const pageTitle = await this.expectPromotionPage('카드 혜택');
    expect(pageTitle, '카드 혜택 페이지가 열려야 한다').toContain('카드');
    return { cardCount, cardBenefitUrl: this.page.url(), pageTitle };
  }

  /** 혜택/이벤트의 쇼핑 TIP 프로모션 페이지로 이동한다. */
  async verifyShoppingTipPromotion() {
    await this.goToBenefitsPage();
    const heading = this.page.getByRole('heading', { name: '알아두면 좋은 쇼핑 TIP', exact: true });
    await expect(async () => {
      if (!await heading.isVisible()) {
        await this.page.evaluate(() => window.scrollBy(0, Math.max(window.innerHeight * 0.8, 600)));
        await this.page.waitForTimeout(300);
      }
      await expect(heading).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 30_000, intervals: [300] });
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeInViewport();

    const section = heading.locator('xpath=ancestor::div[@data-dp-crn-no="0022"][1]');
    const cards = section.locator('button[class*="StackedCardBanner_card"]');
    await expect(cards.first(), '쇼핑 TIP이 한 개 이상 노출되어야 한다').toBeVisible({ timeout: 15_000 });
    const tipCount = await cards.count();
    const images = cards.locator('img');
    await expect(images, '쇼핑 TIP마다 이미지가 있어야 한다').toHaveCount(tipCount);
    await expect.poll(() => images.evaluateAll(items => items.every(item => {
      const image = item as HTMLImageElement;
      return image.complete && image.naturalWidth > 0;
    })), { message: '쇼핑 TIP 이미지가 모두 로딩되어야 한다', timeout: 15_000 }).toBe(true);

    const target = cards.filter({ visible: true }).first();
    const tipName = (await target.locator('[class*="StackedCardBanner_title"]').innerText()).trim();
    await target.scrollIntoViewIfNeeded();
    await expect(target).toBeInViewport();
    await target.click();
    const pageTitle = await this.expectPromotionPage('쇼핑 TIP 프로모션');
    return { tipCount, tipName, promotionUrl: this.page.url(), pageTitle };
  }
}
