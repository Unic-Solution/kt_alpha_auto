import { expect, test } from '@playwright/test';
import { BasePage } from '../../pages/common/BasePage';
import { MainPage } from '../../pages/web/pc/main.page';
import { parameter } from '../../utils/step-runner';

export class MainSteps {
  private mainPage: MainPage;

  constructor(basePage: BasePage) {
    this.mainPage = new MainPage(basePage.getPage());
  }

  /** GNB 메뉴별 화면 노출 확인 */
  async verifyAllNavItems(): Promise<boolean> {
    await this.mainPage.goToHome();
    const results = await this.mainPage.isAllNavItemsVisible();

    for (const { index, name, isVisible } of results) {
      await parameter(`nav[${index}] ${name}`, isVisible ? 'visible' : 'not visible');
    }

    return results.length > 0 && results.every(({ isVisible }) => isVisible);
  }

  /** 홈 > ON AIR(지금 방송중) 상품 노출 확인 */
  async verifyOnAirModal(): Promise<boolean> {
    await this.mainPage.goToHome();
    await this.mainPage.isOnAirDisplayVisible();
    const home = await this.mainPage.getOnAirProductInfo();
    parameter('홈 ON AIR 상품', JSON.stringify(home));
    console.log('[ON AIR] 홈 상품명·이미지 로딩·가격·방송 표시 확인:', home);
    const live = await this.mainPage.getLiveScheduleProductInfo(home.productId);
    parameter('편성표 현재 방송 상품', JSON.stringify(live));
    console.log('[ON AIR] 편성표 현재 방송 상품:', live);
    expect(live.productId, '현재 방송 상품 코드').toBe(home.productId);
    expect(live.name, '현재 방송 상품명').toBe(home.name);
    expect(live.amount, '현재 방송 상품 가격').toBe(home.amount);
    await this.mainPage.goToHome();
    await this.mainPage.isOnAirDisplayVisible();
    return true;
  }

  /** 홈 > ON AIR(지금 방송중) > 바로구매 > 선물하기 주문서 이동 확인 */
  async verifyOnAirGift(): Promise<boolean> {
    const product = await this.mainPage.selectOnAirOption();
    parameter('홈 ON AIR 상품', JSON.stringify(product));
    console.log('[선물하기] ON AIR 상품 및 옵션 선택 확인:', product);
    await this.mainPage.clickOnAirGiftButton();
    const passed = await this.mainPage.isGiftOrderPage(product.name);
    parameter('선물하기 주문서 URL', this.mainPage.getCurrentURL());
    console.log('[선물하기] 주문서 본문·상품 확인 완료');
    return passed;
  }

  /** 홈 > ON AIR(지금 방송중) > 바로구매 > 장바구니 상품 추가 확인 */
  async verifyOnAirCart(): Promise<boolean> {
    const product = await this.mainPage.selectOnAirOption();
    if (!await this.mainPage.isOnAirCartButtonVisible()) {
      parameter('장바구니 검증', '구매 모달에 장바구니 버튼이 없어 통과');
      return true;
    }
    const selected = await this.mainPage.getSelectedCartOptions();
    const before = await this.mainPage.getCartSnapshot();
    // 같은 상품이 합산되는 경우 기존 항목을 변경하지 않고 먼저 중단한다.
    expect(before.some(item => item.name === product.name), '현재 방송 상품이 기존 장바구니에 없어야 한다').toBe(false);
    parameter('선택 상품·옵션·수량', JSON.stringify({ ...product, ...selected }));
    parameter('담기 전 장바구니', JSON.stringify(before));
    await this.mainPage.clickOnAirCartButton();
    await this.mainPage.clickOnAirCartMoveButton();
    const page = this.mainPage.getPage();
    await expect(page).toHaveURL(url => url.pathname === '/custord/basket');
    const after = await this.mainPage.readCartItems();
    const added = after.filter(item => !before.some(existing => existing.id === item.id));
    expect(added, '이번 실행으로 추가된 행은 정확히 1개여야 한다').toHaveLength(1);
    const item = added[0];
    try {
      expect(after.filter(row => row.id !== item.id), '기존 장바구니 항목 유지').toEqual(before);
      expect(item.name, '담긴 상품명').toBe(product.name);
      expect(item.quantity, '담긴 수량').toBe(selected.quantity);
      expect(item.options, '담긴 상품 옵션').toEqual(selected.options);
      expect(item.amount, '담긴 상품 금액').toBe(product.amount * selected.quantity);
      parameter('추가된 장바구니 항목', JSON.stringify(item));
      console.log('[장바구니] 상품·옵션·수량·금액 확인:', item);
      const screenshot = test.info().outputPath('cart-added.png');
      await page.screenshot({ path: screenshot });
      await test.info().attach('장바구니 추가 검증', { path: screenshot, contentType: 'image/png' });
      await this.mainPage.verifyCartProductId(item.id, product.productId);
    } finally {
      if (new URL(page.url()).pathname !== '/custord/basket') await page.goto(new URL('/custord/basket', page.url()).href);
      await this.mainPage.deleteAddedCartItem(item.id);
      expect(await this.mainPage.readCartItems(), '테스트 상품 삭제 후 기존 상태 복원').toEqual(before);
      console.log('[장바구니] 추가한 항목만 삭제하고 기존 상태 복원 완료');
    }
    return true;
  }

