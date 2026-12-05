(function (root) {
  'use strict';

  // 销售看板：全部方法只读，不触发存储的加载/落盘，不修改 state。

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

  function completedOrders(state) {
    return (state && Array.isArray(state.orders) ? state.orders : []).filter(function (od) {
      return od && od.status === '已完成';
    });
  }

  function pad(n) {
    return String(n).length < 2 ? '0' + n : String(n);
  }

  function dateKey(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  var CMDashboard = {
    /**
     * 总览：{totalRevenue, completedOrders, totalOrders, avgOrderValue, membersByLevel, lowStock}
     */
    summary: function () {
      var store = getStore();
      var state = store && store.state ? store.state : null;
      var orders = state && Array.isArray(state.orders) ? state.orders : [];
      var completed = completedOrders(state);

      var totalRevenue = 0;
      for (var i = 0; i < completed.length; i++) {
        totalRevenue += Number(completed[i].total) || 0;
      }

      var members = state && Array.isArray(state.members) ? state.members : [];
      var membersByLevel = { '普通': 0, '银卡': 0, '金卡': 0, '钻石': 0 };
      if (root.CMMember && Array.isArray(root.CMMember.LEVELS)) {
        root.CMMember.LEVELS.forEach(function (lv) {
          membersByLevel[lv.name] = 0;
        });
      }
      members.forEach(function (m) {
        if (m && membersByLevel[m.level] !== undefined) {
          membersByLevel[m.level] += 1;
        }
      });

      var products = state && state.catalog && Array.isArray(state.catalog.products) ? state.catalog.products : [];
      var lowStock = products.filter(function (p) {
        return p && typeof p.stock === 'number' && p.stock < 10;
      });

      return {
        totalRevenue: totalRevenue,
        completedOrders: completed.length,
        totalOrders: orders.length,
        avgOrderValue: completed.length ? Math.round(totalRevenue / completed.length) : 0,
        membersByLevel: membersByLevel,
        lowStock: lowStock
      };
    },

    /**
     * 按分类汇总已完成订单的商品销售额（明细快照 price×qty）。
     * @returns [{categoryId, name, revenue, qty}] 按 revenue 降序
     */
    revenueByCategory: function () {
      var store = getStore();
      var catalog = getCatalog();
      var state = store && store.state ? store.state : null;
      var completed = completedOrders(state);

      var byCat = {};
      var order = [];
      completed.forEach(function (od) {
        (od.items || []).forEach(function (it) {
          var product = catalog ? catalog.getById(it.id) : null;
          var catId = product ? product.categoryId : '其他';
          if (!byCat[catId]) {
            byCat[catId] = { categoryId: catId, name: '', revenue: 0, qty: 0 };
            order.push(byCat[catId]);
          }
          byCat[catId].revenue += (Number(it.price) || 0) * (Number(it.qty) || 0);
          byCat[catId].qty += Number(it.qty) || 0;
        });
      });

      // 分类名
      var cats = catalog ? catalog.categories() : [];
      var nameMap = {};
      cats.forEach(function (c) {
        nameMap[c.categoryId] = c.name;
      });
      order.forEach(function (row) {
        row.name = nameMap[row.categoryId] || '其他';
      });

      return order.slice().sort(function (a, b) {
        return b.revenue - a.revenue;
      });
    },

    /**
     * 按已完成订单销量汇总前 n 商品：[{productId, name, qty, revenue}]
     */
    topProducts: function (n) {
      var store = getStore();
      var state = store && store.state ? store.state : null;
      var completed = completedOrders(state);

      var map = {};
      var list = [];
      completed.forEach(function (od) {
        (od.items || []).forEach(function (it) {
          if (!map[it.id]) {
            map[it.id] = { productId: it.id, name: it.name, qty: 0, revenue: 0 };
            list.push(map[it.id]);
          }
          map[it.id].qty += Number(it.qty) || 0;
          map[it.id].revenue += (Number(it.price) || 0) * (Number(it.qty) || 0);
        });
      });

      list.sort(function (a, b) {
        if (b.qty !== a.qty) return b.qty - a.qty;
        return b.revenue - a.revenue;
      });

      if (n === undefined || n === null) return list;
      var count = Number(n);
      if (!Number.isFinite(count) || count <= 0) return [];
      return list.slice(0, Math.floor(count));
    },

    /**
     * 最近 days 天每天的已完成订单 total 之和（按 createdAt 本地日期，含 0 的日子）。
     * @returns [{date 'YYYY-MM-DD', revenue, orders}] 按日期升序
     */
    dailyRevenue: function (days, now) {
      var n = Number(days);
      if (!Number.isFinite(n) || n <= 0) return [];
      n = Math.floor(n);
      var end = now === undefined || now === null ? new Date() : new Date(now);
      var store = getStore();
      var state = store && store.state ? store.state : null;
      var completed = completedOrders(state);

      var result = [];
      var byDate = {};
      for (var i = n - 1; i >= 0; i--) {
        var d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
        var key = dateKey(d);
        var row = { date: key, revenue: 0, orders: 0 };
        byDate[key] = row;
        result.push(row);
      }

      completed.forEach(function (od) {
        var key = dateKey(new Date(od.createdAt));
        if (byDate[key]) {
          byDate[key].revenue += Number(od.total) || 0;
          byDate[key].orders += 1;
        }
      });

      return result;
    },

    // ---------- 看板页渲染（只读） ----------

    renderDashboard: function (el) {
      if (!el) return;
      if (root.CMRoles && typeof root.CMRoles.can === 'function' && !root.CMRoles.can('dashboard.view')) {
        el.innerHTML =
          '<section class="dashboard-page">' +
            '<div class="cart-head"><h1 class="cart-title">销售看板</h1></div>' +
            '<p class="perm-deny-hint perm-deny-block">' + escapeHtml('当前角色（' + root.CMRoles.getRole().name + '）无此权限：查看销售看板') + '</p>' +
          '</section>';
        return;
      }
      var summary = this.summary();
      var byCat = this.revenueByCategory();
      var top5 = this.topProducts(5);
      var daily = this.dailyRevenue(7);
      var members = 0;
      Object.keys(summary.membersByLevel).forEach(function (k) {
        members += summary.membersByLevel[k];
      });

      var maxRevenue = 0;
      byCat.forEach(function (row) {
        if (row.revenue > maxRevenue) maxRevenue = row.revenue;
      });

      var barsHtml = byCat.length
        ? byCat.map(function (row) {
            var pct = maxRevenue ? Math.round((row.revenue / maxRevenue) * 100) : 0;
            return (
              '<div class="dash-bar-row">' +
                '<span class="dash-bar-label">' + escapeHtml(row.name) + '</span>' +
                '<div class="dash-bar-track"><i class="dash-bar-fill" style="width:' + pct + '%"></i></div>' +
                '<span class="dash-bar-value">' + escapeHtml(formatY(row.revenue)) + ' · ' + row.qty + ' 件</span>' +
              '</div>'
            );
          }).join('')
        : '<p class="review-empty">暂无销售数据</p>';

      var topRows = top5.length
        ? top5.map(function (row, idx) {
            return (
              '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td class="dash-td-name">' + escapeHtml(row.name) + '</td>' +
                '<td>' + row.qty + '</td>' +
                '<td>' + escapeHtml(formatY(row.revenue)) + '</td>' +
              '</tr>'
            );
          }).join('')
        : '<tr><td colspan="4" class="dash-empty">暂无数据</td></tr>';

      var dailyRows = daily.map(function (row) {
        return (
          '<tr>' +
            '<td>' + escapeHtml(row.date) + '</td>' +
            '<td>' + row.orders + '</td>' +
            '<td>' + escapeHtml(formatY(row.revenue)) + '</td>' +
          '</tr>'
        );
      }).join('');

      var lowList = summary.lowStock.length
        ? summary.lowStock.map(function (p) {
            return '<li class="low-stock-item"><span>' + escapeHtml(p.name) + '</span><strong>仅剩 ' + p.stock + ' 件</strong></li>';
          }).join('')
        : '<li class="low-stock-ok">暂无低库存商品（库存 <10 预警）</li>';

      el.innerHTML =
        '<section class="dashboard-page">' +
          '<div class="cart-head">' +
            '<h1 class="cart-title">销售看板</h1>' +
            '<p class="cart-subtitle">基于已完成订单的只读数据看板 · 金额一律整数分</p>' +
          '</div>' +
          '<div class="dash-cards">' +
            '<div class="dash-card"><span class="dash-card-label">总营收</span><span class="dash-card-num">' + escapeHtml(formatY(summary.totalRevenue)) + '</span></div>' +
            '<div class="dash-card"><span class="dash-card-label">已完成单数</span><span class="dash-card-num">' + summary.completedOrders + '</span><span class="dash-card-sub">总订单 ' + summary.totalOrders + ' 单</span></div>' +
            '<div class="dash-card"><span class="dash-card-label">客单价</span><span class="dash-card-num">' + escapeHtml(formatY(summary.avgOrderValue)) + '</span><span class="dash-card-sub">已完成订单均值</span></div>' +
            '<div class="dash-card"><span class="dash-card-label">会员数</span><span class="dash-card-num">' + members + '</span><span class="dash-card-sub">钻石 ' + summary.membersByLevel['钻石'] + ' · 金卡 ' + summary.membersByLevel['金卡'] + ' · 银卡 ' + summary.membersByLevel['银卡'] + ' · 普通 ' + summary.membersByLevel['普通'] + '</span></div>' +
          '</div>' +
          '<div class="dash-block">' +
            '<h2 class="checkout-section-title">分类营收</h2>' +
            '<div class="dash-bars">' + barsHtml + '</div>' +
          '</div>' +
          '<div class="dash-block">' +
            '<h2 class="checkout-section-title">热销 TOP5</h2>' +
            '<table class="dash-table"><thead><tr><th>排名</th><th>商品</th><th>销量</th><th>销售额</th></tr></thead><tbody>' + topRows + '</tbody></table>' +
          '</div>' +
          '<div class="dash-block">' +
            '<h2 class="checkout-section-title">近 7 日营收</h2>' +
            '<table class="dash-table"><thead><tr><th>日期</th><th>订单数</th><th>营收</th></tr></thead><tbody>' + dailyRows + '</tbody></table>' +
          '</div>' +
          '<div class="dash-block">' +
            '<h2 class="checkout-section-title">低库存预警</h2>' +
            '<ul class="low-stock-list">' + lowList + '</ul>' +
          '</div>' +
        '</section>';
    }
  };

  root.CMDashboard = CMDashboard;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMDashboard;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
