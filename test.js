'use strict';

var fs = require('fs');
var path = require('path');

var passed = 0;
var failed = 0;
var failureMessages = [];

function assert(condition, message) {
  if (condition) {
    passed++;
  } else {
    failed++;
    var msg = message || 'Assertion failed';
    failureMessages.push(msg);
    console.error('  ✗ FAIL: ' + msg);
  }
}

function assertEqual(actual, expected, message) {
  var ok = Object.is(actual, expected);
  assert(
    ok,
    (message || 'Expected equal') + ' (actual: ' + JSON.stringify(actual) + ', expected: ' + JSON.stringify(expected) + ')'
  );
}

// 模拟浏览器 localStorage 供测试隔离验证
function createMockStorage() {
  var data = Object.create(null);
  return {
    getItem: function (k) {
      return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null;
    },
    setItem: function (k, v) {
      data[k] = String(v);
    },
    removeItem: function (k) {
      delete data[k];
    },
    clear: function () {
      data = Object.create(null);
    },
    _dump: function () {
      return Object.assign({}, data);
    }
  };
}

global.localStorage = createMockStorage();

var CMStore = require('./js/store.js');
var CMCatalog = require('./js/catalog.js');
var CMHome = require('./js/home.js');

console.log('=== 云裳服装商城 Chunk 1–8 自动化测试 ===\n');

// 1. 金额格式化测试
console.log('[1] 测试金额格式化 Y(分)');
assertEqual(CMStore.Y(19900), '¥199.00', 'Y(19900) 应返回 ¥199.00');
assertEqual(global.Y(19900), '¥199.00', '全局 Y(19900) 应返回 ¥199.00');
assertEqual(CMStore.Y(0), '¥0.00', 'Y(0) 应返回 ¥0.00');
assertEqual(CMStore.Y(2950), '¥29.50', 'Y(2950) 应返回 ¥29.50');

// 2. 分类与商品种子完整性测试
console.log('[2] 测试分类与 40 件商品种子约束');
CMStore.reset();
var categories = CMCatalog.categories();
var products = CMCatalog.list();

assertEqual(categories.length, 6, '分类数量应正好为 6 个');
assertEqual(products.length, 40, '商品数量应正好为 40 件');

var expectedCatIds = ['T01', 'T02', 'T03', 'T04', 'T05', 'T06'];
var expectedCatNames = ['上衣', '裤装', '裙装', '外套', '鞋靴', '配饰'];
for (var c = 0; c < 6; c++) {
  assertEqual(categories[c].categoryId, expectedCatIds[c], '分类 ID 顺序应为 ' + expectedCatIds[c]);
  assertEqual(categories[c].name, expectedCatNames[c], '分类名称应为 ' + expectedCatNames[c]);
  assert(typeof categories[c].sort === 'number', '分类应含数值 sort 字段');
}

var idSet = new Set();
for (var i = 0; i < products.length; i++) {
  var p = products[i];
  var expectedId = 'C' + String(i + 1).padStart(3, '0');
  idSet.add(p.id);
  assertEqual(p.id, expectedId, '商品 ID 应按 C001..C040 编号');
  assert(typeof p.name === 'string' && p.name.trim().length > 0, p.id + ' 名称非空');
  assert(expectedCatIds.indexOf(p.categoryId) !== -1, p.id + ' categoryId 合法');
  assert(Number.isInteger(p.price) && p.price > 0, p.id + ' price 应为正整数分');
  assert(Number.isInteger(p.originalPrice) && p.originalPrice >= p.price, p.id + ' originalPrice >= price');
  assert(Number.isInteger(p.stock) && p.stock >= 0, p.id + ' stock >= 0 且为整数');
  assert(Array.isArray(p.sizes) && p.sizes.length > 0, p.id + ' sizes 非空数组');
  assert(Array.isArray(p.colors) && p.colors.length > 0, p.id + ' colors 非空数组');
  assert(typeof p.rating === 'number' && p.rating >= 4.2 && p.rating <= 5.0, p.id + ' rating 在 4.2–5.0 之间');
  assert(Number.isInteger(p.sales) && p.sales >= 0, p.id + ' sales 为非负整数');
  assert(typeof p.isNew === 'boolean', p.id + ' isNew 为布尔值');
  assert(typeof p.isHot === 'boolean', p.id + ' isHot 为布尔值');
  assert(typeof p.desc === 'string' && p.desc.trim().length > 0, p.id + ' desc 非空');

  // 校验指定品类价格合理区间
  if (p.categoryId === 'T01') {
    assert(p.price >= 5900 && p.price <= 39900, p.id + ' 上衣价格应在 ¥59–¥399');
  } else if (p.categoryId === 'T04') {
    assert(p.price >= 19900 && p.price <= 89900, p.id + ' 外套价格应在 ¥199–¥899');
  } else if (p.categoryId === 'T05') {
    assert(p.price >= 15900 && p.price <= 69900, p.id + ' 鞋靴价格应在 ¥159–¥699');
    assertEqual(JSON.stringify(p.sizes), JSON.stringify(['38', '39', '40', '41', '42']), p.id + ' 鞋靴尺码应为 38–42');
  } else if (p.categoryId === 'T06') {
    assert(p.price >= 2900 && p.price <= 19900, p.id + ' 配饰价格应在 ¥29–¥199');
  }
}
assertEqual(idSet.size, 40, '40 件商品 ID 唯一不重复');

// 3. CMCatalog 查询接口测试
console.log('[3] 测试 CMCatalog 查询方法 (getById / byCategory / search / hot / isNew)');
assertEqual(CMCatalog.getById('C001').id, 'C001', 'getById(C001) 应命中');
assertEqual(CMCatalog.getById('C999'), null, '不存在的商品 getById 应返回 null');

var totalByCat = 0;
for (var k = 0; k < expectedCatIds.length; k++) {
  var cid = expectedCatIds[k];
  var catItems = CMCatalog.byCategory(cid);
  assert(catItems.length > 0, '分类 ' + cid + ' 下应有商品');
  totalByCat += catItems.length;
}
assertEqual(totalByCat, 40, '6 个分类商品数总和应等于 40');

var downResults = CMCatalog.search('羽绒');
assert(downResults.length > 0, "search('羽绒') 应找到含羽绒的商品");
for (var d = 0; d < downResults.length; d++) {
  var text = downResults[d].name + ' ' + downResults[d].desc;
  assert(text.indexOf('羽绒') !== -1, '搜索命中的商品应确实包含“羽绒”');
}

var hot8 = CMCatalog.hot(8);
assertEqual(hot8.length, 8, 'hot(8) 应返回 8 件商品');
for (var h = 1; h < hot8.length; h++) {
  assert(hot8[h - 1].sales >= hot8[h].sales, 'hot(8) 应严格按 sales 降序排列');
}

var new8 = CMCatalog.isNew(8);
assertEqual(new8.length, 8, 'isNew(8) 应返回 8 件商品');
for (var nw = 0; nw < new8.length; nw++) {
  assertEqual(new8[nw].isNew, true, 'isNew(8) 返回的商品 isNew 必须为 true');
}

// 4. CMStore 持久化、版本备份与补齐测试
console.log('[4] 测试 CMStore load / save / 版本迁移备份 / 缺失 TOP_KEY 补齐');
global.localStorage.clear();
var loaded = CMStore.load();
assertEqual(loaded.seedVersion, '2026-12-03f', 'SEED_VERSION 应为 2026-12-03f（chunk 4）');
assertEqual(loaded.catalog.products.length, 40, '初始加载包含 40 件商品');
assertEqual(loaded.cart.length, 0, '初始 cart 为空');
assertEqual(loaded.orders.length, 5, '初始种子含 5 单演示订单（chunk 4/6，005 为 M003 的已完成单）');
assertEqual(loaded.favorites.length, 2, '初始收藏种子 2 条（chunk 6）');
assertEqual(loaded.reviews.length, 3, '初始评价种子 3 条（chunk 6）');
assert(Array.isArray(loaded.returns), '初始 returns 为数组（chunk 4）');
assertEqual(loaded.members.length, 6, '初始种子含 6 名会员（chunk 5）');
assertEqual(loaded.coupons.length, 3, '初始种子含 3 张优惠券（chunk 5）');
assertEqual(loaded.currentMemberId, 'M001', '默认当前会员 M001（chunk 5）');

// 修改用户数据后 save -> load 往返一致
CMStore.state.cart = [{ productId: 'C001', size: 'M', qty: 2 }];
CMStore.state.members = [{ memberId: 'M01', nickname: '测试会员' }];
CMStore.save();

CMStore.state = null;
var reloaded = CMStore.load();
assertEqual(reloaded.cart.length, 1, 'save/load 往返应保留同版本 cart 数据');
assertEqual(reloaded.cart[0].productId, 'C001', 'save/load 往返商品 ID 一致');
assertEqual(reloaded.members.length, 1, 'save/load 往返应保留同版本 members 数据');

// 旧版本号不符 -> 备份到 cm_backup_<旧版本> 并重建
global.localStorage.clear();
global.localStorage.setItem(
  'cm_state_v1',
  JSON.stringify({
    seedVersion: '2025-09-01',
    catalog: { categories: [], products: [] },
    cart: [{ productId: 'OLD', qty: 1 }]
  })
);
var migrated = CMStore.load();
var backupOld = global.localStorage.getItem('cm_backup_2025-09-01');
assert(Boolean(backupOld), '旧版本 state 应备份到 cm_backup_2025-09-01');
assertEqual(JSON.parse(backupOld).cart[0].productId, 'OLD', '备份内容应完整保留旧数据');
assertEqual(migrated.seedVersion, '2026-12-03f', '重建后版本号更新为 2026-12-03f');
assertEqual(migrated.cart.length, 0, '版本不符重建后 cart 应重置为空种子');
assertEqual(migrated.catalog.products.length, 40, '版本不符重建后商品恢复 40 件');

// 无版本号 -> 备份到 cm_backup_legacy
global.localStorage.clear();
global.localStorage.setItem('cm_state_v1', JSON.stringify({ cart: [{ productId: 'LEGACY' }] }));
CMStore.load();
var backupLegacy = global.localStorage.getItem('cm_backup_legacy');
assert(Boolean(backupLegacy), '无版本号旧数据应备份到 cm_backup_legacy');
assertEqual(JSON.parse(backupLegacy).cart[0].productId, 'LEGACY', 'legacy 备份内容正确');

// 同版本缺失 TOP_KEY（undefined / 空对象 / 空数组）按种子补齐，同时保留非空用户数据
global.localStorage.clear();
global.localStorage.setItem(
  'cm_state_v1',
  JSON.stringify({
    seedVersion: '2026-12-03f',
    catalog: {},
    cart: [{ productId: 'C022', size: 'L', qty: 1 }],
    orders: undefined
  })
);
var patched = CMStore.load();
assertEqual(patched.catalog.categories.length, 6, '同版本空对象 catalog 应按种子补齐 6 个分类');
assertEqual(patched.catalog.products.length, 40, '同版本空对象 catalog 应按种子补齐 40 件商品');
assertEqual(patched.cart.length, 1, '同版本非空用户 cart 数据应保留');
assert(Array.isArray(patched.orders), '缺失的 orders (undefined) 应按种子补齐为数组');
assert(Array.isArray(patched.members), '缺失的 members 应按种子补齐为数组');

// 5. 静态文件合规性检查
console.log('[5] 测试静态资源与页面规范');
var htmlContent = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
var homeJsContent = fs.readFileSync(path.join(__dirname, 'js/home.js'), 'utf8');
var cssContent = fs.readFileSync(path.join(__dirname, 'css/style.css'), 'utf8');

