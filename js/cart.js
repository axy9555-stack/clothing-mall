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

  function sameLine(line, productId, size, color) {
    return (
      line.productId === productId &&
      (line.size || '') === (size || '') &&
      (line.color || '') === (color || '')
    );
  }

  var CMCart = {
    /**
     * 加入购物车。同一商品 + 尺码 + 颜色合并为一项。
     * @returns {ok, reason?, message?, item?, truncated?}
     */
    add: function (productId, opts) {
      var catalog = getCatalog();
      var store = getStore();
      if (!catalog || !store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();

      var o = opts || {};
      var product = catalog.getById(productId);
      if (!product) {
        return { ok: false, reason: '商品不存在' };
      }
      if (!Number.isInteger(product.stock) || product.stock <= 0) {
        return { ok: false, reason: '商品已下架或库存不足' };
      }

      var qty = o.qty === undefined || o.qty === null || o.qty === '' ? 1 : Number(o.qty);
      if (!Number.isFinite(qty) || Math.floor(qty) !== qty || qty <= 0) {
        return { ok: false, reason: '购买数量无效，需为正整数' };
      }

      var size = o.size !== undefined && o.size !== null && o.size !== ''
        ? String(o.size)
        : (Array.isArray(product.sizes) && product.sizes.length ? String(product.sizes[0]) : '');
      var color = o.color !== undefined && o.color !== null && o.color !== ''
        ? String(o.color)
        : (Array.isArray(product.colors) && product.colors.length ? String(product.colors[0]) : '');

      var cart = Array.isArray(store.state.cart) ? store.state.cart : (store.state.cart = []);

      var line = null;
      for (var i = 0; i < cart.length; i++) {
        if (sameLine(cart[i], product.id, size, color)) {
          line = cart[i];
          break;
        }
      }

      var result = { ok: true, truncated: false };
      if (line) {
        var merged = line.qty + qty;
        if (merged > product.stock) {
          line.qty = product.stock;
          result.truncated = true;
          result.message = '库存不足，已按库存截断为 ' + product.stock + ' 件';
        } else {
          line.qty = merged;
        }
      } else {
        var initialQty = qty > product.stock ? product.stock : qty;
        line = { productId: product.id, size: size, color: color, qty: initialQty };
        cart.push(line);
        if (initialQty !== qty) {
          result.truncated = true;
          result.message = '库存不足，已按库存截断为 ' + initialQty + ' 件';
        }
      }

      result.item = {
        productId: product.id,
        size: size,
        color: color,
        qty: line.qty,
        name: product.name,
        price: product.price
      };
      store.save();
      this._updateBadge();
      return result;
    },

    /**
     * 移除指定商品 + 尺码 + 颜色的明细行。
     */
    remove: function (productId, size, color) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var cart = Array.isArray(store.state.cart) ? store.state.cart : [];
      var next = cart.filter(function (line) {
        return !sameLine(line, productId, size, color);
      });
      var removed = next.length !== cart.length;
      store.state.cart = next;
      store.save();
      this._updateBadge();
      return { ok: removed, reason: removed ? undefined : '未找到该商品明细' };
    },

    /**
     * 修改数量：qty≤0 等于移除；超库存按库存截断。
     */
    changeQty: function (productId, size, color, qty) {
      var store = getStore();
      var catalog = getCatalog();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();

      var cart = Array.isArray(store.state.cart) ? store.state.cart : [];
      var idx = -1;
      for (var i = 0; i < cart.length; i++) {
        if (sameLine(cart[i], productId, size, color)) {
          idx = i;
          break;
        }
      }
      if (idx === -1) return { ok: false, reason: '未找到该商品明细' };

      var n = Number(qty);
      if (!Number.isFinite(n)) {
        return { ok: false, reason: '数量无效' };
      }
      n = Math.floor(n);

      if (n <= 0) {
        cart.splice(idx, 1);
        store.save();
        this._updateBadge();
        return { ok: true, removed: true };
      }

      var product = catalog ? catalog.getById(productId) : null;
      var stock = product && Number.isInteger(product.stock) ? product.stock : Infinity;
      var result = { ok: true };
      if (n > stock) {
        cart[idx].qty = stock;
        result.truncated = true;
        result.message = '库存不足，已按库存截断为 ' + stock + ' 件';
      } else {
        cart[idx].qty = n;
      }
      store.save();
      this._updateBadge();
      return result;
    },

    clear: function () {
      var store = getStore();
      if (!store) return { ok: false };
      ensureLoaded();
      store.state.cart = [];
      store.save();
      this._updateBadge();
      return { ok: true };
    },

    /**
     * 明细行（带商品快照 name/price/stock）。
     */
    items: function () {
      var store = getStore();
      var catalog = getCatalog();
      if (!store) return [];
      ensureLoaded();
      var cart = Array.isArray(store.state.cart) ? store.state.cart : [];
      return cart.map(function (line) {
        var product = catalog ? catalog.getById(line.productId) : null;
        return {
          productId: line.productId,
          size: line.size || '',
          color: line.color || '',
          qty: line.qty,
          name: product ? product.name : '（商品已不存在）',
          price: product ? product.price : 0,
          originalPrice: product ? product.originalPrice : 0,
          stock: product ? product.stock : 0
        };
      });
    },

    count: function () {
      var store = getStore();
      if (!store) return 0;
      var cart = Array.isArray(store.state.cart) ? store.state.cart : [];
      var total = 0;
      for (var i = 0; i < cart.length; i++) {
        total += cart[i].qty || 0;
      }
      return total;
    },

    /** 总价（分） */
    subtotal: function () {
      var items = this.items();
      var sum = 0;
      for (var i = 0; i < items.length; i++) {
        sum += items[i].price * items[i].qty;
      }
      return sum;
    },

    _updateBadge: function () {
      if (typeof document === 'undefined') return;
      var badge = document.getElementById('cart-count');
      if (badge) {
        badge.textContent = String(this.count());
      }
    },

    refreshBadge: function () {
      this._updateBadge();
    },

    // ---------- 购物车页渲染 ----------

    render: function (el) {
      if (!el) return;
      ensureLoaded();
      this._updateBadge();

      el.innerHTML =
        '<section class="cart-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">购物车</h1>' +
            '<p class="cart-subtitle">确认心仪单品，合并下单更划算</p>' +
          '</div>' +
          '<div id="cart-items"></div>' +
          '<div id="cart-footer"></div>' +
        '</section>';

      this._renderItems(el);
      this._bindEvents(el);
    },

    _renderItems: function (el) {
      var itemsEl = el.querySelector ? el.querySelector('#cart-items') : null;
      var footerEl = el.querySelector ? el.querySelector('#cart-footer') : null;
      var items = this.items();
      var self = this;

      if (!itemsEl) return;

      if (items.length === 0) {
        itemsEl.innerHTML =
          '<div class="cart-empty">' +
            '<div class="cart-empty-mark">空</div>' +
            '<p class="cart-empty-text">购物车是空的，去逛逛吧</p>' +
            '<div class="cart-empty-actions">' +
              '<button type="button" class="btn-primary" data-action="go-home">回首页</button>' +
              '<button type="button" class="btn-outline" data-action="go-list">去逛逛</button>' +
            '</div>' +
          '</div>';
        if (footerEl) footerEl.innerHTML = '';
        return;
      }

      var rowsHtml = items.map(function (it) {
        return (
          '<div class="cart-row" data-product-id="' + escapeHtml(it.productId) + '" data-size="' + escapeHtml(it.size) + '" data-color="' + escapeHtml(it.color) + '">' +
            '<div class="cart-row-thumb thumb-gradient-' + (((parseInt(String(it.productId).replace(/\D/g, ''), 10) || 1) % 6) + 1) + '"></div>' +
            '<div class="cart-row-info">' +
              '<a class="cart-row-name" href="#/detail/' + escapeHtml(it.productId) + '">' + escapeHtml(it.name) + '</a>' +
              '<div class="cart-row-spec">尺码 ' + escapeHtml(it.size || '均码') + ' · 颜色 ' + escapeHtml(it.color || '-') + '</div>' +
              '<div class="cart-row-price">' + escapeHtml(formatY(it.price)) + '</div>' +
            '</div>' +
            '<div class="cart-row-qty">' +
              '<button type="button" class="qty-btn" data-action="dec" aria-label="减少数量">−</button>' +
              '<span class="qty-num">' + it.qty + '</span>' +
              '<button type="button" class="qty-btn" data-action="inc" aria-label="增加数量"' + (it.qty >= it.stock ? ' disabled' : '') + '>+</button>' +
            '</div>' +
            '<div class="cart-row-subtotal">' + escapeHtml(formatY(it.price * it.qty)) + '</div>' +
            '<button type="button" class="cart-row-del" data-action="del" aria-label="删除">删除</button>' +
          '</div>'
        );
      }).join('');

      itemsEl.innerHTML =
        '<div class="cart-rows-head">' +
          '<span>商品清单（共 ' + this.count() + ' 件）</span>' +
          '<button type="button" class="link-btn" data-action="clear-cart">清空购物车</button>' +
        '</div>' +
        '<div class="cart-rows">' + rowsHtml + '</div>';

      if (footerEl) {
        footerEl.innerHTML =
          '<div class="cart-footer">' +
            '<div class="cart-total-line">' +
              '<span>共 ' + this.count() + ' 件商品，合计：</span>' +
              '<span class="cart-total-price">' + escapeHtml(formatY(this.subtotal())) + '</span>' +
            '</div>' +
            '<p class="cart-total-tip">运费在结算页按“满 300 元包邮”规则计算</p>' +
            '<button type="button" class="btn-buy cart-checkout-btn" data-action="go-checkout">去结算</button>' +
          '</div>';
      }
      void self;
    },

    _bindEvents: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmCartBound) return;
      el._cmCartBound = true;

      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;

        var row = target.closest('.cart-row');
        var action = target.closest('[data-action]');
        if (!action) return;
        var act = action.getAttribute('data-action');

        if (act === 'go-home') {
          self._go('#/home');
          return;
        }
        if (act === 'go-list') {
          self._go('#/list');
          return;
        }
        if (act === 'go-checkout') {
          self._go('#/checkout');
          return;
        }
        if (act === 'clear-cart') {
          self.clear();
          self._renderItems(el);
          return;
        }

        if (!row) return;
        var pid = row.getAttribute('data-product-id');
        var size = row.getAttribute('data-size') || '';
        var color = row.getAttribute('data-color') || '';

        if (act === 'del') {
          self.remove(pid, size, color);
          self._renderItems(el);
          return;
        }

        // 当前行当前数量
        var items = self.items();
        var cur = 0;
        for (var i = 0; i < items.length; i++) {
          if (items[i].productId === pid && (items[i].size || '') === size && (items[i].color || '') === color) {
            cur = items[i].qty;
            break;
          }
        }

        if (act === 'inc') {
          self.changeQty(pid, size, color, cur + 1);
        } else if (act === 'dec') {
          self.changeQty(pid, size, color, cur - 1);
        } else {
          return;
        }
        self._renderItems(el);
      });
    },

    _go: function (hash) {
      if (root.CMList && typeof root.CMList.navigate === 'function') {
        root.CMList.navigate(hash);
        return;
      }
      if (typeof location !== 'undefined') {
        location.hash = hash;
      }
    }
  };

  root.CMCart = CMCart;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMCart;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
