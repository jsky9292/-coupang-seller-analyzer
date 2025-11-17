// content.js - 쿠팡 페이지에서 데이터 추출
class CoupangAnalyzer {
  constructor() {
    this.isSearchPage = window.location.pathname.includes('/np/search');
    this.isProductPage = window.location.pathname.includes('/vp/products');
    this.data = {
      keyword: '',
      products: [],
      timestamp: new Date().toISOString()
    };
    
    this.init();
  }

  init() {
    console.log('🚀 쿠팡 분석 도구 시작');
    
    if (this.isSearchPage) {
      this.analyzeSearchPage();
    } else if (this.isProductPage) {
      this.analyzeProductPage();
    }
    
    this.addAnalysisUI();
  }

  // 검색 페이지 분석
  analyzeSearchPage() {
    console.log('📊 검색 페이지 분석 중...');
    
    // 검색 키워드 추출
    const urlParams = new URLSearchParams(window.location.search);
    this.data.keyword = urlParams.get('q') || '';
    
    // 상품 리스트 추출
    const productItems = document.querySelectorAll('#productList li[id^="product_"]');
    
    productItems.forEach((item, index) => {
      const productData = this.extractProductData(item, index + 1);
      if (productData) {
        this.data.products.push(productData);
      }
    });
    
    console.log(`✅ ${this.data.products.length}개 상품 데이터 추출 완료`);
    this.saveData();
  }

