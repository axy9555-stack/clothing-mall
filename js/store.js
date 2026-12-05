(function (root) {
  'use strict';

  var SEED_VERSION = '2026-12-03f';
  var STORAGE_KEY = 'cm_state_v1';
  var TOP_KEYS = ['catalog', 'cart', 'orders', 'members', 'returns', 'coupons', 'currentMemberId', 'favorites', 'reviews', 'promos', 'currentRole', 'auditLog'];

  var memoryStore = Object.create(null);
  var memoryStorage = {
    getItem: function (key) {
      return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
    },
    setItem: function (key, value) {
      memoryStore[key] = String(value);
    },
    removeItem: function (key) {
      delete memoryStore[key];
    },
    clear: function () {
      memoryStore = Object.create(null);
    }
  };

  function getStorage() {
    if (root && root.localStorage && typeof root.localStorage.getItem === 'function') {
      return root.localStorage;
    }
    if (typeof globalThis !== 'undefined' && globalThis.localStorage && typeof globalThis.localStorage.getItem === 'function') {
      return globalThis.localStorage;
    }
    return memoryStorage;
  }

  function deepClone(val) {
    return JSON.parse(JSON.stringify(val));
  }

  function isMissingValue(val) {
    if (val === undefined || val === null) return true;
    if (Array.isArray(val)) return val.length === 0;
    if (typeof val === 'object') return Object.keys(val).length === 0;
    return false;
  }

  var registeredCatalogSeed = null;

  function resolveCatalogSeed() {
    if (registeredCatalogSeed && registeredCatalogSeed.categories && registeredCatalogSeed.products) {
      return registeredCatalogSeed;
    }
    if (root && root.CMCatalog && typeof root.CMCatalog._getSeed === 'function') {
      registeredCatalogSeed = root.CMCatalog._getSeed();
      return registeredCatalogSeed;
    }
    if (typeof require === 'function') {
      try {
        var catMod = require('./catalog.js');
        if (catMod && typeof catMod._getSeed === 'function') {
          registeredCatalogSeed = catMod._getSeed();
          return registeredCatalogSeed;
        }
      } catch (_) {
        // catalog.js may not be loaded yet
      }
    }
    return { categories: [], products: [] };
  }

  // 种子演示订单：历史订单，商品库存种子值已按扣减后给出，播种时不再扣库存。
  // 金额按商品现价计算，运费按满 300 元包邮口径（不满收 10 元）。
  function buildSeedOrders() {
    var products = resolveCatalogSeed().products || [];
    function find(id) {
      for (var i = 0; i < products.length; i++) {
        if (products[i].id === id) return products[i];
      }
      return null;
    }
    function line(id, qty, size, color) {
      var p = find(id);
      return {
        id: id,
        name: p ? p.name : id,
        price: p ? p.price : 0,
        size: size,
        color: color,
        qty: qty
      };
    }
    return [
      {
        id: 'OD-20261203-001',
        items: [line('C001', 1, 'M', '云朵白'), line('C005', 1, 'L', '花灰')],
        subtotal: 22800,
        shipping: 1000,
        total: 23800,
        name: '张云裳',
        phone: '13800138000',
        address: '上海市静安区南京西路 100 号',
        note: '',
        status: '待发货',
        createdAt: '2026-12-03T02:10:00.000Z'
      },
      {
        id: 'OD-20261203-002',
        items: [line('C010', 2, 'M', '经典黑')],
        subtotal: 35800,
        shipping: 0,
        total: 35800,
        name: '李锦裳',
        phone: '13900139000',
        address: '北京市朝阳区望京街 10 号',
        note: '',
        status: '已发货',
        company: '顺丰',
        trackingNo: 'SF1234567890',
        shippedAt: '2026-12-03T06:00:00.000Z',
        createdAt: '2026-12-03T01:20:00.000Z'
      },
      {
        id: 'OD-20261203-003',
        items: [line('C020', 1, 'S', '香槟粉')],
        subtotal: 23900,
        shipping: 1000,
        total: 24900,
        memberId: 'M001',
        name: '王建国',
        phone: '13800000001',
        address: '广州市天河区体育西路 8 号',
        note: '',
        status: '已完成',
        company: '中通',
        trackingNo: 'ZTO20261203003',
        shippedAt: '2026-12-03T03:30:00.000Z',
        confirmedAt: '2026-12-03T09:00:00.000Z',
        createdAt: '2026-12-03T00:30:00.000Z'
      },
      {
        // chunk 6 新增：已完成种子订单，供 M002 的 C001 种子评价挂靠
        id: 'OD-20261203-004',
        items: [line('C001', 1, 'M', '云朵白'), line('C005', 1, 'L', '花灰')],
        subtotal: 22800,
        shipping: 1000,
        total: 23800,
        memberId: 'M002',
        name: '李晓梅',
        phone: '13800000002',
        address: '深圳市南山区科技园南路 6 号',
        note: '',
        status: '已完成',
        company: '韵达',
        trackingNo: 'YD20261203004',
        shippedAt: '2026-12-03T00:10:00.000Z',
        confirmedAt: '2026-12-03T00:20:00.000Z',
        createdAt: '2026-12-03T00:00:00.000Z'
      },
      {
        // chunk 6 修正：M003 的种子评价须挂自己名下的已完成订单，原挂 004（M002 的单）违反“订单须归属评价会员”口径
        id: 'OD-20261203-005',
        items: [line('C001', 1, 'M', '云朵白')],
        subtotal: 5900,
        shipping: 1000,
        total: 6900,
        memberId: 'M003',
        name: '张伟',
        phone: '13800000003',
        address: '成都市武侯区天府大道 200 号',
        note: '',
        status: '已完成',
        company: '中通',
        trackingNo: 'ZTO20261203005',
        shippedAt: '2026-12-03T01:10:00.000Z',
        confirmedAt: '2026-12-03T01:20:00.000Z',
        createdAt: '2026-12-03T01:00:00.000Z'
      }
    ];
  }

  // 种子会员（chunk 5）：等级按积分给出，只升不降。
  function buildSeedMembers() {
    return [
      { id: 'M001', name: '王建国', phone: '13800000001', points: 25800, level: '钻石' },
      { id: 'M002', name: '李晓梅', phone: '13800000002', points: 8200, level: '金卡' },
      { id: 'M003', name: '张伟', phone: '13800000003', points: 1500, level: '银卡' },
      { id: 'M004', name: '刘芳', phone: '13800000004', points: 320, level: '普通' },
      { id: 'M005', name: '陈强', phone: '13800000005', points: 6100, level: '金卡' },
      { id: 'M006', name: '赵磊', phone: '13800000006', points: 0, level: '普通' }
    ];
  }

  // 种子优惠券（chunk 5）：金额一律整数分。
  function buildSeedCoupons() {
    return [
      { id: 'CP001', name: '满100减10', type: '满减', threshold: 10000, amount: 1000, rate: null, ownerId: '', status: '未使用', expireAt: '2026-12-31T23:59:59.000Z' },
      { id: 'CP002', name: '满200减30', type: '满减', threshold: 20000, amount: 3000, rate: null, ownerId: '', status: '未使用', expireAt: '2026-12-31T23:59:59.000Z' },
      { id: 'CP003', name: '全场8折券', type: '折扣', threshold: 0, amount: 0, rate: 0.8, ownerId: 'M001', status: '未使用', expireAt: '2027-01-31T23:59:59.000Z' }
    ];
  }

  // 种子收藏（chunk 6）：M001 收藏 C001、C010。
  function buildSeedFavorites() {
    return [
      { memberId: 'M001', productId: 'C010', createdAt: '2026-12-03T04:00:00.000Z' },
      { memberId: 'M001', productId: 'C001', createdAt: '2026-12-03T04:10:00.000Z' }
    ];
  }

  // 种子评价（chunk 6）：C001 两条挂新增的已完成订单 004（M002），
  // C020 一条挂已完成的 003（已改为 M001 王建国的订单，保证“归属会员 + 已完成 + 明细含商品”口径一致）。
  function buildSeedReviews() {
    return [
      {
        id: 'RV-20261203-001',
        productId: 'C001',
        memberId: 'M002',
        memberName: '李晓梅',
        orderId: 'OD-20261203-004',
        rating: 5,
        content: '面料很舒服，版型正，值得回购',
        createdAt: '2026-12-03T05:00:00.000Z'
      },
      {
        id: 'RV-20261203-002',
        productId: 'C001',
        memberId: 'M003',
        memberName: '张伟',
        orderId: 'OD-20261203-005',
        rating: 4,
        content: '颜色和图片一致，略薄，春秋穿正好',
        createdAt: '2026-12-03T05:30:00.000Z'
      },
      {
        id: 'RV-20261203-003',
        productId: 'C020',
        memberId: 'M001',
        memberName: '王建国',
        orderId: 'OD-20261203-003',
        rating: 5,
        content: '做工精致，物流也快',
        createdAt: '2026-12-03T07:00:00.000Z'
      }
    ];
  }

  // 种子促销活动（chunk 7）：金额一律整数分；状态随当前时间推导。
  function buildSeedPromos() {
    return [
      {
        id: 'AC-001',
        name: '冬装上新 满300减50',
        desc: '冬装上新季，全馆每满 300 元立减 50 元',
        type: '满减',
        threshold: 30000,
        amount: 5000,
        rate: null,
        startAt: '2026-12-01T00:00:00.000Z',
        endAt: '2026-12-31T23:59:59.000Z'
      },
      {
        id: 'AC-002',
        name: '会员日双倍积分',
        desc: '12 月 15 日会员日，全天下单积分双倍',
        type: '双倍积分',
        threshold: 0,
        amount: 0,
        rate: null,
        startAt: '2026-12-15T00:00:00.000Z',
        endAt: '2026-12-15T23:59:59.000Z'
      },
      {
        id: 'AC-003',
        name: '双十一大促全场8.5折',
        desc: '双十一大促已收官，感谢支持',
        type: '折扣',
        threshold: 0,
        amount: 0,
        rate: 0.85,
        startAt: '2026-11-01T00:00:00.000Z',
        endAt: '2026-11-11T23:59:59.000Z'
      }
    ];
  }

  // 种子操作日志（chunk 8）：10 条，覆盖下单/发货/确认收货/退货申请/退货通过/会员注册/领券/收藏/评价/登录。
  function buildSeedAuditLog() {
    return [
      { id: 'AU-20261203-001', time: '2026-12-03T00:00:00.000Z', user: '王建国', action: 'login', target: 'M001', detail: '会员登录' },
      { id: 'AU-20261203-002', time: '2026-12-03T00:05:00.000Z', user: '赵磊', action: 'member.register', target: 'M006', detail: '注册成为会员' },
      { id: 'AU-20261203-003', time: '2026-12-03T00:10:00.000Z', user: '王建国', action: 'coupon.claim', target: 'CP003', detail: '领取全场8折券' },
      { id: 'AU-20261203-004', time: '2026-12-03T00:15:00.000Z', user: '王建国', action: 'fav.add', target: 'C010', detail: '收藏商品' },
      { id: 'AU-20261203-005', time: '2026-12-03T00:20:00.000Z', user: '刘芳', action: 'order.place', target: 'OD-20261203-002', detail: '下单支付 ¥358.00' },
      { id: 'AU-20261203-006', time: '2026-12-03T00:40:00.000Z', user: '李晓梅', action: 'order.ship', target: 'OD-20261203-004', detail: '发货：韵达 YD20261203004' },
      { id: 'AU-20261203-007', time: '2026-12-03T04:00:00.000Z', user: '李晓梅', action: 'order.receive', target: 'OD-20261203-004', detail: '确认收货' },
      { id: 'AU-20261203-008', time: '2026-12-03T05:00:00.000Z', user: '王建国', action: 'return.apply', target: 'OD-20261203-003', detail: '申请退货：尺码不合适' },
      { id: 'AU-20261203-009', time: '2026-12-03T06:00:00.000Z', user: '王建国', action: 'return.approve', target: 'OD-20261203-003', detail: '退货审批通过：全单退货' },
      { id: 'AU-20261203-010', time: '2026-12-03T06:30:00.000Z', user: '李晓梅', action: 'review.add', target: 'C001', detail: '评价商品：5 星' }
    ];
  }

  function buildSeedState() {
    var catSeed = resolveCatalogSeed();
    return {
      seedVersion: SEED_VERSION,
      catalog: {
        categories: deepClone(catSeed.categories || []),
        products: deepClone(catSeed.products || [])
      },
      cart: [],
      orders: deepClone(buildSeedOrders()),
      members: deepClone(buildSeedMembers()),
      returns: [],
      coupons: deepClone(buildSeedCoupons()),
      currentMemberId: 'M001',
      favorites: deepClone(buildSeedFavorites()),
      reviews: deepClone(buildSeedReviews()),
      promos: deepClone(buildSeedPromos()),
      currentRole: '管理员',
      auditLog: deepClone(buildSeedAuditLog())
    };
  }

  function Y(cents) {
    var n = Number(cents);
    if (!Number.isFinite(n)) n = 0;
    var intCents = Math.round(n);
    if (intCents < 0) {
      return '-¥' + (Math.abs(intCents) / 100).toFixed(2);
    }
    return '¥' + (intCents / 100).toFixed(2);
  }

  var CMStore = {
    SEED_VERSION: SEED_VERSION,
    STORAGE_KEY: STORAGE_KEY,
    TOP_KEYS: TOP_KEYS,
    state: {
      seedVersion: SEED_VERSION,
      catalog: { categories: [], products: [] },
      cart: [],
      orders: [],
      members: [],
      returns: [],
      coupons: [],
      currentMemberId: '',
      favorites: [],
      reviews: [],
      promos: [],
      currentRole: '管理员',
      auditLog: []
    },

    _registerCatalogSeed: function (seed) {
      registeredCatalogSeed = seed;
      if (
        this.state &&
        this.state.catalog &&
        this.state.catalog.categories.length === 0 &&
        this.state.catalog.products.length === 0
      ) {
        this.state.catalog = {
          categories: deepClone(seed.categories || []),
          products: deepClone(seed.products || [])
        };
      }
    },

    _getStorage: getStorage,

    load: function () {
      var storage = getStorage();
      var seed = buildSeedState();
      var raw = storage.getItem(STORAGE_KEY);

      if (raw === null || raw === undefined || raw === '') {
        this.state = seed;
        this.save();
        return this.state;
      }

      var parsed = null;
      var parseOk = false;
      try {
        parsed = JSON.parse(raw);
        parseOk = Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
      } catch (_) {
        parseOk = false;
      }

      if (!parseOk) {
        storage.setItem('cm_backup_legacy', raw);
        this.state = seed;
        this.save();
        return this.state;
      }

      if (parsed.seedVersion !== SEED_VERSION) {
        var oldVer =
          typeof parsed.seedVersion === 'string' && parsed.seedVersion.trim() !== ''
            ? parsed.seedVersion.trim()
            : 'legacy';
        storage.setItem('cm_backup_' + oldVer, JSON.stringify(parsed));
        this.state = seed;
        this.save();
        return this.state;
      }

      var merged = Object.assign({}, parsed, { seedVersion: SEED_VERSION });
      for (var i = 0; i < TOP_KEYS.length; i++) {
        var key = TOP_KEYS[i];
        if (isMissingValue(merged[key])) {
          merged[key] = deepClone(seed[key]);
        }
      }

      if (!merged.catalog || typeof merged.catalog !== 'object' || Array.isArray(merged.catalog)) {
        merged.catalog = deepClone(seed.catalog);
      } else {
        if (isMissingValue(merged.catalog.categories)) {
          merged.catalog.categories = deepClone(seed.catalog.categories);
        }
        if (isMissingValue(merged.catalog.products)) {
          merged.catalog.products = deepClone(seed.catalog.products);
        }
      }

      this.state = merged;
      this.save();
      return this.state;
    },

    save: function () {
      var storage = getStorage();
      if (!this.state || typeof this.state !== 'object') {
        this.state = buildSeedState();
      }
      storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      return this.state;
    },

    reset: function () {
      this.state = buildSeedState();
      this.save();
      return this.state;
    },

    /**
     * 备份导出：当前 state 的 JSON 字符串。
     */
    exportBackup: function () {
      if (!this.state || typeof this.state !== 'object') {
        this.state = buildSeedState();
      }
      return JSON.stringify(this.state);
    },

    /**
     * 备份导入：解析失败拒绝；缺 catalog/orders/members 关键数组拒绝。
     * 导入前把当前 state 备份到 localStorage 键 cm_backup_manual。
     * @returns {ok:true} | {ok:false, reason}
     */
    importBackup: function (jsonStr) {
      var parsed = null;
      try {
        parsed = JSON.parse(String(jsonStr === undefined || jsonStr === null ? '' : jsonStr));
      } catch (e) {
        return { ok: false, reason: 'JSON 解析失败：' + (e && e.message ? e.message : '格式错误') };
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, reason: '备份内容必须是 JSON 对象' };
      }
      if (!parsed.catalog || typeof parsed.catalog !== 'object' || !Array.isArray(parsed.catalog.products)) {
        return { ok: false, reason: '缺少关键数据：catalog.products' };
      }
      if (!Array.isArray(parsed.orders)) {
        return { ok: false, reason: '缺少关键数据：orders' };
      }
      if (!Array.isArray(parsed.members)) {
        return { ok: false, reason: '缺少关键数据：members' };
      }

      // 导入前先把当前数据备份到 cm_backup_manual
      var storage = this._getStorage();
      try {
        storage.setItem('cm_backup_manual', this.exportBackup());
      } catch (_) {
        // 备份失败不阻断导入（如存储已满），继续导入
      }

      // 缺失的顶层键用种子默认值补齐，保证页面可正常运行
      var seed = buildSeedState();
      for (var i = 0; i < TOP_KEYS.length; i++) {
        var key = TOP_KEYS[i];
        if (isMissingValue(parsed[key])) {
          parsed[key] = deepClone(seed[key]);
        }
      }
      parsed.seedVersion = SEED_VERSION;

      this.state = parsed;
      this.save();
      return { ok: true, state: this.state };
    },

    Y: Y
  };

  root.CMStore = CMStore;
  root.Y = Y;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMStore;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
