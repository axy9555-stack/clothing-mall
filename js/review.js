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

  function fmtTime(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso);
      return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2) + ' ' +
        pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2);
    } catch (_) {
      return String(iso);
    }
  }

  function starsText(rating) {
    var n = Math.round(Number(rating) || 0);
    var s = '';
    for (var i = 1; i <= 5; i++) {
      s += i <= n ? '★' : '☆';
    }
    return s;
  }

  function findOrder(store, orderId) {
    var orders = store.state && Array.isArray(store.state.orders) ? store.state.orders : [];
    for (var i = 0; i < orders.length; i++) {
      if (orders[i] && orders[i].id === orderId) return orders[i];
    }
    return null;
  }

  var CMReview = {
    /**
     * 新增评价：凭该会员的已完成订单购买过该商品才能评价；
     * 同一订单同一商品只能评一次。
     * @returns {ok, review} | {ok:false, reason}
     */
    addReview: function (opts) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var o = opts || {};

      var member = getMember() ? getMember().getById(o.memberId) : null;
      if (!member) return { ok: false, reason: '会员不存在' };

      var catalog = getCatalog();
      var product = catalog ? catalog.getById(o.productId) : null;
      if (!product) return { ok: false, reason: '商品不存在' };

      var rating = Number(o.rating);
      if (!Number.isFinite(rating) || Math.floor(rating) !== rating || rating < 1 || rating > 5) {
        return { ok: false, reason: '评分需为 1–5 的整数' };
      }

      var content = String(o.content === undefined || o.content === null ? '' : o.content).trim();
      if (!content) return { ok: false, reason: '请填写评价内容' };
      if (content.length > 200) return { ok: false, reason: '评价内容不能超过 200 字' };

      var orderId = String(o.orderId === undefined || o.orderId === null ? '' : o.orderId).trim();
      var order = findOrder(store, orderId);
      if (!order) return { ok: false, reason: '订单不存在' };
      if (order.status !== '已完成') {
        return { ok: false, reason: '仅已完成订单可评价，当前状态：' + order.status };
      }
      if (order.memberId && order.memberId !== member.id) {
        return { ok: false, reason: '订单不属于该会员' };
      }
      var bought = (order.items || []).some(function (it) {
        return it.id === product.id;
      });
      if (!bought) return { ok: false, reason: '该订单未购买此商品，无法评价' };

      if (this.hasReviewed(member.id, product.id, order.id)) {
        return { ok: false, reason: '该订单的该商品已评价过' };
      }

      var now = new Date();
      var dateStr = '' + now.getFullYear() + pad(now.getMonth() + 1, 2) + pad(now.getDate(), 2);
      var prefix = 'RV-' + dateStr + '-';
      var reviews = Array.isArray(store.state.reviews) ? store.state.reviews : (store.state.reviews = []);
      var maxSeq = 0;
      for (var k = 0; k < reviews.length; k++) {
        var rid = reviews[k] && reviews[k].id;
        if (typeof rid === 'string' && rid.indexOf(prefix) === 0) {
          var seq = parseInt(rid.slice(prefix.length), 10);
          if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
        }
      }

      var review = {
        id: prefix + pad(maxSeq + 1, 3),
        productId: product.id,
        memberId: member.id,
        memberName: member.name,
        orderId: order.id,
        rating: rating,
        content: content,
        createdAt: now.toISOString()
      };
      reviews.push(review);
      store.save();
      return { ok: true, review: review };
    },

    /** 按时间倒序 */
    listByProduct: function (productId) {
      var store = getStore();
      if (!store) return [];
      ensureLoaded();
      var reviews = Array.isArray(store.state.reviews) ? store.state.reviews : [];
      return reviews
        .filter(function (r) {
          return r && r.productId === productId;
        })
        .sort(function (a, b) {
          return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        });
    },

    /** {avg（1 位小数，无评价为 null）, count} */
    avgRating: function (productId) {
      var list = this.listByProduct(productId);
      if (!list.length) return { avg: null, count: 0 };
      var sum = 0;
      for (var i = 0; i < list.length; i++) {
        sum += Number(list[i].rating) || 0;
      }
      var avg = Math.round((sum / list.length) * 10) / 10;
      return { avg: avg, count: list.length };
    },

    hasReviewed: function (memberId, productId, orderId) {
      var store = getStore();
      if (!store) return false;
      ensureLoaded();
      var reviews = Array.isArray(store.state.reviews) ? store.state.reviews : [];
      for (var i = 0; i < reviews.length; i++) {
        var r = reviews[i];
        if (r && r.memberId === memberId && r.productId === productId && r.orderId === orderId) {
          return true;
        }
      }
      return false;
    },

    // ---------- 商品评价区 ----------

    renderReviews: function (el, productId) {
      if (!el) return;
      ensureLoaded();
      var self = this;
      var store = getStore();
      var avg = this.avgRating(productId);
      var reviews = this.listByProduct(productId);
      var member = getMember() ? getMember().getCurrent() : null;

      // 当前会员是否有可评价的已完成订单（含该商品且未评过）
      var candidateOrderId = null;
      if (member) {
        var orders = Array.isArray(store.state.orders) ? store.state.orders : [];
        for (var i = 0; i < orders.length; i++) {
          var od = orders[i];
          if (!od || od.memberId !== member.id || od.status !== '已完成') continue;
          var bought = (od.items || []).some(function (it) { return it.id === productId; });
          if (!bought) continue;
          if (this.hasReviewed(member.id, productId, od.id)) continue;
          candidateOrderId = od.id;
        }
      }

      var itemsHtml = '';
      if (!reviews.length) {
        itemsHtml = '<p class="review-empty">还没有评价，购买后快来分享穿搭体验吧</p>';
      } else {
        itemsHtml = reviews.map(function (r) {
          return (
            '<div class="review-item">' +
              '<div class="review-item-head">' +
                '<span class="review-author">' + escapeHtml(r.memberName) + '</span>' +
                '<span class="review-stars">' + escapeHtml(starsText(r.rating)) + '</span>' +
                '<span class="review-bought-tag">已购</span>' +
              '</div>' +
              '<p class="review-content">' + escapeHtml(r.content) + '</p>' +
              '<div class="review-meta">' + escapeHtml(fmtTime(r.createdAt)) + ' · 订单 ' + escapeHtml(r.orderId) + '</div>' +
            '</div>'
          );
        }).join('');
      }

      var formHtml = '';
      if (candidateOrderId) {
        var starBtns = '';
        for (var s = 5; s >= 1; s--) {
          starBtns +=
            '<button type="button" class="review-star' + (s === 5 ? ' is-selected' : '') +
            '" data-star="' + s + '" aria-label="' + s + ' 星">★</button>';
        }
        formHtml =
          '<form class="review-form" id="review-form" data-order-id="' + escapeHtml(candidateOrderId) + '">' +
            '<h3 class="review-form-title">发表评价（订单 ' + escapeHtml(candidateOrderId) + '）</h3>' +
            '<div class="review-star-picker" id="review-stars">' + starBtns + '</div>' +
            '<textarea id="review-content" maxlength="200" rows="3" placeholder="说说穿着体验（1–200 字）"></textarea>' +
            '<button type="submit" class="btn-primary review-submit-btn">提交评价</button>' +
            '<div class="field-error" id="review-error" hidden></div>' +
          '</form>';
      } else if (member) {
        formHtml = '<p class="review-form-hint">购买并确认收货后即可评价该商品</p>';
      }

      el.innerHTML =
        '<section class="review-section">' +
          '<div class="review-head">' +
            '<h2 class="checkout-section-title">商品评价（' + reviews.length + '）</h2>' +
            '<div class="review-avg">' +
              '<span class="review-avg-num">' + (avg.avg === null ? '暂无' : avg.avg.toFixed(1)) + '</span>' +
              '<span class="review-avg-stars">' + escapeHtml(avg.avg === null ? '☆☆☆☆☆' : starsText(avg.avg)) + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="review-list">' + itemsHtml + '</div>' +
          formHtml +
          '<div class="field-error" id="review-global-error" hidden></div>' +
        '</section>';

      this._bindEvents(el, productId);
    },

    _bindEvents: function (el, productId) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmReviewBound) return;
      el._cmReviewBound = true;

      // 星级点选
      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;
        var star = target.closest('.review-star');
        if (star) {
          evt.preventDefault();
          var picked = Number(star.getAttribute('data-star'));
          var stars = el.querySelectorAll('.review-star');
          for (var i = 0; i < stars.length; i++) {
            if (Number(stars[i].getAttribute('data-star')) <= picked) {
              stars[i].classList.add('is-selected');
            } else {
              stars[i].classList.remove('is-selected');
            }
          }
        }
      });

      // 提交评价
      el.addEventListener('submit', function (evt) {
        var form = evt.target;
        if (!form || form.id !== 'review-form') return;
        evt.preventDefault();
        var member = getMember() ? getMember().getCurrent() : null;
        var errEl = el.querySelector('#review-error');
        var contentInput = el.querySelector('#review-content');

        // 当前选中星级
        var rating = 0;
        var stars = el.querySelectorAll('.review-star.is-selected');
        if (stars.length) {
          rating = Number(stars[stars.length - 1].getAttribute('data-star'));
        }

        var orderId = form.getAttribute('data-order-id') || '';

        var res = self.addReview({
          memberId: member ? member.id : '',
          productId: productId,
          orderId: orderId,
          rating: rating,
          content: contentInput ? contentInput.value : ''
        });

        if (res.ok) {
          self.renderReviews(el, productId);
        } else if (errEl) {
          errEl.textContent = res.reason || '提交失败';
          errEl.hidden = false;
        }
      });
    }
  };

  root.CMReview = CMReview;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMReview;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