  /** 홈 > ON AIR(지금 방송중) > 바로구매 > 구매하기 주문서 이동 확인 */
  async verifyOnAirBuy(): Promise<boolean> {
    const product = await this.mainPage.selectOnAirOption(true);
    const selected = await this.mainPage.getSelectedCartOptions();
    parameter('상품 선택 경로', product.source);
    parameter('선택 상품·옵션·수량', JSON.stringify({ ...product, ...selected }));
    const route = await this.mainPage.clickOnAirBuyButton();
    parameter('주문서 진입 경로', route);
    const passed = await this.mainPage.isBuyOrderPage({ ...product, ...selected });
    parameter('주문서 경로', new URL(this.mainPage.getCurrentURL()).pathname);
    console.log('[구매하기] 주문서 본문·상품·옵션·수량·금액 확인:', route, { ...product, ...selected });
    return passed;
  }

  /** 체크리스트 6: 이전·다음 방송 노출, 편성표 대조 및 각 상품 상세 이동 */
  async verifyAdjacentBroadcasts(): Promise<boolean> {
    await this.mainPage.goToHome();
    const home = await this.mainPage.getAdjacentBroadcastCards();
    parameter('홈 이전·다음 방송', JSON.stringify(home));
    const page = this.mainPage.getPage();
    const screenshot = test.info().outputPath('adjacent-broadcasts.png');
    await page.screenshot({ path: screenshot });
    await test.info().attach('이전·다음 방송 구좌', { path: screenshot, contentType: 'image/png' });
    const schedule = await this.mainPage.getAdjacentScheduleProducts();
    expect(schedule.map(({ productId, name }) => ({ productId, name })), '홈 카드가 편성표의 실제 이전·다음 방송과 일치해야 한다')
      .toEqual(home.map(({ productId, name }) => ({ productId, name })));
    console.log('[이전·다음 방송] 편성표 이동 및 상품 코드·상품명·시각 일치 확인:', schedule);
    for (const card of home) {
      await this.mainPage.verifyAdjacentProductPage(card);
      parameter(card.direction + ' 상품 상세 경로', new URL(page.url()).pathname);
      console.log(`[${card.direction}] 상품 상세 이동 및 본문 확인: ${card.productId} ${card.name}`);
      const image = test.info().outputPath(`adjacent-product-${card.index}.png`);
      await page.screenshot({ path: image });
      await test.info().attach(card.direction + ' 상품 상세', { path: image, contentType: 'image/png' });
    }
    return true;
  }

  /** 카테고리 및 필터 기능 확인 */
  async verifyCategory(): Promise<boolean> {
    await this.mainPage.goToHome();
    const result = await this.mainPage.verifyCategoryAndFilter();
    parameter('카테고리 경로', `${result.depth1Name} > ${result.depth2Name} > ${result.depth3Name}`);
    parameter('2depth 카테고리 ID', result.depth2Id!);
    parameter('필터 적용 전 상품 개수', `${result.beforeQuantity}`);
    parameter('검증한 필터', result.filters.join(', '));
    parameter('필터별 상품 개수', result.quantities.join(' → '));
    parameter('검증한 정렬', result.sorts.join(', '));
    parameter('최종 정렬 URL', result.url);
    console.log('[카테고리/필터]', result);
    return true;
  }

