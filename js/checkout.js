(function (root) {
  'use strict';

  var SHIPPING_FREE_THRESHOLD = 30000; // 满 300 元（30000 分）包邮
  var SHIPPING_FEE = 1000; // 不满 300 元收 10 元运费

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

  function getCart() {
    if (root && root.CMCart) return root.CMCart;
    if (typeof require === 'function') {
      try {
        return require('./cart.js');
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

  function getCoupon() {
    if (root && root.CMCoupon) return root.CMCoupon;
    if (typeof require === 'function') {
      try {
        return require('./coupon.js');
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

  function pad(n, len) {
    var s = String(n);
    while (s.length < len) s = '0' + s;
    return s;
  }

  var CMCheckout = {
    SHIPPING_FREE_THRESHOLD: SHIPPING_FREE_THRESHOLD,
    SHIPPING_FEE: SHIPPING_FEE,

    /** 运费规则：满 300 元包邮，否则 10 元 */
    shippingFeeFor: function (subtotalCents) {
      var s = Number(subtotalCents) || 0;
      return s >= SHIPPING_FREE_THRESHOLD ? 0 : SHIPPING_FEE;
    },

    /**
     * 收货信息校验：姓名必填、手机号 11 位、地址必填、备注选填。
     * @returns {ok, errors?}
     */
    validateOrder: function (info) {
      var o = info || {};
      var errors = {};
      var name = String(o.name === undefined || o.name === null ? '' : o.name).trim();
      var phone = String(o.phone === undefined || o.phone === null ? '' : o.phone).trim();
      var address = String(o.address === undefined || o.address === null ? '' : o.address).trim();

      if (!name) errors.name = '请填写收货人姓名';
      if (!phone) {
        errors.phone = '请填写手机号';
      } else if (!/^\d{11}$/.test(phone)) {
        errors.phone = '手机号需为 11 位数字';
      }
      if (!address) errors.address = '请填写收货地址';

      var ok = Object.keys(errors).length === 0;
      return ok ? { ok: true } : { ok: false, errors: errors };
    },

    /**
     * 提交订单：校验 → 库存校验 → 会员折扣/优惠券 → 扣库存 → 写订单 → 清空购物车。
     * opts（chunk 5）：{memberId, couponId}
     * 金额口径：商品小计 → 会员折扣 → 优惠券（门槛按折后商品总价）→ 运费（满 300 包邮也按折后）。
     * @returns {ok:true, order} | {ok:false, reason?, errors?, outOfStock?}
     */
    placeOrder: function (info, opts) {
      var store = getStore();
      var cart = getCart();
      if (!store || !cart) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();

      // 空购物车拒绝
      var items = cart.items();
      if (!items.length) {
        return { ok: false, reason: '购物车是空的，无法下单' };
      }

      // 收货信息校验
      var check = this.validateOrder(info);
      if (!check.ok) {
        return { ok: false, reason: '收货信息校验未通过', errors: check.errors };
      }

      // 库存校验（全部通过才扣减）
      var catalog = getCatalog();
      var outOfStock = [];
      var stockMap = Object.create(null);
      (store.state.catalog && store.state.catalog.products ? store.state.catalog.products : []).forEach(function (p) {
        stockMap[p.id] = p;
      });
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var product = stockMap[it.productId];
        if (!product || !Number.isInteger(product.stock) || product.stock < it.qty) {
          outOfStock.push(it.name);
        }
      }
      if (outOfStock.length) {
        return { ok: false, reason: '库存不足，无法下单', outOfStock: outOfStock };
      }

      // 生成订单号 OD-YYYYMMDD-NNN（按当日已有订单递增）
      var now = new Date();
      var dateStr = '' + now.getFullYear() + pad(now.getMonth() + 1, 2) + pad(now.getDate(), 2);
      var prefix = 'OD-' + dateStr + '-';
      var orders = Array.isArray(store.state.orders) ? store.state.orders : (store.state.orders = []);
      var maxSeq = 0;
      for (var k = 0; k < orders.length; k++) {
        var oid = orders[k] && orders[k].id;
        if (typeof oid === 'string' && oid.indexOf(prefix) === 0) {
          var seq = parseInt(oid.slice(prefix.length), 10);
          if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
        }
      }
      var orderId = prefix + pad(maxSeq + 1, 3);

      var subtotal = 0;
      var orderItems = items.map(function (it) {
        subtotal += it.price * it.qty;
        return {
          id: it.productId,
          name: it.name,
          price: it.price,
          size: it.size,
          color: it.color,
          qty: it.qty
        };
      });

      // 会员折扣（chunk 5）：商品小计先按等级折扣
      var o = opts || {};
      var memberId = o.memberId ? String(o.memberId) : '';
      var memberMod = getMember();
      var memberDiscount = 0;
      var goodsTotal = subtotal;
      if (memberId && memberMod) {
        var member = memberMod.getById(memberId);
        if (!member) {
          return { ok: false, reason: '会员不存在，无法使用会员折扣' };
        }
        var rate = memberMod.discountFor(memberId);
        if (rate < 1) {
          var discounted = Math.round(subtotal * rate);
          memberDiscount = subtotal - discounted;
          goodsTotal = discounted;
        }
      }

      // 优惠券（chunk 5）：门槛按折后商品总价判断
      var couponId = o.couponId ? String(o.couponId) : '';
      var couponMod = getCoupon();
      var couponDiscount = 0;
      if (couponId && couponMod) {
        var applied = couponMod.applyCoupon(couponId, memberId, goodsTotal);
        if (!applied.ok) {
          return { ok: false, reason: '优惠券不可用：' + (applied.reason || '') };
        }
        couponDiscount = applied.discount;
        goodsTotal = applied.total;
      }

      // 运费门槛按折后商品总价判断（满 300 包邮）
      var shipping = this.shippingFeeFor(goodsTotal);

      var order = {
        id: orderId,
        items: orderItems,
        subtotal: subtotal,
        memberDiscount: memberDiscount,
        couponDiscount: couponDiscount,
        shipping: shipping,
        total: goodsTotal + shipping,
        memberId: memberId,
        couponId: couponId,
        name: String(info.name).trim(),
        phone: String(info.phone).trim(),
        address: String(info.address).trim(),
        note: info.note === undefined || info.note === null ? '' : String(info.note).trim(),
        status: '待发货',
        createdAt: now.toISOString()
      };

      // 按件扣库存
      for (var j = 0; j < orderItems.length; j++) {
        var line = orderItems[j];
        var p = stockMap[line.id];
        p.stock -= line.qty;
      }

      orders.push(order);
      cart.clear();
      // 下单成功后优惠券标记已使用（chunk 5）
      if (couponId && couponMod) {
        couponMod.markUsed(couponId);
      }
      store.save();
      if (typeof root.CMCart !== 'undefined' && root.CMCart) {
        root.CMCart.refreshBadge();
      }

      return { ok: true, order: order };
    },

    getOrder: function (id) {
      var store = getStore();
      if (!store) return null;
      ensureLoaded();
      var orders = Array.isArray(store.state.orders) ? store.state.orders : [];
      for (var i = 0; i < orders.length; i++) {
        if (orders[i] && orders[i].id === id) return orders[i];
      }
      return null;
    },

    listOrders: function () {
      var store = getStore();
      if (!store) return [];
      ensureLoaded();
      return (Array.isArray(store.state.orders) ? store.state.orders : []).slice();
    },

    // ---------- 结算页渲染 ----------

    render: function (el) {
      if (!el) return;
      ensureLoaded();
      var cart = getCart();
      var items = cart ? cart.items() : [];

      // 空购物车
      if (!items.length) {
        el.innerHTML =
          '<section class="checkout-page">' +
            '<div class="cart-empty">' +
              '<div class="cart-empty-mark">空</div>' +
              '<p class="cart-empty-text">购物车是空的，先去挑选心仪商品吧</p>' +
              '<div class="cart-empty-actions">' +
                '<button type="button" class="btn-primary" data-action="go-home">回首页</button>' +
                '<button type="button" class="btn-outline" data-action="go-list">去逛逛</button>' +
              '</div>' +
            '</div>' +
          '</section>';
        this._bindNav(el);
        return;
      }

      var subtotal = cart.subtotal();
      var shipping = this.shippingFeeFor(subtotal);
      var total = subtotal + shipping;

      var linesHtml = items.map(function (it) {
        return (
          '<div class="checkout-line">' +
            '<span class="checkout-line-name">' + escapeHtml(it.name) + '</span>' +
            '<span class="checkout-line-spec">' + escapeHtml(it.size || '均码') + ' / ' + escapeHtml(it.color || '-') + ' × ' + it.qty + '</span>' +
            '<span class="checkout-line-subtotal">' + escapeHtml(formatY(it.price * it.qty)) + '</span>' +
          '</div>'
        );
      }).join('');

      el.innerHTML =
        '<section class="checkout-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">确认订单</h1>' +
            '<p class="cart-subtitle">核对商品清单与收货信息，提交后库存即时锁定</p>' +
          '</div>' +
          '<div class="checkout-summary">' +
            '<h2 class="checkout-section-title">商品清单</h2>' +
            linesHtml +
            '<div class="checkout-amounts">' +
              '<div class="amount-row"><span>商品总价</span><span>' + escapeHtml(formatY(subtotal)) + '</span></div>' +
              '<div class="amount-row"><span>运费' + (shipping === 0 ? '（满 300 元包邮）' : '）') + '</span><span>' + escapeHtml(formatY(shipping)) + '</span></div>' +
              '<div class="amount-row amount-total"><span>应付总额</span><span class="cart-total-price">' + escapeHtml(formatY(total)) + '</span></div>' +
            '</div>' +
          '</div>' +
          '<form class="checkout-form" id="checkout-form" novalidate>' +
            '<h2 class="checkout-section-title">收货信息</h2>' +
            '<div class="form-field">' +
              '<label for="ck-name">收货人姓名 <i class="required-mark">*</i></label>' +
              '<input type="text" id="ck-name" placeholder="请输入收货人姓名" autocomplete="name">' +
              '<div class="field-error" data-error-for="name" hidden></div>' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="ck-phone">手机号 <i class="required-mark">*</i></label>' +
              '<input type="tel" id="ck-phone" placeholder="请输入 11 位手机号" maxlength="11" autocomplete="tel">' +
              '<div class="field-error" data-error-for="phone" hidden></div>' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="ck-address">收货地址 <i class="required-mark">*</i></label>' +
              '<input type="text" id="ck-address" placeholder="省 / 市 / 区 / 街道门牌" autocomplete="street-address">' +
              '<div class="field-error" data-error-for="address" hidden></div>' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="ck-note">备注（选填）</label>' +
              '<input type="text" id="ck-note" placeholder="如：周末配送、勿放驿站">' +
              '<div class="field-error" data-error-for="note" hidden></div>' +
            '</div>' +
            '<div class="form-global-error" id="checkout-global-error" hidden></div>' +
            '<button type="submit" class="btn-buy checkout-submit-btn">提交订单</button>' +
          '</form>' +
        '</section>';

      this._bindNav(el);
      this._bindForm(el);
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

    _bindNav: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmCkNavBound) return;
      el._cmCkNavBound = true;
      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;
        var action = target.closest('[data-action]');
        if (!action) return;
        if (action.getAttribute('data-action') === 'go-home') {
          evt.preventDefault();
          self._go('#/home');
        } else if (action.getAttribute('data-action') === 'go-list') {
          evt.preventDefault();
          self._go('#/list');
        }
      });
    },

    _showErrors: function (el, errors) {
      var fields = ['name', 'phone', 'address', 'note'];
      for (var i = 0; i < fields.length; i++) {
        var errEl = el.querySelector('[data-error-for="' + fields[i] + '"]');
        if (!errEl) continue;
        if (errors && errors[fields[i]]) {
          errEl.textContent = errors[fields[i]];
          errEl.hidden = false;
        } else {
          errEl.textContent = '';
          errEl.hidden = true;
        }
      }
      var globalErr = el.querySelector('#checkout-global-error');
      if (globalErr) {
        if (errors && errors.global) {
          globalErr.textContent = errors.global;
          globalErr.hidden = false;
        } else {
          globalErr.hidden = true;
        }
      }
    },

    _bindForm: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmCkFormBound) return;
      el._cmCkFormBound = true;
      el.addEventListener('submit', function (evt) {
        evt.preventDefault();
        var info = {
          name: (el.querySelector('#ck-name') || {}).value || '',
          phone: (el.querySelector('#ck-phone') || {}).value || '',
          address: (el.querySelector('#ck-address') || {}).value || '',
          note: (el.querySelector('#ck-note') || {}).value || ''
        };

        var result = self.placeOrder(info);
        if (result.ok) {
          self._renderSuccess(el, result.order);
          return;
        }

        if (result.errors) {
          self._showErrors(el, result.errors);
          return;
        }

        // 库存不足等全局错误：行内红字提示（不用弹窗）
        self._showErrors(el, {
          global: result.reason + (result.outOfStock && result.outOfStock.length ? '：' + result.outOfStock.join('、') : '')
        });
      });
    },

    _renderSuccess: function (el, order) {
      var linesHtml = order.items.map(function (it) {
        return (
          '<div class="checkout-line">' +
            '<span class="checkout-line-name">' + escapeHtml(it.name) + '</span>' +
            '<span class="checkout-line-spec">' + escapeHtml(it.size || '均码') + ' / ' + escapeHtml(it.color || '-') + ' × ' + it.qty + '</span>' +
            '<span class="checkout-line-subtotal">' + escapeHtml(formatY(it.price * it.qty)) + '</span>' +
          '</div>'
        );
      }).join('');

      el.innerHTML =
        '<section class="checkout-page">' +
          '<div class="checkout-success">' +
            '<div class="success-mark">✓</div>' +
            '<h1 class="success-title">订单提交成功</h1>' +
            '<p class="success-sub">我们已收到您的订单，库存已锁定，将尽快为您发货。</p>' +
            '<div class="order-card">' +
              '<div class="order-card-row"><span>订单编号</span><strong>' + escapeHtml(order.id) + '</strong></div>' +
              '<div class="order-card-row"><span>订单状态</span><strong>' + escapeHtml(order.status) + '</strong></div>' +
              '<div class="order-card-row"><span>收货人</span><span>' + escapeHtml(order.name) + '（' + escapeHtml(order.phone) + '）</span></div>' +
              '<div class="order-card-row"><span>收货地址</span><span>' + escapeHtml(order.address) + '</span></div>' +
              (order.note ? '<div class="order-card-row"><span>备注</span><span>' + escapeHtml(order.note) + '</span></div>' : '') +
              '<div class="checkout-lines-wrap">' + linesHtml + '</div>' +
              '<div class="checkout-amounts">' +
                '<div class="amount-row"><span>商品总价</span><span>' + escapeHtml(formatY(order.subtotal)) + '</span></div>' +
                (order.memberDiscount ? '<div class="amount-row"><span>会员折扣</span><span>-' + escapeHtml(formatY(order.memberDiscount)) + '</span></div>' : '') +
                (order.couponDiscount ? '<div class="amount-row"><span>优惠券</span><span>-' + escapeHtml(formatY(order.couponDiscount)) + '</span></div>' : '') +
                '<div class="amount-row"><span>运费</span><span>' + escapeHtml(formatY(order.shipping)) + '</span></div>' +
                '<div class="amount-row amount-total"><span>实付总额</span><span class="cart-total-price">' + escapeHtml(formatY(order.total)) + '</span></div>' +
              '</div>' +
            '</div>' +
            '<div class="cart-empty-actions">' +
              '<button type="button" class="btn-primary" data-action="go-home">回首页继续逛</button>' +
              '<button type="button" class="btn-outline" data-action="go-list">去看看更多好物</button>' +
            '</div>' +
          '</div>' +
        '</section>';

      this._bindNav(el);
    }
  };

  root.CMCheckout = CMCheckout;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMCheckout;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
