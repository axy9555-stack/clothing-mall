(function (root) {
  'use strict';

  var SHIP_COMPANIES = ['顺丰', '中通', '圆通', '韵达', '邮政'];
  var DAY_MS = 24 * 60 * 60 * 1000;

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

  /**
   * 权限判断（chunk 8）：roles 模块未加载时默认放行，保持旧行为。
   */
  function canPerm(perm) {
    if (root && root.CMRoles && typeof root.CMRoles.can === 'function') {
      return root.CMRoles.can(perm);
    }
    return true;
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

  function addMs(iso, ms) {
    return new Date(new Date(iso).getTime() + ms).toISOString();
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

  function findOrder(store, id) {
    var orders = store.state && Array.isArray(store.state.orders) ? store.state.orders : [];
    for (var i = 0; i < orders.length; i++) {
      if (orders[i] && orders[i].id === id) return orders[i];
    }
    return null;
  }

  function statusClass(st) {
    var map = {
      '待发货': 'st-wait',
      '已发货': 'st-shipped',
      '已完成': 'st-done',
      '已取消': 'st-cancel',
      '退货中': 'st-returning',
      '已退货': 'st-returned'
    };
    return map[st] || 'st-other';
  }

  var CMOrders = {
    SHIP_COMPANIES: SHIP_COMPANIES,

    list: function (opts) {
      var store = getStore();
      if (!store) return [];
      ensureLoaded();
      var o = opts || {};
      var orders = (store.state.orders || []).slice();
      if (o.status) {
        orders = orders.filter(function (od) {
          return od.status === o.status;
        });
      }
      orders.sort(function (a, b) {
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
      return orders;
    },

    getOrder: function (id) {
      var store = getStore();
      if (!store) return null;
      ensureLoaded();
      return findOrder(store, id);
    },

    cancelOrder: function (id) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var order = findOrder(store, id);
      if (!order) return { ok: false, reason: '订单不存在' };
      if (order.status !== '待发货') {
        return { ok: false, reason: '仅待发货订单可取消，当前状态：' + order.status };
      }
      var map = {};
      (store.state.catalog && store.state.catalog.products ? store.state.catalog.products : []).forEach(function (p) {
        map[p.id] = p;
      });
      (order.items || []).forEach(function (line) {
        var p = map[line.id];
        if (p && typeof p.stock === 'number') p.stock += (line.qty || 0);
      });
      order.status = '已取消';
      order.canceledAt = new Date().toISOString();
      store.save();
      auditLog('order.cancel', order.id, '取消订单，恢复库存');
      return { ok: true, order: order };
    },

    shipOrder: function (id, opts) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var order = findOrder(store, id);
      if (!order) return { ok: false, reason: '订单不存在' };
      if (order.status !== '待发货') {
        return { ok: false, reason: '仅待发货订单可发货，当前状态：' + order.status };
      }
      var o = opts || {};
      var company = String(o.company === undefined || o.company === null ? '' : o.company).trim();
      var trackingNo = String(o.trackingNo === undefined || o.trackingNo === null ? '' : o.trackingNo).trim();
      if (!company) return { ok: false, reason: '请选择物流公司' };
      if (SHIP_COMPANIES.indexOf(company) === -1) {
        return { ok: false, reason: '物流公司需为：' + SHIP_COMPANIES.join('/') };
      }
      if (!trackingNo) return { ok: false, reason: '请填写物流单号' };
      order.status = '已发货';
      order.company = company;
      order.trackingNo = trackingNo;
      order.shippedAt = new Date().toISOString();
      store.save();
      auditLog('order.ship', order.id, '发货：' + company + ' ' + trackingNo);
      return { ok: true, order: order };
    },

    confirmReceipt: function (id) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var order = findOrder(store, id);
      if (!order) return { ok: false, reason: '订单不存在' };
      if (order.status !== '已发货') {
        return { ok: false, reason: '仅已发货订单可确认收货，当前状态：' + order.status };
      }
      order.status = '已完成';
      order.confirmedAt = new Date().toISOString();
      // 会员积分：按实付 total（元向下取整）加积分（chunk 5）
      if (order.memberId) {
        var memberMod = getMember();
        if (memberMod) {
          var pts = Math.floor(order.total / 100);
          if (pts > 0) {
            var added = memberMod.addPoints(order.memberId, pts);
            if (added && added.ok) {
              order.pointsEarned = pts;
            }
          }
        }
      }
      store.save();
      auditLog('order.receive', order.id, '确认收货');
      return { ok: true, order: order };
    },

    getTimeline: function (order) {
      if (!order) return [];
      var steps = [{ time: order.createdAt, text: '订单已下单' }];
      if (order.status === '已取消') {
        if (order.canceledAt) {
          steps.push({ time: order.canceledAt, text: '订单已取消' });
        }
        return steps;
      }
      if (order.shippedAt) {
        steps.push({
          time: order.shippedAt,
          text: '已发货 · ' + (order.company || '') + ' ' + (order.trackingNo || '')
        });
        steps.push({ time: addMs(order.shippedAt, DAY_MS), text: '运输中' });
        steps.push({ time: addMs(order.shippedAt, 2 * DAY_MS), text: '派送中' });
        steps.push({
          time: addMs(order.shippedAt, 3 * DAY_MS),
          text: order.status === '已完成' ? '已签收' : '已签收（预计）'
        });
      }
      return steps;
    },

    // ---------- 订单列表页 ----------

    renderList: function (el, status) {
      if (!el) return;
      ensureLoaded();
      var self = this;
      var st = status || '';
      var tabs = ['', '待发货', '已发货', '已完成', '已取消', '退货中', '已退货'];
      var tabsHtml = tabs.map(function (t) {
        return '<button type="button" class="list-tab' + (t === st ? ' is-active' : '') +
          '" data-orders-tab="' + escapeHtml(t) + '">' + (t === '' ? '全部' : escapeHtml(t)) + '</button>';
      }).join('');

      el.innerHTML =
        '<section class="orders-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">我的订单</h1>' +
            '<p class="cart-subtitle">查询订单状态、物流跟踪与退换货申请</p>' +
          '</div>' +
          '<div class="list-tabs" id="orders-tabs">' + tabsHtml + '</div>' +
          '<div id="orders-list"></div>' +
        '</section>';

      this._renderOrdersRegion(el, st);
      if (!el._cmOrdersBound) {
        this._bindListEvents(el);
        el._cmOrdersBound = true;
      }
    },

    _renderOrdersRegion: function (el, status) {
      var self = this;
      var st = status || '';
      var listEl = el.querySelector ? el.querySelector('#orders-list') : null;
      if (!listEl) return;

      // 同步 Tab 高亮
      var tabs = el.querySelectorAll ? el.querySelectorAll('[data-orders-tab]') : [];
      for (var t = 0; t < tabs.length; t++) {
        if (tabs[t].getAttribute('data-orders-tab') === st) {
          tabs[t].classList.add('is-active');
        } else {
          tabs[t].classList.remove('is-active');
        }
      }

      var orders = this.list(st ? { status: st } : {});
      if (orders.length === 0) {
        listEl.innerHTML =
          '<div class="cart-empty">' +
            '<div class="cart-empty-mark">单</div>' +
            '<p class="cart-empty-text">' + (st ? '暂无' + escapeHtml(st) + '订单' : '暂无订单，去逛逛吧') + '</p>' +
            '<div class="cart-empty-actions">' +
              '<button type="button" class="btn-primary" data-action="go-home">回首页</button>' +
              '<button type="button" class="btn-outline" data-action="go-list">去逛逛</button>' +
            '</div>' +
          '</div>';
        return;
      }

      var rowsHtml = orders.map(function (od) {
        var thumbs = '';
        var thumbCount = Math.min(od.items.length, 3);
        for (var i = 0; i < thumbCount; i++) {
          var tone = ((parseInt(String(od.items[i].id).replace(/\D/g, ''), 10) || 1) % 6) + 1;
          thumbs += '<div class="order-thumb thumb-gradient-' + tone + '"></div>';
        }
        var totalQty = 0;
        (od.items || []).forEach(function (it) { totalQty += it.qty || 0; });
        var firstItem = od.items && od.items.length ? od.items[0].name : '';
        var multi = od.items && od.items.length > 1 ? ' 等' + od.items.length + '件商品' : '';
        return (
          '<div class="order-card-item" data-order-id="' + escapeHtml(od.id) + '">' +
            '<div class="order-item-head">' +
              '<span class="order-no">' + escapeHtml(od.id) + '</span>' +
              '<span class="status-pill ' + statusClass(od.status) + '">' + escapeHtml(od.status) + '</span>' +
            '</div>' +
            '<div class="order-item-body">' +
              '<div class="order-thumbs">' + thumbs + '</div>' +
              '<div class="order-item-mid">' +
                '<span class="order-count">共 ' + totalQty + ' 件商品' + escapeHtml(multi) + '</span>' +
                (od.items && od.items.length === 1 ? '<span class="order-item-name">' + escapeHtml(firstItem) + '</span>' : '') +
              '</div>' +
              '<div class="order-item-right">' +
                '<span class="order-total-label">实付</span>' +
                '<span class="order-total">' + escapeHtml(formatY(od.total)) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="order-item-foot">' +
              '<span>下单时间 ' + escapeHtml(fmtTime(od.createdAt)) + '</span>' +
              '<button type="button" class="btn-outline order-view-btn" data-action="view-order" data-order-id="' + escapeHtml(od.id) + '">查看详情</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      listEl.innerHTML = '<div class="order-list">' + rowsHtml + '</div>';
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

    _bindListEvents: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;

        var tab = target.closest('[data-orders-tab]');
        if (tab) {
          evt.preventDefault();
          var st = tab.getAttribute('data-orders-tab') || '';
          self._renderOrdersRegion(el, st);
          return;
        }

        var viewBtn = target.closest('[data-action="view-order"]');
        if (viewBtn) {
          evt.preventDefault();
          self._go('#/orders/' + viewBtn.getAttribute('data-order-id'));
          return;
        }

        var action = target.closest('[data-action]');
        if (action && action.getAttribute('data-action') === 'go-home') {
          evt.preventDefault();
          self._go('#/home');
          return;
        }
        if (action && action.getAttribute('data-action') === 'go-list') {
          evt.preventDefault();
          self._go('#/list');
          return;
        }

        var card = target.closest('.order-card-item');
        if (card) {
          evt.preventDefault();
          self._go('#/orders/' + card.getAttribute('data-order-id'));
        }
      });
    },

    // ---------- 订单详情页 ----------

    renderDetail: function (el, orderId) {
      if (!el) return;
      ensureLoaded();
      var self = this;
      var order = this.getOrder(orderId);
      if (!order) {
        el.innerHTML =
          '<section class="orders-page">' +
            '<div class="cart-empty">' +
              '<div class="cart-empty-mark">空</div>' +
              '<p class="cart-empty-text">订单不存在或已失效</p>' +
              '<div class="cart-empty-actions">' +
                '<button type="button" class="btn-primary" data-action="go-orders">返回订单列表</button>' +
              '</div>' +
            '</div>' +
          '</section>';
        this._bindDetailEvents(el);
        return;
      }

      var linesHtml = (order.items || []).map(function (it) {
        return (
          '<div class="checkout-line">' +
            '<span class="checkout-line-name">' + escapeHtml(it.name) + '</span>' +
            '<span class="checkout-line-spec">' + escapeHtml(it.size || '均码') + ' / ' + escapeHtml(it.color || '-') + ' × ' + it.qty + '</span>' +
            '<span class="checkout-line-subtotal">' + escapeHtml(formatY(it.price * it.qty)) + '</span>' +
          '</div>'
        );
      }).join('');

      var timelineHtml = this.getTimeline(order).map(function (step) {
        return (
          '<li class="timeline-item">' +
            '<span class="timeline-dot"></span>' +
            '<div class="timeline-body">' +
              '<div class="timeline-text">' + escapeHtml(step.text) + '</div>' +
              '<div class="timeline-time">' + escapeHtml(fmtTime(step.time)) + '</div>' +
            '</div>' +
          '</li>'
        );
      }).join('');

      // 操作区
      var actionsHtml = '';
      var canCancel = canPerm('orders.cancel');
      var canShip = canPerm('orders.ship');
      if (order.status === '待发货') {
        actionsHtml =
          '<div class="order-actions">' +
            '<button type="button" class="btn-outline" data-action="cancel-order" data-order-id="' + escapeHtml(order.id) + '"' + (canCancel ? '' : ' disabled title="当前角色无此权限"') + '>取消订单</button>' +
            (canCancel ? '' : '<p class="perm-deny-hint">当前角色无此权限：取消订单</p>') +
            '<div class="ship-form">' +
              '<h3 class="checkout-section-title">模拟发货</h3>' +
              '<div class="form-field">' +
                '<label>物流公司</label>' +
                '<select id="ship-company"' + (canShip ? '' : ' disabled') + '>' +
                  SHIP_COMPANIES.map(function (c) { return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>'; }).join('') +
                '</select>' +
              '</div>' +
              '<div class="form-field">' +
                '<label>物流单号</label>' +
                '<input type="text" id="ship-tracking" placeholder="请输入物流单号"' + (canShip ? '' : ' disabled') + '>' +
              '</div>' +
              '<button type="button" class="btn-primary" data-action="ship-order" data-order-id="' + escapeHtml(order.id) + '"' + (canShip ? '' : ' disabled title="当前角色无此权限"') + '>确认发货</button>' +
              (canShip ? '' : '<p class="perm-deny-hint">当前角色无此权限：订单发货 / 取消</p>') +
            '</div>' +
          '</div>';
      } else if (order.status === '已发货') {
        actionsHtml =
          '<div class="order-actions">' +
            '<button type="button" class="btn-primary" data-action="confirm-receipt" data-order-id="' + escapeHtml(order.id) + '">确认收货</button>' +
          '</div>';
      }

      // 退货表单（仅已发货/已完成）
      var returnFormHtml = '';
      if (order.status === '已发货' || order.status === '已完成') {
        var returnLines = (order.items || []).map(function (it, idx) {
          return (
            '<div class="return-line" data-idx="' + idx + '">' +
              '<label class="return-line-check">' +
                '<input type="checkbox" class="return-check" data-idx="' + idx + '" checked>' +
                '<span>' + escapeHtml(it.name) + '（' + escapeHtml(it.size || '均码') + ' / ' + escapeHtml(it.color || '-') + '）</span>' +
              '</label>' +
              '<input type="number" class="return-qty" data-idx="' + idx + '" min="1" max="' + it.qty + '" value="' + it.qty + '">' +
              '<span class="return-qty-max">最多 ' + it.qty + ' 件</span>' +
            '</div>'
          );
        }).join('');
        returnFormHtml =
          '<div class="return-form" id="return-form">' +
            '<h2 class="checkout-section-title">申请退换货</h2>' +
            '<p class="form-hint">勾选需退货的商品并填写数量，提交后订单进入“退货中”，审核通过后按退货件数恢复库存。</p>' +
            returnLines +
            '<div class="form-field">' +
              '<label>退货原因 <i class="required-mark">*</i></label>' +
              '<select id="return-reason">' +
                ['尺码不合适', '质量问题', '与描述不符', '不想要了', '其他'].map(function (r) {
                  return '<option value="' + escapeHtml(r) + '">' + escapeHtml(r) + '</option>';
                }).join('') +
              '</select>' +
            '</div>' +
            '<div class="form-field">' +
              '<label>备注（选填）</label>' +
              '<input type="text" id="return-note" placeholder="补充说明">' +
            '</div>' +
            '<button type="button" class="btn-outline" data-action="submit-return" data-order-id="' + escapeHtml(order.id) + '">提交退货申请</button>' +
            '<div class="field-error" id="return-error" hidden></div>' +
          '</div>';
      } else if (order.status === '退货中' || order.status === '已退货') {
        // 显示关联退货单
        var rt = null;
        if (order.returnId) {
          if (root.CMReturns && typeof root.CMReturns.getReturn === 'function') {
            rt = root.CMReturns.getReturn(order.returnId);
          }
        }
        returnFormHtml = '<div class="return-status-note">退货状态：' + escapeHtml(order.status) + (rt ? '（退货单 ' + escapeHtml(rt.id) + '）' : '') + '</div>';
      }

      var companyLine = order.company ? '<div class="order-card-row"><span>物流公司</span><span>' + escapeHtml(order.company) + '</span></div>' : '';
      var trackingLine = order.trackingNo ? '<div class="order-card-row"><span>物流单号</span><span>' + escapeHtml(order.trackingNo) + '</span></div>' : '';
      var shippedLine = order.shippedAt ? '<div class="order-card-row"><span>发货时间</span><span>' + escapeHtml(fmtTime(order.shippedAt)) + '</span></div>' : '';
      var noteLine = order.note ? '<div class="order-card-row"><span>备注</span><span>' + escapeHtml(order.note) + '</span></div>' : '';

      el.innerHTML =
        '<section class="orders-page">' +
          '<div class="order-detail-head">' +
            '<a href="#/orders" class="link-btn" data-action="go-orders">‹ 返回订单列表</a>' +
            '<h1 class="cart-title">订单详情</h1>' +
          '</div>' +
          '<div class="order-detail-card">' +
            '<div class="order-detail-head-row">' +
              '<span class="order-no">' + escapeHtml(order.id) + '</span>' +
              '<span class="status-pill ' + statusClass(order.status) + '">' + escapeHtml(order.status) + '</span>' +
            '</div>' +
            '<div class="order-card-row"><span>下单时间</span><span>' + escapeHtml(fmtTime(order.createdAt)) + '</span></div>' +
            (order.memberId ? '<div class="order-card-row"><span>下单会员</span><span>' + escapeHtml(order.memberId) + (order.pointsEarned ? '（确认收货得 ' + order.pointsEarned + ' 积分）' : '') + '</span></div>' : '') +
            (order.memberDiscount ? '<div class="order-card-row"><span>会员折扣</span><span>-' + escapeHtml(formatY(order.memberDiscount)) + '</span></div>' : '') +
            (order.couponDiscount ? '<div class="order-card-row"><span>优惠券</span><span>-' + escapeHtml(formatY(order.couponDiscount)) + '</span></div>' : '') +
            shippedLine +
            companyLine +
            trackingLine +
            '<h2 class="checkout-section-title" style="margin-top:14px;">商品明细</h2>' +
            linesHtml +
            '<h2 class="checkout-section-title" style="margin-top:14px;">收货信息</h2>' +
            '<div class="order-card-row"><span>收货人</span><span>' + escapeHtml(order.name) + '</span></div>' +
            '<div class="order-card-row"><span>手机号</span><span>' + escapeHtml(order.phone) + '</span></div>' +
            '<div class="order-card-row"><span>收货地址</span><span>' + escapeHtml(order.address) + '</span></div>' +
            noteLine +
            '<div class="checkout-amounts">' +
              '<div class="amount-row"><span>商品总价</span><span>' + escapeHtml(formatY(order.subtotal)) + '</span></div>' +
              (order.memberDiscount ? '<div class="amount-row"><span>会员折扣</span><span>-' + escapeHtml(formatY(order.memberDiscount)) + '</span></div>' : '') +
              (order.couponDiscount ? '<div class="amount-row"><span>优惠券</span><span>-' + escapeHtml(formatY(order.couponDiscount)) + '</span></div>' : '') +
              '<div class="amount-row"><span>运费</span><span>' + escapeHtml(formatY(order.shipping)) + '</span></div>' +
              '<div class="amount-row amount-total"><span>实付总额</span><span class="cart-total-price">' + escapeHtml(formatY(order.total)) + '</span></div>' +
            '</div>' +
          '</div>' +
          '<div class="timeline-card">' +
            '<h2 class="checkout-section-title">物流时间线</h2>' +
            '<p class="timeline-note">物流信息为演示，时间点按发货时间推算，非真实快递轨迹。</p>' +
            '<ul class="timeline">' + timelineHtml + '</ul>' +
          '</div>' +
          actionsHtml +
          returnFormHtml +
          '<div class="field-error" id="order-inline-notice" hidden></div>' +
        '</section>';

      this._bindDetailEvents(el);
    },

    _bindDetailEvents: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmOrderDetailBound) return;
      el._cmOrderDetailBound = true;

      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;

        var actionEl = target.closest('[data-action]');
        if (actionEl) {
          var act = actionEl.getAttribute('data-action');
          if (act === 'go-orders') {
            evt.preventDefault();
            self._go('#/orders');
            return;
          }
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
          if (act === 'cancel-order') {
            evt.preventDefault();
            var id = actionEl.getAttribute('data-order-id');
            var r = self.cancelOrder(id);
            var notice = el.querySelector('#order-inline-notice');
            if (r.ok) {
              self.renderDetail(el, id);
            } else {
              if (notice) {
                notice.textContent = r.reason || '操作失败';
                notice.hidden = false;
              }
            }
            return;
          }
          if (act === 'ship-order') {
            evt.preventDefault();
            var oid = actionEl.getAttribute('data-order-id');
            var company = (el.querySelector('#ship-company') || {}).value || '';
            var tracking = (el.querySelector('#ship-tracking') || {}).value || '';
            var r2 = self.shipOrder(oid, { company: company, trackingNo: tracking });
            if (r2.ok) {
              self.renderDetail(el, oid);
            } else {
              var n2 = el.querySelector('#order-inline-notice');
              if (n2) { n2.textContent = r2.reason || '操作失败'; n2.hidden = false; }
            }
            return;
          }
          if (act === 'confirm-receipt') {
            evt.preventDefault();
            var cid = actionEl.getAttribute('data-order-id');
            var r3 = self.confirmReceipt(cid);
            if (r3.ok) {
              self.renderDetail(el, cid);
            } else {
              var n3 = el.querySelector('#order-inline-notice');
              if (n3) { n3.textContent = r3.reason || '操作失败'; n3.hidden = false; }
            }
            return;
          }
          if (act === 'submit-return') {
            evt.preventDefault();
            var rid = actionEl.getAttribute('data-order-id');
            // 收集勾选明细
            var items = [];
            var lines = el.querySelectorAll('.return-line');
            for (var i = 0; i < lines.length; i++) {
              var cb = lines[i].querySelector('.return-check');
              if (!cb || !cb.checked) continue;
              var qtyInput = lines[i].querySelector('.return-qty');
              var qty = Number(qtyInput ? qtyInput.value : 0);
              // 找到对应订单明细
              var order = self.getOrder(rid);
              if (!order) return;
              var it = order.items[i];
              items.push({
                productId: it.id,
                size: it.size,
                color: it.color,
                qty: qty
              });
            }
            var reason = (el.querySelector('#return-reason') || {}).value || '';
            var note = (el.querySelector('#return-note') || {}).value || '';
            var retMod = root.CMReturns;
            var r4 = retMod ? retMod.applyReturn(rid, { items: items, reason: reason, note: note }) : { ok: false, reason: '退货模块未加载' };
            if (r4.ok) {
              self.renderDetail(el, rid);
            } else {
              var errEl = el.querySelector('#return-error');
              if (errEl) {
                errEl.textContent = r4.reason || '提交失败';
                errEl.hidden = false;
              }
            }
            return;
          }
        }
      });
    }
  };

  root.CMOrders = CMOrders;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMOrders;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