  /** 검색 후 상품 상세 페이지 이동 확인 */
  async verifySearch(): Promise<boolean> {
    await this.mainPage.goToHome();
    await this.mainPage.clickSearchButton();
    const popularWord = await this.mainPage.clickPopularWord();
    const product = await this.mainPage.clickSearchProduct();

    parameter('선택한 인기 검색어', popularWord);
    parameter('선택한 상품 ID', product.productId!);
    parameter('상품 클릭 후 URL', product.url);
    console.log('[인기 검색어/상품 상세]', { popularWord, ...product });
    return true;
  }

  /** 인기 검색어 결과의 방송 상품 추천 구좌 노출 및 상품 상세 이동 확인 */
  async verifyPopularSearchBroadcastProducts(): Promise<boolean> {
    const result = await this.mainPage.verifyPopularSearchBroadcastProducts();
    parameter('선택한 인기 검색어', result.popularWord);
    parameter('방송 상품 개수', `${result.productCount}`);
    parameter('선택한 상품', `${result.selected.productId} ${result.selected.productName}`);
    console.log('[검색 추천구좌]', result);
    return true;
  }

  /**
   * 빈 장바구니의 인기 상품 추천 구좌 노출 및 상품 상세 이동 확인.
   * 로그인 계정의 장바구니를 비우지 않도록 로그인 정보가 없는 별도 창에서 확인한다.
   */
  async verifyEmptyCartPopularProducts(): Promise<boolean> {
    const page = this.mainPage.getPage();
    const guest = await page.context().browser()!.newContext({
      storageState: { cookies: [], origins: [] },
      viewport: page.viewportSize(),
    });
    try {
      const guestPage = await guest.newPage();
      try {
        const result = await new MainPage(guestPage).verifyEmptyCartPopularProducts();
        parameter('장바구니 상태', '비어 있음 (비로그인)');
        parameter('추천 상품 개수', `${result.productCount}`);
        parameter('선택한 상품', `${result.selected.productId} ${result.selected.productName}`);
        console.log('[빈 장바구니 추천구좌]', result);
      } finally {
        const body = await guestPage.screenshot().catch(() => undefined);
        if (body) await test.info().attach('빈 장바구니 확인 창', { body, contentType: 'image/png' });
      }
      return true;
    } finally {
      await guest.close();
    }
  }

  /** 홈 전시구좌 상품 상세 → 뒤로가기 → 선택한 상품 하단 추천구좌 노출 및 추천 상품 상세 이동 확인 */
  async verifyHomeDisplayRecommendation(): Promise<boolean> {
    const result = await this.mainPage.verifyHomeDisplayRecommendation();
    parameter('전시구좌', result.sectionName);
    parameter('방문 상품', `${result.productId} ${result.productName}`);
    parameter('추천 상품 수', String(result.selected.count));
    parameter('선택한 추천 상품', `${result.selected.productId} ${result.selected.productName}`);
    console.log('[홈 전시구좌 추천구좌]', result);
    return true;
  }

  /** 홈 확장 구좌 하단 > 최근 본 상품 추천 구좌 노출 및 활성 슬라이드 상품 상세 이동 확인 */
  async verifyHomeRecommendation(): Promise<boolean> {
    const { viewed, count, selected } = await this.mainPage.verifyHomeRecentlyViewedRecommendation();
    parameter('최근 본 상품', `${viewed.id} ${viewed.name}`);
    parameter('구좌 상품 수', String(count));
    parameter('선택한 상품', `${selected.productId} ${selected.productName}`);
    console.log('[홈 추천구좌]', { viewed, count, selected });
    return true;
  }

  /** 상품상세 추천 구좌 노출 및 추천 상품 상세 이동 확인 */
  async verifyProductDetailRecommendation(): Promise<boolean> {
    const { product, recommended } = await this.mainPage.verifyProductDetailRecommendations();
    parameter('확인한 상품', `${product.id} ${product.name}`);
    for (const item of recommended) {
      parameter(`${item.section} 추천 상품 수`, String(item.count));
      parameter(`${item.section} 선택한 상품`, `${item.productId} ${item.productName}`);
    }
    console.log('[상품상세 추천구좌]', { product, recommended });
    return true;
  }

