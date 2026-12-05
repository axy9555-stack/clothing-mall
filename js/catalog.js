(function (root) {
  'use strict';

  var CATEGORIES = [
    { categoryId: 'T01', name: '上衣', sort: 1 },
    { categoryId: 'T02', name: '裤装', sort: 2 },
    { categoryId: 'T03', name: '裙装', sort: 3 },
    { categoryId: 'T04', name: '外套', sort: 4 },
    { categoryId: 'T05', name: '鞋靴', sort: 5 },
    { categoryId: 'T06', name: '配饰', sort: 6 }
  ];

  var PRODUCTS = [
    // T01 上衣 (8件，¥59–¥399 => 5900–39900)
    {
      id: 'C001',
      name: '新疆长绒棉重磅圆领T恤',
      categoryId: 'T01',
      price: 5900,
      originalPrice: 8900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['云朵白', '曜石黑', '雾霾蓝'],
      stock: 260,
      rating: 4.8,
      sales: 3280,
      isNew: false,
      isHot: true,
      desc: '260g高支紧密纺纯棉，久洗不易变形，亲肤透气。'
    },
    {
      id: 'C002',
      name: '美丽诺细羊毛半高领打底衫',
      categoryId: 'T01',
      price: 19900,
      originalPrice: 26900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['燕麦色', '焦糖棕', '炭黑'],
      stock: 145,
      rating: 4.9,
      sales: 2410,
      isNew: true,
      isHot: true,
      desc: '软糯细腻全羊毛针织，轻盈锁温不扎肤，秋冬叠穿利器。'
    },
    {
      id: 'C003',
      name: '法式牛津纺宽松条纹衬衫',
      categoryId: 'T01',
      price: 15900,
      originalPrice: 21900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['蓝白条纹', '灰白条纹'],
      stock: 120,
      rating: 4.7,
      sales: 1180,
      isNew: true,
      isHot: false,
      desc: '挺括有型的水洗牛津纺面料，通勤休闲皆宜。'
    },
    {
      id: 'C004',
      name: '复古麻花绞花圆领毛衣',
      categoryId: 'T01',
      price: 25900,
      originalPrice: 32900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['奶油白', '复古红', '森林绿'],
      stock: 96,
      rating: 4.8,
      sales: 1650,
      isNew: true,
      isHot: true,
      desc: '立体麻花肌理织法，蓬松厚实，冬日氛围感拉满。'
    },
    {
      id: 'C005',
      name: '空气层连帽落肩卫衣',
      categoryId: 'T01',
      price: 16900,
      originalPrice: 22900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['花灰', '藏青', '杏色'],
      stock: 180,
      rating: 4.6,
      sales: 1920,
      isNew: false,
      isHot: true,
      desc: '三明治空气层面料挺括不易起皱，立体帽型修饰肩颈。'
    },
    {
      id: 'C006',
      name: '醋酸缎面垂感飘带衬衫',
      categoryId: 'T01',
      price: 29900,
      originalPrice: 38900,
      sizes: ['S', 'M', 'L'],
      colors: ['香槟金', '珍珠白', '墨绿'],
      stock: 75,
      rating: 4.9,
      sales: 860,
      isNew: false,
      isHot: false,
      desc: '微光泽缎面顺滑垂坠，优雅系带领口尽显知性气质。'
    },
    {
      id: 'C007',
      name: '山羊绒混纺V领针织开衫',
      categoryId: 'T01',
      price: 39900,
      originalPrice: 49900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['驼色', '雾灰', '米杏'],
      stock: 62,
      rating: 5.0,
      sales: 1340,
      isNew: true,
      isHot: false,
      desc: '绵羊毛与山羊绒黄金配比，触感云朵般绵柔保暖。'
    },
    {
      id: 'C008',
      name: '德绒双面磨毛保暖长袖T恤',
      categoryId: 'T01',
      price: 8900,
      originalPrice: 12900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['肤粉', '暖白', '深灰'],
      stock: 230,
      rating: 4.7,
      sales: 2790,
      isNew: false,
      isHot: true,
      desc: '双面细腻磨毛自发热体感，无痕贴合冬日打底不显臃肿。'
    },

    // T02 裤装 (7件，¥119–¥359 => 11900–35900)
    {
      id: 'C009',
      name: '高腰直筒复古水洗牛仔裤',
      categoryId: 'T02',
      price: 19900,
      originalPrice: 25900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['复古蓝', '怀旧深蓝', '烟灰黑'],
      stock: 190,
      rating: 4.8,
      sales: 3120,
      isNew: false,
      isHot: true,
      desc: '高腰窄版直筒剪裁，视觉拉长腿部线条，包容多种腿型。'
    },
    {
      id: 'C010',
      name: '垂感西装阔腿拖地长裤',
      categoryId: 'T02',
      price: 17900,
      originalPrice: 23900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['经典黑', '冷萃灰', '燕麦米'],
      stock: 165,
      rating: 4.9,
      sales: 2560,
      isNew: true,
      isHot: true,
      desc: '抗皱垂顺西装面料，立体双褶前片走路带风。'
    },
    {
      id: 'C011',
      name: '灯芯绒加绒保暖哈伦休闲裤',
      categoryId: 'T02',
      price: 18900,
      originalPrice: 24900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['栗子棕', '奶杏色', '暗夜黑'],
      stock: 130,
      rating: 4.6,
      sales: 1430,
      isNew: true,
      isHot: false,
      desc: '细坑条灯芯绒复合一体摇粒绒，冬日温暖不臃肿。'
    },
    {
      id: 'C012',
      name: '弹力修身九分锥形烟管裤',
      categoryId: 'T02',
      price: 15900,
      originalPrice: 21900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['炭黑', '卡其', '藏蓝'],
      stock: 140,
      rating: 4.7,
      sales: 1680,
      isNew: false,
      isHot: false,
      desc: '上宽下窄利落烟管版型，微弹舒适久坐不紧绷。'
    },
    {
      id: 'C013',
      name: '重磅华夫格抽绳束脚卫裤',
      categoryId: 'T02',
      price: 11900,
      originalPrice: 16900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['麻灰', '曜黑', '军绿'],
      stock: 210,
      rating: 4.5,
      sales: 1890,
      isNew: false,
      isHot: false,
      desc: '立体华夫格透气肌理，松紧抽绳腰头居家外穿皆自在。'
    },
    {
      id: 'C014',
      name: '羊毛混纺人字纹直筒呢子裤',
      categoryId: 'T02',
      price: 32900,
      originalPrice: 42900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['深咖人字纹', '中灰人字纹'],
      stock: 85,
      rating: 4.9,
      sales: 920,
      isNew: true,
      isHot: false,
      desc: '英伦经典人字纹毛呢，含内衬顺滑防静电，冬装质感之选。'
    },
    {
      id: 'C015',
      name: '户外防泼水多口袋工装伞兵裤',
      categoryId: 'T02',
      price: 22900,
      originalPrice: 29900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['橄榄绿', '机能黑', '沙卡其'],
      stock: 112,
      rating: 4.6,
      sales: 1150,
      isNew: false,
      isHot: false,
      desc: '轻量化防泼水尼龙面料，膝部立体打褶活动自如。'
    },

    // T03 裙装 (6件，¥139–¥459 => 13900–45900)
    {
      id: 'C016',
      name: '法式赫本风收腰A字小黑裙',
      categoryId: 'T03',
      price: 26900,
      originalPrice: 35900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['经典黑', '酒庄红'],
      stock: 98,
      rating: 4.9,
      sales: 1760,
      isNew: false,
      isHot: true,
      desc: '立体省道收腰剪裁勾勒身形，方领设计优雅显锁骨。'
    },
    {
      id: 'C017',
      name: '高腰毛呢格纹百褶半身短裙',
      categoryId: 'T03',
      price: 13900,
      originalPrice: 18900,
      sizes: ['S', 'M', 'L'],
      colors: ['英伦灰格', '奶茶棕格'],
      stock: 150,
      rating: 4.7,
      sales: 2040,
      isNew: false,
      isHot: true,
      desc: '自带防走光安全裤内衬，高温定型压褶久穿不散。'
    },
    {
      id: 'C018',
      name: '丝绒拼接蕾丝中长款连衣裙',
      categoryId: 'T03',
      price: 36900,
      originalPrice: 46900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['午夜黑', '暗夜紫'],
      stock: 64,
      rating: 4.8,
      sales: 740,
      isNew: true,
      isHot: false,
      desc: '柔光丝绒搭配精致法式睫毛蕾丝，聚会晚宴出众优雅。'
    },
    {
      id: 'C019',
      name: '软糯羊绒感直筒开叉针织半裙',
      categoryId: 'T03',
      price: 16900,
      originalPrice: 22900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['燕麦色', '摩卡棕', '炭灰'],
      stock: 136,
      rating: 4.6,
      sales: 1390,
      isNew: false,
      isHot: false,
      desc: '后开叉行走方便不束缚，高密针织垂顺不显胯宽。'
    },
    {
      id: 'C020',
      name: '重工醋酸鱼尾修身半身长裙',
      categoryId: 'T03',
      price: 23900,
      originalPrice: 31900,
      sizes: ['S', 'M', 'L'],
      colors: ['香槟粉', '月光银', '曜石黑'],
      stock: 82,
      rating: 4.8,
      sales: 980,
      isNew: true,
      isHot: false,
      desc: '斜裁缎面自然贴合腰臀曲线，微喇裙摆灵动曼妙。'
    },
    {
      id: 'C021',
      name: '小香风粗花呢编织背心连衣裙',
      categoryId: 'T03',
      price: 45900,
      originalPrice: 59900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['白金混纺', '黑银混纺'],
      stock: 55,
      rating: 5.0,
      sales: 830,
      isNew: true,
      isHot: false,
      desc: '进口金葱粗花呢手工流苏锁边，搭配打底衫尽显名媛格调。'
    },

    // T04 外套 (7件，¥199–¥899 => 19900–89900，含多款羽绒商品)
    {
      id: 'C022',
      name: '90白鸭绒防风立领短款羽绒服',
      categoryId: 'T04',
      price: 49900,
      originalPrice: 69900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['奶霜白', '极夜黑', '冰川蓝'],
      stock: 118,
      rating: 4.9,
      sales: 3650,
      isNew: true,
      isHot: true,
      desc: '蓬松90%白鸭绒填充，微廓形面包服设计，轻盈御寒不压身。'
    },
    {
      id: 'C023',
      name: '极寒鹅绒过膝连帽长款羽绒服',
      categoryId: 'T04',
      price: 89900,
      originalPrice: 119900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['曜石黑', '暖沙色'],
      stock: 48,
      rating: 5.0,
      sales: 2150,
      isNew: true,
      isHot: true,
      desc: '750+高蓬松度鹅绒锁温抗寒，三防科技面料无惧雨雪天气。'
    },
    {
      id: 'C024',
      name: '菱格轻薄便携内胆羽绒马甲',
      categoryId: 'T04',
      price: 19900,
      originalPrice: 27900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['米杏色', '深炭灰', '橄榄绿'],
      stock: 160,
      rating: 4.7,
      sales: 1840,
      isNew: false,
      isHot: false,
      desc: '可V领可圆领两穿按扣设计，外穿利落、叠穿大衣隐形保暖。'
    },
    {
      id: 'C025',
      name: '双面全羊毛手工缝制浴袍大衣',
      categoryId: 'T04',
      price: 79900,
      originalPrice: 109900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['经典驼', '干枯玫瑰', '高级黑'],
      stock: 52,
      rating: 4.9,
      sales: 1520,
      isNew: true,
      isHot: true,
      desc: '澳洲进口双面呢纯手工挑缝，水波纹光泽柔顺大气。'
    },
    {
      id: 'C026',
      name: '英伦双排扣中长款防风风衣',
      categoryId: 'T04',
      price: 42900,
      originalPrice: 56900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['经典卡其', '冷灰绿'],
      stock: 90,
      rating: 4.8,
      sales: 1470,
      isNew: false,
      isHot: false,
      desc: '高密精梳棉斜纹嘎巴甸面料，经典枪挡肩章细节气场全开。'
    },
    {
      id: 'C027',
      name: '美式复古廓形垫肩休闲西装外套',
      categoryId: 'T04',
      price: 32900,
      originalPrice: 43900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['茶棕色', '炭灰色', '墨黑色'],
      stock: 105,
      rating: 4.7,
      sales: 1260,
      isNew: false,
      isHot: false,
      desc: '恰到好处的薄垫肩修饰头肩比，四季通勤百搭单品。'
    },
    {
      id: 'C028',
      name: '颗粒羊羔毛皮毛一体机车夹克',
      categoryId: 'T04',
      price: 56900,
      originalPrice: 72900,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['麂皮棕', '奶油白'],
      stock: 68,
      rating: 4.8,
      sales: 1090,
      isNew: false,
      isHot: false,
      desc: '翻毛麂皮复合厚实羊羔绒，帅气翻领防风锁温。'
    },

    // T05 鞋靴 (6件，¥159–¥699 => 15900–69900，尺码 ['38','39','40','41','42'])
    {
      id: 'C029',
      name: '头层牛皮切尔西厚底短靴',
      categoryId: 'T05',
      price: 45900,
      originalPrice: 59900,
      sizes: ['38', '39', '40', '41', '42'],
      colors: ['哑光黑', '深咖棕'],
      stock: 88,
      rating: 4.9,
      sales: 2230,
      isNew: true,
      isHot: true,
      desc: '细腻头层牛皮搭配高弹松紧侧帮，一脚蹬穿脱利落显腿长。'
    },
    {
      id: 'C030',
      name: '复古拼色麂皮慢跑阿甘运动鞋',
      categoryId: 'T05',
      price: 26900,
      originalPrice: 34900,
      sizes: ['38', '39', '40', '41', '42'],
      colors: ['米白灰绿', '复古蓝黄'],
      stock: 155,
      rating: 4.8,
      sales: 2680,
      isNew: false,
      isHot: true,
      desc: '轻质EVA缓震中底与防滑橡胶大底，日行万步轻盈不累脚。'
    },
    {
      id: 'C031',
      name: '经典八孔工装马丁靴',
      categoryId: 'T05',
      price: 52900,
      originalPrice: 68900,
      sizes: ['38', '39', '40', '41', '42'],
      colors: ['经典黑', '酒红色'],
      stock: 76,
      rating: 4.8,
      sales: 1790,
      isNew: false,
      isHot: false,
      desc: '固特异黄色明线沿条工艺，耐磨牛筋底酷感百搭。'
    },
    {
      id: 'C032',
      name: '羊皮毛一体防泼水雪地棉靴',
      categoryId: 'T05',
      price: 69900,
      originalPrice: 89900,
      sizes: ['38', '39', '40', '41', '42'],
      colors: ['栗棕色', '岩石灰', '曜石黑'],
      stock: 54,
      rating: 4.9,
      sales: 1610,
      isNew: true,
      isHot: false,
      desc: '17mm浓密羊毛内里包裹双足，纳米防泼水鞋面温暖过冬。'
    },
    {
      id: 'C033',
      name: '极简真皮软底乐福单鞋',
      categoryId: 'T05',
      price: 35900,
      originalPrice: 45900,
      sizes: ['38', '39', '40', '41', '42'],
      colors: ['漆皮黑', '复古棕'],
      stock: 92,
      rating: 4.6,
      sales: 1020,
      isNew: false,
      isHot: false,
      desc: '猪皮透气内里配合乳胶软垫，可踩跟两穿随性优雅。'
    },
    {
      id: 'C034',
      name: '高帮硫化帆布休闲板鞋',
      categoryId: 'T05',
      price: 15900,
      originalPrice: 21900,
      sizes: ['38', '39', '40', '41', '42'],
      colors: ['本白', '经典黑', '姜黄'],
      stock: 195,
      rating: 4.5,
      sales: 2340,
      isNew: false,
      isHot: false,
      desc: '12安加厚加密帆布鞋面，经典包头橡胶底青春耐穿。'
    },

    // T06 配饰 (6件，¥29–¥199 => 2900–19900)
    {
      id: 'C035',
      name: '100%纯羊毛流苏格纹保暖围巾',
      categoryId: 'T06',
      price: 15900,
      originalPrice: 21900,
      sizes: ['均码'],
      colors: ['驼色格纹', '红绿圣诞格', '千鸟格'],
      stock: 170,
      rating: 4.9,
      sales: 2890,
      isNew: true,
      isHot: true,
      desc: '加宽加长披肩式设计，绵密亲肤锁温，礼盒包装自用送礼皆宜。'
    },
    {
      id: 'C036',
      name: '美利奴羊毛混纺针织冷帽',
      categoryId: 'T06',
      price: 6900,
      originalPrice: 9900,
      sizes: ['均码'],
      colors: ['燕麦色', '克莱因蓝', '炭黑', '安哥拉红'],
      stock: 240,
      rating: 4.7,
      sales: 2120,
      isNew: false,
      isHot: false,
      desc: '高弹罗纹帽口显脸小不勒头，轻松点亮秋冬街头穿搭。'
    },
    {
      id: 'C037',
      name: '精梳棉复古粗线中筒袜3双装',
      categoryId: 'T06',
      price: 2900,
      originalPrice: 4900,
      sizes: ['均码'],
      colors: ['大地色系组合', '黑白灰组合'],
      stock: 320,
      rating: 4.8,
      sales: 4120,
      isNew: false,
      isHot: true,
      desc: '双针立体编织吸汗防臭，无骨缝头穿着舒适不硌脚。'
    },
    {
      id: 'C038',
      name: '头层牛皮复古黄铜扣腰带',
      categoryId: 'T06',
      price: 12900,
      originalPrice: 17900,
      sizes: ['S', 'M', 'L'],
      colors: ['焦糖棕', '经典黑'],
      stock: 140,
      rating: 4.7,
      sales: 1360,
      isNew: false,
      isHot: false,
      desc: '整张进口植鞣牛皮裁切，实心做旧黄铜扣经久耐用。'
    },
    {
      id: 'C039',
      name: '麂皮绒加绒触屏保暖手套',
      categoryId: 'T06',
      price: 5900,
      originalPrice: 8900,
      sizes: ['均码'],
      colors: ['卡其棕', '雾霾灰', '深邃黑'],
      stock: 185,
      rating: 4.4,
      sales: 1580,
      isNew: false,
      isHot: false,
      desc: '食指拇指灵敏导电纱刺绣，寒风中无需脱手套即可顺畅滑屏。'
    },
    {
      id: 'C040',
      name: '极简大容量轻便托特单肩包',
      categoryId: 'T06',
      price: 19900,
      originalPrice: 26900,
      sizes: ['均码'],
      colors: ['大象灰', '奶昔白', '曜石黑'],
      stock: 95,
      rating: 4.8,
      sales: 1710,
      isNew: true,
      isHot: false,
      desc: '轻松容纳14寸笔记本电脑，内设磁吸暗袋通勤收纳井然有序。'
    }
  ];

  function getStoreRef() {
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

  function ensureCatalogData() {
    var store = getStoreRef();
    if (store) {
      if (
        !store.state ||
        !store.state.catalog ||
        !Array.isArray(store.state.catalog.products) ||
        store.state.catalog.products.length === 0
      ) {
        store.load();
      }
      if (store.state && store.state.catalog) {
        return store.state.catalog;
      }
    }
    return { categories: CATEGORIES, products: PRODUCTS };
  }

  var CMCatalog = {
    CATEGORIES: CATEGORIES,
    PRODUCTS: PRODUCTS,

    _getSeed: function () {
      return {
        categories: CATEGORIES,
        products: PRODUCTS
      };
    },

    categories: function () {
      var cats = ensureCatalogData().categories || CATEGORIES;
      return cats.slice().sort(function (a, b) {
        return (a.sort || 0) - (b.sort || 0);
      });
    },

    list: function () {
      var prods = ensureCatalogData().products || PRODUCTS;
      return prods.slice();
    },

    getById: function (id) {
      if (!id) return null;
      var prods = ensureCatalogData().products || PRODUCTS;
      for (var i = 0; i < prods.length; i++) {
        if (prods[i].id === id) return prods[i];
      }
      return null;
    },

    byCategory: function (categoryId) {
      var prods = ensureCatalogData().products || PRODUCTS;
      return prods.filter(function (p) {
        return p.categoryId === categoryId;
      });
    },

    search: function (keyword) {
      var prods = ensureCatalogData().products || PRODUCTS;
      var cats = ensureCatalogData().categories || CATEGORIES;
      if (keyword === undefined || keyword === null) return prods.slice();
      var kw = String(keyword).trim().toLowerCase();
      if (!kw) return prods.slice();

      var catMap = Object.create(null);
      for (var i = 0; i < cats.length; i++) {
        catMap[cats[i].categoryId] = cats[i].name;
      }

      return prods.filter(function (p) {
        var catName = catMap[p.categoryId] || '';
        var colorsText = Array.isArray(p.colors) ? p.colors.join(' ') : '';
        var haystack = (
          (p.name || '') +
          ' ' +
          (p.desc || '') +
          ' ' +
          catName +
          ' ' +
          colorsText +
          ' ' +
          (p.id || '')
        ).toLowerCase();
        return haystack.indexOf(kw) !== -1;
      });
    },

    hot: function (n) {
      var sorted = this.list().sort(function (a, b) {
        if (b.sales !== a.sales) return b.sales - a.sales;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
      if (typeof n === 'number') {
        return n <= 0 ? [] : sorted.slice(0, n);
      }
      return sorted;
    },

    isNew: function (n) {
      var filtered = this.list().filter(function (p) {
        return Boolean(p.isNew);
      });
      if (typeof n === 'number') {
        return n <= 0 ? [] : filtered.slice(0, n);
      }
      return filtered;
    }
  };

  var storeRef = getStoreRef();
  if (storeRef && typeof storeRef._registerCatalogSeed === 'function') {
    storeRef._registerCatalogSeed({
      categories: CATEGORIES,
      products: PRODUCTS
    });
  }

  root.CMCatalog = CMCatalog;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CMCatalog;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
