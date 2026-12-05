(function (root) {
  'use strict';

  // 等级按积分：普通 <1000（无折扣）、银卡 ≥1000（0.95）、金卡 ≥5000（0.9）、钻石 ≥20000（0.85）
  var LEVELS = [
    { name: '普通', min: 0, rate: 1, discountText: '无折扣' },
    { name: '银卡', min: 1000, rate: 0.95, discountText: '9.5 折' },
    { name: '金卡', min: 5000, rate: 0.9, discountText: '9 折' },
    { name: '钻石', min: 20000, rate: 0.85, discountText: '8.5 折' }
  ];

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

  function levelRank(name) {
    for (var i = 0; i < LEVELS.length; i++) {
      if (LEVELS[i].name === name) return i;
    }
    return 0;
  }

  function levelMeta(name) {
    for (var i = 0; i < LEVELS.length; i++) {
      if (LEVELS[i].name === name) return LEVELS[i];
    }
    return LEVELS[0];
  }

  var CMMember = {
    LEVELS: LEVELS,

    /** 积分 -> 等级名（999 普通、1000 银卡、5000 金卡、20000 钻石） */
    levelFor: function (points) {
      var p = Number(points);
      if (!Number.isFinite(p) || p < 0) p = 0;
      var level = LEVELS[0].name;
      for (var i = 0; i < LEVELS.length; i++) {
        if (p >= LEVELS[i].min) level = LEVELS[i].name;
      }
      return level;
    },

    /** 会员折扣率（无折扣为 1）；会员不存在返回 1 */
    discountFor: function (memberId) {
      var m = this.getById(memberId);
      if (!m) return 1;
      return levelMeta(m.level).rate;
    },

    register: function (opts) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var o = opts || {};
      var name = String(o.name === undefined || o.name === null ? '' : o.name).trim();
      var phone = String(o.phone === undefined || o.phone === null ? '' : o.phone).trim();
      if (!name) return { ok: false, reason: '请填写会员姓名' };
      if (!phone) return { ok: false, reason: '请填写手机号' };
      if (!/^\d{11}$/.test(phone)) return { ok: false, reason: '手机号需为 11 位数字' };
      if (this.getByPhone(phone)) return { ok: false, reason: '该手机号已注册' };

      var members = Array.isArray(store.state.members) ? store.state.members : (store.state.members = []);
      var maxSeq = 0;
      for (var i = 0; i < members.length; i++) {
        var mid = members[i] && members[i].id;
        if (typeof mid === 'string' && mid.indexOf('M') === 0) {
          var seq = parseInt(mid.slice(1), 10);
          if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
        }
      }
      var member = {
        id: 'M' + pad(maxSeq + 1, 3),
        name: name,
        phone: phone,
        points: 0,
        level: this.levelFor(0)
      };
      members.push(member);
      store.save();
      auditLog('member.register', member.id, '注册成为会员');
      return { ok: true, member: member };
    },

    getById: function (id) {
      var store = getStore();
      if (!store || !id) return null;
      ensureLoaded();
      var members = Array.isArray(store.state.members) ? store.state.members : [];
      for (var i = 0; i < members.length; i++) {
        if (members[i] && members[i].id === id) return members[i];
      }
      return null;
    },

    getByPhone: function (phone) {
      var store = getStore();
      if (!store) return null;
      ensureLoaded();
      var p = String(phone === undefined || phone === null ? '' : phone).trim();
      var members = Array.isArray(store.state.members) ? store.state.members : [];
      for (var i = 0; i < members.length; i++) {
        if (members[i] && members[i].phone === p) return members[i];
      }
      return null;
    },

    /**
     * 加积分：取整、≥0；同时按新积分刷新等级（只升不降）。
     */
    addPoints: function (memberId, points) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var m = this.getById(memberId);
      if (!m) return { ok: false, reason: '会员不存在' };
      var p = Number(points);
      if (!Number.isFinite(p) || Math.floor(p) !== p || p < 0) {
        return { ok: false, reason: '积分需为非负整数' };
      }
      m.points += p;
      var newLevel = this.levelFor(m.points);
      // 只升不降
      if (levelRank(newLevel) > levelRank(m.level)) {
        m.level = newLevel;
      }
      store.save();
      return { ok: true, member: m, added: p };
    },

    setCurrent: function (memberId) {
      var store = getStore();
      if (!store) return { ok: false, reason: '数据模块未加载' };
      ensureLoaded();
      var m = this.getById(memberId);
      if (!m) return { ok: false, reason: '会员不存在' };
      store.state.currentMemberId = m.id;
      store.save();
      return { ok: true, member: m };
    },

    getCurrent: function () {
      var store = getStore();
      if (!store) return null;
      ensureLoaded();
      var curId = store.state.currentMemberId;
      return curId ? this.getById(curId) : null;
    },

    /** 距下一级还差多少分；钻石返回 null */
    nextLevelGap: function (points) {
      var p = Number(points) || 0;
      var rank = levelRank(this.levelFor(p));
      if (rank >= LEVELS.length - 1) return null;
      return LEVELS[rank + 1].min - p;
    },

    // ---------- 会员页渲染 ----------

    renderMember: function (el) {
      if (!el) return;
      ensureLoaded();
      var self = this;
      var store = getStore();
      var current = this.getCurrent();
      var members = Array.isArray(store.state.members) ? store.state.members : [];

      var currentHtml;
      if (current) {
        var meta = levelMeta(current.level);
        var gap = this.nextLevelGap(current.points);
        var progressHtml = gap === null
          ? '<p class="member-progress-text">已是最高等级，享最高 ' + escapeHtml(meta.discountText) + ' 优惠</p>'
          : '<div class="member-progress"><div class="member-progress-bar"><i style="width:' +
            Math.min(100, Math.round((current.points / (levelMeta(this.levelFor(current.points) === current.level ? current.level : current.level)).min + gap) * 100)) +
            '%"></i></div><p class="member-progress-text">距下一级还差 <strong>' + gap + '</strong> 分</p></div>';
        currentHtml =
          '<div class="member-current">' +
            '<div class="member-current-top">' +
              '<div class="member-avatar">' + escapeHtml(current.name.slice(0, 1)) + '</div>' +
              '<div class="member-current-info">' +
                '<div class="member-current-name">' + escapeHtml(current.name) + ' <span class="status-pill st-shipped">' + escapeHtml(current.level) + '</span></div>' +
                '<div class="member-current-sub">' + escapeHtml(current.id) + ' · ' + escapeHtml(current.phone) + '</div>' +
              '</div>' +
              '<div class="member-current-right">' +
                '<span class="member-points-num">' + current.points + '</span>' +
                '<span class="member-points-label">当前积分</span>' +
              '</div>' +
            '</div>' +
            '<div class="member-current-meta">会员折扣：' + escapeHtml(meta.discountText) + '</div>' +
            progressHtml +
          '</div>';
      } else {
        currentHtml = '<div class="member-current"><p class="cart-empty-text">暂未选择当前会员，可在下方列表中选择</p></div>';
      }

      var rowsHtml = members.map(function (m) {
        var isCur = current && m.id === current.id;
        return (
          '<div class="member-row' + (isCur ? ' is-current' : '') + '" data-member-id="' + escapeHtml(m.id) + '">' +
            '<div class="member-row-info">' +
              '<span class="member-row-name">' + escapeHtml(m.name) + (isCur ? ' <em class="member-current-tag">当前</em>' : '') + '</span>' +
              '<span class="member-row-sub">' + escapeHtml(m.id) + ' · ' + escapeHtml(m.phone) + '</span>' +
            '</div>' +
            '<span class="member-row-points">' + m.points + ' 分</span>' +
            '<span class="status-pill ' + (levelMeta(m.level).rate < 1 ? 'st-shipped' : 'st-cancel') + '">' + escapeHtml(m.level) + '</span>' +
            (isCur ? '' : '<button type="button" class="btn-outline member-switch-btn" data-action="switch-member" data-member-id="' + escapeHtml(m.id) + '">设为当前</button>') +
          '</div>'
        );
      }).join('');

      el.innerHTML =
        '<section class="member-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">会员中心</h1>' +
            '<p class="cart-subtitle">等级只升不降：银卡 1000 分 · 金卡 5000 分 · 钻石 20000 分，确认收货即得积分（实付 1 元 = 1 分）</p>' +
          '</div>' +
          currentHtml +
          '<div class="member-list-wrap">' +
            '<h2 class="checkout-section-title">全部会员（' + members.length + ' 人）</h2>' +
            '<div class="member-list">' + rowsHtml + '</div>' +
            '<form class="member-register" id="member-register">' +
              '<h3 class="checkout-section-title">注册新会员</h3>' +
              '<div class="member-register-row">' +
                '<input type="text" id="member-reg-name" placeholder="会员姓名">' +
                '<input type="tel" id="member-reg-phone" placeholder="11 位手机号" maxlength="11">' +
                '<button type="submit" class="btn-primary">注册</button>' +
              '</div>' +
              '<div class="field-error" id="member-reg-error" hidden></div>' +
            '</form>' +
          '</div>' +
        '</section>';

      this._bindEvents(el);
    },

    _bindEvents: function (el) {
      var self = this;
      if (!el || typeof el.addEventListener !== 'function') return;
      if (el._cmMemberBound) return;
      el._cmMemberBound = true;

      el.addEventListener('click', function (evt) {
        var target = evt.target;
        if (!target || typeof target.closest !== 'function') return;
        var switchBtn = target.closest('[data-action="switch-member"]');
        if (switchBtn) {
          evt.preventDefault();
          var res = self.setCurrent(switchBtn.getAttribute('data-member-id'));
          if (res.ok) self.renderMember(el);
          return;
        }
        if (target.closest('[data-action="go-coupons"]')) {
          evt.preventDefault();
          self._go('#/coupons');
        }
      });

      el.addEventListener('submit', function (evt) {
        var form = evt.target;
        if (!form || form.id !== 'member-register') return;
        evt.preventDefault();
        var nameInput = el.querySelector('#member-reg-name');
        var phoneInput = el.querySelector('#member-reg-phone');
        var errEl = el.querySelector('#member-reg-error');
        var res = self.register({
          name: nameInput ? nameInput.value : '',
          phone: phoneInput ? phoneInput.value : ''
        });
        if (res.ok) {
          if (errEl) errEl.hidden = true;
          if (phoneInput) phoneInput.value = '';
          if (nameInput) nameInput.value = '';
          self.setCurrent(res.member.id);
          self.renderMember(el);
        } else if (errEl) {
          errEl.textContent = res.reason || '注册失败';
          errEl.hidden = false;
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

  root.CMMember = CMMember;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMMember;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