  /** 지정 상품 상세 > 묶음 배송 상품보기 > 뒤로가기 > 하단 추천 상품 상세 이동 확인 */
  async verifyBundleShippingAndSimilarProducts(): Promise<boolean> {
    // 시트에 지정된 상품코드
    for (const productId of ['6321404', '6323510']) {
      const result = await this.mainPage.verifyBundleShippingAndSimilarProducts(productId);
      parameter(`${productId} 묶음 배송 상품 수`, String(result.bundleProductCount));
      parameter(`${productId} 추천 상품 수`, String(result.recommended.count));
      parameter(`${productId} 선택한 추천 상품`, `${result.recommended.productId} ${result.recommended.productName}`);
      console.log('[묶음 배송 상품보기 후 추천구좌]', result);
    }
    return true;
  }

  /** 카테고리 상품 방문 후 당신을 위한 추천 상품 구좌 확인 */
  async verifyCategoryRecommendationAfterProductVisit(): Promise<boolean> {
    const result = await this.mainPage.verifyCategoryRecommendationAfterProductVisit();
    parameter('선택 카테고리', result.categoryName);
    parameter('방문 상품 ID', result.productId);
    parameter('방문 상품명', result.productName);
    parameter('추천 상품 수', String(result.recommendationCount));
    console.log('[카테고리 개인화 추천]', result);
    return true;
  }

  /** 편성표 TV·TV+ 탭 변경 시 지금 방송 중 상품 상단 노출 확인 */
  async verifyScheduleChannelTabs(): Promise<boolean> {
    const result = await this.mainPage.verifyScheduleChannelTabs();
    for (const item of result) parameter(`${item.tab} 현재 방송 상품`, item.productName);
    console.log('[편성표 TV/TV+]', result);
    return true;
  }

  /** 혜택/이벤트 > 혜택&기획전 이동 확인 */
  async verifyBenefitSpecialPlan(): Promise<boolean> {
    const result = await this.mainPage.verifyBenefitSpecialPlan();
    parameter('혜택/기획전 페이지 이동 확인', result.benefitUrl);
    parameter('선택한 기획전 배너', result.bannerName);
    parameter('기획 페이지 URL', result.specialPlanUrl);
    parameter('도착 페이지 제목', result.pageTitle);
    console.log('[혜택/이벤트 및 기획전 이동]', result);
    return true;
  }

  /** 혜택/이벤트 > 오늘의 혜택 기획전 이동 확인 */
  async verifyTodayBenefit(): Promise<boolean> {
    const result = await this.mainPage.verifyTodayBenefit();
    parameter('선택한 오늘의 혜택', result.benefitName);
    parameter('기획전 페이지 URL', result.specialPlanUrl);
    parameter('도착 페이지 제목', result.pageTitle);
    console.log('[오늘의 혜택 기획전 이동]', result);
    return true;
  }

  /** 혜택/이벤트 > 이달의 카드 혜택 페이지 이동 확인 */
  async verifyMonthlyCardBenefits(): Promise<boolean> {
    const result = await this.mainPage.verifyMonthlyCardBenefits();
    parameter('노출된 카드 혜택 수', String(result.cardCount));
    parameter('카드 혜택 페이지 URL', result.cardBenefitUrl);
    parameter('도착 페이지 제목', result.pageTitle);
    console.log('[이달의 카드 혜택 페이지 이동]', result);
    return true;
  }

  /** 혜택/이벤트 > 쇼핑 TIP 프로모션 페이지 이동 확인 */
  async verifyShoppingTipPromotion(): Promise<boolean> {
    const result = await this.mainPage.verifyShoppingTipPromotion();
    parameter('노출된 쇼핑 TIP 수', String(result.tipCount));
    parameter('선택한 쇼핑 TIP', result.tipName);
    parameter('프로모션 페이지 URL', result.promotionUrl);
    parameter('도착 페이지 제목', result.pageTitle);
    console.log('[쇼핑 TIP 프로모션 페이지 이동]', result);
    return true;
  }
}
