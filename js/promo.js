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

  function fmtDate(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso);
      return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2);
    } catch (_) {
      return String(iso);
    }
  }

  function formatY(cents) {
    var store = getStore();
    if (store && typeof store.Y === 'function') return store.Y(cents);
    return '¥' + (cents / 100).toFixed(2);
  }

  var CMPromo = {
    /**
     * 活动状态：未开始 / 进行中 / 已结束（now 缺省为当前时间）。
     */
    statusOf: function (promo, now) {
      if (!promo) return '已结束';
      var t = now === undefined || now === null ? new Date() : new Date(now);
      var ts = t.getTime();
      var start = new Date(promo.startAt).getTime();
      var end = new Date(promo.endAt).getTime();
      if (!Number.isFinite(ts)) return '未开始';
      if (ts < start) return '未开始';
      if (ts > end) return '已结束';
      return '进行中';
    },

    list: function () {
      var store = getStore();
      if (!store) return [];
      ensureLoaded();
      return (Array.isArray(store.state.promos) ? store.state.promos : []).slice();
    },

    getById: function (id) {
      var store = getStore();
      if (!store || !id) return null;
      ensureLoaded();
      var promos = Array.isArray(store.state.promos) ? store.state.promos : [];
      for (var i = 0; i < promos.length; i++) {
        if (promos[i] && promos[i].id === id) return promos[i];
      }
      return null;
    },

    listActive: function (now) {
      var self = this;
      return this.list().filter(function (p) {
        return self.statusOf(p, now) === '进行中';
      });
    },

    isActive: function (id, now) {
      return this.statusOf(this.getById(id), now) === '进行中';
    },

    /** 活动规则文案 */
    ruleText: function (promo) {
      if (!promo) return '';
      if (promo.type === '满减') {
        return '满 ' + formatY(promo.threshold) + ' 减 ' + formatY(promo.amount);
      }
      if (promo.type === '折扣') {
        var rate = Number(promo.rate) || 1;
        var zhe = Math.round(rate * 1000) / 100;
        return (promo.threshold ? '满 ' + formatY(promo.threshold) + ' 享 ' : '全场 ') + zhe + ' 折';
      }
      if (promo.type === '双倍积分') {
        return '活动期间下单积分 ×2';
      }
      return '';
    },

    // ---------- 促销活动页 ----------

    renderPromos: function (el) {
      if (!el) return;
      ensureLoaded();
      var self = this;
      var promos = this.list();

      var groups = [
        { status: '进行中', title: '进行中', items: [] },
        { status: '未开始', title: '即将开始', items: [] },
        { status: '已结束', title: '已结束', items: [] }
      ];
      promos.forEach(function (p) {
        var st = self.statusOf(p);
        for (var i = 0; i < groups.length; i++) {
          if (groups[i].status === st) {
            groups[i].items.push(p);
            break;
          }
        }
      });

      var statusCls = {
        '进行中': 'st-done',
        '未开始': 'st-wait',
        '已结束': 'st-cancel'
      };

      var sectionsHtml = groups.map(function (g) {
        if (!g.items.length) return '';
        var cards = g.items.map(function (p) {
          var st = self.statusOf(p);
          var canShop = st === '进行中' && (p.type === '满减' || p.type === '折扣');
          return (
            '<div class="promo-card">' +
              '<div class="promo-card-main">' +
                '<div class="promo-card-head">' +
                  '<span class="promo-name">' + escapeHtml(p.name) + '</span>' +
                  '<span class="status-pill ' + statusCls[st] + '">' + escapeHtml(st) + '</span>' +
                '</div>' +
                '<p class="promo-desc">' + escapeHtml(p.desc) + '</p>' +
                '<p class="promo-rule">规则：' + escapeHtml(self.ruleText(p)) + '</p>' +
                '<p class="promo-time">' + escapeHtml(fmtDate(p.startAt)) + ' 至 ' + escapeHtml(fmtDate(p.endAt)) + '</p>' +
              '</div>' +
              (canShop ? '<button type="button" class="btn-primary promo-shop-btn" data-action="go-list">去逛逛</button>' : '') +
            '</div>'
          );
        }).join('');
        return (
          '<div class="promo-section">' +
            '<h2 class="checkout-section-title">' + escapeHtml(g.title) + '（' + g.items.length + '）</h2>' +
            cards +
          '</div>'
        );
      }).join('');

      el.innerHTML =
        '<section class="promos-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">促销活动</h1>' +
            '<p class="cart-subtitle">全场大促与会员权益一网打尽，进行中的活动可直接去逛逛</p>' +
          '</div>' +
          (sectionsHtml || '<p class="review-empty">暂无促销活动</p>') +
        '</section>';

      this._bindEvents(el);
    },

    _bindEvents: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmPromoBound) return;
      el._cmPromoBound = true;
      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;
        if (target.closest('[data-action="go-list"]')) {
          evt.preventDefault();
          if (root.CMList && typeof root.CMList.navigate === 'function') {
            root.CMList.navigate('#/list');
          } else if (typeof location !== 'undefined') {
            location.hash = '#/list';
          }
        }
      });
    }
  };

  root.CMPromo = CMPromo;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMPromo;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
