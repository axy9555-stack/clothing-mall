(function (root) {
  'use strict';

  var RETURN_REASONS = ['尺码不合适', '质量问题', '与描述不符', '不想要了', '其他'];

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

  function findOrder(store, id) {
    var orders = store.state && Array.isArray(store.state.orders) ? store.state.orders : [];
    for (var i = 0; i < orders.length; i++) {
      if (orders[i] && orders[i].id === id) return orders[i];
    }
    return null;
  }

  function statusClass(st) {
    var map = {
      '待审核': 'st-wait',
      '已通过': 'st-done',
      '已拒绝': 'st-cancel'
    };
    return map[st] || 'st-other';
  }

  var CMReturns = {
    RETURN_REASONS: RETURN_REASONS,

    listReturns: function () {
      var store = getStore();
      if (!store) return [];
      ensureLoaded();
      var returns = Array.isArray(store.state.returns) ? store.state.returns.slice() : [];
      returns.sort(function (a, b) {
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
      return returns;
    },

    getReturn: function (id) {
      var store = getStore();
      if (!store) return null;
      ensureLoaded();
      var returns = Array.isArray(store.state.returns) ? store.state.returns : [];
      for (var i = 0; i < returns.length; i++) {
        if (returns[i] && returns[i].id === id) return returns[i];
      }
      return null;
    },

    /**
     * 申请退货：仅已发货/已完成订单；reason 必填；items 缺省为整单全量。
     * 申请后订单 → 退货中，记录 prevStatus 供拒绝后回退。
     */
    applyReturn: function (orderId, opts) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var order = findOrder(store, orderId);
      if (!order) return { ok: false, reason: '订单不存在' };
      if (order.status !== '已发货' && order.status !== '已完成') {
        return { ok: false, reason: '仅已发货/已完成订单可申请退货，当前状态：' + order.status };
      }
      var o = opts || {};
      var reason = String(o.reason === undefined || o.reason === null ? '' : o.reason).trim();
      if (!reason) return { ok: false, reason: '请选择退货原因' };
      var note = String(o.note === undefined || o.note === null ? '' : o.note).trim();

      // 组装退货明细（默认整单全量）
      var retItems = [];
      if (Array.isArray(o.items) && o.items.length) {
        for (var i = 0; i < o.items.length; i++) {
          var want = o.items[i] || {};
          var line = null;
          for (var j = 0; j < (order.items || []).length; j++) {
            var it = order.items[j];
            if (
              it.id === want.productId &&
              String(it.size || '') === String(want.size || '') &&
              String(it.color || '') === String(want.color || '')
            ) {
              line = it;
              break;
            }
          }
          if (!line) return { ok: false, reason: '退货商品与订单明细不符：' + (want.productId || '') };
          var qty = Number(want.qty);
          if (!Number.isFinite(qty) || Math.floor(qty) !== qty || qty <= 0) {
            return { ok: false, reason: '退货数量无效：' + line.name };
          }
          if (qty > line.qty) {
            return { ok: false, reason: '退货数量不能超过购买数量：' + line.name };
          }
          retItems.push({
            productId: line.id,
            size: line.size,
            color: line.color,
            qty: qty,
            name: line.name,
            price: line.price
          });
        }
      } else {
        retItems = (order.items || []).map(function (it) {
          return {
            productId: it.id,
            size: it.size,
            color: it.color,
            qty: it.qty,
            name: it.name,
            price: it.price
          };
        });
      }
      if (!retItems.length) return { ok: false, reason: '请至少选择一件退货商品' };

      // 退货单号 RT-YYYYMMDD-NNN（按当日已有退货单递增）
      var now = new Date();
      var dateStr = '' + now.getFullYear() + pad(now.getMonth() + 1, 2) + pad(now.getDate(), 2);
      var prefix = 'RT-' + dateStr + '-';
      var returns = Array.isArray(store.state.returns) ? store.state.returns : (store.state.returns = []);
      var maxSeq = 0;
      for (var k = 0; k < returns.length; k++) {
        var rid = returns[k] && returns[k].id;
        if (typeof rid === 'string' && rid.indexOf(prefix) === 0) {
          var seq = parseInt(rid.slice(prefix.length), 10);
          if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
        }
      }
      var returnId = prefix + pad(maxSeq + 1, 3);

      var record = {
        id: returnId,
        orderId: order.id,
        items: retItems,
        reason: reason,
        note: note,
        status: '待审核',
        createdAt: now.toISOString(),
        prevStatus: order.status
      };
      returns.push(record);
      order.status = '退货中';
      order.returnId = returnId;
      store.save();
      auditLog('return.apply', returnId, '订单 ' + order.id + ' 申请退货：' + reason);
      return { ok: true, return: record };
    },

    /**
     * 审核通过：退货单 → 已通过；订单 → 已退货；按退货件数恢复库存。
     */
    approveReturn: function (returnId) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var record = this.getReturn(returnId);
      if (!record) return { ok: false, reason: '退货单不存在' };
      if (record.status !== '待审核') {
        return { ok: false, reason: '仅待审核退货单可审核，当前状态：' + record.status };
      }
      var map = {};
      (store.state.catalog && store.state.catalog.products ? store.state.catalog.products : []).forEach(function (p) {
        map[p.id] = p;
      });
      (record.items || []).forEach(function (line) {
        var p = map[line.productId];
        if (p && typeof p.stock === 'number') p.stock += (line.qty || 0);
      });
      record.status = '已通过';
      record.approvedAt = new Date().toISOString();
      var order = findOrder(store, record.orderId);
      if (order) order.status = '已退货';
      store.save();
      auditLog('return.approve', record.id, '退货审批通过：订单 ' + record.orderId);
      return { ok: true, return: record };
    },

    /**
     * 审核拒绝：退货单 → 已拒绝；订单回退货前原状态（prevStatus）。
     */
    rejectReturn: function (returnId, reason) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var record = this.getReturn(returnId);
      if (!record) return { ok: false, reason: '退货单不存在' };
      if (record.status !== '待审核') {
        return { ok: false, reason: '仅待审核退货单可审核，当前状态：' + record.status };
      }
      record.status = '已拒绝';
      record.rejectReason = String(reason === undefined || reason === null ? '' : reason).trim() || '不符合退货条件';
      record.rejectedAt = new Date().toISOString();
      var order = findOrder(store, record.orderId);
      if (order && order.status === '退货中') {
        order.status = record.prevStatus || '已完成';
      }
      store.save();
      auditLog('return.reject', record.id, '退货审批拒绝：' + record.rejectReason);
      return { ok: true, return: record };
    },

    // ---------- 退货列表页 ----------

    renderReturns: function (el) {
      if (!el) return;
      ensureLoaded();
      var self = this;
      var records = this.listReturns();

      var rowsHtml = '';
      if (!records.length) {
        rowsHtml =
          '<div class="cart-empty">' +
            '<div class="cart-empty-mark">退</div>' +
            '<p class="cart-empty-text">暂无退换货记录，可在订单详情页发起申请</p>' +
            '<div class="cart-empty-actions">' +
              '<button type="button" class="btn-primary" data-action="go-orders">我的订单</button>' +
            '</div>' +
          '</div>';
      } else {
        rowsHtml = records.map(function (rec) {
          var itemCount = 0;
          var names = (rec.items || []).map(function (it) {
            itemCount += it.qty || 0;
            return it.name + ' ×' + it.qty;
          }).join('、');
          return (
            '<div class="return-row" data-return-id="' + escapeHtml(rec.id) + '">' +
              '<div class="order-item-head">' +
                '<span class="order-no">' + escapeHtml(rec.id) + '</span>' +
                '<span class="status-pill ' + statusClass(rec.status) + '">' + escapeHtml(rec.status) + '</span>' +
              '</div>' +
              '<div class="order-card-row"><span>关联订单</span>' +
                '<a href="#/orders/' + escapeHtml(rec.orderId) + '" class="crumb-link">' + escapeHtml(rec.orderId) + '</a>' +
              '</div>' +
              '<div class="order-card-row"><span>退货原因</span><span>' + escapeHtml(rec.reason) + (rec.note ? '（' + escapeHtml(rec.note) + '）' : '') + '</span></div>' +
              '<div class="order-card-row"><span>退货商品</span><span>' + escapeHtml(names) + '，共 ' + itemCount + ' 件</span></div>' +
              (rec.status === '已拒绝' ? '<div class="order-card-row"><span>拒绝原因</span><span>' + escapeHtml(rec.rejectReason || '') + '</span></div>' : '') +
              '<div class="order-card-row"><span>申请时间</span><span>' + escapeHtml(fmtTime(rec.createdAt)) + '</span></div>' +
              (rec.status === '待审核'
                ? '<div class="return-audit">' +
                    '<input type="text" class="reject-reason-input" data-return-id="' + escapeHtml(rec.id) + '" placeholder="拒绝原因（选填）">' +
                    '<button type="button" class="btn-primary" data-action="approve-return" data-return-id="' + escapeHtml(rec.id) + '"' + (canPerm('returns.approve') ? '' : ' disabled title="当前角色无此权限"') + '>通过</button>' +
                    '<button type="button" class="btn-outline" data-action="reject-return" data-return-id="' + escapeHtml(rec.id) + '"' + (canPerm('returns.approve') ? '' : ' disabled title="当前角色无此权限"') + '>拒绝</button>' +
                  '</div>'
                : '') +
            '</div>'
          );
        }).join('');
        rowsHtml = '<div class="return-list">' + rowsHtml + '</div>';
      }

      el.innerHTML =
        '<section class="returns-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">退换货</h1>' +
            '<p class="cart-subtitle">退货申请审核演示：通过后按件恢复库存，拒绝后订单回原状态</p>' +
          '</div>' +
          rowsHtml +
        '</section>';

      if (!el._cmReturnsBound) {
        this._bindEvents(el);
        el._cmReturnsBound = true;
      }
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
      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;
        var actionEl = target.closest('[data-action]');
        if (!actionEl) return;
        var act = actionEl.getAttribute('data-action');

        if (act === 'go-orders') {
          evt.preventDefault();
          self._go('#/orders');
          return;
        }
        if (act === 'approve-return') {
          evt.preventDefault();
          var rid = actionEl.getAttribute('data-return-id');
          var res = self.approveReturn(rid);
          if (res.ok) {
            self.renderReturns(el);
          } else {
            self._showError(el, res.reason);
          }
          return;
        }
        if (act === 'reject-return') {
          evt.preventDefault();
          var rid2 = actionEl.getAttribute('data-return-id');
          var reasonInput = el.querySelector('.reject-reason-input[data-return-id="' + rid2 + '"]');
          var reason = reasonInput ? reasonInput.value : '';
          var res2 = self.rejectReturn(rid2, reason);
          if (res2.ok) {
            self.renderReturns(el);
          } else {
            self._showError(el, res2.reason);
          }
        }
      });
    },

    _showError: function (el, text) {
      if (typeof document === 'undefined') return;
      var err = el.querySelector('#returns-error');
      if (!err) {
        // 动态插入一条行内错误提示（不用弹窗）
        err = document.createElement('div');
        err.id = 'returns-error';
        err.className = 'form-global-error';
        var page = el.querySelector('.returns-page') || el;
        page.insertBefore(err, page.firstChild);
      }
      err.textContent = text || '操作失败';
      err.hidden = false;
      void document;
    }
  };

  root.CMReturns = CMReturns;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMReturns;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