assert(htmlContent.indexOf('<title>云裳服装商城</title>') !== -1, 'index.html 标题为“云裳服装商城”');
assert(htmlContent.indexOf('js/store.js?v=20261203') !== -1, '加载 js/store.js?v=20261203');
assert(htmlContent.indexOf('js/catalog.js?v=20261203') !== -1, '加载 js/catalog.js?v=20261203');
assert(htmlContent.indexOf('js/home.js?v=20261203') !== -1, '加载 js/home.js?v=20261203');
assert(htmlContent.indexOf('id="home"') !== -1, 'index.html 包含 #home 容器');
assert(!/https?:\/\//i.test(htmlContent + homeJsContent + cssContent), '不包含任何外链图片或外部资源');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(homeJsContent), 'js/home.js 不使用 alert/confirm/prompt');
assert(homeJsContent.indexOf('#/detail/') !== -1, 'js/home.js 商品卡片点击跳转详情页（chunk 2 行为）');
assert(homeJsContent.indexOf('#/list?cat=') !== -1, 'js/home.js 分类入口跳转列表页带分类筛选（chunk 2 行为）');
assert(typeof CMHome.render === 'function', 'CMHome.render 方法已导出');

// 模拟最小容器测试 CMHome.render(el) 渲染输出
var mockEl = {
  innerHTML: '',
  querySelector: function () { return null; },
  querySelectorAll: function () { return []; },
  addEventListener: function () {}
};
CMHome.render(mockEl);
CMHome._stopCarousel();
assertEqual((mockEl.innerHTML.match(/class="carousel-slide\b/g) || []).length, 3, 'CMHome.render 应渲染 3 张轮播 banner');
assertEqual((mockEl.innerHTML.match(/class="category-card\b/g) || []).length, 6, 'CMHome.render 应渲染 6 个分类入口卡片');
assertEqual((mockEl.innerHTML.match(/class="product-card\b/g) || []).length, 16, 'CMHome.render 应渲染 8 件新品 + 8 件热销共 16 张商品卡片');
assert(mockEl.innerHTML.indexOf('冬装上新 满300减50') !== -1, '轮播 banner 含真实促销文案');
assert(mockEl.innerHTML.indexOf('data-product-id=') !== -1, '商品卡片带商品 ID 数据供详情页跳转');

// 6. Chunk 2：CMList.filterProducts 纯函数测试
console.log('[6] 测试 CMList.filterProducts（分类/关键词/排序/价格区间）');
var CMList = require('./js/list.js');
var CMDetail = require('./js/detail.js');

// 按分类过滤：只返回该分类商品
var t01 = CMList.filterProducts({ categoryId: 'T01' });
assert(t01.length > 0 && t01.length === CMCatalog.byCategory('T01').length, 'filterProducts T01 数量应与 byCategory 一致');
assert(
  t01.every(function (p) { return p.categoryId === 'T01'; }),
  'filterProducts T01 应只包含上衣分类商品'
);
var t05 = CMList.filterProducts({ categoryId: 'T05' });
assert(t05.every(function (p) { return p.categoryId === 'T05'; }), 'filterProducts T05 应只包含鞋靴分类商品');
assertEqual(CMList.filterProducts({}).length, 40, '不传条件应返回全部 40 件');

// 关键字过滤：'羽绒' 只返回含羽绒的商品
var downFilter = CMList.filterProducts({ keyword: '羽绒' });
assert(downFilter.length > 0, "filterProducts keyword '羽绒' 应有结果");
assert(
  downFilter.every(function (p) {
    return (p.name + ' ' + p.desc).indexOf('羽绒') !== -1;
  }),
  "keyword '羽绒' 每件结果的名称或描述都应含羽绒"
);
// 关键字 + 分类组合
var downT04 = CMList.filterProducts({ keyword: '羽绒', categoryId: 'T04' });
assert(downT04.every(function (p) { return p.categoryId === 'T04'; }), '组合筛选应同时满足分类条件');
assertEqual(downT04.length, downFilter.length, '含羽绒商品应全部属于外套分类');

// 排序：价格升序/降序
var priceAsc = CMList.filterProducts({ sort: 'priceAsc' });
for (var pa = 1; pa < priceAsc.length; pa++) {
  assert(priceAsc[pa - 1].price <= priceAsc[pa].price, 'priceAsc 应按价格升序');
}
var priceDesc = CMList.filterProducts({ sort: 'priceDesc' });
for (var pd = 1; pd < priceDesc.length; pd++) {
  assert(priceDesc[pd - 1].price >= priceDesc[pd].price, 'priceDesc 应按价格降序');
}
assertEqual(priceAsc.length, 40, 'priceAsc 应返回全部商品');

// 排序：销量降序与 hot(8) 前 8 一致
var salesSorted = CMList.filterProducts({ sort: 'sales' });
var hot8Ids = hot8.map(function (p) { return p.id; });
var salesTop8Ids = salesSorted.slice(0, 8).map(function (p) { return p.id; });
assertEqual(JSON.stringify(salesTop8Ids), JSON.stringify(hot8Ids), "sort 'sales' 前 8 应与 hot(8) 一致");

// 价格区间过滤（单位元）
var ranged = CMList.filterProducts({ minPrice: 100, maxPrice: 200 });
assert(ranged.length > 0, '价格区间 100–200 元应有商品');
assert(
  ranged.every(function (p) { return p.price >= 10000 && p.price <= 20000; }),
  '价格区间 100–200 元结果应在 [10000,20000] 分内'
);
var minOnly = CMList.filterProducts({ minPrice: 300 });
assert(minOnly.every(function (p) { return p.price >= 30000; }), '仅最低价 300 元应过滤 price >= 30000 分');
var maxOnly = CMList.filterProducts({ maxPrice: 60 });
assert(maxOnly.every(function (p) { return p.price <= 6000; }), '仅最高价 60 元应过滤 price <= 6000 分');
assertEqual(CMList.filterProducts({ minPrice: '', maxPrice: '' }).length, 40, '空价格字符串表示不限');

// 7. Chunk 2：CMDetail 测试
console.log('[7] 测试 CMDetail.getDetail 与详情页规范');
var d1 = CMDetail.getDetail('C001');
assert(d1 !== null && d1.product && d1.product.id === 'C001', "getDetail('C001') 应返回含商品的对象");
assert(Array.isArray(d1.sizes) && d1.sizes.length > 0, "getDetail('C001').sizes 非空");
assert(Array.isArray(d1.colors) && d1.colors.length > 0, "getDetail('C001').colors 非空");
assertEqual(CMDetail.getDetail('C999'), null, "getDetail('C999') 应返回 null");
assertEqual(CMDetail.getDetail(''), null, '空 id 应返回 null');

// list.js / detail.js 不使用 alert/confirm/prompt
var listJsContent = fs.readFileSync(path.join(__dirname, 'js/list.js'), 'utf8');
var detailJsContent = fs.readFileSync(path.join(__dirname, 'js/detail.js'), 'utf8');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(listJsContent), 'js/list.js 不使用 alert/confirm/prompt');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(detailJsContent), 'js/detail.js 不使用 alert/confirm/prompt');
assert(detailJsContent.indexOf('已加入购物车') !== -1, 'js/detail.js 加购成功行内提示“已加入购物车”（chunk 3 接线）');
assert(detailJsContent.indexOf('CMCart.add') !== -1 || detailJsContent.indexOf('cartMod.add') !== -1, 'js/detail.js 加入购物车调用 CMCart.add（chunk 3 接线）');
assert(detailJsContent.indexOf('商品不存在') !== -1, 'js/detail.js 含“商品不存在”处理');

// index.html 新增容器与脚本检查
assert(htmlContent.indexOf('id="list"') !== -1, 'index.html 包含 #list 容器');
assert(htmlContent.indexOf('id="detail"') !== -1, 'index.html 包含 #detail 容器');
assert(htmlContent.indexOf('js/list.js?v=20261203') !== -1, '加载 js/list.js?v=20261203');
assert(htmlContent.indexOf('js/detail.js?v=20261203') !== -1, '加载 js/detail.js?v=20261203');
assert(htmlContent.indexOf('全部商品') !== -1, '顶部导航含“全部商品”入口');
assert(!/https?:\/\//i.test(htmlContent + listJsContent + detailJsContent), 'chunk 2 文件无外链资源');

// 种子数据未被 chunk 2 更改
var catalogJsContent = fs.readFileSync(path.join(__dirname, 'js/catalog.js'), 'utf8');
assertEqual((catalogJsContent.match(/id: 'C\d{3}'/g) || []).length, 40, '种子仍为 40 件商品未改动');
assertEqual(CMStore.SEED_VERSION, '2026-12-03f', 'SEED_VERSION 保持 2026-12-03f（chunk 4）');

// 8. Chunk 2：渲染烟雾测试（mock 容器）
console.log('[8] 测试 CMList.render / CMDetail.render 输出');
function makeMockEl() {
  var el = {
    innerHTML: '',
    querySelector: function (sel) {
      // 为 #list-results 等子区域返回一个可写入 innerHTML 的假面板
      if (!el._panels[sel]) {
        el._panels[sel] = { innerHTML: '', hidden: false, scrollIntoView: function () {} };
      }
      return el._panels[sel];
    },
    querySelectorAll: function () { return []; },
    addEventListener: function () {},
    _panels: {}
  };
  return el;
}

var mockListEl = makeMockEl();
CMList.render(mockListEl, { categoryId: 'T04' });
assertEqual((mockListEl.innerHTML.match(/class="list-tab\b/g) || []).length, 7, '列表页应渲染全部 + 6 分类共 7 个 Tab');
var listResultsHtml = mockListEl._panels['#list-results'].innerHTML;
assert(listResultsHtml.indexOf('product-card') !== -1, '列表页应复用商品卡片样式');
assertEqual((listResultsHtml.match(/class="product-card\b/g) || []).length, 7, 'T04 外套分类应有 7 张商品卡片');

var mockListAll = makeMockEl();
CMList.render(mockListAll, {});
var allResultsHtml = mockListAll._panels['#list-results'].innerHTML;
assertEqual((allResultsHtml.match(/class="product-card\b/g) || []).length, 40, '全部商品列表应渲染 40 张卡片');

var mockDetailEl = makeMockEl();
CMDetail.render(mockDetailEl, 'C022');
assert(mockDetailEl.innerHTML.indexOf('90白鸭绒防风立领短款羽绒服') !== -1, '详情页渲染商品名称');
assert(mockDetailEl.innerHTML.indexOf('仅剩') === -1, '库存充足时不显示“仅剩 X 件”');
assertEqual((mockDetailEl.innerHTML.match(/data-action="add-cart"/g) || []).length, 1, '详情页含加入购物车按钮');
var sizeChips = (mockDetailEl.innerHTML.match(/class="option-chip size-chip/g) || []).length;
var colorChips = (mockDetailEl.innerHTML.match(/class="option-chip color-chip/g) || []).length;
assert(sizeChips === 4 && colorChips === 3, 'C022 应渲染 4 个尺码和 3 个颜色选项');
assertEqual((mockDetailEl.innerHTML.match(/is-selected/g) || []).length, 2, '尺码/颜色默认各选中第一个');

var mockDetailLow = makeMockEl();
CMDetail.render(mockDetailLow, 'C023');
assert(mockDetailLow.innerHTML.indexOf('仅剩 48 件') === -1, '库存 48 件不触发仅剩提示');
// 找一件低库存商品验证仅剩提示
var lowStock = null;
for (var ls = 0; ls < products.length; ls++) {
  if (products[ls].stock <= 5 && products[ls].stock > 0) { lowStock = products[ls]; break; }
}
if (lowStock) {
  var mockLow = makeMockEl();
  CMDetail.render(mockLow, lowStock.id);
  assert(mockLow.innerHTML.indexOf('仅剩 ' + lowStock.stock + ' 件') !== -1, '库存 ≤5 应显示“仅剩 X 件”');
} else {
  assert(true, '种子中无 ≤5 库存商品（跳过仅剩提示断言）');
}

var mockNotFound = makeMockEl();
CMDetail.render(mockNotFound, 'C999');
assert(mockNotFound.innerHTML.indexOf('商品不存在') !== -1, "详情页 C999 显示“商品不存在”");

// 路由解析测试
var savedLocation = typeof global.location !== 'undefined' ? global.location : undefined;
global.location = { hash: '#/list?cat=T02&kw=%E7%89%9B%E4%BB%94&sort=priceAsc&min=100&max=300' };
var parsedList = CMList.parseHash();
assertEqual(parsedList.page, 'list', '路由应识别 #/list 为列表页');
assertEqual(parsedList.categoryId, 'T02', '路由应解析 cat 参数');
assertEqual(parsedList.keyword, '牛仔', '路由应解析 kw 参数并解码');
assertEqual(parsedList.sort, 'priceAsc', '路由应解析 sort 参数');
assertEqual(parsedList.minPrice, '100', '路由应解析 min 参数');
assertEqual(parsedList.maxPrice, '300', '路由应解析 max 参数');
global.location = { hash: '#/detail/C001' };
var parsedDetail = CMList.parseHash();
assertEqual(parsedDetail.page, 'detail', '路由应识别 #/detail 为详情页');
assertEqual(parsedDetail.productId, 'C001', '路由应解析商品 ID');
global.location = { hash: '#/home' };
assertEqual(CMList.parseHash().page, 'home', '路由应识别 #/home 为首页');
if (savedLocation === undefined) {
  delete global.location;
} else {
  global.location = savedLocation;
}

// 9. Chunk 3：CMCart 购物车逻辑测试
console.log('[9] 测试 CMCart（合并/截断/移除/小计）');
var CMCart = require('./js/cart.js');
var CMCheckout = require('./js/checkout.js');

CMStore.reset();

// add 合并同款同尺码同颜色
var r1 = CMCart.add('C001', { size: 'M', color: '云朵白', qty: 2 });
assert(r1.ok === true, 'add C001 应成功');
CMCart.add('C001', { size: 'M', color: '云朵白', qty: 1 });
assertEqual(CMCart.items().length, 1, '同款同尺码同颜色应合并为一项');
assertEqual(CMCart.count(), 3, '合并后总件数应为 3');
assertEqual(CMCart.items()[0].qty, 3, '合并后明细 qty 应为 3');

// 不同尺码不合并
CMCart.add('C001', { size: 'L', color: '云朵白', qty: 1 });
assertEqual(CMCart.items().length, 2, '不同尺码应各自独立一条明细');
// 不同颜色也不合并
CMCart.add('C001', { size: 'M', color: '曜石黑', qty: 1 });
assertEqual(CMCart.items().length, 3, '不同颜色应各自独立一条明细');

// qty 超库存截断到库存（C021 库存 55）
var c021 = CMCatalog.getById('C021');
var overAdd = CMCart.add('C021', { size: 'S', color: c021.colors[0], qty: 999 });
assertEqual(overAdd.ok, true, '超库存 add 仍应成功但截断');
assertEqual(overAdd.truncated, true, '超库存 add 应返回截断标记');
assert(Boolean(overAdd.message), '超库存 add 应返回截断提示');
var overLine = null;
CMCart.items().forEach(function (it) {
  if (it.productId === 'C021') overLine = it;
});
assertEqual(overLine.qty, 55, '超库存 add 应截断到库存 55 件');

// add 拒绝场景：商品不存在 / qty≤0 / 下架（库存 0）
assertEqual(CMCart.add('C999', {}).ok, false, '不存在商品应拒绝');
assert(Boolean(CMCart.add('C999', {}).reason), '不存在商品拒绝时应返回原因');
assertEqual(CMCart.add('C001', { size: 'M', color: '云朵白', qty: 0 }).ok, false, 'qty=0 应拒绝');
assertEqual(CMCart.add('C001', { size: 'M', color: '云朵白', qty: -2 }).ok, false, 'qty 为负应拒绝');
var stockBefore = CMCatalog.getById('C004').stock;
CMCatalog.getById('C004').stock = 0;
var offShelf = CMCart.add('C004', { qty: 1 });
assertEqual(offShelf.ok, false, '库存 0（下架）应拒绝');
assert(Boolean(offShelf.reason), '下架拒绝时应返回原因');
CMCatalog.getById('C004').stock = stockBefore;

// changeQty 超库存截断 + 到 0 等于移除
var truncQty = CMCart.changeQty('C001', 'M', '云朵白', 9999);
assertEqual(truncQty.ok, true, 'changeQty 超库存应成功');
assertEqual(truncQty.truncated, true, 'changeQty 超库存应返回截断标记');
var c001Line = null;
CMCart.items().forEach(function (it) {
  if (it.productId === 'C001' && it.size === 'M' && it.color === '云朵白') c001Line = it;
});
assertEqual(c001Line.qty, CMCatalog.getById('C001').stock, 'changeQty 超库存应截断到库存');

// 当前购物车：C001 M 云朵白(截断到库存 260)、C001 L 云朵白(1)、C001 M 曜石黑(1)、C021 S(截断到库存 55)，共 4 条
assertEqual(CMCart.items().length, 4, '进入移除测试前应有 4 条明细');
CMCart.changeQty('C001', 'L', '云朵白', 0);
assertEqual(CMCart.items().length, 3, 'changeQty 到 0 应等于移除该明细');
CMCart.changeQty('C001', 'M', '曜石黑', -1);
assertEqual(CMCart.items().length, 2, 'changeQty 为负也应等于移除');

// subtotal 计算正确：当前仅剩 C001 M 云朵白 × 库存 + C021 S × 库存
var subtotalExpected =
  CMCatalog.getById('C001').price * CMCatalog.getById('C001').stock +
  CMCatalog.getById('C021').price * CMCatalog.getById('C021').stock;
assertEqual(CMCart.subtotal(), subtotalExpected, 'subtotal = Σ(单价×件数)');
assertEqual(CMCart.count(), CMCatalog.getById('C001').stock + CMCatalog.getById('C021').stock, 'count = Σ qty');

// 明细带商品快照 name/price
var snapshotLine = CMCart.items()[0];
assertEqual(snapshotLine.name, CMCatalog.getById('C001').name, '明细应带商品 name 快照');
assertEqual(snapshotLine.price, CMCatalog.getById('C001').price, '明细应带商品 price 快照');

// clear 清空
CMCart.clear();
assertEqual(CMCart.count(), 0, 'clear 后 count 为 0');
assertEqual(CMCart.items().length, 0, 'clear 后 items 为空');
assertEqual(CMCart.subtotal(), 0, 'clear 后 subtotal 为 0');

// 10. Chunk 3：CMCheckout 校验与下单测试
console.log('[10] 测试 CMCheckout（校验/下单/库存扣减/运费）');

// 空购物车拒绝下单
var emptyOrder = CMCheckout.placeOrder({ name: '张三', phone: '13800138000', address: '上海市静安区' });
assertEqual(emptyOrder.ok, false, '空购物车 placeOrder 应拒绝');
assert(Boolean(emptyOrder.reason), '空购物车拒绝时应返回原因');

// 收货信息校验
CMCart.add('C001', { size: 'M', color: '云朵白', qty: 2 });
var noPhone = CMCheckout.placeOrder({ name: '张三', phone: '12345', province: '上海', city: '上海市', district: '静安区', detail: '某某路 1 号' });
assertEqual(noPhone.ok, false, '手机号非 11 位应拒绝');
assert(noPhone.errors && noPhone.errors.phone, '手机号非 11 位应返回 phone 字段错误');
var noName = CMCheckout.placeOrder({ name: '', phone: '13800138000', province: '上海', city: '上海市', district: '静安区', detail: '某某路 1 号' });
assertEqual(noName.ok, false, '姓名为空应拒绝');
assert(noName.errors && noName.errors.name, '姓名为空应返回 name 字段错误');
var noAddr = CMCheckout.placeOrder({ name: '张三', phone: '13800138000', city: '杭州市', district: '西湖区', detail: '文三路 9 号' });
assertEqual(noAddr.ok, false, '地址不全应拒绝');
assert(noAddr.errors && noAddr.errors.province, '缺省份应返回 province 字段错误');
assertEqual(CMCart.count(), 2, '校验失败不应影响购物车');

// 不满 300 元：运费 10 元
var stockC001Before = CMCatalog.getById('C001').stock;
var order1 = CMCheckout.placeOrder({
  name: '张三',
  phone: '13800138000',
  province: '上海',
  city: '上海市',
  district: '静安区',
  detail: '某某路 1 号',
  note: '尽快发货'
});
assertEqual(order1.ok, true, '校验通过应下单成功');
assert(order1.order && order1.order.id.indexOf('OD-') === 0, '订单号应以 OD- 开头');
assert(/^OD-\d{8}-\d{3}$/.test(order1.order.id), '订单号格式应为 OD-YYYYMMDD-NNN');
assertEqual(order1.order.status, '待发货', '新订单状态应为待发货');
assertEqual(order1.order.subtotal, CMCatalog.getById('C001').price * 2, '订单 subtotal 应为商品总价');
assertEqual(order1.order.shipping, 1000, '不满 300 元应收运费 10 元');
assertEqual(order1.order.total, order1.order.subtotal + 1000, 'total = subtotal + shipping');
assertEqual(order1.order.items[0].name, CMCatalog.getById('C001').name, '订单明细带下单时商品快照');
assertEqual(order1.order.items[0].qty, 2, '订单明细 qty 正确');
assertEqual(order1.order.createdAt ? true : false, true, '订单含 createdAt');
assertEqual(CMCatalog.getById('C001').stock, stockC001Before - 2, '按件扣库存正确');
assertEqual(CMCart.count(), 0, '下单后购物车已清空');
assertEqual(CMCheckout.getOrder(order1.order.id).id, order1.order.id, 'getOrder 能查到新订单');
assertEqual(CMCheckout.listOrders().length, 6, 'listOrders 应有 6 笔订单（5 单种子 + 新单）');
assertEqual(CMCheckout.getOrder('OD-NOPE-000'), null, 'getOrder 查不到应返回 null');

// 满 300 元包邮：用 C022（¥499）
CMCart.add('C022', { size: 'M', color: '奶霜白', qty: 1 });
var stockC022Before = CMCatalog.getById('C022').stock;
var order2 = CMCheckout.placeOrder({ name: '李四', phone: '13900139000', province: '北京', city: '北京市', district: '朝阳区', detail: '某某路 2 号' });
assertEqual(order2.ok, true, '第二笔下单应成功');
assertEqual(order2.order.subtotal, CMCatalog.getById('C022').price, '订单2 subtotal 正确');
assertEqual(order2.order.shipping, 0, '满 300 元应包邮（运费 0）');
assertEqual(order2.order.total, order2.order.subtotal, '满 300 元 total = subtotal');
assertEqual(CMCatalog.getById('C022').stock, stockC022Before - 1, '订单2 库存扣减正确');
assertEqual(CMCheckout.listOrders().length, 7, 'listOrders 应有 7 笔订单（5 单种子 + 2 新单）');
// 订单号当日递增
assert(order2.order.id !== order1.order.id, '同一日订单号应递增不重复');

// 运费规则纯函数
assertEqual(CMCheckout.shippingFeeFor(29999), 1000, '29999 分应收 10 元运费');
assertEqual(CMCheckout.shippingFeeFor(30000), 0, '30000 分应包邮');
assertEqual(CMCheckout.shippingFeeFor(0), 1000, '0 元应收 10 元运费');

// 库存不足拒绝下单并返回缺货商品名
CMCart.clear();
var c002 = CMCatalog.getById('C002');
var stockC002Before = c002.stock;
CMCart.add('C002', { size: 'S', color: c002.colors[0], qty: 1 });
c002.stock = 0;
var shortOrder = CMCheckout.placeOrder({ name: '王五', phone: '13700137000', province: '广东', city: '广州市', district: '天河区', detail: '某某路 3 号' });
assertEqual(shortOrder.ok, false, '库存不足应拒绝下单');
assert(shortOrder.outOfStock && shortOrder.outOfStock.indexOf(c002.name) !== -1, '拒绝时应返回缺货商品名');
assertEqual(CMCart.count(), 1, '库存不足拒绝后购物车保留');
assertEqual(CMCheckout.listOrders().length, 7, '库存不足不产生新订单');
c002.stock = stockC002Before;
CMCart.clear();

// 11. Chunk 3：静态文件与渲染检查
console.log('[11] 测试 chunk 3 静态资源与页面渲染');
var cartJsContent = fs.readFileSync(path.join(__dirname, 'js/cart.js'), 'utf8');
var checkoutJsContent = fs.readFileSync(path.join(__dirname, 'js/checkout.js'), 'utf8');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(cartJsContent), 'js/cart.js 不使用 alert/confirm/prompt');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(checkoutJsContent), 'js/checkout.js 不使用 alert/confirm/prompt');
assert(cartJsContent.indexOf('购物车是空的，去逛逛') !== -1, 'cart.js 空购物车文案');
assert(checkoutJsContent.indexOf('满 300 元包邮') !== -1 || checkoutJsContent.indexOf('满 300 元包邮') !== -1, 'checkout.js 运费规则文案');
assertEqual((checkoutJsContent.match(/status: '待发货'/g) || []).length, 1, 'checkout.js 生成订单状态待发货');

assert(htmlContent.indexOf('id="cart"') !== -1, 'index.html 包含 #cart 容器');
assert(htmlContent.indexOf('id="checkout"') !== -1, 'index.html 包含 #checkout 容器');
assert(htmlContent.indexOf('js/cart.js?v=20261203') !== -1, '加载 js/cart.js?v=20261203');
assert(htmlContent.indexOf('js/checkout.js?v=20261203') !== -1, '加载 js/checkout.js?v=20261203');
assert(!/https?:\/\//i.test(htmlContent + cartJsContent + checkoutJsContent), 'chunk 3 文件无外链资源');
assertEqual(CMStore.SEED_VERSION, '2026-12-03f', 'SEED_VERSION 保持 2026-12-03f（chunk 4）');
assertEqual((catalogJsContent.match(/id: 'C\d{3}'/g) || []).length, 40, '种子仍为 40 件商品未改动');

// 渲染烟雾测试：购物车页
var mockCartEl = makeMockEl();
CMCart.add('C003', { size: 'M', color: '蓝白条纹', qty: 2 });
CMCart.render(mockCartEl);
var cartItemsHtml = mockCartEl._panels['#cart-items'].innerHTML;
var cartFooterHtml = mockCartEl._panels['#cart-footer'].innerHTML;
assertEqual((cartItemsHtml.match(/class="cart-row"/g) || []).length, 1, '购物车页渲染 1 条明细行');
assert(cartItemsHtml.indexOf(CMCatalog.getById('C003').name) !== -1, '明细行显示商品名称');
assert(cartItemsHtml.indexOf('data-action="inc"') !== -1 && cartItemsHtml.indexOf('data-action="dec"') !== -1, '明细行含数量加减');
assert(cartItemsHtml.indexOf('data-action="del"') !== -1, '明细行含删除按钮');
assert(cartFooterHtml.indexOf('去结算') !== -1, '底部含去结算按钮');
assert(cartFooterHtml.indexOf('¥' + (CMCatalog.getById('C003').price * 2 / 100).toFixed(2)) !== -1, '底部显示正确总价');

// 渲染烟雾测试：空购物车
CMCart.clear();
var mockCartEmpty = makeMockEl();
CMCart.render(mockCartEmpty);
var emptyHtml = mockCartEmpty._panels['#cart-items'].innerHTML;
assert(emptyHtml.indexOf('购物车是空的，去逛逛') !== -1, '空购物车显示引导文案');
assert(emptyHtml.indexOf('go-home') !== -1, '空购物车提供回首页入口');

// 渲染烟雾测试：结算页
CMCart.add('C005', { size: 'L', color: '花灰', qty: 1 });
var mockCheckoutEl = makeMockEl();
CMCheckout.render(mockCheckoutEl);
assert(mockCheckoutEl.innerHTML.indexOf('收货人姓名') !== -1, '结算页含姓名表单');
assert(mockCheckoutEl.innerHTML.indexOf('11 位手机号') !== -1, '结算页含手机号表单');
assert(mockCheckoutEl.innerHTML.indexOf('所在省份') !== -1 && mockCheckoutEl.innerHTML.indexOf('详细地址') !== -1, '结算页含省市区下拉与详细地址表单');
assert(mockCheckoutEl.innerHTML.indexOf('备注') !== -1, '结算页含备注表单');
assert(mockCheckoutEl.innerHTML.indexOf('提交订单') !== -1, '结算页含提交按钮');
assert(mockCheckoutEl.innerHTML.indexOf(CMCatalog.getById('C005').name) !== -1, '结算页显示商品清单');
assert(mockCheckoutEl.innerHTML.indexOf('¥' + (CMCatalog.getById('C005').price / 100).toFixed(2)) !== -1, '结算页显示金额');

// 结算页校验失败行内提示（模拟提交事件）
var mockCheckoutFail = makeMockEl();
CMCheckout.render(mockCheckoutFail);
var fakeFailEvt = { preventDefault: function () {}, target: null };
// 直接调用 placeOrder 已覆盖校验；这里验证 _showErrors 能写入行内错误
var failResult = CMCheckout.placeOrder({ name: '', phone: 'abc' });
assertEqual(failResult.ok, false, '空表单 placeOrder 应拒绝');
CMCheckout._showErrors(mockCheckoutFail, failResult.errors || {});
assert(mockCheckoutFail._panels['[data-error-for="name"]'].hidden === false, '姓名错误行内可见');
assert(mockCheckoutFail._panels['[data-error-for="phone"]'].hidden === false, '手机号错误行内可见');
assert(mockCheckoutFail._panels['[data-error-for="province"]'].hidden === false, '省份错误行内可见');
CMCart.clear();

// 空购物车结算页渲染
var mockCheckoutEmpty = makeMockEl();
CMCheckout.render(mockCheckoutEmpty);
assert(mockCheckoutEmpty.innerHTML.indexOf('购物车是空的') !== -1, '空购物车结算页显示引导');

// 路由新增 #/cart 与 #/checkout
global.location = { hash: '#/cart' };
assertEqual(CMList.parseHash().page, 'cart', '路由应识别 #/cart 为购物车页');
global.location = { hash: '#/checkout' };
assertEqual(CMList.parseHash().page, 'checkout', '路由应识别 #/checkout 为结算页');
global.location = { hash: '#/detail/C001' };
assertEqual(CMList.parseHash().page, 'detail', '原有 #/detail 路由不受影响');
delete global.location;

// 12. Chunk 4：CMOrders 订单管理测试
console.log('[12] 测试 CMOrders（种子订单/筛选/取消/发货/确认收货/时间线）');
var CMOrders = require('./js/orders.js');
var CMReturns = require('./js/returns.js');

CMStore.reset();

// 种子订单：正好 5 单（001 待发货 / 002 已发货 / 003+004+005 已完成）
var allOrders = CMOrders.list({});
assertEqual(allOrders.length, 5, '种子订单应正好 5 单');
var statusCount = {};
allOrders.forEach(function (od) { statusCount[od.status] = (statusCount[od.status] || 0) + 1; });
assertEqual(statusCount['待发货'], 1, '种子状态各一：待发货 × 1');
assertEqual(statusCount['已发货'], 1, '种子状态各一：已发货 × 1');
assertEqual(statusCount['已完成'], 3, '已完成 × 3（003 + 新增 004/005，chunk 6）');
assert(
  allOrders.some(function (od) { return od.id === 'OD-20261203-001'; }) &&
  allOrders.some(function (od) { return od.id === 'OD-20261203-002'; }) &&
  allOrders.some(function (od) { return od.id === 'OD-20261203-003'; }) &&
  allOrders.some(function (od) { return od.id === 'OD-20261203-004'; }) &&
  allOrders.some(function (od) { return od.id === 'OD-20261203-005'; }),
  '种子订单号 OD-20261203-001/002/003/004/005'
);
// 按创建时间倒序
for (var odIdx = 1; odIdx < allOrders.length; odIdx++) {
  assert(allOrders[odIdx - 1].createdAt >= allOrders[odIdx].createdAt, 'list 应按创建时间倒序');
}

// list 按状态过滤
assertEqual(CMOrders.list({ status: '待发货' })[0].id, 'OD-20261203-001', '待发货筛选命中 001');
assertEqual(CMOrders.list({ status: '已发货' })[0].id, 'OD-20261203-002', '已发货筛选命中 002');
assertEqual(CMOrders.list({ status: '已完成' })[0].id, 'OD-20261203-005', '已完成筛选首单为 005（按创建时间倒序）');
assertEqual(CMOrders.list({ status: '已取消' }).length, 0, '已取消筛选为空');
assertEqual(CMOrders.list({}).length, 5, '不过滤返回全部');

// 种子订单金额口径（现价 + 满 300 包邮）
var od1 = CMOrders.getOrder('OD-20261203-001');
assertEqual(od1.subtotal, 5900 + 16900, '001 subtotal = C001 + C005 现价');
assertEqual(od1.shipping, 1000, '001 不满 300 元应收运费 10 元');
assertEqual(od1.total, 23800, '001 total = subtotal + shipping');
var od2 = CMOrders.getOrder('OD-20261203-002');
assertEqual(od2.subtotal, 17900 * 2, '002 subtotal = C010 × 2 现价');
assertEqual(od2.shipping, 0, '002 满 300 元应包邮');
assertEqual(od2.total, 35800, '002 total 正确');
assertEqual(od2.company, '顺丰', '002 种子物流公司顺丰');
assertEqual(od2.trackingNo, 'SF1234567890', '002 种子物流单号');
var od3 = CMOrders.getOrder('OD-20261203-003');
assertEqual(od3.subtotal, 23900, '003 subtotal = C020 现价');
assertEqual(od3.shipping, 1000, '003 不满 300 元应收运费 10 元');
assertEqual(od3.total, 24900, '003 total 正确');

// 物流时间线
var tl2 = CMOrders.getTimeline(od2);
assertEqual(tl2[0].text, '订单已下单', '时间线首步为下单');
assert(tl2.some(function (s) { return s.text.indexOf('已发货') === 0 && s.text.indexOf('SF1234567890') !== -1; }), '已发货订单时间线含发货与单号');
var tlTexts = tl2.map(function (s) { return s.text; });
assert(tlTexts.indexOf('运输中') !== -1 && tlTexts.indexOf('派送中') !== -1, '已发货订单时间线含运输中/派送中');
assert(tlTexts.indexOf('已签收（预计）') !== -1, '已发货订单签收为预计');
for (var tlIdx = 1; tlIdx < tl2.length; tlIdx++) {
  assert(tl2[tlIdx - 1].time <= tl2[tlIdx].time, '时间线按时间升序');
}
var tl3 = CMOrders.getTimeline(od3);
assert(tl3.some(function (s) { return s.text === '已签收'; }), '已完成订单时间线含已签收');
assertEqual(tl3.length, 5, '已完成订单时间线共 5 步（下单/发货/运输中/派送中/已签收）');

// cancelOrder：仅待发货可取消并恢复库存
var stockC001 = CMCatalog.getById('C001').stock;
var stockC005 = CMCatalog.getById('C005').stock;
var cancelRes = CMOrders.cancelOrder('OD-20261203-001');
assertEqual(cancelRes.ok, true, '待发货订单可取消');
assertEqual(cancelRes.order.status, '已取消', '取消后状态为已取消');
assert(Boolean(cancelRes.order.canceledAt), '取消后记录 canceledAt');
assertEqual(CMCatalog.getById('C001').stock, stockC001 + 1, '取消后按件恢复 C001 库存');
assertEqual(CMCatalog.getById('C005').stock, stockC005 + 1, '取消后按件恢复 C005 库存');
var cancelAgain = CMOrders.cancelOrder('OD-20261203-001');
assertEqual(cancelAgain.ok, false, '已取消订单不可再取消');
assert(Boolean(cancelAgain.reason), '重复取消应返回原因');
var cancelShipped = CMOrders.cancelOrder('OD-20261203-002');
assertEqual(cancelShipped.ok, false, '已发货订单取消应拒绝');
assertEqual(CMOrders.getOrder('OD-20261203-002').status, '已发货', '拒绝取消后状态不变');

// shipOrder：仅待发货可发货；先生成一笔新待发货订单
CMCart.clear();
CMCart.add('C003', { size: 'M', color: '蓝白条纹', qty: 1 });
var shipTestOrder = CMCheckout.placeOrder({ name: '测试员', phone: '13600136000', province: '广东', city: '深圳市', district: '南山区', detail: '科技园 1 号' });
assertEqual(shipTestOrder.ok, true, '发货测试用新订单下单成功');
var newId = shipTestOrder.order.id;
assertEqual(shipTestOrder.order.status, '待发货', '新订单状态待发货');
// 待发货订单不可申请退货（在发货前验证）
var retPending = CMReturns.applyReturn(newId, { reason: '质量问题' });
assertEqual(retPending.ok, false, '待发货订单申请退货应拒绝');
var shipNoInfo = CMOrders.shipOrder(newId, {});
assertEqual(shipNoInfo.ok, false, '缺少物流信息应拒绝');
var shipRes = CMOrders.shipOrder(newId, { company: '中通', trackingNo: 'ZTO1234567890' });
assertEqual(shipRes.ok, true, '待发货订单可发货');
assertEqual(shipRes.order.status, '已发货', '发货后状态已发货');
assertEqual(shipRes.order.company, '中通', '写入物流公司');
assertEqual(shipRes.order.trackingNo, 'ZTO1234567890', '写入物流单号');
assert(Boolean(shipRes.order.shippedAt), '写入 shippedAt');
var shipAgain = CMOrders.shipOrder(newId, { company: '顺丰', trackingNo: 'SF999' });
assertEqual(shipAgain.ok, false, '重复发货应拒绝');
assertEqual(CMOrders.getOrder(newId).trackingNo, 'ZTO1234567890', '重复发货不覆盖原物流信息');
var shipBadCompany = CMOrders.shipOrder(newId, { company: '德邦', trackingNo: 'DB1' });
assertEqual(shipBadCompany.ok, false, '非法物流公司应拒绝');

// confirmReceipt：仅已发货可确认
var confirmWrong = CMOrders.confirmReceipt('OD-20261203-003');
assertEqual(confirmWrong.ok, false, '已完成订单确认收货应拒绝');
var confirmRes = CMOrders.confirmReceipt(newId);
assertEqual(confirmRes.ok, true, '已发货订单可确认收货');
assertEqual(confirmRes.order.status, '已完成', '确认后状态已完成');
assert(Boolean(confirmRes.order.confirmedAt), '确认后记录 confirmedAt');
var confirmAgain = CMOrders.confirmReceipt(newId);
assertEqual(confirmAgain.ok, false, '重复确认收货应拒绝');

// 13. Chunk 4：CMReturns 退换货测试
console.log('[13] 测试 CMReturns（申请/审核/库存恢复/回退状态）');
CMCart.clear();

// 原因为空拒绝
var retNoReason = CMReturns.applyReturn('OD-20261203-002', { items: [{ productId: 'C010', size: 'M', color: '经典黑', qty: 1 }], reason: '' });
assertEqual(retNoReason.ok, false, '退货原因为空应拒绝');
assert(Boolean(retNoReason.reason), '原因为空应返回原因');

// 已取消订单申请拒绝
var retCanceled = CMReturns.applyReturn('OD-20261203-001', { reason: '质量问题' });
assertEqual(retCanceled.ok, false, '已取消订单申请退货应拒绝');

// 已完成订单申请退货 → 拒绝后回原状态
var stockC020 = CMCatalog.getById('C020').stock;
var ret3 = CMReturns.applyReturn('OD-20261203-003', { reason: '不想要了', note: '拍错了' });
assertEqual(ret3.ok, true, '已完成订单可申请退货');
assert(ret3.return.id.indexOf('RT-') === 0, '退货单号以 RT- 开头');
assert(/^RT-\d{8}-\d{3}$/.test(ret3.return.id), '退货单号格式 RT-YYYYMMDD-NNN');
assertEqual(ret3.return.status, '待审核', '退货单初始待审核');
assertEqual(ret3.return.prevStatus, '已完成', '记录退货前原状态');
assertEqual(ret3.return.items[0].qty, 1, '默认整单全量退货');
assertEqual(CMOrders.getOrder('OD-20261203-003').status, '退货中', '申请后订单状态退货中');
var rejRes = CMReturns.rejectReturn(ret3.return.id, '超过退货期限');
assertEqual(rejRes.ok, true, '待审核退货单可拒绝');
assertEqual(rejRes.return.status, '已拒绝', '拒绝后退货单已拒绝');
assertEqual(rejRes.return.rejectReason, '超过退货期限', '记录拒绝原因');
assertEqual(CMOrders.getOrder('OD-20261203-003').status, '已完成', '拒绝后订单回原状态已完成');
var rejAgain = CMReturns.rejectReturn(ret3.return.id, '再拒');
assertEqual(rejAgain.ok, false, '重复审核应拒绝');

// 已发货订单申请 → 通过 → 恢复库存且订单已退货
var ret2 = CMReturns.applyReturn('OD-20261203-002', { reason: '尺码不合适' });
assertEqual(ret2.ok, true, '已发货订单可申请退货');
assertEqual(ret2.return.prevStatus, '已发货', '记录退货前原状态已发货');
assertEqual(ret2.return.items[0].qty, 2, '默认按订单数量整件退货');
var stockC010 = CMCatalog.getById('C010').stock;
var apprRes = CMReturns.approveReturn(ret2.return.id);
assertEqual(apprRes.ok, true, '待审核退货单可通过');
assertEqual(apprRes.return.status, '已通过', '通过后退货单已通过');
assertEqual(CMOrders.getOrder('OD-20261203-002').status, '已退货', '通过后订单变已退货');
assertEqual(CMCatalog.getById('C010').stock, stockC010 + 2, '按退货件数恢复库存');
var apprAgain = CMReturns.approveReturn(ret2.return.id);
assertEqual(apprAgain.ok, false, '重复审核应拒绝');
var retAgain = CMReturns.applyReturn('OD-20261203-002', { reason: '质量问题' });
assertEqual(retAgain.ok, false, '已退货订单不可再次申请');

// 退货数量超过购买数量拒绝
var retOver = CMReturns.applyReturn('OD-20261203-003', { items: [{ productId: 'C020', size: od3.items[0].size, color: od3.items[0].color, qty: 5 }], reason: '质量问题' });
assertEqual(retOver.ok, false, '退货数量超过购买数量应拒绝');

// 退货单可查询
assertEqual(CMReturns.getReturn(ret2.return.id).id, ret2.return.id, 'getReturn 可查');
assertEqual(CMReturns.listReturns().length, 2, 'listReturns 应有 2 张退货单');
assertEqual(CMReturns.getReturn('RT-NOPE-000'), null, '查不到返回 null');

// 14. Chunk 4：静态文件与渲染检查
console.log('[14] 测试 chunk 4 静态资源与页面渲染');
var ordersJsContent = fs.readFileSync(path.join(__dirname, 'js/orders.js'), 'utf8');
var returnsJsContent = fs.readFileSync(path.join(__dirname, 'js/returns.js'), 'utf8');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(ordersJsContent), 'js/orders.js 不使用 alert/confirm/prompt');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(returnsJsContent), 'js/returns.js 不使用 alert/confirm/prompt');

assert(htmlContent.indexOf('id="orders"') !== -1, 'index.html 包含 #orders 容器');
assert(htmlContent.indexOf('id="order-detail"') !== -1, 'index.html 包含 #order-detail 容器');
assert(htmlContent.indexOf('id="returns"') !== -1, 'index.html 包含 #returns 容器');
assert(htmlContent.indexOf('js/orders.js?v=20261203') !== -1, '加载 js/orders.js?v=20261203');
assert(htmlContent.indexOf('js/returns.js?v=20261203') !== -1, '加载 js/returns.js?v=20261203');
assert(htmlContent.indexOf('我的订单') !== -1, '顶部导航含“我的订单”入口');
assert(!/https?:\/\//i.test(htmlContent + ordersJsContent + returnsJsContent), 'chunk 4 文件无外链资源');
assertEqual(CMStore.SEED_VERSION, '2026-12-03f', 'SEED_VERSION 为 2026-12-03f');
assertEqual((catalogJsContent.match(/id: 'C\d{3}'/g) || []).length, 40, '商品种子仍为 40 件未改动');

// 渲染烟雾测试：重置到种子态后验证渲染
CMStore.reset();
var mockOrdersEl = makeMockEl();
CMOrders.renderList(mockOrdersEl, '');
var ordersRegionHtml = mockOrdersEl._panels['#orders-list'].innerHTML;
assertEqual((mockOrdersEl.innerHTML.match(/class="list-tab\b/g) || []).length, 7, '订单列表应渲染 7 个状态 Tab');
assertEqual((ordersRegionHtml.match(/class="order-card-item\b/g) || []).length, 5, '订单列表应渲染 5 张订单卡');
assert(ordersRegionHtml.indexOf('OD-20261203-') !== -1, '订单卡显示订单号');

// 状态 Tab 局部重渲染：已完成只命中 003
CMOrders._renderOrdersRegion(mockOrdersEl, '已完成');
var doneRegionHtml = mockOrdersEl._panels['#orders-list'].innerHTML;
assertEqual((doneRegionHtml.match(/class="order-card-item\b/g) || []).length, 3, '已完成筛选应命中 3 单（003 + 004 + 005）');

// 空状态
CMOrders._renderOrdersRegion(makeMockEl(), '不存在状态');

// 渲染烟雾测试：订单详情页
var mockOrderDetail = makeMockEl();
CMOrders.renderDetail(mockOrderDetail, 'OD-20261203-001');
assert(mockOrderDetail.innerHTML.indexOf('订单详情') !== -1, '详情页标题');
assert(mockOrderDetail.innerHTML.indexOf('物流信息为演示') !== -1, '时间线顶部注明物流信息为演示');
assert(mockOrderDetail.innerHTML.indexOf('取消订单') !== -1, '待发货订单显示取消按钮');
assert(mockOrderDetail.innerHTML.indexOf('确认发货') !== -1, '待发货订单显示模拟发货');
assert(mockOrderDetail.innerHTML.indexOf('顺丰') !== -1, '物流公司下拉含顺丰');

var mockOrderDetail2 = makeMockEl();
CMOrders.renderDetail(mockOrderDetail2, 'OD-20261203-003');
assert(mockOrderDetail2.innerHTML.indexOf('提交退货申请') !== -1, '已完成订单显示退货申请表单');
assert(mockOrderDetail2.innerHTML.indexOf('尺码不合适') !== -1, '退货原因下拉含预设选项');

var mockOrderDetailBad = makeMockEl();
CMOrders.renderDetail(mockOrderDetailBad, 'OD-NOPE');
assert(mockOrderDetailBad.innerHTML.indexOf('订单不存在') !== -1, '订单不存在提示');

// 渲染烟雾测试：退货列表页（空态 → 申请一张 → 待审核行）
var mockReturnsEmpty = makeMockEl();
CMReturns.renderReturns(mockReturnsEmpty);
assert(mockReturnsEmpty.innerHTML.indexOf('暂无退换货记录') !== -1, '空退货列表提示');

var smokeRet = CMReturns.applyReturn('OD-20261203-002', { reason: '质量问题' });
assertEqual(smokeRet.ok, true, '渲染测试用退货申请成功');
var mockReturnsEl = makeMockEl();
CMReturns.renderReturns(mockReturnsEl);
assertEqual((mockReturnsEl.innerHTML.match(/class="return-row\b/g) || []).length, 1, '退货列表渲染 1 张退货单');
assert(mockReturnsEl.innerHTML.indexOf('关联订单') !== -1, '退货单显示关联订单');
assert(mockReturnsEl.innerHTML.indexOf('待审核') !== -1, '退货单显示审核状态');
assert(mockReturnsEl.innerHTML.indexOf('data-action="approve-return"') !== -1, '待审核退货单显示通过按钮');
assert(mockReturnsEl.innerHTML.indexOf('data-action="reject-return"') !== -1, '待审核退货单显示拒绝按钮');

// 清理渲染测试数据
CMReturns.rejectReturn(smokeRet.return.id, '渲染测试拒绝');
CMStore.reset();

// 路由新增 #/orders、#/orders/:id、#/returns
global.location = { hash: '#/orders' };
var parsedOrders = CMList.parseHash();
assertEqual(parsedOrders.page, 'orders', '路由应识别 #/orders');
global.location = { hash: '#/orders/OD-20261203-001' };
var parsedOrderDetail = CMList.parseHash();
assertEqual(parsedOrderDetail.page, 'order-detail', '路由应识别 #/orders/:id');
assertEqual(parsedOrderDetail.orderId, 'OD-20261203-001', '路由应解析订单 ID');
global.location = { hash: '#/returns' };
assertEqual(CMList.parseHash().page, 'returns', '路由应识别 #/returns');
global.location = { hash: '#/cart' };
assertEqual(CMList.parseHash().page, 'cart', '原有 #/cart 路由不受影响');
delete global.location;

// 状态流转终态检查：订单状态机覆盖待发货→已取消、待发货→已发货→已完成、已发货→退货中→已退货/回退
CMStore.reset();
assertEqual(CMOrders.list({}).length, 5, '重置后种子订单恢复 5 单');

// 15. Chunk 5：CMMember 会员测试
console.log('[15] 测试 CMMember（等级/注册/折扣/积分/当前会员）');
var CMMember = require('./js/member.js');
var CMCoupon = require('./js/coupon.js');

CMStore.reset();

// 种子 6 名会员
assertEqual(CMMember.getById('M001').name, '王建国', 'M001 王建国');
assertEqual(CMMember.getById('M001').points, 25800, 'M001 25800 分');
assertEqual(CMMember.getById('M001').level, '钻石', 'M001 钻石');
assertEqual(CMMember.getById('M002').level, '金卡', 'M002 金卡');
assertEqual(CMMember.getById('M003').level, '银卡', 'M003 银卡');
assertEqual(CMMember.getById('M004').level, '普通', 'M004 普通');
assertEqual(CMMember.getById('M005').level, '金卡', 'M005 金卡');
assertEqual(CMMember.getById('M006').level, '普通', 'M006 普通');
assertEqual(CMMember.getById('M006').points, 0, 'M006 0 分');
assertEqual(CMMember.getById('M999'), null, '不存在会员返回 null');
assertEqual(CMMember.getByPhone('13800000003').id, 'M003', 'getByPhone 命中');
assertEqual(CMMember.getByPhone('13800000099'), null, 'getByPhone 未命中返回 null');

// levelFor 边界
assertEqual(CMMember.levelFor(0), '普通', '0 分普通');
assertEqual(CMMember.levelFor(999), '普通', '999 分普通');
assertEqual(CMMember.levelFor(1000), '银卡', '1000 分银卡');
assertEqual(CMMember.levelFor(4999), '银卡', '4999 分银卡');
assertEqual(CMMember.levelFor(5000), '金卡', '5000 分金卡');
assertEqual(CMMember.levelFor(19999), '金卡', '19999 分金卡');
assertEqual(CMMember.levelFor(20000), '钻石', '20000 分钻石');
assertEqual(CMMember.levelFor(25800), '钻石', '25800 分钻石');

// discountFor
assertEqual(CMMember.discountFor('M001'), 0.85, '钻石折扣 0.85');
assertEqual(CMMember.discountFor('M002'), 0.9, '金卡折扣 0.9');
assertEqual(CMMember.discountFor('M003'), 0.95, '银卡折扣 0.95');
assertEqual(CMMember.discountFor('M004'), 1, '普通无折扣');
assertEqual(CMMember.discountFor('M999'), 1, '不存在会员无折扣');

// register：手机号非 11 位拒绝 / 重复拒绝 / 成功注册 M007
var dupReg = CMMember.register({ name: '重复人', phone: '13800000001' });
assertEqual(dupReg.ok, false, '重复手机号拒绝');
assert(dupReg.reason.indexOf('已注册') !== -1, '重复注册返回原因');
var badPhone = CMMember.register({ name: '格式人', phone: '12345' });
assertEqual(badPhone.ok, false, '手机号非 11 位拒绝');
assert(badPhone.reason.indexOf('11 位') !== -1, '格式错误返回原因');
var regRes = CMMember.register({ name: '新会员', phone: '13911112222' });
assertEqual(regRes.ok, true, '正常注册成功');
assertEqual(regRes.member.id, 'M007', '新会员编号 M007');
assertEqual(regRes.member.points, 0, '新会员 0 分');
assertEqual(regRes.member.level, '普通', '新会员普通');
assertEqual(CMMember.getByPhone('13911112222').id, 'M007', '注册后可按手机号查到');

// addPoints：取整、≥0、刷新等级只升不降
assertEqual(CMMember.addPoints('M006', -5).ok, false, '负数积分拒绝');
assertEqual(CMMember.addPoints('M006', 1.5).ok, false, '非整数积分拒绝');
var p1 = CMMember.addPoints('M006', 1000);
assertEqual(p1.ok, true, '加积分成功');
assertEqual(p1.member.points, 1000, 'M006 升到 1000 分');
assertEqual(p1.member.level, '银卡', 'M006 升级银卡');
CMMember.addPoints('M006', 4000);
assertEqual(CMMember.getById('M006').level, '金卡', 'M006 升到 5000 分金卡');
var p0 = CMMember.addPoints('M006', 0);
assertEqual(p0.ok, true, '加 0 分成功');
assertEqual(p0.member.points, 5000, '加 0 分后积分不变');
assertEqual(p0.member.level, '金卡', '加 0 分等级不变');

// setCurrent / getCurrent
var defaultCurrent = CMMember.getCurrent();
assertEqual(defaultCurrent.id, 'M001', '默认当前会员 M001');
var setRes = CMMember.setCurrent('M002');
assertEqual(setRes.ok, true, '切换当前会员成功');
assertEqual(CMMember.getCurrent().id, 'M002', 'getCurrent 返回切换后的会员');
assertEqual(CMMember.setCurrent('M999').ok, false, '切换不存在的会员拒绝');
assertEqual(CMMember.getCurrent().id, 'M002', '切换失败不影响当前会员');
CMMember.setCurrent('M001');

// 16. Chunk 5：CMCoupon 优惠券测试
console.log('[16] 测试 CMCoupon（可见性/领取/门槛/折扣计算）');
CMStore.reset();

var couponsState = CMStore.state.coupons;
assertEqual(couponsState.length, 3, '种子 3 张券');
assertEqual(couponsState[0].id, 'CP001', 'CP001 满100减10');
assertEqual(couponsState[0].type, '满减', 'CP001 类型满减');
assertEqual(couponsState[0].threshold, 10000, 'CP001 门槛 100 元');
assertEqual(couponsState[0].amount, 1000, 'CP001 减 10 元');
assertEqual(couponsState[0].ownerId, '', 'CP001 通用');
assertEqual(couponsState[1].threshold, 20000, 'CP002 门槛 200 元');
assertEqual(couponsState[2].type, '折扣', 'CP003 折扣券');
assertEqual(couponsState[2].rate, 0.8, 'CP003 8 折');
assertEqual(couponsState[2].ownerId, 'M001', 'CP003 归属 M001');

// listAvailable
assertEqual(CMCoupon.listAvailable('M004').length, 2, 'M004 可见 2 张通用券');
assertEqual(CMCoupon.listAvailable('M001').length, 3, 'M001 可见通用 2 张 + 自有 1 张');

// applyCoupon：门槛不满足拒绝
var belowMin = CMCoupon.applyCoupon('CP001', 'M004', 5000);
assertEqual(belowMin.ok, false, '未满门槛拒绝');
assert(Boolean(belowMin.reason), '门槛拒绝返回原因');

// 8 折券计算：10000 分商品省 2000 分
var off20 = CMCoupon.applyCoupon('CP003', 'M001', 10000);
assertEqual(off20.ok, true, '8 折券可用');
assertEqual(off20.discount, 2000, '10000 分打 8 折省 2000 分');
assertEqual(off20.total, 8000, '折后 8000 分');

// 归属校验
var notOwner = CMCoupon.applyCoupon('CP003', 'M002', 10000);
assertEqual(notOwner.ok, false, '非归属会员使用拒绝');
assert(notOwner.reason.indexOf('归属') !== -1 || notOwner.reason.indexOf('会员') !== -1, '归属拒绝返回原因');

// claim：通用券领取后归属会员；重复领取拒绝
var claimRes = CMCoupon.claim('CP001', 'M004');
assertEqual(claimRes.ok, true, '领取通用券成功');
var cp1 = CMStore.state.coupons.filter(function (c) { return c.id === 'CP001'; })[0];
assertEqual(cp1.ownerId, 'M004', '通用券领取后归属该会员');
var claimAgain = CMCoupon.claim('CP001', 'M005');
assertEqual(claimAgain.ok, false, '重复领取拒绝');
var claimOwned = CMCoupon.claim('CP003', 'M004');
assertEqual(claimOwned.ok, false, '非通用券不可领取');
// 领取后券归属变化：M004 仍可见同两张券（CP001 归属变为 M004）；M005 只剩 CP002 可见
assertEqual(CMCoupon.listAvailable('M004').length, 2, '领取后 M004 可见 CP001/CP002');
assertEqual(CMCoupon.listAvailable('M005').length, 1, 'M005 只剩 CP002 可见（CP001 已被领走）');

// markUsed / 已使用拒绝
var markRes = CMCoupon.markUsed('CP002');
assertEqual(markRes.ok, true, 'markUsed 成功');
assertEqual(markRes.coupon.status, '已使用', '状态变已使用');
var usedUse = CMCoupon.applyCoupon('CP002', 'M001', 30000);
assertEqual(usedUse.ok, false, '已使用拒绝');
// 恢复后继续用于结算测试
markRes.coupon.status = '未使用';
delete markRes.coupon.usedAt;
CMStore.save();

// 已过期拒绝
var cp1Restore = cp1;
cp1Restore.status = '已过期';
var expiredUse = CMCoupon.applyCoupon('CP001', 'M004', 20000);
assertEqual(expiredUse.ok, false, '已过期拒绝');
cp1Restore.status = '未使用';
CMStore.save();

// discount 不超过 goodsTotal：满减额大于商品额
var overCut = CMCoupon.applyCoupon('CP001', 'M004', 11000);
assertEqual(overCut.ok, true, '满门槛可用');
assertEqual(overCut.discount, 1000, '满减扣 1000');
assertEqual(overCut.total, 10000, '减后 10000');

// 17. Chunk 5：结算接线（会员折扣 + 优惠券 + 积分）
console.log('[17] 测试结算接线（会员折扣/优惠券/确认收货积分）');
CMStore.reset();
var c001 = CMCatalog.getById('C001');
var origPriceC001 = c001.price;
c001.price = 40000; // 构造商品 40000 分场景
var stockC001 = c001.stock;

// 无会员无券：与原口径一致（40000 ≥ 30000 包邮）
CMCart.clear();
CMCart.add('C001', { size: 'M', color: '云朵白', qty: 1 });
var ordNone = CMCheckout.placeOrder({ name: '张三', phone: '13800138000', province: '上海', city: '上海市', district: '静安区', detail: '1 号' });
assertEqual(ordNone.ok, true, '无会员下单成功');
assertEqual(ordNone.order.subtotal, 40000, '原价小计 40000');
assertEqual(ordNone.order.memberDiscount, 0, '无会员无折扣');
assertEqual(ordNone.order.couponDiscount, 0, '无券无优惠');
assertEqual(ordNone.order.total, 40000, '包邮 total 40000');

// 会员 + 券下单：40000 → 金卡 0.9 = 36000 → 满 200 减 30 = 33000 → 运费 1000 → 总价 34000
CMCart.add('C001', { size: 'M', color: '云朵白', qty: 1 });
var m2 = CMMember.getById('M002');
var ptsM2Before = m2.points; // 8200
var ord2 = CMCheckout.placeOrder(
  { name: '李晓梅', phone: '13800000002', province: '北京', city: '北京市', district: '朝阳区', detail: '2 号' },
  { memberId: m2.id, couponId: 'CP002' }
);
assertEqual(ord2.ok, true, '带会员+券下单成功');
assertEqual(ord2.order.subtotal, 40000, '订单 subtotal 原价 40000');
assertEqual(ord2.order.memberDiscount, 4000, '金卡 0.9 省 4000 分');
assertEqual(ord2.order.couponDiscount, 3000, '满200减30 再省 3000 分');
// 运费门槛按折后商品总价判断：折后 33000 分 = ¥330 ≥ ¥300 → 包邮
assertEqual(ord2.order.shipping, 0, '折后 330 元满 300 元包邮（按折后判断）');
assertEqual(ord2.order.total, 33000, '总价 33000 分');
assertEqual(ord2.order.memberId, 'M002', '订单记 memberId');
assertEqual(ord2.order.couponId, 'CP002', '订单记 couponId');
var cp2Used = CMStore.state.coupons.filter(function (c) { return c.id === 'CP002'; })[0];
assertEqual(cp2Used.status, '已使用', '下单成功后优惠券 markUsed');
assertEqual(c001.stock, stockC001 - 2, '两笔订单各扣 1 件库存');

// 折后仍满 300 包邮：金卡 36000 无券
CMCart.add('C001', { size: 'M', color: '曜石黑', qty: 1 });
var ord3 = CMCheckout.placeOrder(
  { name: '李晓梅', phone: '13800000002', province: '北京', city: '北京市', district: '朝阳区', detail: '2 号' },
  { memberId: m2.id }
);
assertEqual(ord3.ok, true, '第三笔下单成功');
assertEqual(ord3.order.memberDiscount, 4000, '折扣 4000');
assertEqual(ord3.order.shipping, 0, '折后 36000 满 300 元包邮');
assertEqual(ord3.order.total, 36000, '总价 36000');

// 运费门槛按折后判断的反向场景：原价 300 元满包邮门槛，金卡折后 270 元不满 → 收运费
c001.price = 30000;
CMCart.add('C001', { size: 'M', color: '雾霾蓝', qty: 1 });
var ordB = CMCheckout.placeOrder(
  { name: '李晓梅', phone: '13800000002', province: '北京', city: '北京市', district: '朝阳区', detail: '2 号' },
  { memberId: m2.id }
);
assertEqual(ordB.ok, true, '反向场景下单成功');
assertEqual(ordB.order.subtotal, 30000, '原价 300 元满包邮门槛');
assertEqual(ordB.order.memberDiscount, 3000, '金卡折后 27000 分');
assertEqual(ordB.order.shipping, 1000, '折后 270 元不满 300 元 → 收运费 10 元');
assertEqual(ordB.order.total, 28000, '总价 28000 分');

c001.price = origPriceC001; // 还原种子价格

// confirmReceipt：按实付元数加积分（向下取整）：实付 33000 分 = 330 元 → +330 分
var shipOrd2 = CMOrders.shipOrder(ord2.order.id, { company: '顺丰', trackingNo: 'SF8800' });
assertEqual(shipOrd2.ok, true, '确认收货前先发货');
var confirmRes = CMOrders.confirmReceipt(ord2.order.id);
assertEqual(confirmRes.ok, true, '确认收货成功');
assertEqual(CMMember.getById('M002').points, ptsM2Before + 330, '实付 330 元得 330 积分');
assertEqual(confirmRes.order.pointsEarned, 330, '订单记录 pointsEarned');
// 无会员订单确认不加分
var shipOrdNone = CMOrders.shipOrder(ordNone.order.id, { company: '中通', trackingNo: 'ZTO8801' });
assertEqual(shipOrdNone.ok, true, '无会员订单先发货');
var confirmNone = CMOrders.confirmReceipt(ordNone.order.id);
assertEqual(confirmNone.ok, true, '无会员订单确认成功');
assertEqual(CMMember.getById('M002').points, ptsM2Before + 330, '无会员订单不加分');
assertEqual(confirmNone.order.pointsEarned, undefined, '无会员订单无 pointsEarned');

// 18. Chunk 5：静态文件与渲染检查
console.log('[18] 测试 chunk 5 静态资源与页面渲染');
var memberJsContent = fs.readFileSync(path.join(__dirname, 'js/member.js'), 'utf8');
var couponJsContent = fs.readFileSync(path.join(__dirname, 'js/coupon.js'), 'utf8');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(memberJsContent), 'js/member.js 不使用 alert/confirm/prompt');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(couponJsContent), 'js/coupon.js 不使用 alert/confirm/prompt');

assert(htmlContent.indexOf('id="member"') !== -1, 'index.html 包含 #member 容器');
assert(htmlContent.indexOf('id="coupons"') !== -1, 'index.html 包含 #coupons 容器');
assert(htmlContent.indexOf('js/member.js?v=20261203') !== -1, '加载 js/member.js?v=20261203');
assert(htmlContent.indexOf('js/coupon.js?v=20261203') !== -1, '加载 js/coupon.js?v=20261203');
assert(htmlContent.indexOf('会员中心') !== -1, '导航含“会员中心”入口');
assert(htmlContent.indexOf('优惠券') !== -1, '导航含“优惠券”入口');
assert(!/https?:\/\//i.test(htmlContent + memberJsContent + couponJsContent), 'chunk 5 文件无外链资源');
assertEqual(CMStore.SEED_VERSION, '2026-12-03f', 'SEED_VERSION 为 2026-12-03f');
assertEqual((catalogJsContent.match(/id: 'C\d{3}'/g) || []).length, 40, '商品种子仍为 40 件未改动');

// 渲染烟雾测试：会员中心
CMStore.reset();
var mockMemberEl = makeMockEl();
CMMember.renderMember(mockMemberEl);
assert(mockMemberEl.innerHTML.indexOf('会员中心') !== -1, '会员页标题');
assert(mockMemberEl.innerHTML.indexOf('王建国') !== -1, '显示当前会员姓名');
assert(mockMemberEl.innerHTML.indexOf('8.5 折') !== -1, '显示钻石折扣');
assert(mockMemberEl.innerHTML.indexOf('已是最高等级') !== -1, '钻石显示最高等级提示');
assertEqual((mockMemberEl.innerHTML.match(/class="member-row[ "]/g) || []).length, 6, '会员列表 6 人');
assert(mockMemberEl.innerHTML.indexOf('设为当前') !== -1, '会员行提供切换按钮');

// 非最高等级显示距下一级
CMMember.setCurrent('M004');
var mockMemberEl2 = makeMockEl();
CMMember.renderMember(mockMemberEl2);
assert(mockMemberEl2.innerHTML.indexOf('距下一级还差') !== -1, '普通会员显示升级进度');
assertEqual(CMMember.getCurrent().id, 'M004', '切换当前会员 M004');

// 渲染烟雾测试：优惠券页
var mockCouponEl = makeMockEl();
CMCoupon.renderCoupons(mockCouponEl);
assert(mockCouponEl.innerHTML.indexOf('可领取的通用券') !== -1, '优惠券页含可领区');
assert(mockCouponEl.innerHTML.indexOf('我的优惠券') !== -1, '优惠券页含我的券区');
assert(mockCouponEl.innerHTML.indexOf('满100减10') !== -1, '显示 CP001');
assert(mockCouponEl.innerHTML.indexOf('data-action="claim"') !== -1, '提供领取按钮');
assert(mockCouponEl.innerHTML.indexOf('刘芳') !== -1, '显示当前会员刘芳');

// M004 无专属券：我的券区显示空态提示
assert(mockCouponEl.innerHTML.indexOf('名下暂无优惠券') !== -1, 'M004 我的券区显示空态提示');
// 切到 M001：我的券区显示专属 8 折券
CMMember.setCurrent('M001');
var mockCouponEl2 = makeMockEl();
CMCoupon.renderCoupons(mockCouponEl2);
assertEqual((mockCouponEl2.innerHTML.match(/status-pill/g) || []).length, 1, 'M001 我的券区显示 CP003 状态徽标');
assert(mockCouponEl2.innerHTML.indexOf('8 折券') !== -1, '显示 8 折券');
CMMember.setCurrent('M004');

// 路由新增 #/member 与 #/coupons
global.location = { hash: '#/member' };
assertEqual(CMList.parseHash().page, 'member', '路由应识别 #/member');
global.location = { hash: '#/coupons' };
assertEqual(CMList.parseHash().page, 'coupons', '路由应识别 #/coupons');
global.location = { hash: '#/orders' };
assertEqual(CMList.parseHash().page, 'orders', '原有 #/orders 路由不受影响');
delete global.location;

CMStore.reset();

// 19. Chunk 6：CMFavorite 收藏测试
console.log('[19] 测试 CMFavorite（收藏/取消/列表）');
var CMFavorite = require('./js/favorite.js');
var CMReview = require('./js/review.js');
var CMPromo = require('./js/promo.js');
var CMDashboard = require('./js/dashboard.js');

CMStore.reset();

// 种子收藏：M001 收藏 C001、C010
assertEqual(CMFavorite.isFavored('M001', 'C001'), true, 'M001 已收藏 C001');
assertEqual(CMFavorite.isFavored('M001', 'C010'), true, 'M001 已收藏 C010');
assertEqual(CMFavorite.isFavored('M001', 'C002'), false, 'M001 未收藏 C002');
assertEqual(CMFavorite.count('M001'), 2, 'M001 收藏 2 件');
assertEqual(CMFavorite.count('M002'), 0, 'M002 收藏 0 件');

// toggle：已收藏 → 取消
var unfavRes = CMFavorite.toggle('M001', 'C001');
assertEqual(unfavRes.ok, true, 'toggle 成功');
assertEqual(unfavRes.favored, false, '已收藏变未收藏');
assertEqual(CMFavorite.count('M001'), 1, '取消后 1 件');
assertEqual(CMFavorite.isFavored('M001', 'C001'), false, 'isFavored 状态正确（未收藏）');

// toggle：未收藏 → 收藏
var favRes = CMFavorite.toggle('M001', 'C001');
assertEqual(favRes.ok, true, 'toggle 成功');
assertEqual(favRes.favored, true, '未收藏变已收藏');
assertEqual(CMFavorite.count('M001'), 2, '再收藏后 2 件');
assertEqual(CMFavorite.isFavored('M001', 'C001'), true, 'isFavored 状态正确（已收藏）');

// 不存在的商品收藏拒绝
var badFav = CMFavorite.toggle('M001', 'C999');
assertEqual(badFav.ok, false, '不存在商品收藏拒绝');
assert(Boolean(badFav.reason), '拒绝时返回原因');
assertEqual(CMFavorite.isFavored('M001', 'C999'), false, '不存在商品未被收藏');
assertEqual(CMFavorite.count('M001'), 2, '拒绝后数量不变');

// list：按收藏时间倒序，返回商品对象
var favList = CMFavorite.list('M001');
assertEqual(favList.length, 2, 'list 长度 2');
assertEqual(favList[0].id, 'C001', '刚重新收藏的 C001 时间最新排第一');
assertEqual(favList[1].id, 'C010', 'C010 排第二');
assertEqual(favList[0].name, CMCatalog.getById('C001').name, 'list 返回商品对象（含 name）');
assertEqual(favList[0].price, CMCatalog.getById('C001').price, 'list 返回商品对象（含 price）');

// 20. Chunk 6：CMReview 评价测试
console.log('[20] 测试 CMReview（校验/查评分/渲染）');

// 种子评价：C001 两条（5 分 + 4 分）
var avgC001 = CMReview.avgRating('C001');
assertEqual(avgC001.avg, 4.5, 'C001 平均分 4.5');
assertEqual(avgC001.count, 2, 'C001 评价数 2');
var avgC020 = CMReview.avgRating('C020');
assertEqual(avgC020.avg, 5, 'C020 平均分 5');
assertEqual(avgC020.count, 1, 'C020 评价数 1');
var avgNone = CMReview.avgRating('C002');
assertEqual(avgNone.avg, null, '无评价 avg 为 null');
assertEqual(avgNone.count, 0, '无评价 count 0');

// hasReviewed
assertEqual(CMReview.hasReviewed('M002', 'C001', 'OD-20261203-004'), true, 'M002 已评 C001@004');
assertEqual(CMReview.hasReviewed('M001', 'C001', 'OD-20261203-004'), false, 'M001 未评 C001@004');

// listByProduct：倒序 + 字段
var revC001 = CMReview.listByProduct('C001');
assertEqual(revC001.length, 2, 'C001 评价 2 条');
assert(revC001[0].createdAt >= revC001[1].createdAt, '评价按时间倒序');
assertEqual(revC001[1].memberName, '李晓梅', 'memberName 与会员种子一致');
assertEqual(revC001[0].memberName, '张伟', 'memberName 张伟');
assertEqual(revC001[1].orderId, 'OD-20261203-004', '评价挂已完成订单 004');
assertEqual(revC001[1].rating, 5, '种子 5 分评价');
assertEqual(revC001[0].rating, 4, '种子 4 分评价');

// addReview 校验：rating 非法
var r0 = CMReview.addReview({ memberId: 'M002', productId: 'C001', orderId: 'OD-20261203-004', rating: 0, content: 'x' });
assertEqual(r0.ok, false, 'rating 0 拒绝');
var r6 = CMReview.addReview({ memberId: 'M002', productId: 'C001', orderId: 'OD-20261203-004', rating: 6, content: 'x' });
assertEqual(r6.ok, false, 'rating 6 拒绝');
var rHalf = CMReview.addReview({ memberId: 'M002', productId: 'C001', orderId: 'OD-20261203-004', rating: 4.5, content: 'x' });
assertEqual(rHalf.ok, false, 'rating 非整数拒绝');
assertEqual(CMReview.avgRating('C001').count, 2, '非法评分不写入');

// content 为空 / 超 200 字拒绝
var rEmpty = CMReview.addReview({ memberId: 'M002', productId: 'C001', orderId: 'OD-20261203-004', rating: 5, content: '   ' });
assertEqual(rEmpty.ok, false, 'content 为空拒绝');
var longContent = new Array(202).join('好');
var rLong = CMReview.addReview({ memberId: 'M002', productId: 'C001', orderId: 'OD-20261203-004', rating: 5, content: longContent });
assertEqual(rLong.ok, false, 'content 超 200 字拒绝');
assertEqual(CMReview.avgRating('C001').count, 2, '非法内容不写入');

// 订单状态/归属/明细校验
// 待发货订单（001）拒绝
var rWait = CMReview.addReview({ memberId: 'M001', productId: 'C001', orderId: 'OD-20261203-001', rating: 5, content: '好' });
assertEqual(rWait.ok, false, '待发货订单评价拒绝');
assert(rWait.reason.indexOf('已完成') !== -1, '待发货拒绝返回原因');
// 不存在的订单拒绝
var rNoOrder = CMReview.addReview({ memberId: 'M001', productId: 'C001', orderId: 'OD-20261203-XXX', rating: 5, content: '好' });
assertEqual(rNoOrder.ok, false, '订单不存在拒绝');
// 订单未购该商品：004 只有 C001/C005，评 C010 拒绝
var rNotBought = CMReview.addReview({ memberId: 'M002', productId: 'C010', orderId: 'OD-20261203-004', rating: 5, content: '好' });
assertEqual(rNotBought.ok, false, '订单未购该商品拒绝');
// 订单不归属该会员：004 归 M002，M005 评价拒绝
var rNotOwner = CMReview.addReview({ memberId: 'M005', productId: 'C001', orderId: 'OD-20261203-004', rating: 5, content: '好' });
assertEqual(rNotOwner.ok, false, '订单不归属该会员拒绝');
// 同一订单同一商品重复评价拒绝
var rDup = CMReview.addReview({ memberId: 'M002', productId: 'C001', orderId: 'OD-20261203-004', rating: 3, content: '再评一次' });
assertEqual(rDup.ok, false, '重复评价拒绝');
assert(rDup.reason.indexOf('已评价') !== -1, '重复拒绝返回原因');
assertEqual(CMReview.avgRating('C001').count, 2, '校验拒绝均不写入');

// 正常评价：M004 下单 C005 → 发货 → 确认收货 → 评价
CMCart.clear();
CMCart.add('C005', { size: 'L', color: '花灰', qty: 1 });
var m4Order = CMCheckout.placeOrder(
  { name: '刘芳', phone: '13800000004', province: '浙江', city: '杭州市', district: '西湖区', detail: '文三路 9 号' },
  { memberId: 'M004' }
);
assertEqual(m4Order.ok, true, 'M004 下单成功');
assertEqual(CMOrders.shipOrder(m4Order.order.id, { company: '圆通', trackingNo: 'YTO6688' }).ok, true, '发货成功');
assertEqual(CMOrders.confirmReceipt(m4Order.order.id).ok, true, '确认收货成功');
var rOk = CMReview.addReview({ memberId: 'M004', productId: 'C005', orderId: m4Order.order.id, rating: 5, content: '垂感很好，通勤穿舒服' });
assertEqual(rOk.ok, true, '正常评价成功');
assert(rOk.review.id.indexOf('RV-') === 0, '评价号 RV- 开头');
assert(/^RV-\d{8}-\d{3}$/.test(rOk.review.id), '评价号格式 RV-YYYYMMDD-NNN');
assertEqual(rOk.review.memberName, '刘芳', '评价记录 memberName');
var avgC005 = CMReview.avgRating('C005');
assertEqual(avgC005.avg, 5, 'C005 平均分 5');
assertEqual(avgC005.count, 1, 'C005 评价数 1');
assertEqual(CMReview.listByProduct('C005')[0].content, '垂感很好，通勤穿舒服', 'listByProduct 能查到新评价');
// C001 的平均分不受新评价影响
assertEqual(CMReview.avgRating('C001').avg, 4.5, 'C001 平均分仍为 4.5');

// 21. Chunk 6：静态文件与渲染检查
console.log('[21] 测试 chunk 6 静态资源与页面渲染');
var favoriteJsContent = fs.readFileSync(path.join(__dirname, 'js/favorite.js'), 'utf8');
var reviewJsContent = fs.readFileSync(path.join(__dirname, 'js/review.js'), 'utf8');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(favoriteJsContent), 'js/favorite.js 不使用 alert/confirm/prompt');
assert(!/\b(alert|confirm|prompt)\s*\(/.test(reviewJsContent), 'js/review.js 不使用 alert/confirm/prompt');

assert(htmlContent.indexOf('id="favorites"') !== -1, 'index.html 包含 #favorites 容器');
assert(htmlContent.indexOf('js/favorite.js?v=20261203') !== -1, '加载 js/favorite.js?v=20261203');
assert(htmlContent.indexOf('js/review.js?v=20261203') !== -1, '加载 js/review.js?v=20261203');
assert(htmlContent.indexOf('我的收藏') !== -1, '导航含“我的收藏”入口');
var detailJsContent6 = fs.readFileSync(path.join(__dirname, 'js/detail.js'), 'utf8');
assert(detailJsContent6.indexOf('id="detail-reviews"') !== -1, '详情页含评价区挂载点（由 detail.js 渲染）');
assert(!/https?:\/\//i.test(htmlContent + favoriteJsContent + reviewJsContent), 'chunk 6 文件无外链资源');
assertEqual(CMStore.SEED_VERSION, '2026-12-03f', 'SEED_VERSION 为 2026-12-03f');
assertEqual((catalogJsContent.match(/id: 'C\d{3}'/g) || []).length, 40, '商品种子仍为 40 件未改动');

// 详情页渲染烟雾：收藏按钮 + 评价区挂载
CMStore.reset();
var mockDetailFav = makeMockEl();
CMDetail.render(mockDetailFav, 'C001');
assertEqual((mockDetailFav.innerHTML.match(/data-action="toggle-fav"/g) || []).length, 1, '详情页含收藏按钮');
assertEqual((mockDetailFav.innerHTML.match(/class="detail-reviews"/g) || []).length, 1, '详情页含评价区挂载点');
assert(CMFavorite.isFavored('M001', 'C001'), '种子收藏 M001-C001');
// 已收藏态按钮文案
var mockDetailFav2 = makeMockEl();
CMDetail.render(mockDetailFav2, 'C010');
assert(mockDetailFav2.innerHTML.indexOf('♥ 已收藏') !== -1, '已收藏商品显示已收藏态');

// 收藏页渲染烟雾
var mockFavEl = makeMockEl();
CMFavorite.renderFavorites(mockFavEl);
var favCardsHtml = mockFavEl._panels ? '' : '';
assertEqual((mockFavEl.innerHTML.match(/class="fav-card-wrap"/g) || []).length, 2, '收藏页渲染 2 张收藏卡');
assert(mockFavEl.innerHTML.indexOf('取消收藏') !== -1, '收藏卡带取消收藏按钮');
assert(mockFavEl.innerHTML.indexOf('去看看') !== -1, '收藏卡带去看看按钮');
assert(mockFavEl.innerHTML.indexOf('王建国') !== -1, '显示当前会员');

// 取消全部收藏 → 空态
CMFavorite.toggle('M001', 'C001');
CMFavorite.toggle('M001', 'C010');
var mockFavEmpty = makeMockEl();
CMFavorite.renderFavorites(mockFavEmpty);
assert(mockFavEmpty.innerHTML.indexOf('还没有收藏，去逛逛') !== -1, '空收藏提示');
assert(mockFavEmpty.innerHTML.indexOf('go-home') !== -1, '空收藏提供回首页入口');
CMStore.reset();

// 评价区渲染烟雾：C001（平均分 + 2 条评价 + 已购标记 + 无表单）
var mockReviewEl = makeMockEl();
CMReview.renderReviews(mockReviewEl, 'C001');
assert(mockReviewEl.innerHTML.indexOf('4.5') !== -1, '显示平均分 4.5');
assertEqual((mockReviewEl.innerHTML.match(/class="review-item"/g) || []).length, 2, '渲染 2 条评价');
assertEqual((mockReviewEl.innerHTML.match(/已购/g) || []).length, 2, '评价带已购标记');
assert(mockReviewEl.innerHTML.indexOf('李晓梅') !== -1 || mockReviewEl.innerHTML.indexOf('张伟') !== -1, '显示会员名');
assert(mockReviewEl.innerHTML.indexOf('★') !== -1, '显示星级');
assertEqual(mockReviewEl.innerHTML.indexOf('review-form-title'), -1, '当前会员无可评订单时不显示表单');

// 有可评订单时显示表单：M004 评过 C005 后不可再评；换 M002 评 C005（004 订单含 C005 且未评）
CMMember.setCurrent('M002');
var mockReviewForm = makeMockEl();
CMReview.renderReviews(mockReviewForm, 'C005');
assert(mockReviewForm.innerHTML.indexOf('发表评价') !== -1, '有可评已完成订单时显示评价表单');
assertEqual((mockReviewForm.innerHTML.match(/class="review-star[ "]/g) || []).length, 5, '星级点选 5 颗星');
assert(mockReviewForm.innerHTML.indexOf('提交评价') !== -1, '表单含提交按钮');
CMMember.setCurrent('M001');

// 路由新增 #/favorites
global.location = { hash: '#/favorites' };
assertEqual(CMList.parseHash().page, 'favorites', '路由应识别 #/favorites');
global.location = { hash: '#/member' };
assertEqual(CMList.parseHash().page, 'member', '原有 #/member 路由不受影响');
delete global.location;

CMStore.reset();

// =======================================================
// [22] 测试 chunk 7 —— 促销活动（CMPromo）
// =======================================================
console.log('\n[22] 测试 chunk 7 促销活动');

assertEqual(CMPromo.list().length, 3, '种子促销活动应正好 3 个');
var ac1 = CMPromo.getById('AC-001');
assert(!!ac1, 'getById 应命中 AC-001');
assertEqual(ac1.name, '冬装上新 满300减50', 'AC-001 名称正确');
assertEqual(ac1.type, '满减', 'AC-001 类型为满减');
assertEqual(ac1.threshold, 30000, 'AC-001 threshold 为 30000 分');
assertEqual(ac1.amount, 5000, 'AC-001 amount 为 5000 分');
assertEqual(CMPromo.getById('AC-002').type, '双倍积分', 'AC-002 类型为双倍积分');
assertEqual(CMPromo.getById('AC-003').type, '折扣', 'AC-003 类型为折扣');
assertEqual(CMPromo.getById('AC-003').rate, 0.85, 'AC-003 rate 为 0.85');
assertEqual(CMPromo.getById('NO-SUCH'), null, 'getById 未命中返回 null');

// statusOf 用固定 now 判断三种状态（不依赖真实当前时间）
var NOW_MID = '2026-12-03T12:00:00.000Z';
var NOW_BEFORE = '2026-11-01T00:00:00.000Z';
var NOW_AFTER = '2027-01-15T00:00:00.000Z';
assertEqual(CMPromo.statusOf(ac1, NOW_MID), '进行中', 'AC-001 在 12-03 应为进行中');
assertEqual(CMPromo.statusOf(ac1, NOW_BEFORE), '未开始', 'AC-001 在 11-01 之前应为未开始');
assertEqual(CMPromo.statusOf(ac1, NOW_AFTER), '已结束', 'AC-001 在 12-31 之后应为已结束');
assertEqual(CMPromo.statusOf(CMPromo.getById('AC-002'), NOW_MID), '未开始', 'AC-002 会员日（12-15）在 12-03 应为未开始');
assertEqual(CMPromo.statusOf(CMPromo.getById('AC-002'), '2026-12-15T10:00:00.000Z'), '进行中', 'AC-002 会员日当天应为进行中');
assertEqual(CMPromo.statusOf(CMPromo.getById('AC-003'), NOW_MID), '已结束', 'AC-003 双十一在 12-03 应为已结束');
assertEqual(CMPromo.statusOf(null, NOW_MID), '已结束', 'statusOf 空对象返回已结束');

// listActive / isActive
var actives = CMPromo.listActive(NOW_MID);
assertEqual(actives.length, 1, 'listActive 在 12-03 应只返回进行中的 1 个');
assertEqual(actives[0].id, 'AC-001', '进行中的是 AC-001');
assertEqual(CMPromo.listActive('2026-11-05T00:00:00.000Z')[0].id, 'AC-003', '双十一期间进行中的是 AC-003');
assert(CMPromo.isActive('AC-001', NOW_MID), 'isActive AC-001 为 true');
assert(!CMPromo.isActive('AC-002', NOW_MID), 'isActive AC-002 为 false');
assert(!CMPromo.isActive('AC-003', NOW_MID), 'isActive AC-003 为 false');

// renderPromos 渲染：分组 + 徽标 + 去逛逛入口
var mockPromoEl = makeMockEl();
CMPromo.renderPromos(mockPromoEl);
var promoHtml = mockPromoEl.innerHTML;
assert(promoHtml.indexOf('促销活动') !== -1, '促销页渲染标题');
assert(promoHtml.indexOf('冬装上新') !== -1, '渲染 AC-001 卡片');
assert(promoHtml.indexOf('双十一大促') !== -1, '渲染 AC-003 卡片');
assert(promoHtml.indexOf('进行中') !== -1, '渲染进行中分组徽标');
assert(promoHtml.indexOf('即将开始') !== -1, '渲染即将开始（未开始）分组');
assert(promoHtml.indexOf('已结束') !== -1, '渲染已结束分组');
assert(promoHtml.indexOf('满 ¥300.00 减 ¥50.00') !== -1, '满减规则文案按金额口径显示');
assert(promoHtml.indexOf('8.5 折') !== -1, '折扣规则文案显示 8.5 折');
assert(promoHtml.indexOf('积分 ×2') !== -1, '双倍积分规则文案');
assert(promoHtml.indexOf('data-action="go-list"') !== -1, '进行中满减/折扣卡片含去逛逛入口');
assertEqual((promoHtml.match(/promo-card"/g) || []).length, 3, '促销页共渲染 3 张活动卡片');

CMStore.reset();

// =======================================================
// [23] 测试 chunk 7 —— 销售看板（CMDashboard，只读）
// =======================================================
console.log('\n[23] 测试 chunk 7 销售看板');

// 已完成 3 单：003 24900 + 004 23800 + 005 6900 = 55600（含各 1000 分运费）
var beforeSnap = JSON.stringify(CMStore.state);
var summary = CMDashboard.summary();
assertEqual(summary.totalRevenue, 55600, 'summary totalRevenue = 55600（已完成单 total 之和）');
assertEqual(summary.completedOrders, 3, 'summary completedOrders = 3');
assertEqual(summary.totalOrders, 5, 'summary totalOrders = 5');
assertEqual(summary.avgOrderValue, Math.round(55600 / 3), '客单价 = totalRevenue/completedOrders 取整');
assertEqual(summary.avgOrderValue, 18533, '客单价具体值 18533 分');
assertEqual(summary.membersByLevel['钻石'], 1, '钻石会员 1 人');
assertEqual(summary.membersByLevel['金卡'], 2, '金卡会员 2 人');
assertEqual(summary.membersByLevel['银卡'], 1, '银卡会员 1 人');
assertEqual(summary.membersByLevel['普通'], 2, '普通会员 2 人');
assert(Array.isArray(summary.lowStock), 'lowStock 为数组');
assertEqual(summary.lowStock.length, 0, '种子库存全部 ≥10，lowStock 为空');
assertEqual(JSON.stringify(CMStore.state), beforeSnap, '调用 summary 后 state JSON 不变（只读）');

// lowStock：把某商品库存改到 <10 再验证（测完恢复）
var prodC021 = CMCatalog.getById('C021');
var stockC021 = prodC021.stock;
prodC021.stock = 5;
assert(CMDashboard.summary().lowStock.some(function (p) { return p.id === 'C021'; }), '库存 <10 的商品进入 lowStock');
prodC021.stock = stockC021;
assertEqual(CMCatalog.getById('C021').stock, stockC021, '库存已恢复');

// revenueByCategory：分类营收之和（商品销售额 price×qty = 52600）+ 已完成单运费 3000 = totalRevenue 55600
var beforeSnap2 = JSON.stringify(CMStore.state);
var byCat = CMDashboard.revenueByCategory();
assertEqual(JSON.stringify(CMStore.state), beforeSnap2, '调用 revenueByCategory 后 state JSON 不变');
assert(Array.isArray(byCat), 'revenueByCategory 返回数组');
var catSum = byCat.reduce(function (acc, r) { return acc + r.revenue; }, 0);
assertEqual(catSum, 52600, '分类营收之和 = 52600（明细快照 price×qty）');
var shipSum = CMStore.state.orders
  .filter(function (o) { return o.status === '已完成'; })
  .reduce(function (acc, o) { return acc + o.shipping; }, 0);
assertEqual(catSum + shipSum, summary.totalRevenue, '分类营收之和 + 已完成单运费 = totalRevenue（订单 total 含运费）');
assertEqual(byCat.length, 2, '已完成订单覆盖 2 个分类（T01/T03）');
assertEqual(byCat[0].categoryId, 'T01', '分类营收第一位为 T01 上衣（C001 11800 + C005 16900）');
assertEqual(byCat[0].revenue, 28700, 'T01 营收 28700');
assertEqual(byCat[0].name, '上衣', '分类名正确');
assertEqual(byCat[0].qty, 3, 'T01 销量 3 件');
assertEqual(byCat[1].categoryId, 'T03', '第二位为 T03 裙装（C020 23900）');
assertEqual(byCat[1].revenue, 23900, 'T03 营收 23900');
assertEqual(byCat[1].qty, 1, 'T03 销量 1 件');
assertEqual(catSum + shipSum, 55600, '分类营收 + 运费合计 55600');

// topProducts：已完成订单销量汇总（C001 在 004/005 各 1 件 → 销量 2 最高）
var beforeSnap3 = JSON.stringify(CMStore.state);
var top1 = CMDashboard.topProducts(1);
assertEqual(JSON.stringify(CMStore.state), beforeSnap3, '调用 topProducts 后 state JSON 不变');
assertEqual(top1.length, 1, 'topProducts(1) 返回 1 个');
assertEqual(top1[0].productId, 'C001', '销量最高的是 C001（004/005 各 1 件）');
assertEqual(top1[0].qty, 2, 'C001 销量 2 件');
assertEqual(top1[0].revenue, 11800, 'C001 销售额 11800');
var top5 = CMDashboard.topProducts(5);
assertEqual(top5.length, 3, 'topProducts(5) 不超过现有商品数');
assert(top5[1].qty <= top5[0].qty && top5[2].qty <= top5[1].qty, 'topProducts 按销量降序');
assertEqual(CMDashboard.topProducts(0).length, 0, 'topProducts(0) 返回空');

// dailyRevenue(7)：7 天、含 0 的日子、总和 = 55600；用本地日期动态推导目标日，避免时区假设
var beforeSnap4 = JSON.stringify(CMStore.state);
function dkeyOf(d) {
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}
var endDate = new Date('2026-12-03T12:00:00.000Z');
var orderDayKey = dkeyOf(new Date('2026-12-03T00:30:00.000Z'));
var daily = CMDashboard.dailyRevenue(7, endDate);
assertEqual(JSON.stringify(CMStore.state), beforeSnap4, '调用 dailyRevenue 后 state JSON 不变');
assertEqual(daily.length, 7, 'dailyRevenue(7) 返回 7 天');
assertEqual(daily[6].date, dkeyOf(endDate), '最后一天为 now 所在日');
var hitDays = daily.filter(function (d) { return d.revenue === 55600; });
assertEqual(hitDays.length, 1, '三单落在同一天：该日营收 55600');
assertEqual(hitDays[0].date, orderDayKey, '营收日与 003 订单 createdAt 的本地日期一致');
assertEqual(hitDays[0].orders, 3, '该日订单数 3');
assertEqual(daily.filter(function (d) { return d.revenue === 0; }).length, 6, '含 0 的日子（其余 6 天）');
assertEqual(daily.reduce(function (acc, d) { return acc + d.revenue; }, 0), 55600, '7 天营收合计 55600');
var daily3 = CMDashboard.dailyRevenue(3, endDate);
assertEqual(daily3.length, 3, 'dailyRevenue(3) 返回 3 天');
assertEqual(daily3[0].date, dkeyOf(new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - 2)), '窗口按日期升序，首日为 now 前 2 天');
assertEqual(CMDashboard.dailyRevenue(0, NOW_MID).length, 0, 'days=0 返回空');

// 渲染烟雾测试（复用 mock，验证只读渲染不异常）
var beforeSnap5 = JSON.stringify(CMStore.state);
var mockDashEl = makeMockEl();
CMDashboard.renderDashboard(mockDashEl);
assertEqual(JSON.stringify(CMStore.state), beforeSnap5, 'renderDashboard 前后 state JSON 不变');
var dashHtml = mockDashEl.innerHTML;
assert(dashHtml.indexOf('销售看板') !== -1, '渲染看板标题');
assert(dashHtml.indexOf('总营收') !== -1, '渲染总营收卡片');
assert(dashHtml.indexOf('¥556.00') !== -1, '总营收金额正确');
assert(dashHtml.indexOf('客单价') !== -1, '渲染客单价卡片');
assert(dashHtml.indexOf('¥185.33') !== -1, '客单价金额正确');
assert(dashHtml.indexOf('分类营收') !== -1, '渲染分类营收区');
assert(dashHtml.indexOf('dash-bar-fill') !== -1, '渲染 CSS 条形图');
assert(dashHtml.indexOf('热销 TOP5') !== -1, '渲染热销 TOP5 区');
assert(dashHtml.indexOf('近 7 日营收') !== -1, '渲染近 7 日营收区');
assert(dashHtml.indexOf('低库存预警') !== -1, '渲染低库存预警区');

// 静态检查：无弹窗 API、路由与入口齐全、种子活动完整
var promoSrc = fs.readFileSync('js/promo.js', 'utf8');
var dashSrc = fs.readFileSync('js/dashboard.js', 'utf8');
assert(promoSrc.indexOf('window.alert') === -1 && promoSrc.indexOf('window.confirm') === -1 && promoSrc.indexOf('window.prompt') === -1, 'promo.js 无 window.alert/confirm/prompt');
assert(dashSrc.indexOf('window.alert') === -1 && dashSrc.indexOf('window.confirm') === -1 && dashSrc.indexOf('window.prompt') === -1, 'dashboard.js 无 window.alert/confirm/prompt');
assert(dashSrc.indexOf('store.save') === -1 && dashSrc.indexOf('store.load') === -1, 'dashboard.js 不触发 store.load/save（只读）');
var htmlContent7 = fs.readFileSync('index.html', 'utf8');
assert(htmlContent7.indexOf('id="promos"') !== -1, 'index.html 含 #promos 容器');
assert(htmlContent7.indexOf('id="dashboard"') !== -1, 'index.html 含 #dashboard 容器');
assert(htmlContent7.indexOf('data-category="__promos__"') !== -1, '导航含促销活动入口');
assert(htmlContent7.indexOf('data-category="__dashboard__"') !== -1, '导航含销售看板入口');
assert(htmlContent7.indexOf('js/promo.js?v=20261203') !== -1, 'promo.js script 带 ?v=20261203');
assert(htmlContent7.indexOf('js/dashboard.js?v=20261203') !== -1, 'dashboard.js script 带 ?v=20261203');
global.location = { hash: '#/promos' };
assertEqual(CMList.parseHash().page, 'promos', '路由应识别 #/promos');
global.location = { hash: '#/dashboard' };
assertEqual(CMList.parseHash().page, 'dashboard', '路由应识别 #/dashboard');
delete global.location;
var storeSrc7 = fs.readFileSync('js/store.js', 'utf8');
assert(storeSrc7.indexOf("'2026-12-03f'") !== -1, 'SEED_VERSION 升级为 2026-12-03f');
assert(CMPromo.list().length === 3, '种子促销活动 3 个完整保留');

CMStore.reset();

// =======================================================
// [24] 测试 chunk 8 —— 角色权限 / 操作日志 / 备份导入导出
// =======================================================
console.log('\n[24] 测试 chunk 8 角色权限、操作日志与备份');

CMStore.reset();
var CMRoles = require('./js/roles.js');
var CMAudit = require('./js/audit.js');

// ---- 操作日志种子与查询 ----
var seedLogs = CMAudit.list();
assertEqual(seedLogs.length, 10, '种子操作日志应正好 10 条');
assertEqual(seedLogs[0].id, 'AU-20261203-001', '日志 ID 格式 AU-YYYYMMDD-NNN');
assert(seedLogs[0].id.indexOf('AU-20261203-') === 0 && seedLogs[9].id.indexOf('AU-20261203-') === 0, '日志 ID 前缀正确');
var seedActions = {};
seedLogs.forEach(function (l) { seedActions[l.action] = true; });
['login', 'member.register', 'coupon.claim', 'fav.add', 'order.place', 'order.ship', 'order.receive', 'return.apply', 'return.approve', 'review.add'].forEach(function (a) {
  assert(seedActions[a], '种子日志覆盖动作：' + a);
});
assert(seedLogs.every(function (l) { return l.user && l.target && typeof l.time === 'string'; }), '日志均有 user/target/time');
assert(seedLogs.some(function (l) { return l.user === '王建国'; }) && seedLogs.some(function (l) { return l.user === '李晓梅'; }), '日志 user 与种子会员名一致');

var qAll = CMAudit.query({});
assertEqual(qAll.length, 10, 'query({}) 返回全部 10 条');
assert(qAll[0].time >= qAll[qAll.length - 1].time, 'query 按时间倒序');
var qShip = CMAudit.query({ action: 'order.ship' });
assertEqual(qShip.length, 1, 'query 按 action 过滤 order.ship 命中 1 条');
assertEqual(qShip[0].action, 'order.ship', '过滤结果 action 正确');
var qKw = CMAudit.query({ keyword: 'OD-20261203-002' });
assertEqual(qKw.length, 1, '关键词搜索命中 OD-20261203-002 的下单日志');
assertEqual(CMAudit.query({ keyword: 'OD-20261203-004' }).length, 2, 'OD-004 命中发货/收货 2 条');
var qNone = CMAudit.query({ action: 'no.such' });
assertEqual(qNone.length, 0, '未知动作过滤返回空');

// ---- 备份导出导入 round-trip ----
var snap1 = CMStore.exportBackup();
assert(typeof snap1 === 'string' && snap1.indexOf('"orders"') !== -1, 'exportBackup 返回 JSON 字符串');
JSON.parse(snap1);
assert(true, '导出的 JSON 可被解析');

// 变更当前数据后导入备份 → state 回到快照
CMMember.register({ name: '临时员', phone: '13900009999' });
assertEqual(CMStore.state.members.length, 7, '变更后会员数为 7');
var mutated = JSON.stringify(CMStore.state);
var resImport = CMStore.importBackup(snap1);
assert(resImport && resImport.ok === true, '导入备份成功');
assertEqual(JSON.stringify(CMStore.state), snap1, 'round-trip 后 state 与导出时完全一致');
assertEqual(CMStore.state.members.length, 6, '导入后会员恢复为 6 名');
var manual = JSON.parse(localStorage.getItem('cm_backup_manual'));
assertEqual(manual.members.length, 7, '导入前当前 state 已备份到 cm_backup_manual（含变更后的 7 名会员）');

// 非法导入拒绝
assertEqual(CMStore.importBackup('不是JSON').ok, false, '坏 JSON 导入拒绝');
assertEqual(CMStore.importBackup('[]').ok, false, '数组导入拒绝');
assertEqual(CMStore.importBackup(JSON.stringify({ members: [] })).ok, false, '缺 catalog 拒绝');
assertEqual(CMStore.importBackup(JSON.stringify({ catalog: { categories: [], products: [] } })).ok, false, '缺 orders/members 拒绝');
assertEqual(JSON.stringify(CMStore.state), snap1, '拒绝导入后 state 不变');

// ---- 角色权限 ----
var badRole = CMRoles.setRole('店小二');
assert(badRole && badRole.ok === false && badRole.reason.indexOf('角色不存在') !== -1, '非法角色名拒绝并返回原因');
assertEqual(CMRoles.getRole().name, '管理员', '默认/保持管理员角色');
assert(CMRoles.can('orders.view') && CMRoles.can('returns.approve') && CMRoles.can('audit.view'), '管理员 * 通配全 true');
assert(CMRoles.can('no.such.perm'), '管理员对未知权限点也返回 true');

assertEqual(CMRoles.setRole('客服').ok, true, '切换为客服');
assertEqual(CMStore.state.currentRole, '客服', '角色切换保存到 state.currentRole');
assertEqual(CMRoles.can('orders.view'), true, '客服可看订单');
assertEqual(CMRoles.can('returns.view'), true, '客服可看退换货');
assertEqual(CMRoles.can('orders.ship'), false, '客服不可发货');
assertEqual(CMRoles.can('returns.approve'), false, '客服不可审批退货');
assertEqual(CMRoles.setRole('店员').ok, true, '切换为店员');
assertEqual(CMRoles.can('returns.approve'), false, '店员不可审批退货');
assertEqual(CMRoles.can('orders.ship'), true, '店员可发货');
assertEqual(CMRoles.can('dashboard.view'), false, '店员不可看看板');
assertEqual(CMRoles.setRole('店长').ok, true, '切换为店长');
assertEqual(CMRoles.can('returns.approve'), true, '店长可审批退货');
assertEqual(CMRoles.can('dashboard.view'), true, '店长可看看板');
assertEqual(CMRoles.list().length, 4, '共 4 个角色');
assertEqual(CMRoles.setRole('管理员').role, '管理员', '恢复管理员');

// ---- 业务动作写日志（orders/returns/member/coupon） ----
CMStore.reset();
CMRoles.setRole('管理员');
var beforeShip = CMAudit.list().length;
var shipRes = CMOrders.shipOrder('OD-20261203-001', { company: '顺丰', trackingNo: 'SF20261203001' });
assert(shipRes && shipRes.ok, '发货成功');
var afterShip = CMAudit.list();
assertEqual(afterShip.length, beforeShip + 1, 'shipOrder 成功后日志多 1 条');
assertEqual(afterShip[afterShip.length - 1].action, 'order.ship', '日志 action 为 order.ship');
assertEqual(afterShip[afterShip.length - 1].target, 'OD-20261203-001', '日志 target 为订单号');
assertEqual(afterShip[afterShip.length - 1].user, '王建国', '操作人取当前会员名');
var qShip2 = CMAudit.query({ action: 'order.ship' });
assertEqual(qShip2.length, 2, 'query 按 action 过滤：种子 + 新发货共 2 条');
assertEqual(qShip2[0].target, 'OD-20261203-001', '倒序后新日志在前');

var rcRes = CMOrders.confirmReceipt('OD-20261203-001');
assert(rcRes && rcRes.ok, '确认收货成功');
assertEqual(CMAudit.query({ action: 'order.receive' }).length, 2, 'confirmReceipt 写入 order.receive 日志');

var retRes = CMReturns.applyReturn('OD-20261203-002', { reason: '尺码不合适' });
assert(retRes && retRes.ok, '退货申请成功');
assertEqual(CMAudit.query({ action: 'return.apply' }).length, 2, 'applyReturn 写入 return.apply 日志');
var apRes = CMReturns.approveReturn(retRes.return.id);
assert(apRes && apRes.ok, '退货审批通过');
assertEqual(CMAudit.query({ action: 'return.approve' }).length, 2, 'approveReturn 写入 return.approve 日志');

var regRes = CMMember.register({ name: '日志员', phone: '13900001234' });
assert(regRes && regRes.ok, '注册成功');
assertEqual(CMAudit.query({ action: 'member.register' })[0].target, regRes.member.id, 'register 写入 member.register 日志且 target 为新会员号');

var claimRes = CMCoupon.claim('CP001', 'M002');
assert(claimRes && claimRes.ok, '领券成功');
assertEqual(CMAudit.query({ action: 'coupon.claim' })[0].target, 'CP001', 'claim 写入 coupon.claim 日志');

// 审计 ID 递增：同日新增日志 NNN 递增
var newLog = CMAudit.log('login', 'M001', '再次登录');
assert(newLog && newLog.id.indexOf('AU-') === 0 && /AU-\d{8}-\d{3}/.test(newLog.id), 'log() 生成 AU-YYYYMMDD-NNN 编号');

// ---- 权限置灰渲染 ----
CMStore.reset();
CMRoles.setRole('客服');
var mockOrdDetail = makeMockEl();
CMOrders.renderDetail(mockOrdDetail, 'OD-20261203-001');
var odHtml = mockOrdDetail.innerHTML;
assert(odHtml.indexOf('disabled title="当前角色无此权限"') !== -1, '无权按钮置灰（disabled）');
assert(odHtml.indexOf('当前角色无此权限：订单发货') !== -1, '发货区行内提示无权限');
assert(odHtml.indexOf('当前角色无此权限：取消订单') !== -1, '取消订单行内提示无权限');

var mockReturnsRl = makeMockEl();
var retRes2 = CMReturns.applyReturn('OD-20261203-002', { reason: '七天无理由' });
assert(retRes2 && retRes2.ok, '客服可申请退货（view 权限外的申请不做限制）');
CMReturns.renderReturns(mockReturnsRl);
assert(mockReturnsRl.innerHTML.indexOf('data-action="approve-return" data-return-id="' + retRes2.return.id + '" disabled') !== -1, '退货审批按钮对客服置灰');

var mockAuditDenied = makeMockEl();
CMAudit.renderAudit(mockAuditDenied);
assert(mockAuditDenied.innerHTML.indexOf('无此权限：查看操作日志') !== -1, '客服访问操作日志页显示行内无权限提示');

CMRoles.setRole('店员');
var mockDashDenied = makeMockEl();
CMDashboard.renderDashboard(mockDashDenied);
assert(mockDashDenied.innerHTML.indexOf('无此权限：查看销售看板') !== -1, '店员访问看板页显示行内无权限提示');

// 角色页/日志页渲染烟雾（管理员）
CMRoles.setRole('管理员');
var mockRolesEl = makeMockEl();
CMRoles.renderRoles(mockRolesEl);
var rolesHtml = mockRolesEl.innerHTML;
assert(rolesHtml.indexOf('角色权限') !== -1, '渲染角色页标题');
assertEqual((rolesHtml.match(/class="role-card[ "]/g) || []).length, 4, '渲染 4 张角色卡');
assert(rolesHtml.indexOf('id="role-select"') !== -1, '含角色下拉切换');
assert(rolesHtml.indexOf('data-action="backup-export"') !== -1, '含备份导出按钮');
assert(rolesHtml.indexOf('id="backup-import-file"') !== -1, '含备份导入文件选择框');
assert(rolesHtml.indexOf('全部权限') !== -1, '管理员卡展示全部权限');
assert(rolesHtml.indexOf('订单发货 / 取消') !== -1, '展示权限点中文名');

var mockAuditEl = makeMockEl();
CMAudit.renderAudit(mockAuditEl);
var auditHtml = mockAuditEl.innerHTML;
assert(auditHtml.indexOf('操作日志') !== -1, '渲染日志页标题');
assertEqual((auditHtml.match(/class="audit-row"/g) || []).length, 11, '表头 + 10 条日志行');
assert(auditHtml.indexOf('id="audit-action-filter"') !== -1, '含动作筛选下拉');
assert(auditHtml.indexOf('id="audit-keyword"') !== -1, '含关键词搜索框');
assert(auditHtml.indexOf('order.ship') !== -1 && auditHtml.indexOf('member.register') !== -1, '日志展示动作与注册记录');

// ---- 静态检查 ----
var rolesSrc = fs.readFileSync('js/roles.js', 'utf8');
var auditSrc = fs.readFileSync('js/audit.js', 'utf8');
assert(rolesSrc.indexOf('window.alert') === -1 && rolesSrc.indexOf('window.confirm') === -1 && rolesSrc.indexOf('window.prompt') === -1, 'roles.js 无 window.alert/confirm/prompt');
assert(auditSrc.indexOf('window.alert') === -1 && auditSrc.indexOf('window.confirm') === -1 && auditSrc.indexOf('window.prompt') === -1, 'audit.js 无 window.alert/confirm/prompt');
var htmlContent8 = fs.readFileSync('index.html', 'utf8');
assert(htmlContent8.indexOf('id="roles"') !== -1 && htmlContent8.indexOf('id="audit"') !== -1, 'index.html 含 #roles/#audit 容器');
assert(htmlContent8.indexOf('data-category="__roles__"') !== -1 && htmlContent8.indexOf('data-category="__audit__"') !== -1, '导航含角色权限/操作日志入口');
assert(htmlContent8.indexOf('js/roles.js?v=20261203') !== -1 && htmlContent8.indexOf('js/audit.js?v=20261203') !== -1, '新 script 带 ?v=20261203');
global.location = { hash: '#/roles' };
assertEqual(CMList.parseHash().page, 'roles', '路由应识别 #/roles');
global.location = { hash: '#/audit' };
assertEqual(CMList.parseHash().page, 'audit', '路由应识别 #/audit');
delete global.location;
var storeSrc8 = fs.readFileSync('js/store.js', 'utf8');
assert(storeSrc8.indexOf("'2026-12-03f'") !== -1, 'SEED_VERSION 升级为 2026-12-03f');
assert(storeSrc8.indexOf('exportBackup') !== -1 && storeSrc8.indexOf('importBackup') !== -1, 'store 提供 exportBackup/importBackup');
var readmeSrc = fs.readFileSync('README.md', 'utf8');
assert(readmeSrc.indexOf('云裳服装商城') !== -1, 'README 含项目名');
assert(readmeSrc.indexOf('2026-12-03f') !== -1, 'README 说明种子版本号');
assert(readmeSrc.indexOf('localStorage') !== -1 && readmeSrc.indexOf('python3 -m http.server') !== -1, 'README 说明技术栈与本地打开方式');
assert(readmeSrc.indexOf('已知限制') !== -1, 'README 含已知限制');

CMStore.reset();

// =======================================================
// [25] 测试收货地址三级联动（CMRegions + 结算表单改造）
// =======================================================
console.log('\n[25] 测试收货地址三级联动');

var CMRegions = require('./js/regions.js');
CMStore.reset();

// ---- 数据完整性 ----
var provinces = CMRegions.getProvinces();
assertEqual(provinces.length, 34, '全国 34 个省级行政区');
assert(provinces.indexOf('北京') !== -1, 'getProvinces 含“北京”');
assert(provinces.indexOf('浙江') !== -1, 'getProvinces 含“浙江”');
assert(provinces.indexOf('广东') !== -1, 'getProvinces 含“广东”');
assert(provinces.indexOf('内蒙古自治区') === -1 && provinces.indexOf('内蒙古') !== -1, '省级名用短名（内蒙古）');
var bjCities = CMRegions.getCities('北京');
assert(bjCities.indexOf('北京市') !== -1, 'getCities(\'北京\') 含“北京市”');
var bjDistricts = CMRegions.getDistricts('北京', '北京市');
assertEqual(bjDistricts.length, 16, '北京市 16 个区');
assert(bjDistricts.indexOf('朝阳区') !== -1, '含朝阳区');
assert(bjDistricts.indexOf('海淀区') !== -1 && bjDistricts.indexOf('延庆区') !== -1, '含海淀/延庆');
assertEqual(CMRegions.getCities('不存在').length, 0, '省级不存在 getCities 返回 []');
assertEqual(CMRegions.getDistricts('不存在', '不存在').length, 0, '省/市不存在 getDistricts 返回 []');
assertEqual(CMRegions.getDistricts('浙江', '不存在市').length, 0, '市不存在 getDistricts 返回 []');
var hzCities = CMRegions.getCities('浙江');
assert(hzCities.indexOf('杭州市') !== -1 && hzCities.indexOf('宁波市') !== -1, '浙江含省会杭州 + 主要城市');
assert(CMRegions.getDistricts('浙江', '杭州市').indexOf('西湖区') !== -1, '杭州含西湖区');
// 每个省至少省会 + 2 个主要城市，每个城市至少 1 个区
var structOk = true;
var singleCityProvinces = CMRegions.MUNICIPALITIES.concat(['香港', '澳门']); // 直辖市/特别行政区仅 1 个城市实体
CMRegions.DATA.provinces.forEach(function (p) {
  if (singleCityProvinces.indexOf(p.name) !== -1) return;
  if (p.cities.length < 2) structOk = false;
  p.cities.forEach(function (c) {
    if (!c.districts || !c.districts.length) structOk = false;
  });
});
assert(structOk, '每省 ≥2 市、每市 ≥1 区（港澳除外）');

// ---- placeOrder 校验：缺省/缺市/缺区/缺详细地址拒绝 ----
CMCart.add('C001', { size: 'M', color: '云朵白', qty: 1 });
var addrBase = { name: '张三', phone: '13800138000' };
var noProvince = CMCheckout.placeOrder(Object.assign({}, addrBase, { city: '北京市', district: '朝阳区', detail: '文三路 100 号' }));
assertEqual(noProvince.ok, false, '缺省份拒绝');
assert(noProvince.errors && noProvince.errors.province, 'errors 含 province');
var noCity = CMCheckout.placeOrder(Object.assign({}, addrBase, { province: '北京', district: '朝阳区', detail: '文三路 100 号' }));
assertEqual(noCity.ok, false, '缺城市拒绝');
assert(noCity.errors && noCity.errors.city, 'errors 含 city');
var noDistrict = CMCheckout.placeOrder(Object.assign({}, addrBase, { province: '北京', city: '北京市', detail: '文三路 100 号' }));
assertEqual(noDistrict.ok, false, '缺区拒绝');
assert(noDistrict.errors && noDistrict.errors.district, 'errors 含 district');
var noDetail = CMCheckout.placeOrder(Object.assign({}, addrBase, { province: '北京', city: '北京市', district: '朝阳区' }));
assertEqual(noDetail.ok, false, '缺详细地址拒绝');
assert(noDetail.errors && noDetail.errors.detail, 'errors 含 detail');
var longDetail = new Array(52).join('长');
var tooLong = CMCheckout.placeOrder(Object.assign({}, addrBase, { province: '北京', city: '北京市', district: '朝阳区', detail: longDetail }));
assertEqual(tooLong.ok, false, '详细地址超 50 字拒绝');
assert(tooLong.errors.detail.indexOf('50') !== -1, '超长提示含 50 字限制');
assertEqual(CMCart.count(), 1, '校验失败不影响购物车');

// ---- 正常下单：地址全串拼接 + 结构化字段 ----
var okOrder = CMCheckout.placeOrder(Object.assign({}, addrBase, { province: '北京', city: '北京市', district: '朝阳区', detail: '文三路 100 号' }));
assertEqual(okOrder.ok, true, '北京/北京市/朝阳区/文三路 100 号下单成功');
assertEqual(okOrder.order.address, '北京市朝阳区文三路 100 号', '直辖市地址为市+区+详情，不重复省名');
assertEqual(okOrder.order.province, '北京', '订单含 province 字段');
assertEqual(okOrder.order.city, '北京市', '订单含 city 字段');
assertEqual(okOrder.order.district, '朝阳区', '订单含 district 字段');
assertEqual(okOrder.order.detail, '文三路 100 号', '订单含 detail 字段');
CMCart.clear();

// 非直辖市拼接示例
CMCart.add('C005', { size: 'M', color: '花灰', qty: 1 });
var zjOrder = CMCheckout.placeOrder({ name: '李四', phone: '13900139000', province: '浙江', city: '杭州市', district: '西湖区', detail: '文三路 9 号' });
assertEqual(zjOrder.ok, true, '浙江下单成功');
assertEqual(zjOrder.order.address, '浙江省杭州市西湖区文三路 9 号', '非直辖市按省+市+区+详情拼接');
CMCart.clear();

// ---- 种子订单照常读取（无结构化字段按缺失处理，不报错） ----
var seedOrder = CMOrders.getOrder('OD-20261203-003');
assert(!!seedOrder, '种子订单照常读取');
assert(seedOrder.address && seedOrder.address.indexOf('市') !== -1, '种子订单 address 字符串保持原样');
assertEqual(seedOrder.province, undefined, '种子订单无 province 字段（缺失处理不报错）');
assertEqual(seedOrder.city, undefined, '种子订单无 city 字段');
assertEqual(CMOrders.list({}).length, 7, '种子 5 单 + 本段成功下单 2 单');

// ---- UI：结算页渲染三级下拉与联动 ----
CMCart.add('C001', { size: 'M', color: '云朵白', qty: 1 });
var mockCkRegions = makeMockEl();
CMCheckout.render(mockCkRegions);
var ckHtml = mockCkRegions.innerHTML;
assert(ckHtml.indexOf('id="addr-province"') !== -1, '渲染省份下拉 addr-province');
assert(ckHtml.indexOf('id="addr-city"') !== -1, '渲染城市下拉 addr-city');
assert(ckHtml.indexOf('id="addr-district"') !== -1, '渲染区县下拉 addr-district');
assert(ckHtml.indexOf('id="addr-detail"') !== -1, '渲染详细地址输入 addr-detail');
assert(ckHtml.indexOf('请先选择…') !== -1, '未选上级时显示“请先选择…”');
var provinceOptions = (mockCkRegions._panels['#addr-province'].innerHTML.match(/<option/g) || []).length;
assertEqual(provinceOptions, 35, '省份下拉含默认项 + 34 省级选项');
assert(mockCkRegions._panels['#addr-province'].innerHTML.indexOf('value="北京市"') === -1, '省选项 value 为短名“北京”而非“北京市”');
assert(mockCkRegions._panels['#addr-province'].innerHTML.indexOf('>北京市<') !== -1, '直辖市选项展示文案为“北京市”');
assert(mockCkRegions._panels['#addr-province'].innerHTML.indexOf('>浙江省<') === -1 && mockCkRegions._panels['#addr-province'].innerHTML.indexOf('>浙江<') !== -1, '非直辖市选项展示短名');

// 联动：选省后市下拉刷新，选市后区下拉刷新
var cityPanel = mockCkRegions._panels['#addr-city'];
var districtPanel = mockCkRegions._panels['#addr-district'];
CMCheckout._fillCitySelect(cityPanel, '');
assert(cityPanel.innerHTML.indexOf('请先选择…') !== -1 && cityPanel.innerHTML.indexOf('杭州市') === -1, '未选省时城市下拉仅显示“请先选择…”');
assertEqual(cityPanel.disabled, true, '未选省时城市下拉禁用');
CMCheckout._fillCitySelect(cityPanel, '浙江');
assert(cityPanel.innerHTML.indexOf('杭州市') !== -1 && cityPanel.innerHTML.indexOf('宁波市') !== -1, '选省后城市下拉刷新为该省城市');
assertEqual(cityPanel.disabled, false, '选省后城市下拉启用');
CMCheckout._fillDistrictSelect(districtPanel, '浙江', '');
assertEqual(districtPanel.disabled, true, '未选市时区下拉禁用');
CMCheckout._fillDistrictSelect(districtPanel, '浙江', '杭州市');
assert(districtPanel.innerHTML.indexOf('西湖区') !== -1 && (districtPanel.innerHTML.match(/<option/g) || []).length >= 5, '选市后区下拉刷新（含默认项）');
assertEqual(districtPanel.disabled, false, '选市后区下拉启用');
CMCheckout._fillDistrictSelect(districtPanel, '北京', '北京市');
assertEqual((districtPanel.innerHTML.match(/<option/g) || []).length, 17, '北京市区下拉含默认项 + 16 区');
CMCart.clear();

// ---- 静态检查 ----
var regionsSrc = fs.readFileSync('js/regions.js', 'utf8');
var checkoutSrc = fs.readFileSync('js/checkout.js', 'utf8');
assert(regionsSrc.indexOf('window.alert') === -1 && regionsSrc.indexOf('window.confirm') === -1 && regionsSrc.indexOf('window.prompt') === -1, 'regions.js 无 window.alert/confirm/prompt');
assert(checkoutSrc.indexOf('window.alert') === -1 && checkoutSrc.indexOf('window.confirm') === -1 && checkoutSrc.indexOf('window.prompt') === -1, 'checkout.js 无 window.alert/confirm/prompt');
var htmlContent9 = fs.readFileSync('index.html', 'utf8');
assert(htmlContent9.indexOf('js/regions.js?v=20261203') !== -1, 'index.html 引入 js/regions.js?v=20261203');
var storeSrc9 = fs.readFileSync('js/store.js', 'utf8');
assert(storeSrc9.indexOf("'2026-12-03f'") !== -1, 'SEED_VERSION 保持 2026-12-03f 不变（地区数据不进 state）');

CMStore.reset();

console.log('\n----------------------------------------');
if (failed > 0) {
  console.error('测试结束：通过 ' + passed + ' 项，失败 ' + failed + ' 项。');
  process.exit(1);
} else {
  console.log('测试全部通过：共 ' + passed + ' 项断言，失败 0 项。');
  process.exit(0);
}
