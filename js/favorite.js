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

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtTime(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso);
      var pad = function (n) { return String(n).length < 2 ? '0' + n : String(n); };
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
        pad(d.getHours()) + ':' + pad(d.getMinutes());
    } catch (_) {
      return String(iso);
    }
  }

  function ensureLoaded() {
    var store = getStore();
    if (store && (!store.state || !store.state.catalog || !store.state.catalog.products.length)) {
      store.load();
    }
  }

  var CMFavorite = {
    /**
     * 收藏/取消收藏：已收藏则取消，未收藏则加上。
     * @returns {ok, favored} | {ok:false, reason}
     */
    toggle: function (memberId, productId) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var member = getMember() ? getMember().getById(memberId) : null;
      if (!member) return { ok: false, reason: '会员不存在' };
      var catalog = getCatalog();
      var product = catalog ? catalog.getById(productId) : null;
      if (!product) return { ok: false, reason: '商品不存在' };

      var favorites = Array.isArray(store.state.favorites) ? store.state.favorites : (store.state.favorites = []);
      var idx = -1;
      for (var i = 0; i < favorites.length; i++) {
        if (favorites[i] && favorites[i].memberId === member.id && favorites[i].productId === product.id) {
          idx = i;
          break;
        }
      }
      var favored;
      if (idx >= 0) {
        favorites.splice(idx, 1);
        favored = false;
      } else {
        favorites.push({
          memberId: member.id,
          productId: product.id,
          createdAt: new Date().toISOString()
        });
        favored = true;
      }
      store.save();
      return { ok: true, favored: favored };
    },

    isFavored: function (memberId, productId) {
      var store = getStore();
      if (!store) return false;
      ensureLoaded();
      var favorites = Array.isArray(store.state.favorites) ? store.state.favorites : [];
      for (var i = 0; i < favorites.length; i++) {
        if (favorites[i] && favorites[i].memberId === memberId && favorites[i].productId === productId) {
          return true;
        }
      }
      return false;
    },

    /** 该会员收藏的商品对象数组，按收藏时间倒序 */
    list: function (memberId) {
      var store = getStore();
      var catalog = getCatalog();
      if (!store || !catalog) return [];
      ensureLoaded();
      var favorites = Array.isArray(store.state.favorites) ? store.state.favorites : [];
      return favorites
        .filter(function (f) {
          return f && f.memberId === memberId && catalog.getById(f.productId);
        })
        .sort(function (a, b) {
          return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        })
        .map(function (f) {
          return catalog.getById(f.productId);
        });
    },

    count: function (memberId) {
      return this.list(memberId).length;
    },

    // ---------- 我的收藏页 ----------

    renderFavorites: function (el) {
      if (!el) return;
      ensureLoaded();
      var self = this;
      var member = getMember() ? getMember().getCurrent() : null;

      if (!member) {
        el.innerHTML =
          '<section class="favorites-page">' +
            '<div class="cart-empty">' +
              '<div class="cart-empty-mark">藏</div>' +
              '<p class="cart-empty-text">请先在会员中心选择当前会员，再查看我的收藏</p>' +
              '<div class="cart-empty-actions">' +
                '<button type="button" class="btn-primary" data-action="go-member">去会员中心</button>' +
              '</div>' +
            '</div>' +
          '</section>';
        this._bindEvents(el);
        return;
      }

      var items = this.list(member.id);

      var bodyHtml;
      if (!items.length) {
        bodyHtml =
          '<div class="cart-empty">' +
            '<div class="cart-empty-mark">空</div>' +
            '<p class="cart-empty-text">还没有收藏，去逛逛吧</p>' +
            '<div class="cart-empty-actions">' +
              '<button type="button" class="btn-primary" data-action="go-home">回首页</button>' +
              '<button type="button" class="btn-outline" data-action="go-list">去逛逛</button>' +
            '</div>' +
          '</div>';
      } else {
        var home = root.CMHome;
        var cardRenderer = home && typeof home.renderProductCard === 'function'
          ? function (p) { return home.renderProductCard(p); }
          : function (p) {
              return '<article class="product-card" data-product-id="' + escapeHtml(p.id) + '">' + escapeHtml(p.name) + '</article>';
            };
        bodyHtml =
          '<div class="fav-grid">' +
          items.map(function (p) {
            return (
              '<div class="fav-card-wrap" data-product-id="' + escapeHtml(p.id) + '">' +
                cardRenderer(p) +
                '<div class="fav-card-actions">' +
                  '<button type="button" class="btn-outline" data-action="unfav" data-product-id="' + escapeHtml(p.id) + '">取消收藏</button>' +
                  '<button type="button" class="btn-primary" data-action="view" data-product-id="' + escapeHtml(p.id) + '">去看看</button>' +
                '</div>' +
              '</div>'
            );
          }).join('') +
          '</div>';
      }

      el.innerHTML =
        '<section class="favorites-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">我的收藏</h1>' +
            '<p class="cart-subtitle">当前会员：' + escapeHtml(member.name) + '（' + escapeHtml(member.id) + '）· 共 ' + items.length + ' 件</p>' +
          '</div>' +
          bodyHtml +
        '</section>';

      this._bindEvents(el);
    },

    _go: function (hash) {
      if (root.CMList && typeof root.CMList.navigate === 'function') {
        root.CMList.navigate(hash);
        return;
      }
      if (typeof location !== 'undefined') {
        location.hash = hash;
      }
    },

    _bindEvents: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmFavoriteBound) return;
      el._cmFavoriteBound = true;

      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;

        var actionEl = target.closest('[data-action]');
        if (actionEl) {
          var act = actionEl.getAttribute('data-action');
          if (act === 'go-home') {
            evt.preventDefault();
            self._go('#/home');
            return;
          }
          if (act === 'go-list') {
            evt.preventDefault();
            self._go('#/list');
            return;
          }
          if (act === 'go-member') {
            evt.preventDefault();
            self._go('#/member');
            return;
          }
          if (act === 'unfav') {
            evt.preventDefault();
            var member = getMember() ? getMember().getCurrent() : null;
            if (member) {
              self.toggle(member.id, actionEl.getAttribute('data-product-id'));
              self.renderFavorites(el);
            }
            return;
          }
          if (act === 'view') {
            evt.preventDefault();
            self._go('#/detail/' + actionEl.getAttribute('data-product-id'));
            return;
          }
        }

        // 点击商品卡片 → 详情页
        var card = target.closest('.product-card');
        if (card) {
          evt.preventDefault();
          self._go('#/detail/' + card.getAttribute('data-product-id'));
        }
      });
    }
  };

  root.CMFavorite = CMFavorite;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMFavorite;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
