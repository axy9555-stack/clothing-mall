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

  function pad(n, len) {
    var s = String(n);
    while (s.length < len) s = '0' + s;
    return s;
  }

  function fmtTime(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso);
      return (
        d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2) +
        ' ' + pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2)
      );
    } catch (_) {
      return String(iso);
    }
  }

  /**
   * 操作人：当前会员名；无当前会员时用“系统”。
   */
  function currentUser(store) {
    var state = store && store.state ? store.state : null;
    var mid = state ? state.currentMemberId : '';
    if (mid && Array.isArray(state.members)) {
      for (var i = 0; i < state.members.length; i++) {
        if (state.members[i] && state.members[i].id === mid) {
          return state.members[i].name || mid;
        }
      }
    }
    return '系统';
  }

  var CMAudit = {
    /**
     * 记录一条操作日志：{id 'AU-YYYYMMDD-NNN', time, user, action, target, detail}
     */
    log: function (action, target, detail) {
      var store = getStore();
      if (!store || !store.state) return null;
      if (!Array.isArray(store.state.auditLog)) store.state.auditLog = [];
      var logs = store.state.auditLog;

      var now = new Date();
      var dateStr =
        now.getFullYear() + pad(now.getMonth() + 1, 2) + pad(now.getDate(), 2);

      var maxSeq = 0;
      for (var i = 0; i < logs.length; i++) {
        var id = logs[i] && logs[i].id;
        if (typeof id === 'string' && id.indexOf('AU-' + dateStr + '-') === 0) {
          var seq = parseInt(id.slice(('AU-' + dateStr + '-').length), 10);
          if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
        }
      }

      var entry = {
        id: 'AU-' + dateStr + '-' + pad(maxSeq + 1, 3),
        time: now.toISOString(),
        user: currentUser(store),
        action: String(action || ''),
        target: String(target === undefined || target === null ? '' : target),
        detail: String(detail === undefined || detail === null ? '' : detail)
      };
      logs.push(entry);
      store.save();
      return entry;
    },

    list: function () {
      var store = getStore();
      if (!store) return [];
      var logs = store.state && Array.isArray(store.state.auditLog) ? store.state.auditLog : [];
      return logs.slice();
    },

    /**
     * 按条件过滤：{action, user, keyword}，均可缺省；结果按时间倒序。
     */
    query: function (cond) {
      var o = cond || {};
      var action = o.action ? String(o.action) : '';
      var user = o.user ? String(o.user) : '';
      var keyword = o.keyword ? String(o.keyword).trim() : '';
      var rows = this.list().filter(function (item) {
        if (!item) return false;
        if (action && item.action !== action) return false;
        if (user && item.user !== user) return false;
        if (keyword) {
          var hay = [item.action, item.user, item.target, item.detail].join(' ');
          if (hay.indexOf(keyword) === -1) return false;
        }
        return true;
      });
      rows.sort(function (a, b) {
        var ta = new Date(a.time).getTime() || 0;
        var tb = new Date(b.time).getTime() || 0;
        if (tb !== ta) return tb - ta;
        return String(b.id).localeCompare(String(a.id));
      });
      return rows;
    },

    actions: function () {
      var seen = {};
      var list = [];
      this.list().forEach(function (item) {
        if (item && item.action && !seen[item.action]) {
          seen[item.action] = true;
          list.push(item.action);
        }
      });
      return list.sort();
    },

    // ---------- 操作日志页 ----------

    renderAudit: function (el) {
      if (!el) return;
      var store = getStore();
      if (store && (!store.state || !store.state.catalog || !store.state.catalog.products.length)) {
        store.load();
      }

      if (root.CMRoles && typeof root.CMRoles.can === 'function' && !root.CMRoles.can('audit.view')) {
        el.innerHTML =
          '<section class="audit-page">' +
            '<div class="cart-head"><h1 class="cart-title">操作日志</h1></div>' +
            '<p class="perm-deny-hint perm-deny-block">' + escapeHtml('当前角色（' + root.CMRoles.getRole().name + '）无此权限：查看操作日志') + '</p>' +
          '</section>';
        return;
      }
      var self = this;
      var actions = this.actions();
      var rows = this.query({ action: el._cmAuditAction || '', keyword: el._cmAuditKeyword || '' });

      var optionsHtml = '<option value="">全部动作</option>' + actions.map(function (a) {
        return (
          '<option value="' + escapeHtml(a) + '"' + (el._cmAuditAction === a ? ' selected' : '') + '>' +
            escapeHtml(a) +
          '</option>'
        );
      }).join('');

      var rowsHtml = rows.length
        ? rows.map(function (item) {
            return (
              '<div class="audit-row">' +
                '<span class="audit-time">' + escapeHtml(fmtTime(item.time)) + '</span>' +
                '<span class="audit-user">' + escapeHtml(item.user) + '</span>' +
                '<span class="audit-action"><code>' + escapeHtml(item.action) + '</code></span>' +
                '<span class="audit-target">' + escapeHtml(item.target || '-') + '</span>' +
                '<span class="audit-detail">' + escapeHtml(item.detail || '-') + '</span>' +
              '</div>'
            );
          }).join('')
        : '<p class="review-empty">没有符合条件的操作日志</p>';

      el.innerHTML =
        '<section class="audit-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">操作日志</h1>' +
            '<p class="cart-subtitle">关键业务动作全程留痕，共 ' + self.list().length + ' 条</p>' +
          '</div>' +
          '<div class="audit-filter">' +
            '<select id="audit-action-filter">' + optionsHtml + '</select>' +
            '<input type="text" id="audit-keyword" placeholder="搜索订单号 / 会员 / 动作 / 详情" value="' + escapeHtml(el._cmAuditKeyword || '') + '">' +
            '<button type="button" class="btn-outline" data-action="audit-reset">清空筛选</button>' +
          '</div>' +
          '<div class="audit-list-head audit-row">' +
            '<span class="audit-time">时间</span>' +
            '<span class="audit-user">操作人</span>' +
            '<span class="audit-action">动作</span>' +
            '<span class="audit-target">对象</span>' +
            '<span class="audit-detail">详情</span>' +
          '</div>' +
          '<div class="audit-list" id="audit-list">' + rowsHtml + '</div>' +
        '</section>';

      this._bindEvents(el);
    },

    _bindEvents: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmAuditBound) return;
      el._cmAuditBound = true;
      el.addEventListener('change', function (evt) {
        var t = evt.target;
        if (t && t.id === 'audit-action-filter') {
          el._cmAuditAction = t.value;
          self._rerender(el);
        }
      });
      el.addEventListener('input', function (evt) {
        var t = evt.target;
        if (t && t.id === 'audit-keyword') {
          el._cmAuditKeyword = t.value;
          self._rerender(el);
        }
      });
      el.addEventListener('click', function (evt) {
        var t = evt.target;
        if (t && typeof t.closest === 'function' && t.closest('[data-action="audit-reset"]')) {
          el._cmAuditAction = '';
          el._cmAuditKeyword = '';
          self._rerender(el);
        }
      });
    },

    _rerender: function (el) {
      var rows = this.query({ action: el._cmAuditAction || '', keyword: el._cmAuditKeyword || '' });
      var listEl = el.querySelector ? el.querySelector('#audit-list') : null;
      if (!listEl) return;
      listEl.innerHTML = rows.length
        ? rows.map(function (item) {
            return (
              '<div class="audit-row">' +
                '<span class="audit-time">' + escapeHtml(fmtTime(item.time)) + '</span>' +
                '<span class="audit-user">' + escapeHtml(item.user) + '</span>' +
                '<span class="audit-action"><code>' + escapeHtml(item.action) + '</code></span>' +
                '<span class="audit-target">' + escapeHtml(item.target || '-') + '</span>' +
                '<span class="audit-detail">' + escapeHtml(item.detail || '-') + '</span>' +
              '</div>'
            );
          }).join('')
        : '<p class="review-empty">没有符合条件的操作日志</p>';
    }
  };

  root.CMAudit = CMAudit;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMAudit;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
