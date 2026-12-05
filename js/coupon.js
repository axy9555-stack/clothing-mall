(function (root) {
  'use strict';

  /**
   * 记录操作日志（chunk 8）：audit 模块未加载时跳过，不报错。
   */
  function auditLog(action, target, detail) {
    if (root && root.CMAudit && typeof root.CMAudit.log === 'function') {
      try {
        root.CMAudit.log(action, target, detail);
      } catch (_) {
        // 日志失败不影响业务动作
      }
    }
  }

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

  function formatY(cents) {
    var store = getStore();
    if (store && typeof store.Y === 'function') return store.Y(cents);
    return '¥' + (cents / 100).toFixed(2);
  }

  function isExpired(coupon, nowMs) {
    if (!coupon || !coupon.expireAt) return false;
    var t = new Date(coupon.expireAt).getTime();
    return Number.isFinite(t) && t < (nowMs === undefined ? Date.now() : nowMs);
  }

  var CMCoupon = {
    /**
     * 可用优惠券：未使用、未过期、归属该会员或通用（ownerId 空）。
     */
    listAvailable: function (memberId) {
      var store = getStore();
      if (!store) return [];
      ensureLoaded();
      var coupons = Array.isArray(store.state.coupons) ? store.state.coupons : [];
      var mid = memberId ? String(memberId) : '';
      return coupons.filter(function (c) {
        if (!c || c.status !== '未使用') return false;
        if (isExpired(c)) return false;
        if (c.ownerId && c.ownerId !== mid) return false;
        return true;
      });
    },

    /**
     * 领取通用券：领取后归属该会员；已领过（已被领取）或非通用券拒绝。
     */
    claim: function (couponId, memberId) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var coupons = Array.isArray(store.state.coupons) ? store.state.coupons : [];
      var coupon = null;
      for (var i = 0; i < coupons.length; i++) {
        if (coupons[i] && coupons[i].id === couponId) {
          coupon = coupons[i];
          break;
        }
      }
      if (!coupon) return { ok: false, reason: '优惠券不存在' };
      var member = getMember() ? getMember().getById(memberId) : null;
      if (!member) return { ok: false, reason: '会员不存在' };
      if (coupon.ownerId) return { ok: false, reason: coupon.ownerId === member.id ? '该券已领取' : '该券已被领取' };
      if (coupon.status === '已使用') return { ok: false, reason: '该券已被使用' };
      if (coupon.status === '已过期' || isExpired(coupon)) return { ok: false, reason: '该券已过期' };
      coupon.ownerId = member.id;
      store.save();
      auditLog('coupon.claim', coupon.id, member.name + '（' + member.id + '）领取优惠券');
      return { ok: true, coupon: coupon };
    },

    /**
     * 用券试算/校验：门槛按（折后）商品总价判断。
     * 满减扣 amount；折扣按 rate 算；discount 不超过 goodsTotal。
     * @returns {ok, discount, total} | {ok:false, reason}
     */
    applyCoupon: function (couponId, memberId, goodsTotal) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var coupons = Array.isArray(store.state.coupons) ? store.state.coupons : [];
      var coupon = null;
      for (var i = 0; i < coupons.length; i++) {
        if (coupons[i] && coupons[i].id === couponId) {
          coupon = coupons[i];
          break;
        }
      }
      if (!coupon) return { ok: false, reason: '优惠券不存在' };
      if (coupon.status === '已使用') return { ok: false, reason: '优惠券已使用' };
      if (coupon.status === '已过期' || isExpired(coupon)) return { ok: false, reason: '优惠券已过期' };
      var mid = memberId ? String(memberId) : '';
      if (coupon.ownerId && coupon.ownerId !== mid) {
        return { ok: false, reason: '该券不归属当前会员' };
      }
      var total = Number(goodsTotal);
      if (!Number.isFinite(total) || total < 0) return { ok: false, reason: '商品金额无效' };
      var threshold = Number(coupon.threshold) || 0;
      if (total < threshold) {
        return { ok: false, reason: '未满使用门槛（满 ' + formatY(threshold) + ' 可用）' };
      }
      var discount = 0;
      if (coupon.type === '满减') {
        discount = Number(coupon.amount) || 0;
      } else if (coupon.type === '折扣') {
        var rate = Number(coupon.rate);
        if (!Number.isFinite(rate) || rate <= 0 || rate > 1) return { ok: false, reason: '折扣配置无效' };
        discount = Math.round(total * (1 - rate));
      } else {
        return { ok: false, reason: '优惠券类型无效' };
      }
      if (discount > total) discount = total;
      return { ok: true, discount: discount, total: total - discount };
    },

    markUsed: function (couponId) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var coupons = Array.isArray(store.state.coupons) ? store.state.coupons : [];
      for (var i = 0; i < coupons.length; i++) {
        if (coupons[i] && coupons[i].id === couponId) {
          coupons[i].status = '已使用';
          coupons[i].usedAt = new Date().toISOString();
          store.save();
          return { ok: true, coupon: coupons[i] };
        }
      }
      return { ok: false, reason: '优惠券不存在' };
    },

    // ---------- 优惠券页渲染 ----------

    renderCoupons: function (el) {
      if (!el) return;
      ensureLoaded();
      var self = this;
      var member = getMember() ? getMember().getCurrent() : null;
      var store = getStore();
      var coupons = Array.isArray(store.state.coupons) ? store.state.coupons : [];

      if (!member) {
        el.innerHTML =
          '<section class="coupons-page">' +
            '<div class="cart-empty">' +
              '<div class="cart-empty-mark">券</div>' +
              '<p class="cart-empty-text">请先在会员中心选择当前会员，再领取和使用优惠券</p>' +
              '<div class="cart-empty-actions">' +
                '<button type="button" class="btn-primary" data-action="go-member">去会员中心</button>' +
              '</div>' +
            '</div>' +
          '</section>';
        this._bindEvents(el);
        return;
      }

      var genericHtml = '';
      var mineHtml = '';

      coupons.forEach(function (c) {
        var desc = c.type === '满减'
          ? '满 ' + formatY(c.threshold) + ' 减 ' + formatY(c.amount)
          : Math.round((Number(c.rate) || 1) * 10 * 10) / 10 + ' 折券';
        var expireText = c.expireAt ? '有效期至 ' + escapeHtml(self._fmtDate(c.expireAt)) : '长期有效';
        var cardCls = 'coupon-card' + (c.ownerId && c.ownerId !== member.id ? ' coupon-disabled' : '');

        if (!c.ownerId && c.status === '未使用' && !isExpired(c)) {
          // 通用可领
          genericHtml +=
            '<div class="' + cardCls + '">' +
              '<div class="coupon-card-main">' +
                '<span class="coupon-name">' + escapeHtml(c.name) + '</span>' +
                '<span class="coupon-desc">' + escapeHtml(desc) + '</span>' +
                '<span class="coupon-expire">' + expireText + '</span>' +
              '</div>' +
              '<button type="button" class="btn-primary coupon-claim-btn" data-action="claim" data-coupon-id="' + escapeHtml(c.id) + '">领取</button>' +
            '</div>';
        } else if (c.ownerId === member.id) {
          // 我的券
          var statusCls = c.status === '未使用' ? 'st-done' : 'st-cancel';
          mineHtml +=
            '<div class="' + cardCls + '">' +
              '<div class="coupon-card-main">' +
                '<span class="coupon-name">' + escapeHtml(c.name) + '</span>' +
                '<span class="coupon-desc">' + escapeHtml(desc) + '</span>' +
                '<span class="coupon-expire">' + expireText + '</span>' +
              '</div>' +
              '<span class="status-pill ' + statusCls + '">' + escapeHtml(c.status) + '</span>' +
            '</div>';
        }
        // 他人的专属券不展示
      });

      if (!genericHtml) genericHtml = '<p class="coupon-empty-tip">暂无可领取的通用券</p>';
      if (!mineHtml) mineHtml = '<p class="coupon-empty-tip">' + escapeHtml(member.name) + ' 名下暂无优惠券，去领取通用券吧</p>';

      el.innerHTML =
        '<section class="coupons-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">优惠券</h1>' +
            '<p class="cart-subtitle">当前会员：' + escapeHtml(member.name) + '（' + escapeHtml(member.level) + '）· 结算时门槛按会员折后商品总价判断</p>' +
          '</div>' +
          '<div class="coupon-section">' +
            '<h2 class="checkout-section-title">可领取的通用券</h2>' +
            genericHtml +
          '</div>' +
          '<div class="coupon-section">' +
            '<h2 class="checkout-section-title">我的优惠券</h2>' +
            mineHtml +
          '</div>' +
          '<div class="field-error" id="coupon-error" hidden></div>' +
        '</section>';

      this._bindEvents(el);
    },

    _fmtDate: function (iso) {
      try {
        var d = new Date(iso);
        var pad = function (n) { return String(n).length < 2 ? '0' + n : String(n); };
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      } catch (_) {
        return String(iso);
      }
    },

    _bindEvents: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmCouponBound) return;
      el._cmCouponBound = true;

      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;
        var claimBtn = target.closest('[data-action="claim"]');
        if (claimBtn) {
          evt.preventDefault();
          var member = getMember() ? getMember().getCurrent() : null;
          var errEl = el.querySelector('#coupon-error');
          if (!member) {
            if (errEl) { errEl.textContent = '请先选择当前会员'; errEl.hidden = false; }
            return;
          }
          var res = self.claim(claimBtn.getAttribute('data-coupon-id'), member.id);
          if (res.ok) {
            if (errEl) errEl.hidden = true;
            self.renderCoupons(el);
          } else if (errEl) {
            errEl.textContent = res.reason || '领取失败';
            errEl.hidden = false;
          }
          return;
        }
        if (target.closest('[data-action="go-member"]')) {
          evt.preventDefault();
          self._go('#/member');
        }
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

  root.CMCoupon = CMCoupon;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMCoupon;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
