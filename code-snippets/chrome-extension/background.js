// background.js - Chrome Extension 백그라운드 서비스 워커
class CoupangAnalysisManager {
  constructor() {
    this.analysisData = new Map();
    this.trends = new Map();
    this.init();
  }

  init() {
    console.log('🚀 쿠팡 분석 매니저 시작');
    
    // 메시지 리스너 등록
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse);
      return true; // 비동기 응답을 위해 true 반환
    });

    // Extension 설치/업데이트 시 실행
    chrome.runtime.onInstalled.addListener(() => {
      console.log('쿠팡 분석 도구가 설치되었습니다.');
      this.setupDefaultSettings();
    });

    // 주기적 데이터 정리
    this.scheduleCleanup();
  }

  // 메시지 처리
  async handleMessage(message, sender, sendResponse) {
    try {
      switch (message.action) {
        case 'saveAnalysisData':
          await this.saveAnalysisData(message.data);
          sendResponse({ success: true });
          break;

        case 'getAnalysisData':
          const data = await this.getAnalysisData(message.keyword);
          sendResponse({ data });
          break;

        case 'openDashboard':
          this.openDashboard(message.data);
          sendResponse({ success: true });
          break;

        case 'getMarketInsights':
          const insights = await this.generateMarketInsights(message.keyword);
          sendResponse({ insights });
          break;

        case 'exportData':
          const exportData = await this.exportAnalysisData();
          sendResponse({ data: exportData });
          break;

        case 'compareReviews':
          const comparison = await this.compareCompetitorReviews(message.products);
          sendResponse({ comparison });
          break;

        case 'generatePageContent':
          const pageContent = await this.generateProductPageContent(message.productData);
          sendResponse({ content: pageContent });
          break;

        default:
          sendResponse({ error: '알 수 없는 액션입니다.' });
      }
    } catch (error) {
      console.error('메시지 처리 오류:', error);
      sendResponse({ error: error.message });
    }
  }

  // 분석 데이터 저장
  async saveAnalysisData(data) {
    try {
      const storageKey = `analysis_${data.keyword}_${Date.now()}`;
      
      // Chrome Storage에 저장
      await chrome.storage.local.set({
        [storageKey]: {
          ...data,
          id: storageKey,
          createdAt: new Date().toISOString()
        }
      });

      // 트렌드 데이터 업데이트
      await this.updateTrends(data);

      console.log(`✅ 분석 데이터 저장 완료: ${storageKey}`);
    } catch (error) {
      console.error('데이터 저장 오류:', error);
      throw error;
    }
  }

  // 분석 데이터 조회
  async getAnalysisData(keyword) {
    try {
      const allData = await chrome.storage.local.get();
      const filteredData = Object.entries(allData)
        .filter(([key]) => key.startsWith(`analysis_${keyword}_`))
        .map(([key, value]) => ({ key, ...value }))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      return filteredData;
    } catch (error) {
      console.error('데이터 조회 오류:', error);
      return [];
    }
  }

  // 트렌드 데이터 업데이트
  async updateTrends(data) {
    try {
      const trendKey = `trends_${data.keyword}`;
      const existingTrends = await chrome.storage.local.get(trendKey);
      
      const trends = existingTrends[trendKey] || {
        keyword: data.keyword,
        history: [],
        insights: {}
      };

      // 현재 데이터를 히스토리에 추가
      trends.history.push({
        timestamp: new Date().toISOString(),
        productCount: data.products.length,
        avgPrice: this.calculateAveragePrice(data.products),
        avgReviews: this.calculateAverageReviews(data.products),
        topSellers: this.getTopSellers(data.products)
      });

      // 최근 30일 데이터만 유지
      trends.history = trends.history
        .filter(item => {
          const itemDate = new Date(item.timestamp);
          const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
          return itemDate > thirtyDaysAgo;
        })
        .slice(-100); // 최대 100개 기록만 유지

      // 인사이트 업데이트
      trends.insights = this.generateTrendInsights(trends.history);

      await chrome.storage.local.set({ [trendKey]: trends });
    } catch (error) {
      console.error('트렌드 업데이트 오류:', error);
    }
  }

  // 시장 인사이트 생성
  async generateMarketInsights(keyword) {
    try {
      const analysisData = await this.getAnalysisData(keyword);
      
      if (analysisData.length === 0) {
        return { message: '분석할 데이터가 없습니다.' };
      }

      const latestData = analysisData[0];
      const products = latestData.products || [];

      const insights = {
        marketOverview: {
          totalProducts: products.length,
          avgPrice: this.calculateAveragePrice(products),
          avgReviews: this.calculateAverageReviews(products),
          competitionLevel: this.assessCompetitionLevel(products)
        },
        
        entryBarriers: {
          minReviewsFor1stPage: this.getMinReviewsForFirstPage(products),
          priceRange: this.getPriceRange(products),
          dominantSellers: this.getDominantSellers(products)
        },
        
        opportunities: {
          lowCompetitionNiches: this.findLowCompetitionNiches(products),
          priceGaps: this.findPriceGaps(products),
          reviewGaps: this.findReviewGaps(products)
        },
        
        recommendations: this.generateRecommendations(products)
      };

      return insights;
    } catch (error) {
      console.error('인사이트 생성 오류:', error);
      return { error: error.message };
    }
  }

  // 대시보드 열기
  openDashboard(data) {
    const dashboardUrl = chrome.runtime.getURL('dashboard.html');
    
    chrome.tabs.create({
      url: `${dashboardUrl}?data=${encodeURIComponent(JSON.stringify(data))}`
    });
  }

  // 계산 헬퍼 함수들
  calculateAveragePrice(products) {
    if (products.length === 0) return 0;
    const total = products.reduce((sum, product) => sum + (product.price || 0), 0);
    return Math.round(total / products.length);
  }

  calculateAverageReviews(products) {
    if (products.length === 0) return 0;
    const total = products.reduce((sum, product) => sum + (product.reviews || 0), 0);
    return Math.round(total / products.length);
  }

  getTopSellers(products) {
    const sellerCount = {};
    products.forEach(product => {
      if (product.seller) {
        sellerCount[product.seller] = (sellerCount[product.seller] || 0) + 1;
      }
    });
    
    return Object.entries(sellerCount)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5)
      .map(([seller, count]) => ({ seller, count }));
  }

  // 경쟁 수준 평가
  assessCompetitionLevel(products) {
    const avgReviews = this.calculateAverageReviews(products);
    const rocketRatio = products.filter(p => p.isRocket).length / products.length;
    
    if (avgReviews > 1000 && rocketRatio > 0.7) return '매우 높음';
    if (avgReviews > 500 && rocketRatio > 0.5) return '높음';
    if (avgReviews > 100 && rocketRatio > 0.3) return '보통';
    return '낮음';
  }

  // 1페이지 진입 최소 리뷰수
  getMinReviewsForFirstPage(products) {
    const reviews = products.map(p => p.reviews || 0).sort((a, b) => b - a);
    const firstPageProducts = reviews.slice(0, Math.min(20, reviews.length));
    return Math.min(...firstPageProducts) || 0;
  }

  // 가격 범위 분석
  getPriceRange(products) {
    const prices = products.map(p => p.price || 0).filter(p => p > 0);
    if (prices.length === 0) return { min: 0, max: 0, median: 0 };
    
    prices.sort((a, b) => a - b);
    return {
      min: prices[0],
      max: prices[prices.length - 1],
      median: prices[Math.floor(prices.length / 2)]
    };
  }

  // 낮은 경쟁 틈새시장 찾기
  findLowCompetitionNiches(products) {
    return products
      .filter(product => {
        return (product.reviews || 0) < 100 && 
               (product.rating || 0) < 4.5 &&
               !product.isRocket;
      })
      .slice(0, 10)
      .map(product => ({
        name: product.name,
        reviews: product.reviews,
        rating: product.rating,
        price: product.price,
        rank: product.rank
      }));
  }

  // 추천사항 생성
  generateRecommendations(products) {
    const recommendations = [];
    
    const lowCompetition = this.findLowCompetitionNiches(products);
    if (lowCompetition.length > 0) {
      recommendations.push({
        type: '낮은 경쟁',
        message: `${lowCompetition.length}개의 낮은 경쟁 상품을 발견했습니다.`,
        action: '이 상품들과 유사한 제품으로 진입을 고려해보세요.'
      });
    }

    const priceRange = this.getPriceRange(products);
    if (priceRange.min > 0 && priceRange.max > priceRange.min * 3) {
      recommendations.push({
        type: '가격 전략',
        message: `가격 분포가 넓습니다 (${priceRange.min.toLocaleString()}원 ~ ${priceRange.max.toLocaleString()}원)`,
        action: '중간 가격대에서 차별화된 제품으로 진입해보세요.'
      });
    }

    return recommendations;
  }

  // 기본 설정 초기화
  setupDefaultSettings() {
    chrome.storage.local.set({
      settings: {
        autoAnalysis: true,
        dataRetentionDays: 30,
        alertThreshold: {
          minReviews: 50,
          maxCompetitors: 10
        }
      }
    });
  }

  // 주기적 데이터 정리
  scheduleCleanup() {
    // 24시간마다 실행
    setInterval(() => {
      this.cleanupOldData();
    }, 24 * 60 * 60 * 1000);
  }

  // 오래된 데이터 정리
  async cleanupOldData() {
    try {
      const allData = await chrome.storage.local.get();
      const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
      
      const keysToRemove = Object.keys(allData).filter(key => {
        if (key.startsWith('analysis_')) {
          const timestamp = key.split('_').pop();
          return parseInt(timestamp) < thirtyDaysAgo;
        }
        return false;
      });

      if (keysToRemove.length > 0) {
        await chrome.storage.local.remove(keysToRemove);
        console.log(`🗑️ ${keysToRemove.length}개의 오래된 데이터를 정리했습니다.`);
      }
    } catch (error) {
      console.error('데이터 정리 오류:', error);
    }
  }

  // 데이터 내보내기
  async exportAnalysisData() {
    try {
      const allData = await chrome.storage.local.get();
      const analysisData = Object.entries(allData)
        .filter(([key]) => key.startsWith('analysis_'))
        .reduce((acc, [key, value]) => {
          acc[key] = value;
          return acc;
        }, {});

      return {
        exportDate: new Date().toISOString(),
        dataCount: Object.keys(analysisData).length,
        data: analysisData
      };
    } catch (error) {
      console.error('데이터 내보내기 오류:', error);
      throw error;
    }
  }

  // 경쟁사 리뷰 비교 분석
  async compareCompetitorReviews(products) {
    try {
      console.log('🔍 경쟁사 리뷰 비교 분석 시작...');

      if (!products || products.length === 0) {
        return { error: '비교할 제품이 없습니다.' };
      }

      // 각 제품의 리뷰 데이터 수집
      const reviewComparison = {
        summary: {
          totalProducts: products.length,
          totalReviews: 0,
          averageRating: 0
        },
        products: [],
        commonStrengths: [],
        commonWeaknesses: [],
        differentiators: [],
        recommendations: []
      };

      // 모든 긍정/부정 키워드 집계
      const allPositiveKeywords = {};
      const allNegativeKeywords = {};

      products.forEach(product => {
        if (product.reviewData && product.reviewData.analysis) {
          const analysis = product.reviewData.analysis;

          reviewComparison.totalReviews += analysis.summary.totalReviews || 0;

          // 제품별 요약
          reviewComparison.products.push({
            name: product.name,
            reviews: analysis.summary.totalReviews,
            rating: analysis.summary.averageRating,
            imageReviewRate: analysis.summary.imageReviewRate,
            topStrengths: analysis.keywords.positive.slice(0, 3),
            topWeaknesses: analysis.keywords.negative.slice(0, 3),
            insights: analysis.insights
          });

          // 키워드 집계
          analysis.keywords.positive.forEach(kw => {
            allPositiveKeywords[kw.word] = (allPositiveKeywords[kw.word] || 0) + kw.count;
          });

          analysis.keywords.negative.forEach(kw => {
            allNegativeKeywords[kw.word] = (allNegativeKeywords[kw.word] || 0) + kw.count;
          });
        }
      });

      // 평균 평점 계산
      const ratingsSum = reviewComparison.products.reduce((sum, p) => sum + p.rating, 0);
      reviewComparison.summary.averageRating =
        Math.round((ratingsSum / reviewComparison.products.length) * 10) / 10;

      // 공통 강점 (여러 제품에서 언급되는 긍정 키워드)
      reviewComparison.commonStrengths = Object.entries(allPositiveKeywords)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([word, count]) => ({
          keyword: word,
          mentions: count,
          description: `고객들이 자주 언급하는 긍정 요소`
        }));

      // 공통 약점 (여러 제품에서 언급되는 부정 키워드)
      reviewComparison.commonWeaknesses = Object.entries(allNegativeKeywords)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([word, count]) => ({
          keyword: word,
          mentions: count,
          description: `경쟁사 제품들의 공통된 불만사항`
        }));

      // 차별화 포인트 발견
      reviewComparison.differentiators = this.findDifferentiators(reviewComparison.products);

      // 상세페이지 제작 추천사항
      reviewComparison.recommendations = this.generatePageRecommendations(
        reviewComparison.commonStrengths,
        reviewComparison.commonWeaknesses,
        reviewComparison.differentiators
      );

      return reviewComparison;
    } catch (error) {
      console.error('리뷰 비교 분석 오류:', error);
      return { error: error.message };
    }
  }

  // 차별화 포인트 찾기
  findDifferentiators(products) {
    const differentiators = [];

    // 평점이 높은 제품의 강점 분석
    const topRated = products.filter(p => p.rating >= 4.5);
    const lowRated = products.filter(p => p.rating < 4.0);

    if (topRated.length > 0) {
      const topStrengths = topRated.flatMap(p => p.topStrengths.map(s => s.word));
      differentiators.push({
        type: 'success_factor',
        title: '고평점 제품의 성공 요인',
        keywords: [...new Set(topStrengths)].slice(0, 5),
        suggestion: '이러한 요소들을 상세페이지에 강조하세요'
      });
    }

    if (lowRated.length > 0) {
      const commonComplaints = lowRated.flatMap(p => p.topWeaknesses.map(w => w.word));
      differentiators.push({
        type: 'avoid',
        title: '저평점 제품의 공통 문제점',
        keywords: [...new Set(commonComplaints)].slice(0, 5),
        suggestion: '이러한 문제점을 개선한 제품으로 차별화하세요'
      });
    }

    // 이미지 리뷰 비율 분석
    const avgImageRate = products.reduce((sum, p) => sum + p.imageReviewRate, 0) / products.length;
    if (avgImageRate < 30) {
      differentiators.push({
        type: 'opportunity',
        title: '이미지 리뷰 기회',
        keywords: ['포토리뷰', '이미지', '실사용후기'],
        suggestion: `경쟁사의 이미지 리뷰 비율이 ${Math.round(avgImageRate)}%로 낮습니다. 고품질 이미지를 활용한 상세페이지를 제작하세요.`
      });
    }

    return differentiators;
  }

  // 상세페이지 제작 추천사항
  generatePageRecommendations(strengths, weaknesses, differentiators) {
    const recommendations = [];

    // 강점 기반 추천
    if (strengths.length > 0) {
      recommendations.push({
        section: '핵심 메시지',
        priority: 'high',
        content: `고객들이 중요하게 생각하는 요소: ${strengths.slice(0, 3).map(s => s.keyword).join(', ')}`,
        action: '이러한 키워드를 상세페이지 상단에 배치하고, 시각적으로 강조하세요.'
      });
    }

    // 약점 개선 추천
    if (weaknesses.length > 0) {
      recommendations.push({
        section: '차별화 전략',
        priority: 'high',
        content: `경쟁사의 주요 불만사항: ${weaknesses.slice(0, 3).map(w => w.keyword).join(', ')}`,
        action: '이러한 문제점을 개선했다는 것을 명확히 보여주는 콘텐츠를 제작하세요.'
      });
    }

    // 상세페이지 구성 추천
    recommendations.push({
      section: '상세페이지 구성',
      priority: 'medium',
      content: '효과적인 상세페이지 구조',
      action: `
1. 상단: 핵심 장점 3가지 (${strengths.slice(0, 3).map(s => s.keyword).join(', ')})
2. 중단: 경쟁사 대비 개선점 강조 (${weaknesses.slice(0, 2).map(w => w.keyword).join(', ')} 해결)
3. 하단: 실사용 이미지 및 고객 후기
4. FAQ: 자주 묻는 질문 선제 대응
      `.trim()
    });

    // 이미지 전략
    recommendations.push({
      section: '이미지 전략',
      priority: 'medium',
      content: '고품질 이미지로 신뢰도 향상',
      action: '제품의 디테일, 사용 시나리오, Before/After 비교 이미지를 활용하세요.'
    });

    // 키워드 최적화
    if (strengths.length > 0 || weaknesses.length > 0) {
      const allKeywords = [
        ...strengths.map(s => s.keyword),
        ...weaknesses.map(w => `개선된 ${w.keyword}`)
      ];

      recommendations.push({
        section: '검색 최적화',
        priority: 'low',
        content: '상세페이지 키워드 최적화',
        action: `다음 키워드들을 자연스럽게 포함하세요: ${allKeywords.slice(0, 5).join(', ')}`
      });
    }

    return recommendations;
  }

  // 상세페이지 콘텐츠 생성
  async generateProductPageContent(productData) {
    try {
      console.log('📄 상세페이지 콘텐츠 생성 중...');

      if (!productData || !productData.reviewData) {
        return { error: '리뷰 데이터가 없습니다.' };
      }

      const analysis = productData.reviewData.analysis;
      const pageContent = {
        metadata: {
          productName: productData.name,
          generatedAt: new Date().toISOString()
        },

        // 핵심 카피 (상단 메시지)
        heroSection: {
          mainCopy: this.generateMainCopy(analysis),
          subCopies: this.generateSubCopies(analysis),
          trustBadges: this.generateTrustBadges(analysis)
        },

        // 주요 특징 섹션
        features: this.generateFeatureSection(analysis),

        // 고객 후기 활용
        testimonials: this.generateTestimonialSection(productData.reviewData.reviews),

        // FAQ 섹션
        faq: this.generateFAQ(analysis),

        // 경쟁 우위 섹션
        competitiveAdvantages: this.generateCompetitiveAdvantages(analysis)
      };

      return pageContent;
    } catch (error) {
      console.error('콘텐츠 생성 오류:', error);
      return { error: error.message };
    }
  }

  // 메인 카피 생성
  generateMainCopy(analysis) {
    if (analysis.keywords.positive.length === 0) {
      return '고품질 상품을 만나보세요';
    }

    const topKeyword = analysis.keywords.positive[0].word;
    const templates = [
      `${topKeyword} 제품을 찾으신다면, 이것이 정답입니다`,
      `고객이 ${topKeyword}하다고 인정한 제품`,
      `${topKeyword} 검증된 베스트셀러`
    ];

    return templates[Math.floor(Math.random() * templates.length)];
  }

  // 서브 카피 생성
  generateSubCopies(analysis) {
    const copies = [];
    const positives = analysis.keywords.positive.slice(0, 3);

    positives.forEach(kw => {
      copies.push(`✓ ${kw.percentage}%의 고객이 ${kw.word}하다고 평가`);
    });

    if (analysis.summary.imageReviewRate > 30) {
      copies.push(`✓ 포토리뷰 ${analysis.summary.imageReviewRate}% - 실제 구매 고객의 생생한 후기`);
    }

    return copies;
  }

  // 신뢰 배지 생성
  generateTrustBadges(analysis) {
    const badges = [];

    if (analysis.summary.averageRating >= 4.5) {
      badges.push({
        icon: '⭐',
        text: `평점 ${analysis.summary.averageRating}/5.0`,
        type: 'rating'
      });
    }

    if (analysis.summary.totalReviews >= 100) {
      badges.push({
        icon: '💬',
        text: `${analysis.summary.totalReviews.toLocaleString()}개 리뷰`,
        type: 'reviews'
      });
    }

    const highRatingRate = ((analysis.summary.ratingDistribution[5] || 0) +
                            (analysis.summary.ratingDistribution[4] || 0)) /
                            analysis.summary.totalReviews * 100;

    if (highRatingRate >= 80) {
      badges.push({
        icon: '👍',
        text: `고객 만족도 ${Math.round(highRatingRate)}%`,
        type: 'satisfaction'
      });
    }

    return badges;
  }

  // 특징 섹션 생성
  generateFeatureSection(analysis) {
    const features = [];
    const positives = analysis.keywords.positive.slice(0, 5);

    positives.forEach((kw, index) => {
      features.push({
        order: index + 1,
        title: kw.word,
        description: `${kw.percentage}%의 고객이 만족한 ${kw.word} 포인트`,
        emphasis: kw.percentage >= 50 ? 'high' : 'medium'
      });
    });

    return features;
  }

  // 고객 후기 섹션 생성
  generateTestimonialSection(reviews) {
    if (!reviews || reviews.length === 0) {
      return [];
    }

    // 평점 높고, 내용이 있는 리뷰 선별
    const goodReviews = reviews
      .filter(r => r.rating >= 4.5 && r.content.length > 20)
      .sort((a, b) => b.helpful - a.helpful)
      .slice(0, 5);

    return goodReviews.map(review => ({
      rating: review.rating,
      content: review.content.substring(0, 100) + (review.content.length > 100 ? '...' : ''),
      author: review.author,
      date: review.date,
      hasImage: review.hasImage
    }));
  }

  // FAQ 생성
  generateFAQ(analysis) {
    const faq = [];

    // 부정 키워드 기반 FAQ
    const negatives = analysis.keywords.negative.slice(0, 3);
    negatives.forEach(kw => {
      faq.push({
        question: `${kw.word}은(는) 괜찮나요?`,
        answer: `저희 제품은 ${kw.word} 문제를 개선하여 더 나은 품질을 제공합니다.`
      });
    });

    // 일반적인 FAQ 추가
    faq.push({
      question: '배송은 얼마나 걸리나요?',
      answer: '주문 후 평균 1-2일 내 배송됩니다.'
    });

    return faq;
  }

  // 경쟁 우위 섹션
  generateCompetitiveAdvantages(analysis) {
    const advantages = [];

    // 긍정 키워드 기반 우위
    const topStrengths = analysis.keywords.positive.slice(0, 3);
    topStrengths.forEach(strength => {
      advantages.push({
        title: `${strength.word} 검증`,
        description: `실제 구매 고객의 ${strength.percentage}%가 ${strength.word}하다고 평가`,
        icon: '✓'
      });
    });

    return advantages;
  }
}

// 서비스 워커 시작
const analysisManager = new CoupangAnalysisManager();