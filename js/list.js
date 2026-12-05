(function (root) {
  'use strict';

  var SORT_OPTIONS = [
    { value: 'default', label: '综合排序' },
    { value: 'sales', label: '销量优先' },
    { value: 'priceAsc', label: '价格从低到高' },
    { value: 'priceDesc', label: '价格从高到低' },
    { value: 'rating', label: '评分优先' }
  ];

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

  // 元（可带小数）转整数分；空值/非法值返回 null 表示不限
  function yuanToCents(v) {
    if (v === undefined || v === null) return null;
    var s = String(v).trim();
    if (s === '') return null;
    var n = Number(s);
    if (!Number.isFinite(n) || n < 0) return null;
    return Math.round(n * 100);
  }

  function ensureCatalogLoaded() {
    var store = getStore();
    var catalog = getCatalog();
    if (store && catalog) {
      if (!store.state || !store.state.catalog || !store.state.catalog.products.length) {
        store.load();
      }
    }
    return catalog;
  }

  function compareById(a, b) {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  var CMList = {
    _state: {
      categoryId: '',
      keyword: '',
      sort: 'default',
      minPrice: '',
      maxPrice: ''
    },

    /**
     * 纯函数：按条件过滤 + 排序，返回新数组。
     * @param {Object} opts {categoryId, keyword, sort, minPrice, maxPrice}
     *   categoryId: '' | 'T01'...'T06'（空 = 全部分类）
     *   keyword: 名称/描述等关键字（复用 CMCatalog.search）
     *   sort: 'default' | 'sales' | 'priceAsc' | 'priceDesc' | 'rating'
     *   minPrice / maxPrice: 单位元，'' 或 null 表示不限
     */
    filterProducts: function (opts) {
      var catalog = getCatalog();
      if (!catalog) return [];
      var o = opts || {};
      var items = catalog.list();

      // 分类过滤
      if (o.categoryId) {
        items = items.filter(function (p) {
          return p.categoryId === o.categoryId;
        });
      }

      // 关键字过滤（复用 CMCatalog.search 的口径）
      var kw = o.keyword === undefined || o.keyword === null ? '' : String(o.keyword).trim();
      if (kw) {
        var searched = catalog.search(kw);
        var idSet = Object.create(null);
        for (var i = 0; i < searched.length; i++) {
          idSet[searched[i].id] = true;
        }
        items = items.filter(function (p) {
          return Boolean(idSet[p.id]);
        });
      }

      // 价格区间过滤（元 -> 分）
      var minCents = yuanToCents(o.minPrice);
      var maxCents = yuanToCents(o.maxPrice);
      if (minCents !== null) {
        items = items.filter(function (p) {
          return p.price >= minCents;
        });
      }
      if (maxCents !== null) {
        items = items.filter(function (p) {
          return p.price <= maxCents;
        });
      }

      // 排序（稳定：同值按 id 兜底）
      var sort = o.sort || 'default';
      var sorted = items.slice().sort(function (a, b) {
        if (sort === 'priceAsc') {
          if (a.price !== b.price) return a.price - b.price;
          return compareById(a, b);
        }
        if (sort === 'priceDesc') {
          if (a.price !== b.price) return b.price - a.price;
          return compareById(a, b);
        }
        if (sort === 'sales') {
          if (a.sales !== b.sales) return b.sales - a.sales;
          return compareById(a, b);
        }
        if (sort === 'rating') {
          if (a.rating !== b.rating) return b.rating - a.rating;
          if (a.sales !== b.sales) return b.sales - a.sales;
          return compareById(a, b);
        }
        // default 综合：热销 > 新品 > 销量
        var hotDiff = (b.isHot ? 1 : 0) - (a.isHot ? 1 : 0);
        if (hotDiff !== 0) return hotDiff;
        var newDiff = (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0);
        if (newDiff !== 0) return newDiff;
        if (a.sales !== b.sales) return b.sales - a.sales;
        return compareById(a, b);
      });

      return sorted;
    },

    navigate: function (hash) {
      if (typeof location === 'undefined') return;
      if (location.hash === hash) {
        this.route();
      } else {
        location.hash = hash;
      }
    },

    // 简易 hash 路由：#/home | #/list?cat=&kw=&sort=&min=&max= | #/detail/<id>
    parseHash: function () {
      var h = (typeof location !== 'undefined' && location.hash) || '';
      if (h.indexOf('#/list') === 0) {
        var qs = h.slice('#/list'.length);
        if (qs.charAt(0) === '?') qs = qs.slice(1);
        var params = {};
        if (qs) {
          var pairs = qs.split('&');
          for (var i = 0; i < pairs.length; i++) {
            var kv = pairs[i].split('=');
            if (kv[0]) {
              params[decodeURIComponent(kv[0])] = kv.length > 1 ? decodeURIComponent(kv[1]) : '';
            }
          }
        }
        return {
          page: 'list',
          categoryId: params.cat || '',
          keyword: params.kw || '',
          sort: params.sort || 'default',
          minPrice: params.min || '',
          maxPrice: params.max || ''
        };
      }
      if (h.indexOf('#/cart') === 0) {
        return { page: 'cart' };
      }
      if (h.indexOf('#/checkout') === 0) {
        return { page: 'checkout' };
      }
      if (h.indexOf('#/orders/') === 0) {
        return { page: 'order-detail', orderId: decodeURIComponent(h.slice('#/orders/'.length)) };
      }
      if (h.indexOf('#/orders') === 0) {
        return { page: 'orders' };
      }
      if (h.indexOf('#/returns') === 0) {
        return { page: 'returns' };
      }
      if (h.indexOf('#/member') === 0) {
        return { page: 'member' };
      }
      if (h.indexOf('#/coupons') === 0) {
        return { page: 'coupons' };
      }
      if (h.indexOf('#/favorites') === 0) {
        return { page: 'favorites' };
      }
      if (h.indexOf('#/promos') === 0) {
        return { page: 'promos' };
      }
      if (h.indexOf('#/dashboard') === 0) {
        return { page: 'dashboard' };
      }
      if (h.indexOf('#/roles') === 0) {
        return { page: 'roles' };
      }
      if (h.indexOf('#/audit') === 0) {
        return { page: 'audit' };
      }
      if (h.indexOf('#/detail/') === 0) {
        return { page: 'detail', productId: decodeURIComponent(h.slice('#/detail/'.length)) };
      }
      return { page: 'home' };
    },

    route: function () {
      if (typeof document === 'undefined') return;
      var parsed = this.parseHash();
      var homeEl = document.getElementById('home');
      var listEl = document.getElementById('list');
      var detailEl = document.getElementById('detail');
      var cartEl = document.getElementById('cart');
      var checkoutEl = document.getElementById('checkout');
      var ordersEl = document.getElementById('orders');
      var orderDetailEl = document.getElementById('order-detail');
      var returnsEl = document.getElementById('returns');
      var favoritesEl = document.getElementById('favorites');
      var promosEl = document.getElementById('promos');
      var dashboardEl = document.getElementById('dashboard');
      var rolesEl = document.getElementById('roles');
      var auditEl = document.getElementById('audit');
      var memberEl = document.getElementById('member');
      var couponsEl = document.getElementById('coupons');

      if (homeEl) homeEl.hidden = parsed.page !== 'home';
      if (listEl) listEl.hidden = parsed.page !== 'list';
      if (detailEl) detailEl.hidden = parsed.page !== 'detail';
      if (cartEl) cartEl.hidden = parsed.page !== 'cart';
      if (checkoutEl) checkoutEl.hidden = parsed.page !== 'checkout';
      if (ordersEl) ordersEl.hidden = parsed.page !== 'orders';
      if (orderDetailEl) orderDetailEl.hidden = parsed.page !== 'order-detail';
      if (returnsEl) returnsEl.hidden = parsed.page !== 'returns';
      if (favoritesEl) favoritesEl.hidden = parsed.page !== 'favorites';
      if (promosEl) promosEl.hidden = parsed.page !== 'promos';
      if (dashboardEl) dashboardEl.hidden = parsed.page !== 'dashboard';
      if (rolesEl) rolesEl.hidden = parsed.page !== 'roles';
      if (auditEl) auditEl.hidden = parsed.page !== 'audit';
      if (memberEl) memberEl.hidden = parsed.page !== 'member';
      if (couponsEl) couponsEl.hidden = parsed.page !== 'coupons';

      if (parsed.page === 'list' && listEl) {
        this.render(listEl, {
          categoryId: parsed.categoryId,
          keyword: parsed.keyword,
          sort: parsed.sort,
          minPrice: parsed.minPrice,
          maxPrice: parsed.maxPrice
        });
      } else if (parsed.page === 'detail' && detailEl && root.CMDetail) {
        root.CMDetail.render(detailEl, parsed.productId);
      } else if (parsed.page === 'cart' && cartEl && root.CMCart) {
        root.CMCart.render(cartEl);
      } else if (parsed.page === 'checkout' && checkoutEl && root.CMCheckout) {
        root.CMCheckout.render(checkoutEl);
      } else if (parsed.page === 'orders' && ordersEl && root.CMOrders) {
        root.CMOrders.renderList(ordersEl, '');
      } else if (parsed.page === 'order-detail' && orderDetailEl && root.CMOrders) {
        root.CMOrders.renderDetail(orderDetailEl, parsed.orderId);
      } else if (parsed.page === 'returns' && returnsEl && root.CMReturns) {
        root.CMReturns.renderReturns(returnsEl);
      } else if (parsed.page === 'member' && memberEl && root.CMMember) {
        root.CMMember.renderMember(memberEl);
      } else if (parsed.page === 'coupons' && couponsEl && root.CMCoupon) {
        root.CMCoupon.renderCoupons(couponsEl);
      } else if (parsed.page === 'favorites' && favoritesEl && root.CMFavorite) {
        root.CMFavorite.renderFavorites(favoritesEl);
      } else if (parsed.page === 'promos' && promosEl && root.CMPromo) {
        root.CMPromo.renderPromos(promosEl);
      } else if (parsed.page === 'dashboard' && dashboardEl && root.CMDashboard) {
        root.CMDashboard.renderDashboard(dashboardEl);
      } else if (parsed.page === 'roles' && rolesEl && root.CMRoles) {
        root.CMRoles.renderRoles(rolesEl);
      } else if (parsed.page === 'audit' && auditEl && root.CMAudit) {
        root.CMAudit.renderAudit(auditEl);
      }

      // 顶部导航高亮同步
      if (root.CMHome && typeof root.CMHome._syncNavHighlight === 'function') {
        if (parsed.page === 'list') {
          root.CMHome._syncNavHighlight(parsed.categoryId || '__all__');
        } else if (parsed.page === 'home') {
          root.CMHome._syncNavHighlight('');
        } else if (parsed.page === 'cart') {
          root.CMHome._syncNavHighlight('__cart__');
        } else if (parsed.page === 'orders' || parsed.page === 'order-detail' || parsed.page === 'returns') {
          root.CMHome._syncNavHighlight('__orders__');
        } else if (parsed.page === 'member') {
          root.CMHome._syncNavHighlight('__member__');
        } else if (parsed.page === 'coupons') {
          root.CMHome._syncNavHighlight('__coupons__');
        } else if (parsed.page === 'favorites') {
          root.CMHome._syncNavHighlight('__favorites__');
        } else if (parsed.page === 'promos') {
          root.CMHome._syncNavHighlight('__promos__');
        } else if (parsed.page === 'dashboard') {
          root.CMHome._syncNavHighlight('__dashboard__');
        } else if (parsed.page === 'roles') {
          root.CMHome._syncNavHighlight('__roles__');
        } else if (parsed.page === 'audit') {
          root.CMHome._syncNavHighlight('__audit__');
        }
      }

      if (typeof window !== 'undefined') {
        window.scrollTo(0, 0);
      }
    },

    render: function (el, opts) {
      if (!el) return;
      var catalog = ensureCatalogLoaded();
      var o = opts || {};
      this._state = {
        categoryId: o.categoryId || '',
        keyword: o.keyword || '',
        sort: o.sort || 'default',
        minPrice: o.minPrice === undefined || o.minPrice === null ? '' : String(o.minPrice),
        maxPrice: o.maxPrice === undefined || o.maxPrice === null ? '' : String(o.maxPrice)
      };

      var st = this._state;

      // 分类 Tab：全部 + 6 个分类
      var tabsHtml = '<button type="button" class="list-tab' + (st.categoryId ? '' : ' is-active') + '" data-list-cat="">全部</button>';
      var cats = catalog ? catalog.categories() : [];
      for (var i = 0; i < cats.length; i++) {
        var c = cats[i];
        var activeCls = st.categoryId === c.categoryId ? ' is-active' : '';
        tabsHtml +=
          '<button type="button" class="list-tab' + activeCls + '" data-list-cat="' + escapeHtml(c.categoryId) + '">' +
          escapeHtml(c.name) +
          '</button>';
      }

      var sortOptionsHtml = SORT_OPTIONS.map(function (s) {
        var sel = st.sort === s.value ? ' selected' : '';
        return '<option value="' + s.value + '"' + sel + '>' + escapeHtml(s.label) + '</option>';
      }).join('');

      el.innerHTML =
        '<section class="list-page">' +
          '<div class="list-head">' +
            '<h1 class="list-title">' + (st.keyword ? '搜索：' + escapeHtml(st.keyword) : st.categoryId ? this._catName(st.categoryId) : '全部商品') + '</h1>' +
            '<p class="list-subtitle">甄选好物 · 支持分类、关键词、价格区间与排序组合筛选</p>' +
          '</div>' +
          '<div class="list-toolbar">' +
            '<div class="list-tabs" id="list-tabs">' + tabsHtml + '</div>' +
            '<div class="list-controls">' +
              '<input type="search" id="list-keyword" class="list-keyword-input" placeholder="站内搜索：羽绒 / 羊毛 / 牛仔…" value="' + escapeHtml(st.keyword) + '" aria-label="列表内搜索">' +
              '<select id="list-sort" class="list-sort-select" aria-label="排序方式">' + sortOptionsHtml + '</select>' +
              '<div class="price-range">' +
                '<input type="number" id="list-min-price" class="price-input" min="0" placeholder="最低价" value="' + escapeHtml(st.minPrice) + '" aria-label="最低价格（元）">' +
                '<span class="price-range-sep">—</span>' +
                '<input type="number" id="list-max-price" class="price-input" min="0" placeholder="最高价" value="' + escapeHtml(st.maxPrice) + '" aria-label="最高价格（元）">' +
                '<button type="button" class="price-apply-btn" data-action="apply-price">确定</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="list-result-head" id="list-result-head"></div>' +
          '<div class="list-results" id="list-results"></div>' +
        '</section>';

      this._renderResults(el);
      this._bindEvents(el);
    },

    _catName: function (catId) {
      var catalog = getCatalog();
      if (!catalog) return catId;
      var cats = catalog.categories();
      for (var i = 0; i < cats.length; i++) {
        if (cats[i].categoryId === catId) return cats[i].name;
      }
      return catId;
    },

    _renderResults: function (el) {
      var panel = el.querySelector ? el.querySelector('#list-results') : null;
      var head = el.querySelector ? el.querySelector('#list-result-head') : null;
      var st = this._state;

      var items = this.filterProducts({
        categoryId: st.categoryId,
        keyword: st.keyword,
        sort: st.sort,
        minPrice: st.minPrice,
        maxPrice: st.maxPrice
      });

      if (head) {
        var filterDesc = [];
        if (st.keyword) filterDesc.push('关键词“' + escapeHtml(st.keyword) + '”');
        if (st.categoryId) filterDesc.push('分类「' + escapeHtml(this._catName(st.categoryId)) + '」');
        if (yuanToCents(st.minPrice) !== null) filterDesc.push('≥ ' + escapeHtml(st.minPrice) + ' 元');
        if (yuanToCents(st.maxPrice) !== null) filterDesc.push('≤ ' + escapeHtml(st.maxPrice) + ' 元');
        head.innerHTML =
          '<span class="result-count">共 <strong>' + items.length + '</strong> 件商品</span>' +
          (filterDesc.length ? '<span class="result-filter-desc">当前条件：' + filterDesc.join(' · ') + '</span>' : '') +
          '<button type="button" class="btn-outline" data-action="clear-all">清空筛选</button>';
      }

      if (!panel) return;
      if (items.length === 0) {
        panel.innerHTML =
          '<div class="empty-filter-state">没有找到符合条件的商品，试试调整关键词或价格区间，或' +
          '<button type="button" class="link-btn" data-action="clear-all">清空筛选</button>。</div>';
        return;
      }
      var home = root.CMHome;
      var cardRenderer = home && typeof home.renderProductCard === 'function'
        ? function (p) { return home.renderProductCard(p); }
        : function (p) {
            return '<article class="product-card" data-product-id="' + escapeHtml(p.id) + '">' + escapeHtml(p.name) + '</article>';
          };
      panel.innerHTML = '<div class="product-grid">' + items.map(cardRenderer).join('') + '</div>';
    },

    _bindEvents: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmListBound) return;
      el._cmListBound = true;

      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;

        var tab = target.closest('[data-list-cat]');
        if (tab) {
          self._state.categoryId = tab.getAttribute('data-list-cat') || '';
          var tabs = el.querySelectorAll('.list-tab');
          for (var i = 0; i < tabs.length; i++) {
            if (tabs[i] === tab) {
              tabs[i].classList.add('is-active');
            } else {
              tabs[i].classList.remove('is-active');
            }
          }
          self._renderResults(el);
          return;
        }

        var clearBtn = target.closest('[data-action="clear-all"]');
        if (clearBtn) {
          self._state = { categoryId: '', keyword: '', sort: 'default', minPrice: '', maxPrice: '' };
          self.render(el, self._state);
          return;
        }

        var priceBtn = target.closest('[data-action="apply-price"]');
        if (priceBtn) {
          var minInput = el.querySelector('#list-min-price');
          var maxInput = el.querySelector('#list-max-price');
          self._state.minPrice = minInput ? minInput.value.trim() : '';
          self._state.maxPrice = maxInput ? maxInput.value.trim() : '';
          self._renderResults(el);
          return;
        }

        // 商品卡片点击 → 详情页
        var card = target.closest('.product-card');
        if (card) {
          var pid = card.getAttribute('data-product-id');
          if (pid) {
            self.navigate('#/detail/' + encodeURIComponent(pid));
          }
        }
      });

      // 关键字回车搜索
      el.addEventListener('keydown', function (evt) {
        if (evt.key !== 'Enter') return;
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;
        if (target.id === 'list-keyword') {
          evt.preventDefault();
          self._state.keyword = target.value.trim();
          self._renderResults(el);
        } else if (target.classList && target.classList.contains('price-input')) {
          evt.preventDefault();
          self._state.minPrice = (el.querySelector('#list-min-price') || {}).value || '';
          self._state.maxPrice = (el.querySelector('#list-max-price') || {}).value || '';
          self._renderResults(el);
        }
      });

      // 排序下拉
      el.addEventListener('change', function (evt) {
        var target = evt.target;
        if (!target || !target.id) return;
        if (target.id === 'list-sort') {
          self._state.sort = target.value;
          self._renderResults(el);
        }
      });
    },

    initRouter: function () {
      if (typeof window === 'undefined' || typeof document === 'undefined') return;
      var self = this;
      window.addEventListener('hashchange', function () {
        self.route();
      });
      this.route();
    }
  };

  root.CMList = CMList;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        CMList.initRouter();
      });
    } else {
      CMList.initRouter();
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMList;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