  // 개별 상품 데이터 추출
  extractProductData(element, rank) {
    try {
      // 기본 정보
      const nameElement = element.querySelector('.name');
      const priceElement = element.querySelector('.price-value');
      const linkElement = element.querySelector('a');
      const imageElement = element.querySelector('img');
      
      // 리뷰 정보
      const reviewElement = element.querySelector('.rating-total-count');
      const ratingElement = element.querySelector('.star');
      
      // 배송 정보  
      const rocketElement = element.querySelector('.badge.rocket');
      const freeShipElement = element.querySelector('.free-shipping');
      
      // 판매자 정보
      const sellerElement = element.querySelector('.sold-by');
      
      return {
        rank: rank,
        name: nameElement?.textContent?.trim() || '',
        price: this.extractPrice(priceElement?.textContent),
        url: linkElement?.href || '',
        image: imageElement?.src || '',
        reviews: this.extractNumber(reviewElement?.textContent),
        rating: this.extractRating(ratingElement),
        isRocket: !!rocketElement,
        isFreeShipping: !!freeShipElement,
        seller: sellerElement?.textContent?.trim() || '',
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      console.error('상품 데이터 추출 오류:', error);
      return null;
    }
  }

  // 상품 상세 페이지 분석
  async analyzeProductPage() {
    console.log('📝 상품 상세 페이지 분석 중...');

    const productData = {
      name: document.querySelector('.prod-buy-header__title')?.textContent?.trim(),
      price: this.extractPrice(document.querySelector('.total-price')?.textContent),
      reviews: this.extractNumber(document.querySelector('.count')?.textContent),
      rating: this.extractRating(document.querySelector('.rating-star-num')),
      options: this.extractOptions(),
      seller: document.querySelector('.prod-sale-vendor-name')?.textContent?.trim(),
      delivery: document.querySelector('.prod-shipping-fee-message')?.textContent?.trim(),
      reviewData: await this.extractReviews()
    };

    console.log('상품 상세 정보:', productData);
    this.saveProductDetail(productData);
  }

  // 리뷰 데이터 추출
  async extractReviews() {
    console.log('💬 리뷰 데이터 추출 중...');

    const reviews = [];
    const reviewElements = document.querySelectorAll('.sdp-review__article__list__item');

    reviewElements.forEach((reviewEl, index) => {
      try {
        const reviewData = {
          id: index + 1,
          // 리뷰 작성자
          author: reviewEl.querySelector('.sdp-review__article__list__info__user__name')?.textContent?.trim() || '익명',
          // 평점
          rating: this.extractReviewRating(reviewEl),
          // 리뷰 날짜
          date: reviewEl.querySelector('.sdp-review__article__list__info__product-info__reg-date')?.textContent?.trim() || '',
          // 리뷰 내용
          content: reviewEl.querySelector('.sdp-review__article__list__review__content')?.textContent?.trim() || '',
          // 구매 옵션
          option: reviewEl.querySelector('.sdp-review__article__list__info__product-info__name')?.textContent?.trim() || '',
          // 헬프풀 카운트
          helpful: this.extractNumber(reviewEl.querySelector('.sdp-review__article__list__help__count')?.textContent),
          // 이미지 여부
          hasImage: !!reviewEl.querySelector('.sdp-review__article__list__thumbnail'),
          // 리뷰 타입 (프리미엄, 일반)
          isPremium: reviewEl.classList.contains('sdp-review__article__list__item--premium')
        };

        reviews.push(reviewData);
      } catch (error) {
        console.error('리뷰 추출 오류:', error);
      }
    });

    console.log(`✅ ${reviews.length}개 리뷰 추출 완료`);

    // 리뷰 분석 수행
    const analysis = this.analyzeReviews(reviews);

    return {
      reviews: reviews,
      analysis: analysis,
      totalCount: reviews.length
    };
  }

  // 리뷰 평점 추출
  extractReviewRating(reviewElement) {
    const ratingEl = reviewElement.querySelector('.sdp-review__article__list__info__product-info__star-orange');
    if (!ratingEl) return 0;

    const width = ratingEl.style.width || '0%';
    const percentage = parseInt(width);
    return Math.round((percentage / 100) * 5 * 10) / 10; // 0-5점 범위로 변환
  }

  // 리뷰 분석
  analyzeReviews(reviews) {
    if (reviews.length === 0) {
      return {
        summary: {
          totalReviews: 0,
          averageRating: 0,
          ratingDistribution: {},
          imageReviewRate: 0
        },
        keywords: {
          positive: [],
          negative: []
        },
        insights: []
      };
    }

    // 평점 분포
    const ratingDistribution = {
      5: 0, 4: 0, 3: 0, 2: 0, 1: 0
    };
    let totalRating = 0;
    let imageReviewCount = 0;

    reviews.forEach(review => {
      const roundedRating = Math.round(review.rating);
      ratingDistribution[roundedRating] = (ratingDistribution[roundedRating] || 0) + 1;
      totalRating += review.rating;
      if (review.hasImage) imageReviewCount++;
    });

    const averageRating = totalRating / reviews.length;

    // 키워드 분석
    const keywords = this.extractKeywords(reviews);

    // 인사이트 생성
    const insights = this.generateReviewInsights(reviews, ratingDistribution, keywords);

    return {
      summary: {
        totalReviews: reviews.length,
        averageRating: Math.round(averageRating * 10) / 10,
        ratingDistribution: ratingDistribution,
        imageReviewRate: Math.round((imageReviewCount / reviews.length) * 100)
      },
      keywords: keywords,
      insights: insights,
      optionAnalysis: this.analyzeReviewsByOption(reviews)
    };
  }

  // 키워드 추출 (간단한 텍스트 분석)
  extractKeywords(reviews) {
    // 긍정 키워드
    const positiveWords = [
      '좋아요', '만족', '추천', '최고', '훌륭', '완벽', '빠른', '친절', '깨끗',
      '튼튼', '예쁘', '이쁘', '가성비', '품질', '배송', '빠름', '든든', '편해',
      '유용', '실용', '괜찮', '탁월', '우수', '편리', '쾌적', '산뜻'
    ];

    // 부정 키워드
    const negativeWords = [
      '별로', '실망', '불만', '아쉬', '후회', '최악', '불량', '불편', '느림',
      '작아', '커서', '냄새', '비싸', '싸구려', '파손', '고장', '오래', '늦',
      '불친절', '더러', '지저분', '약해', '부실', '나쁨'
    ];

    const positiveCount = {};
    const negativeCount = {};

    reviews.forEach(review => {
      const content = review.content.toLowerCase();

      // 긍정 키워드 카운트
      positiveWords.forEach(word => {
        if (content.includes(word)) {
          positiveCount[word] = (positiveCount[word] || 0) + 1;
        }
      });

      // 부정 키워드 카운트
      negativeWords.forEach(word => {
        if (content.includes(word)) {
          negativeCount[word] = (negativeCount[word] || 0) + 1;
        }
      });
    });

    // 상위 키워드 정렬
    const sortedPositive = Object.entries(positiveCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([word, count]) => ({ word, count, percentage: Math.round((count / reviews.length) * 100) }));

    const sortedNegative = Object.entries(negativeCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([word, count]) => ({ word, count, percentage: Math.round((count / reviews.length) * 100) }));

    return {
      positive: sortedPositive,
      negative: sortedNegative
    };
  }

  // 리뷰 인사이트 생성
  generateReviewInsights(reviews, ratingDistribution, keywords) {
    const insights = [];

    // 평점 분석
    const highRatingRate = ((ratingDistribution[5] + ratingDistribution[4]) / reviews.length) * 100;
    const lowRatingRate = ((ratingDistribution[1] + ratingDistribution[2]) / reviews.length) * 100;

    if (highRatingRate >= 80) {
      insights.push({
        type: 'positive',
        icon: '⭐',
        title: '높은 고객 만족도',
        description: `전체 리뷰의 ${Math.round(highRatingRate)}%가 4-5점 평가입니다.`
      });
    }

    if (lowRatingRate >= 20) {
      insights.push({
        type: 'warning',
        icon: '⚠️',
        title: '부정 리뷰 주의',
        description: `전체 리뷰의 ${Math.round(lowRatingRate)}%가 1-2점 평가입니다.`
      });
    }

    // 긍정 키워드 인사이트
    if (keywords.positive.length > 0) {
      const topPositive = keywords.positive.slice(0, 3).map(k => k.word).join(', ');
      insights.push({
        type: 'strength',
        icon: '💪',
        title: '주요 강점',
        description: `고객들이 강조하는 장점: ${topPositive}`
      });
    }

    // 부정 키워드 인사이트
    if (keywords.negative.length > 0) {
      const topNegative = keywords.negative.slice(0, 3).map(k => k.word).join(', ');
      insights.push({
        type: 'weakness',
        icon: '🔍',
        title: '개선 필요 사항',
        description: `자주 언급되는 불만: ${topNegative}`
      });
    }

    return insights;
  }

  // 옵션별 리뷰 분석
  analyzeReviewsByOption(reviews) {
    const optionStats = {};

    reviews.forEach(review => {
      const option = review.option || '기본';

      if (!optionStats[option]) {
        optionStats[option] = {
          count: 0,
          totalRating: 0,
          reviews: []
        };
      }

      optionStats[option].count++;
      optionStats[option].totalRating += review.rating;
      optionStats[option].reviews.push(review);
    });

    // 평균 계산
    Object.keys(optionStats).forEach(option => {
      const stats = optionStats[option];
      stats.averageRating = Math.round((stats.totalRating / stats.count) * 10) / 10;
    });

    return optionStats;
  }

  // 옵션 정보 추출
  extractOptions() {
    const options = [];
    const optionSelects = document.querySelectorAll('.prod-option__item select');
    
    optionSelects.forEach(select => {
      const optionData = {
        name: select.getAttribute('title') || '',
        values: []
      };
      
      const optionElements = select.querySelectorAll('option[value]:not([value=""])');
      optionElements.forEach(option => {
        optionData.values.push({
          text: option.textContent.trim(),
          value: option.value,
          disabled: option.disabled
        });
      });
      
      if (optionData.values.length > 0) {
        options.push(optionData);
      }
    });
    
    return options;
  }

  // 숫자 추출 헬퍼
  extractNumber(text) {
    if (!text) return 0;
    const matches = text.match(/[\d,]+/);
    return matches ? parseInt(matches[0].replace(/,/g, '')) : 0;
  }

  // 가격 추출 헬퍼
  extractPrice(text) {
    if (!text) return 0;
    const matches = text.match(/[\d,]+/);
    return matches ? parseInt(matches[0].replace(/,/g, '')) : 0;
  }

  // 평점 추출 헬퍼
  extractRating(element) {
    if (!element) return 0;
    const text = element.textContent || element.getAttribute('data-rating') || '';
    const matches = text.match(/[\d.]+/);
    return matches ? parseFloat(matches[0]) : 0;
  }

  // 분석 UI 추가
  addAnalysisUI() {
    // 분석 결과를 보여줄 플로팅 버튼 추가
    const floatingBtn = document.createElement('div');
    floatingBtn.id = 'coupang-analyzer-btn';
    floatingBtn.innerHTML = '📊';
    floatingBtn.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      width: 50px;
      height: 50px;
      background: #ff6b35;
      color: white;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      z-index: 10000;
      font-size: 20px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.3);
    `;
    
    floatingBtn.addEventListener('click', () => {
      this.showAnalysisResults();
    });
    
    document.body.appendChild(floatingBtn);
  }

  // 분석 결과 표시
  showAnalysisResults() {
    chrome.runtime.sendMessage({
      action: 'openDashboard',
      data: this.data
    });
  }

  // 데이터 저장
  saveData() {
    chrome.storage.local.set({
      [`analysis_${this.data.keyword}_${Date.now()}`]: this.data
    }, () => {
      console.log('✅ 분석 데이터 저장 완료');
    });
  }

  // 상품 상세 정보 저장
  saveProductDetail(productData) {
    chrome.storage.local.set({
      [`product_detail_${Date.now()}`]: productData
    }, () => {
      console.log('✅ 상품 상세 정보 저장 완료');
    });
  }
}

// 페이지 로드 완료 후 실행
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new CoupangAnalyzer();
  });
} else {
  new CoupangAnalyzer();
}