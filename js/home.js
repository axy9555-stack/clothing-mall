(function (root) {
  'use strict';

  var BANNERS = [
    {
      id: 'B01',
      tag: 'WINTER NEW ARRIVAL · 冬季焕新',
      title: '冬装上新 满300减50',
      subtitle: '90%白鸭绒与澳洲双面全羊毛大衣温暖上市，叠享跨店满减礼遇',
      ctaText: '选购御寒外套',
      targetCategory: 'T04',
      themeClass: 'banner-theme-warm'
    },
    {
      id: 'B02',
      tag: 'CASHMERE & KNIT · 软糯针织季',
      title: '温暖羊绒针织 满2件享8.5折',
      subtitle: '美丽诺羊毛半高领打底衫、复古麻花毛衣，亲肤锁温不扎肤',
      ctaText: '探索质感上衣',
      targetCategory: 'T01',
      themeClass: 'banner-theme-sand'
    },
    {
      id: 'B03',
      tag: 'URBAN COMMUTE · 都市通勤志',
      title: '秋冬鞋包配饰 满199顺丰包邮',
      subtitle: '头层牛皮切尔西短靴搭配纯羊毛格纹围巾，点亮冬日松弛感穿搭',
      ctaText: '查看当季热销',
      targetCategory: 'T05',
      themeClass: 'banner-theme-slate'
    }
  ];

  var CATEGORY_META = {
    T01: { tagline: 'T恤 · 衬衫 · 羊毛针织', accentClass: 'cat-tone-1', code: 'TOPS' },
    T02: { tagline: '牛仔 · 阔腿西裤 · 灯芯绒', accentClass: 'cat-tone-2', code: 'PANTS' },
    T03: { tagline: '连衣裙 · 百褶裙 · 鱼尾裙', accentClass: 'cat-tone-3', code: 'DRESS' },
    T04: { tagline: '羽绒服 · 双面呢 · 风衣', accentClass: 'cat-tone-4', code: 'COATS' },
    T05: { tagline: '切尔西靴 · 马丁靴 · 跑鞋', accentClass: 'cat-tone-5', code: 'SHOES' },
    T06: { tagline: '羊毛围巾 · 冷帽 · 托特包', accentClass: 'cat-tone-6', code: 'ACC' }
  };

  function getStore() {
    if (root && root.CMStore) return root.CMStore;
    if (typeof require === 'function') {
      try {
        return require('./store.js');
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  function getCatalog() {
    if (root && root.CMCatalog) return root.CMCatalog;
    if (typeof require === 'function') {
      try {
        return require('./catalog.js');
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 页面跳转：优先使用 CMList 的 hash 路由（chunk 2）
  function go(hash) {
    if (root.CMList && typeof root.CMList.navigate === 'function') {
      root.CMList.navigate(hash);
      return;
    }
    if (typeof location !== 'undefined') {
      location.hash = hash;
    }
  }

  function renderProductCard(product, options) {
    var opts = options || {};
    var store = getStore();
    var formatY = store && typeof store.Y === 'function' ? store.Y : function (c) { return '¥' + (c / 100).toFixed(2); };

    var toneIdx = ((parseInt(String(product.id).replace(/\D/g, ''), 10) || 1) % 6) + 1;
    var catMeta = CATEGORY_META[product.categoryId] || { code: 'ITEM' };
    var sizesText = Array.isArray(product.sizes) ? product.sizes.join(' / ') : '';
    var colorsText = Array.isArray(product.colors) ? product.colors.slice(0, 3).join(' · ') : '';

    var badgesHtml = '';
    if (typeof opts.rank === 'number') {
      badgesHtml += '<span class="card-badge badge-rank">TOP ' + opts.rank + '</span>';
    } else {
      if (product.isNew) {
        badgesHtml += '<span class="card-badge badge-new">新品</span>';
      }
      if (product.isHot) {
        badgesHtml += '<span class="card-badge badge-hot">热销</span>';
      }
    }

    return (
      '<article class="product-card" data-product-id="' + escapeHtml(product.id) + '" tabindex="0" role="button" aria-label="' + escapeHtml(product.name) + '">' +
        '<div class="product-thumb thumb-gradient-' + toneIdx + ' thumb-cat-' + escapeHtml(product.categoryId) + '">' +
          '<div class="card-badges">' + badgesHtml + '</div>' +
          '<div class="thumb-center-mark">' +
            '<span class="thumb-cat-code">' + escapeHtml(catMeta.code) + '</span>' +
            '<span class="thumb-prod-id">' + escapeHtml(product.id) + '</span>' +
          '</div>' +
          '<div class="thumb-colors">' + escapeHtml(colorsText) + '</div>' +
        '</div>' +
        '<div class="product-body">' +
          '<h3 class="product-name" title="' + escapeHtml(product.name) + '">' + escapeHtml(product.name) + '</h3>' +
          '<p class="product-desc">' + escapeHtml(product.desc) + '</p>' +
          '<div class="product-price-row">' +
            '<span class="price-current">' + escapeHtml(formatY(product.price)) + '</span>' +
            '<del class="price-original">' + escapeHtml(formatY(product.originalPrice)) + '</del>' +
          '</div>' +
          '<div class="product-meta-row">' +
            '<span class="product-rating" aria-label="评分">★ ' + Number(product.rating).toFixed(1) + '</span>' +
            '<span class="product-sales">已售 ' + Number(product.sales) + ' 件</span>' +
          '</div>' +
          '<div class="product-sizes">尺码：' + escapeHtml(sizesText) + '</div>' +
        '</div>' +
      '</article>'
    );
  }

  var CMHome = {
    _carouselTimer: null,
    _activeSlide: 0,
    _rootEl: null,

    // 供列表页复用的统一商品卡片渲染器
    renderProductCard: renderProductCard,

    _stopCarousel: function () {
      if (this._carouselTimer) {
        clearInterval(this._carouselTimer);
        this._carouselTimer = null;
      }
    },

    _goToSlide: function (el, index) {
      var slides = el.querySelectorAll('.carousel-slide');
      var dots = el.querySelectorAll('.carousel-dot');
      if (!slides.length) return;
      var total = slides.length;
      var next = ((index % total) + total) % total;
      this._activeSlide = next;

      for (var i = 0; i < slides.length; i++) {
        if (i === next) {
          slides[i].classList.add('is-active');
          slides[i].setAttribute('aria-hidden', 'false');
        } else {
          slides[i].classList.remove('is-active');
          slides[i].setAttribute('aria-hidden', 'true');
        }
      }
      for (var j = 0; j < dots.length; j++) {
        if (j === next) {
          dots[j].classList.add('is-active');
          dots[j].setAttribute('aria-selected', 'true');
        } else {
          dots[j].classList.remove('is-active');
          dots[j].setAttribute('aria-selected', 'false');
        }
      }
    },

    _startCarousel: function (el) {
      var self = this;
      this._stopCarousel();
      this._carouselTimer = setInterval(function () {
        self._goToSlide(el, self._activeSlide + 1);
      }, 4500);
    },

    renderFilterResults: function (el, title, products) {
      var panel = el.querySelector('#home-filter-panel');
      if (!panel) return;

      if (!products) {
        panel.hidden = true;
        panel.innerHTML = '';
        return;
      }

      var cardsHtml = '';
      if (products.length === 0) {
        cardsHtml = '<div class="empty-filter-state">暂无匹配“' + escapeHtml(title) + '”的商品，试试搜索“羽绒”、“羊毛”或“牛仔裤”。</div>';
      } else {
        cardsHtml =
          '<div class="product-grid">' +
          products.map(function (p) { return renderProductCard(p); }).join('') +
          '</div>';
      }

      panel.innerHTML =
        '<div class="section-head filter-head">' +
          '<div>' +
            '<h2 class="section-title">' + escapeHtml(title) + '</h2>' +
            '<p class="section-sub">共找到 ' + products.length + ' 件相关商品</p>' +
          '</div>' +
          '<button type="button" class="btn-outline" data-action="clear-filter">返回全部推荐</button>' +
        '</div>' +
        cardsHtml;
      panel.hidden = false;
      if (typeof panel.scrollIntoView === 'function') {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    },

    render: function (el) {
      if (!el) return;
      this._stopCarousel();
      this._rootEl = el;
      this._activeSlide = 0;

      var store = getStore();
      var catalog = getCatalog();
      if (store && (!store.state || !store.state.catalog || !store.state.catalog.products.length)) {
        store.load();
      }

      var categories = catalog ? catalog.categories() : [];
      var newProducts = catalog ? catalog.isNew(8) : [];
      var hotProducts = catalog ? catalog.hot(8) : [];

      // 1. 3 张轮播 Banner
      var slidesHtml = BANNERS.map(function (b, idx) {
        var activeCls = idx === 0 ? ' is-active' : '';
        return (
          '<div class="carousel-slide ' + b.themeClass + activeCls + '" data-slide-index="' + idx + '" aria-hidden="' + (idx === 0 ? 'false' : 'true') + '">' +
            '<div class="slide-content">' +
              '<span class="slide-tag">' + escapeHtml(b.tag) + '</span>' +
              '<h2 class="slide-title">' + escapeHtml(b.title) + '</h2>' +
              '<p class="slide-subtitle">' + escapeHtml(b.subtitle) + '</p>' +
              '<button type="button" class="slide-cta" data-filter-category="' + escapeHtml(b.targetCategory) + '">' +
                escapeHtml(b.ctaText) + ' →' +
              '</button>' +
            '</div>' +
            '<div class="slide-visual" aria-hidden="true">' +
              '<div class="visual-circle visual-circle-lg"></div>' +
              '<div class="visual-circle visual-circle-sm"></div>' +
              '<div class="visual-badge">云裳甄选 · 2026 AW</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      var dotsHtml = BANNERS.map(function (b, idx) {
        var activeCls = idx === 0 ? ' is-active' : '';
        return (
          '<button type="button" class="carousel-dot' + activeCls + '" data-slide-to="' + idx + '" aria-label="切换到第 ' + (idx + 1) + ' 张海报" aria-selected="' + (idx === 0 ? 'true' : 'false') + '"></button>'
        );
      }).join('');

      // 2. 6 个分类入口卡片
      var categoriesHtml = categories.map(function (cat) {
        var meta = CATEGORY_META[cat.categoryId] || { tagline: '精选服饰单品', accentClass: 'cat-tone-1', code: 'CAT' };
        var count = catalog ? catalog.byCategory(cat.categoryId).length : 0;
        return (
          '<button type="button" class="category-card ' + meta.accentClass + '" data-filter-category="' + escapeHtml(cat.categoryId) + '">' +
            '<div class="cat-card-icon">' + escapeHtml(meta.code) + '</div>' +
            '<div class="cat-card-info">' +
              '<div class="cat-card-top">' +
                '<span class="cat-card-name">' + escapeHtml(cat.name) + '</span>' +
                '<span class="cat-card-count">' + count + ' 件</span>' +
              '</div>' +
              '<p class="cat-card-tagline">' + escapeHtml(meta.tagline) + '</p>' +
            '</div>' +
          '</button>'
        );
      }).join('');

      // 3. 新品推荐 (8 件 isNew)
      var newCardsHtml = newProducts.map(function (p) {
        return renderProductCard(p);
      }).join('');

      // 4. 热销排行 (8 件按 sales 降序)
      var hotCardsHtml = hotProducts.map(function (p, i) {
        return renderProductCard(p, { rank: i + 1 });
      }).join('');

      el.innerHTML =
        '<section class="banner-section" aria-label="促销轮播海报">' +
          '<div class="container">' +
            '<div class="carousel" id="home-carousel">' +
              '<div class="carousel-track">' + slidesHtml + '</div>' +
              '<button type="button" class="carousel-arrow arrow-prev" data-carousel-dir="-1" aria-label="上一张">‹</button>' +
              '<button type="button" class="carousel-arrow arrow-next" data-carousel-dir="1" aria-label="下一张">›</button>' +
              '<div class="carousel-dots" role="tablist" aria-label="轮播指示器">' + dotsHtml + '</div>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="home-section filter-section container" id="home-filter-panel" hidden></section>' +

        '<section class="home-section category-entry-section container" aria-label="商品分类入口">' +
          '<div class="section-head">' +
            '<div>' +
              '<h2 class="section-title">分类专区</h2>' +
              '<p class="section-sub">六大核心服饰品类，一站配齐四季衣橱</p>' +
            '</div>' +
          '</div>' +
          '<div class="category-grid">' + categoriesHtml + '</div>' +
        '</section>' +

        '<section class="home-section new-arrivals-section container" id="section-new" aria-label="新品推荐">' +
          '<div class="section-head">' +
            '<div>' +
              '<h2 class="section-title">新品推荐</h2>' +
              '<p class="section-sub">当季上新甄选 · 抢先解锁秋冬穿搭灵感</p>' +
            '</div>' +
            '<span class="section-pill">NEW IN · ' + newProducts.length + ' 款</span>' +
          '</div>' +
          '<div class="product-grid">' + newCardsHtml + '</div>' +
        '</section>' +

        '<section class="home-section hot-ranking-section container" id="section-hot" aria-label="热销排行">' +
          '<div class="section-head">' +
            '<div>' +
              '<h2 class="section-title">热销排行</h2>' +
              '<p class="section-sub">万千衣橱口碑复购 · 实时销量 TOP ' + hotProducts.length + '</p>' +
            '</div>' +
            '<span class="section-pill pill-hot">BEST SELLERS</span>' +
          '</div>' +
          '<div class="product-grid">' + hotCardsHtml + '</div>' +
        '</section>';

      this._bindHomeEvents(el);
      this._startCarousel(el);
    },

    _bindHomeEvents: function (el) {
      var self = this;
      var catalog = getCatalog();

      var carousel = el.querySelector('#home-carousel');
      if (carousel) {
        carousel.addEventListener('mouseenter', function () {
          self._stopCarousel();
        });
        carousel.addEventListener('mouseleave', function () {
          self._startCarousel(el);
        });
      }

      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;

        var dirBtn = target.closest('[data-carousel-dir]');
        if (dirBtn) {
          var delta = parseInt(dirBtn.getAttribute('data-carousel-dir'), 10) || 1;
          self._goToSlide(el, self._activeSlide + delta);
          self._startCarousel(el);
          return;
        }

        var dotBtn = target.closest('[data-slide-to]');
        if (dotBtn) {
          var idx = parseInt(dotBtn.getAttribute('data-slide-to'), 10) || 0;
          self._goToSlide(el, idx);
          self._startCarousel(el);
          return;
        }

        var clearBtn = target.closest('[data-action="clear-filter"]');
        if (clearBtn) {
          self.renderFilterResults(el, '', null);
          self._syncNavHighlight('');
          return;
        }

        // 分类入口卡片 / banner CTA → 跳商品列表页（带上分类筛选）
        var filterCatBtn = target.closest('[data-filter-category]');
        if (filterCatBtn) {
          var catId = filterCatBtn.getAttribute('data-filter-category');
          if (catId) {
            go('#/list?cat=' + encodeURIComponent(catId));
          }
          return;
        }

        // 商品卡片点击 → 跳详情页（替代 chunk 1 的占位提示）
        var card = target.closest('.product-card');
        if (card) {
          var pid = card.getAttribute('data-product-id');
          if (pid) {
            go('#/detail/' + encodeURIComponent(pid));
          }
        }
      });

      el.addEventListener('keydown', function (evt) {
        if (evt.key !== 'Enter' && evt.key !== ' ') return;
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;
        var card = target.closest('.product-card');
        if (card) {
          evt.preventDefault();
          var pid = card.getAttribute('data-product-id');
          if (pid) {
            go('#/detail/' + encodeURIComponent(pid));
          }
        }
      });
    },

    _syncNavHighlight: function (catId) {
      if (typeof document === 'undefined') return;
      var pills = document.querySelectorAll('#category-nav-list .nav-pill');
      for (var i = 0; i < pills.length; i++) {
        var pillCat = pills[i].getAttribute('data-category') || '';
        if (pillCat === catId) {
          pills[i].classList.add('is-active');
        } else {
          pills[i].classList.remove('is-active');
        }
      }
    },

    initPageChrome: function () {
      if (typeof document === 'undefined') return;
      var self = this;
      var store = getStore();
      var catalog = getCatalog();

      if (store) {
        store.load();
        var badge = document.getElementById('cart-count');
        if (badge) {
          // 购物车角标实时显示 CMCart.count()（chunk 3）
          var count = root.CMCart && typeof root.CMCart.count === 'function' ? root.CMCart.count() : 0;
          badge.textContent = String(count);
        }
      }

      var homeEl = document.getElementById('home');
      if (homeEl) {
        this.render(homeEl);
      }

      // 顶部分类导航交互
      var navList = document.getElementById('category-nav-list');
      if (navList && catalog && homeEl) {
        navList.addEventListener('click', function (evt) {
          var pill = evt.target && evt.target.closest ? evt.target.closest('.nav-pill') : null;
          if (!pill) return;
          var catId = pill.getAttribute('data-category') || '';
          self._syncNavHighlight(catId);
          if (!catId) {
            // 首页推荐 → 回首页
            go('#/home');
          } else if (catId === '__all__') {
            // 全部商品 → 不带分类筛选的列表页
            go('#/list');
          } else if (catId === '__cart__') {
            // 购物车入口（chunk 3）
            go('#/cart');
          } else if (catId === '__orders__') {
            // 我的订单入口（chunk 4）
            go('#/orders');
          } else if (catId === '__member__') {
            // 会员中心入口（chunk 5）
            go('#/member');
          } else if (catId === '__coupons__') {
            // 优惠券入口（chunk 5）
            go('#/coupons');
          } else if (catId === '__favorites__') {
            // 我的收藏入口（chunk 6）
            go('#/favorites');
          } else if (catId === '__promos__') {
            // 促销活动入口（chunk 7）
            go('#/promos');
          } else if (catId === '__dashboard__') {
            // 销售看板入口（chunk 7）
            go('#/dashboard');
          } else if (catId === '__roles__') {
            // 角色权限入口（chunk 8）
            go('#/roles');
          } else if (catId === '__audit__') {
            // 操作日志入口（chunk 8）
            go('#/audit');
          } else {
            // 分类导航 → 列表页带上分类筛选
            go('#/list?cat=' + encodeURIComponent(catId));
          }
        });
      }

      // 顶部搜索交互
      var searchForm = document.getElementById('search-form');
      var searchInput = document.getElementById('search-input');
      if (searchForm && searchInput && catalog && homeEl) {
        searchForm.addEventListener('submit', function (evt) {
          evt.preventDefault();
          var kw = searchInput.value.trim();
          if (!kw) {
            go('#/home');
            self._syncNavHighlight('');
            return;
          }
          // 顶部搜索 → 列表页带关键词
          go('#/list?kw=' + encodeURIComponent(kw));
        });
      }

      // 品牌 Logo 返回初始推荐态
      var brandLogo = document.getElementById('brand-logo');
      if (brandLogo && homeEl) {
        brandLogo.addEventListener('click', function (evt) {
          evt.preventDefault();
          if (searchInput) searchInput.value = '';
          self._syncNavHighlight('');
          go('#/home');
        });
      }

      // 顶部购物车按钮 → 购物车页（chunk 3）
      var cartBtn = document.getElementById('cart-btn');
      if (cartBtn) {
        cartBtn.addEventListener('click', function () {
          go('#/cart');
        });
      }
    }
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        CMHome.initPageChrome();
      });
    } else {
      CMHome.initPageChrome();
    }
  }

  root.CMHome = CMHome;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMHome;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
