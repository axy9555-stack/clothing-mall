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

  var ROLES = [
    { name: '管理员', perms: ['*'] },
    {
      name: '店长',
      perms: [
        'orders.view', 'orders.ship', 'orders.cancel',
        'returns.approve', 'members.view', 'coupons.view',
        'promo.view', 'dashboard.view', 'audit.view'
      ]
    },
    {
      name: '店员',
      perms: ['orders.view', 'orders.ship', 'members.view', 'coupons.view', 'promo.view']
    },
    {
      name: '客服',
      perms: ['orders.view', 'returns.view', 'members.view']
    }
  ];

  // 权限点中文名（角色页展示用）
  var PERM_LABELS = {
    '*': '全部权限',
    'orders.view': '查看订单',
    'orders.ship': '订单发货 / 取消',
    'orders.cancel': '取消订单',
    'returns.view': '查看退换货',
    'returns.approve': '退货审批',
    'members.view': '查看会员',
    'coupons.view': '查看优惠券',
    'promo.view': '查看促销活动',
    'dashboard.view': '查看销售看板',
    'audit.view': '查看操作日志'
  };

  var CMRoles = {
    ROLES: ROLES,
    PERM_LABELS: PERM_LABELS,

    list: function () {
      return ROLES.slice();
    },

    getRole: function () {
      var store = getStore();
      var name = store && store.state ? store.state.currentRole : '';
      var hit = null;
      ROLES.forEach(function (r) {
        if (r.name === name) hit = r;
      });
      return hit || ROLES[0];
    },

    /**
     * 切换当前角色；不存在的角色名拒绝并返回原因。
     */
    setRole: function (name) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      var target = null;
      ROLES.forEach(function (r) {
        if (r.name === name) target = r;
      });
      if (!target) {
        return { ok: false, reason: '角色不存在：' + String(name === undefined || name === null ? '' : name) };
      }
      store.state.currentRole = target.name;
      store.save();
      return { ok: true, role: target.name };
    },

    /**
     * 权限判断：管理员 '*' 通配；其他角色按 perms 列表。
     */
    can: function (perm) {
      var role = this.getRole();
      if (!role) return false;
      if (role.perms.indexOf('*') !== -1) return true;
      return role.perms.indexOf(perm) !== -1;
    },

    /**
     * 无权时的行内提示文案。
     */
    denyText: function (perm) {
      return '当前角色（' + this.getRole().name + '）无此权限：' + (PERM_LABELS[perm] || perm);
    },

    // ---------- 角色权限页（含备份导入导出入口） ----------

    renderRoles: function (el) {
      if (!el) return;
      var store = getStore();
      if (store && (!store.state || !store.state.catalog || !store.state.catalog.products.length)) {
        store.load();
      }
      var self = this;
      var current = this.getRole().name;

      var options = ROLES.map(function (r) {
        return (
          '<option value="' + escapeHtml(r.name) + '"' + (r.name === current ? ' selected' : '') + '>' +
            escapeHtml(r.name) +
          '</option>'
        );
      }).join('');

      var cards = ROLES.map(function (r) {
        var chips = r.perms.map(function (p) {
          var label = PERM_LABELS[p] || p;
          return '<span class="role-perm-chip' + (p === '*' ? ' role-perm-all' : '') + '">' + escapeHtml(label) + '</span>';
        }).join('');
        return (
          '<div class="role-card' + (r.name === current ? ' is-current' : '') + '">' +
            '<div class="role-card-head">' +
              '<span class="role-name">' + escapeHtml(r.name) + '</span>' +
              (r.name === current ? '<span class="status-pill st-done">当前角色</span>' : '') +
            '</div>' +
            '<div class="role-perms">' + chips + '</div>' +
          '</div>'
        );
      }).join('');

      el.innerHTML =
        '<section class="roles-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">角色权限</h1>' +
            '<p class="cart-subtitle">切换查看视角，无权限的操作按钮会置灰并给出行内提示</p>' +
          '</div>' +
          '<div class="role-switcher">' +
            '<label for="role-select">当前角色</label>' +
            '<select id="role-select">' + options + '</select>' +
            '<span class="role-deny-hint" id="role-deny-hint"></span>' +
          '</div>' +
          '<div class="role-cards">' + cards + '</div>' +
          '<div class="backup-panel">' +
            '<h2 class="checkout-section-title">备份与恢复</h2>' +
            '<p class="form-hint">导出当前全部数据为 JSON 文件；导入前会自动把现有数据备份到 localStorage 的 cm_backup_manual 键。</p>' +
            '<div class="backup-actions">' +
              '<button type="button" class="btn-primary" data-action="backup-export">备份导出</button>' +
              '<label class="btn-outline backup-import-label">备份导入<input type="file" id="backup-import-file" accept="application/json,.json"></label>' +
            '</div>' +
            '<p class="form-msg" id="backup-msg"></p>' +
          '</div>' +
        '</section>';

      this._bindEvents(el);
    },

    _bindEvents: function (el) {
      var self = this;
      var store = getStore();
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmRolesBound) return;
      el._cmRolesBound = true;

      // 角色切换
      el.addEventListener('change', function (evt) {
        var t = evt.target;
        if (t && t.id === 'role-select') {
          var res = self.setRole(t.value);
          var hint = el.querySelector('#role-deny-hint');
          if (hint) {
            hint.textContent = res && res.ok ? '已切换为 ' + res.role : (res ? res.reason : '');
          }
          self.renderRoles(el);
        }
      });

      // 备份导出：Blob + a[download]（仅浏览器环境）
      el.addEventListener('click', function (evt) {
        var t = evt.target;
        if (!t || typeof t.closest !== 'function') return;
        if (t.closest('[data-action="backup-export"]')) {
          evt.preventDefault();
          if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
          try {
            var json = store ? store.exportBackup() : '{}';
            var blob = new Blob([json], { type: 'application/json' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            var now = new Date();
            a.href = url;
            a.download =
              'cm-backup-' +
              now.getFullYear() + ('0' + (now.getMonth() + 1)).slice(-2) + ('0' + now.getDate()).slice(-2) +
              '.json';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            var msg = el.querySelector('#backup-msg');
            if (msg) {
              msg.textContent = '备份已导出';
              msg.classList.remove('is-error');
            }
          } catch (e) {
            var msg2 = el.querySelector('#backup-msg');
            if (msg2) {
              msg2.textContent = '导出失败：' + e.message;
              msg2.classList.add('is-error');
            }
          }
        }
      });

      // 备份导入：文件选择 → FileReader → importBackup
      el.addEventListener('change', function (evt) {
        var t = evt.target;
        if (!t || t.id !== 'backup-import-file') return;
        var file = t.files && t.files[0];
        var msg = el.querySelector('#backup-msg');
        if (!file) return;
        if (typeof FileReader === 'undefined') {
          if (msg) {
            msg.textContent = '当前环境不支持文件导入';
            msg.classList.add('is-error');
          }
          return;
        }
        var reader = new FileReader();
        reader.onload = function () {
          var res = store ? store.importBackup(String(reader.result)) : { ok: false, reason: '数据模块未加载' };
          if (msg) {
            msg.textContent = res && res.ok ? '备份导入成功，数据已恢复' : '导入失败：' + (res ? res.reason : '未知错误');
            msg.classList.toggle('is-error', !(res && res.ok));
          }
          if (res && res.ok) {
            self.renderRoles(el);
          }
        };
        reader.onerror = function () {
          if (msg) {
            msg.textContent = '文件读取失败';
            msg.classList.add('is-error');
          }
        };
        reader.readAsText(file, 'utf-8');
      });
    }
  };

  root.CMRoles = CMRoles;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMRoles;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
