(function (root) {
  'use strict';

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

  function getMember() {
    if (root && root.CMMember) return root.CMMember;
    if (typeof require === 'function') {
      try {
        return require('./member.js');
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  function getFavorite() {
    if (root && root.CMFavorite) return root.CMFavorite;
    if (typeof require === 'function') {
      try {
        return require('./favorite.js');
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

  function formatY(cents) {
    var store = getStore();
    if (store && typeof store.Y === 'function') return store.Y(cents);
    return '¥' + (cents / 100).toFixed(2);
  }

  function ensureLoaded() {
    var store = getStore();
    if (store && (!store.state || !store.state.catalog || !store.state.catalog.products.length)) {
      store.load();
    }
  }

  var CMDetail = {
    /**
     * 返回 { product, sizes, colors }；id 不存在时返回 null。
     */
    getDetail: function (productId) {
      var catalog = getCatalog();
      if (!catalog) return null;
      ensureLoaded();
      var product = catalog.getById(productId);
      if (!product) return null;
      return {
        product: product,
        sizes: Array.isArray(product.sizes) ? product.sizes.slice() : [],
        colors: Array.isArray(product.colors) ? product.colors.slice() : []
      };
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

    render: function (el, productId) {
      if (!el) return;
      var data = this.getDetail(productId);

      // 商品不存在
      if (!data) {
        el.innerHTML =
          '<section class="detail-page">' +
            '<div class="detail-notfound">' +
              '<div class="notfound-mark">404</div>' +
              '<h1 class="notfound-title">商品不存在</h1>' +
              '<p class="notfound-sub">该商品可能已下架或链接有误，去逛逛其他甄选好物吧。</p>' +
              '<button type="button" class="btn-primary" data-action="back-home">返回首页</button>' +
            '</div>' +
          '</section>';
        this._bindNotFound(el);
        return;
      }

      var p = data.product;
      var catName = this._catName(p.categoryId);
      var toneIdx = ((parseInt(String(p.id).replace(/\D/g, ''), 10) || 1) % 6) + 1;

      var sizesHtml = data.sizes.map(function (s, i) {
        return (
          '<button type="button" class="option-chip size-chip' + (i === 0 ? ' is-selected' : '') + '" data-size="' + escapeHtml(s) + '">' +
          escapeHtml(s) +
          '</button>'
        );
      }).join('');

      var colorsHtml = data.colors.map(function (c, i) {
        return (
          '<button type="button" class="option-chip color-chip' + (i === 0 ? ' is-selected' : '') + '" data-color="' + escapeHtml(c) + '">' +
          escapeHtml(c) +
          '</button>'
        );
      }).join('');

      var stockHtml = p.stock <= 5
        ? '<span class="stock-warning">仅剩 ' + p.stock + ' 件</span>'
        : '<span class="stock-normal">库存 ' + p.stock + ' 件</span>';

      // 收藏按钮（chunk 6）：当前会员为 state.currentMemberId
      var memberMod = getMember();
      var favMod = getFavorite();
      var curMember = memberMod ? memberMod.getCurrent() : null;
      var favored = curMember && favMod ? favMod.isFavored(curMember.id, p.id) : false;
      var favBtnHtml = curMember
        ? '<button type="button" class="fav-btn' + (favored ? ' is-favored' : '') + '" data-action="toggle-fav">' +
          (favored ? '♥ 已收藏' : '♡ 收藏') + '</button>'
        : '';

      el.innerHTML =
        '<section class="detail-page" data-product-id="' + escapeHtml(p.id) + '">' +
          '<nav class="detail-crumb" aria-label="面包屑">' +
            '<a href="#/home" data-action="back-home" class="crumb-link">首页</a>' +
            '<span class="crumb-sep">/</span>' +
            '<a href="#/list?cat=' + escapeHtml(p.categoryId) + '" class="crumb-link">' + escapeHtml(catName) + '</a>' +
            '<span class="crumb-sep">/</span>' +
            '<span class="crumb-current">' + escapeHtml(p.name) + '</span>' +
          '</nav>' +
          '<div class="detail-layout">' +
            '<div class="detail-gallery">' +
              '<div class="detail-thumb thumb-gradient-' + toneIdx + ' thumb-cat-' + escapeHtml(p.categoryId) + '">' +
                '<div class="detail-thumb-mark">' +
                  '<span class="thumb-cat-code">YUNSHANG</span>' +
                  '<span class="thumb-prod-id">' + escapeHtml(p.id) + '</span>' +
                '</div>' +
                '<div class="thumb-colors">' + escapeHtml(Array.isArray(p.colors) ? p.colors.join(' · ') : '') + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="detail-info">' +
              '<h1 class="detail-name">' + escapeHtml(p.name) + '</h1>' +
              '<p class="detail-desc">' + escapeHtml(p.desc) + '</p>' +
              '<div class="detail-price-row">' +
                '<span class="price-current detail-price-current">' + escapeHtml(formatY(p.price)) + '</span>' +
                '<del class="price-original">' + escapeHtml(formatY(p.originalPrice)) + '</del>' +
              '</div>' +
              '<div class="detail-meta-row">' +
                '<span class="product-rating">★ ' + Number(p.rating).toFixed(1) + '</span>' +
                '<span class="product-sales">已售 ' + p.sales + ' 件</span>' +
                stockHtml +
              '</div>' +
              '<div class="detail-option-group">' +
                '<span class="option-label">尺码</span>' +
                '<div class="option-chips" id="detail-sizes">' + sizesHtml + '</div>' +
              '</div>' +
              '<div class="detail-option-group">' +
                '<span class="option-label">颜色</span>' +
                '<div class="option-chips" id="detail-colors">' + colorsHtml + '</div>' +
              '</div>' +
              '<div class="detail-actions">' +
                '<button type="button" class="btn-cart" data-action="add-cart">加入购物车</button>' +
                '<button type="button" class="btn-buy" data-action="buy-now">立即购买</button>' +
              '</div>' +
              '<div class="detail-fav-row">' + favBtnHtml + '</div>' +
              '<div class="detail-inline-notice" id="detail-inline-notice" hidden></div>' +
            '</div>' +
          '</div>' +
          '<div class="detail-reviews" id="detail-reviews"></div>' +
        '</section>';

      this._bindEvents(el);

      // 接入评价区（chunk 6）
      var reviewsMount = el.querySelector ? el.querySelector('#detail-reviews') : null;
      if (reviewsMount && root.CMReview && typeof root.CMReview.renderReviews === 'function') {
        root.CMReview.renderReviews(reviewsMount, p.id);
      }
    },

    _bindNotFound: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmDetailNotFoundBound) return;
      el._cmDetailNotFoundBound = true;
      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;
        if (target.closest('[data-action="back-home"]')) {
          evt.preventDefault();
          if (root.CMList && typeof root.CMList.navigate === 'function') {
            root.CMList.navigate('#/home');
          } else if (typeof location !== 'undefined') {
            location.hash = '#/home';
          }
        }
      });
      void self;
    },

    _bindEvents: function (el) {
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmDetailBound) return;
      el._cmDetailBound = true;
      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;

        // 尺码 / 颜色点选（组内互斥，默认第一个由初始渲染保证）
        var chip = target.closest('.option-chip');
        if (chip) {
          var group = chip.closest('.option-chips');
          if (group) {
            var chips = group.querySelectorAll('.option-chip');
            for (var i = 0; i < chips.length; i++) {
              if (chips[i] === chip) {
                chips[i].classList.add('is-selected');
              } else {
                chips[i].classList.remove('is-selected');
              }
            }
          }
          return;
        }

        // 收藏 / 取消收藏（chunk 6）：调用 CMFavorite.toggle
        var favBtn = target.closest('[data-action="toggle-fav"]');
        if (favBtn) {
          evt.preventDefault();
          var favMod = getFavorite();
          var memberMod = getMember();
          var cur = memberMod ? memberMod.getCurrent() : null;
          var favNotice = el.querySelector('#detail-inline-notice');
          if (!favMod || typeof favMod.toggle !== 'function') {
            if (favNotice) { favNotice.textContent = '收藏模块未加载'; favNotice.hidden = false; }
            return;
          }
          if (!cur) {
            if (favNotice) { favNotice.textContent = '请先在会员中心选择当前会员'; favNotice.hidden = false; }
            return;
          }
          var favSec = target.closest('.detail-page') || el;
          var favPid = favSec.getAttribute('data-product-id');
          var favRes = favMod.toggle(cur.id, favPid);
          if (favRes && favRes.ok) {
            favBtn.classList.toggle('is-favored', favRes.favored);
            favBtn.textContent = favRes.favored ? '♥ 已收藏' : '♡ 收藏';
            if (favNotice) {
              favNotice.textContent = favRes.favored ? '已加入收藏' : '已取消收藏';
              favNotice.hidden = false;
            }
          } else if (favNotice) {
            favNotice.textContent = (favRes && favRes.reason) || '操作失败';
            favNotice.hidden = false;
          }
          return;
        }

        // 加入购物车 / 立即购买：真正调用 CMCart（chunk 3）
        var cartBtnClicked = target.closest('[data-action="add-cart"]');
        var buyBtnClicked = target.closest('[data-action="buy-now"]');
        if (cartBtnClicked || buyBtnClicked) {
          var cartMod = root.CMCart;
          var notice = el.querySelector('#detail-inline-notice');
          if (!cartMod || typeof cartMod.add !== 'function') {
            if (notice) {
              notice.textContent = '购物车模块未加载';
              notice.hidden = false;
            }
            return;
          }

          var sec = target.closest('.detail-page') || el;
          var pid = sec.getAttribute('data-product-id');
          var sizeSel = el.querySelector('#detail-sizes .option-chip.is-selected');
          var colorSel = el.querySelector('#detail-colors .option-chip.is-selected');
          var addRes = cartMod.add(pid, {
            size: sizeSel ? sizeSel.getAttribute('data-size') : undefined,
            color: colorSel ? colorSel.getAttribute('data-color') : undefined,
            qty: 1
          });

          if (notice) {
            if (addRes && addRes.ok) {
              notice.textContent = addRes.message || '已加入购物车';
            } else {
              notice.textContent = (addRes && addRes.reason) || '加入购物车失败';
            }
            notice.hidden = false;
          }

          // 立即购买：加购成功后直接进结算页
          if (buyBtnClicked && addRes && addRes.ok) {
            if (root.CMList && typeof root.CMList.navigate === 'function') {
              root.CMList.navigate('#/checkout');
            } else if (typeof location !== 'undefined') {
              location.hash = '#/checkout';
            }
          }
        }
      });
    }
  };

  root.CMDetail = CMDetail;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMDetail;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
