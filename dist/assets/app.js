(function () {
  'use strict';

  var TOTAL = 35;
  var COLS = 5;
  var GAP = 6;
  var STORAGE_KEY = 'niebao_stats_v1';
  var STORAGE_MIN_VERSION = 9460;

  var MOODS = {
    fan: {
      label: '烦死了',
      words: ['甲方', '改需求', '加班', '不回消息', 'KPI', '内耗', '早八', '堵车', '临时会', '背锅'],
      quotes: [
        '气已经出完了，剩下的事明天再说。',
        '你捏掉的不是泡泡，是今天那点破事。',
        '烦是正常的，谁被这么对待都会烦。',
        '不必马上想通，先把手里的纸捏完。'
      ]
    },
    lei: {
      label: '累坏了',
      words: ['通勤', '开会', '报表', '家务', '社恐', '早起', '外卖', '房贷', '干不动'],
      quotes: [
        '累就说累，不用硬撑成没事的样子。',
        '今天能撑到这里，已经很够了。',
        '早点睡，剩下的明天再捡。',
        '你不需要一直很有精神。'
      ]
    },
    jiao: {
      label: '有点慌',
      words: ['DDL', '房租', '存款', '体面', '未来', '体检', '同龄人', '来不及'],
      quotes: [
        '慌的时候，先做最小的一件小事。',
        '你担心的事，八成不会按最坏的方式发生。',
        '慢慢来，比较快。',
        '先把这一张纸捏完，别的等会儿再想。'
      ]
    },
    yang: {
      label: '手痒',
      words: ['无聊', '犯困', '走神', '摸鱼', '刷手机', '发呆'],
      quotes: [
        '手痒就多捏几张，反正没人管你。',
        '没什么大事，就是想动一动。',
        '这一分钟，只属于你。',
        '捏完这一张，再决定要不要认真。'
      ]
    }
  };

  var THEMES = [
    { name: '雾蓝', page: '#eef1f5', card: '#f8fafc', accent: '#7b8ba3' },
    { name: '奶油', page: '#fbf3e6', card: '#fffaf0', accent: '#c39a63' },
    { name: '薄荷', page: '#eaf4ef', card: '#f7fbf8', accent: '#6ba58c' },
    { name: '藕粉', page: '#f9eef1', card: '#fdf8fa', accent: '#c98b9c' },
    { name: '蜜桃', page: '#fdeee7', card: '#fff8f4', accent: '#dd8a6b' },
    { name: '晴空', page: '#eaf3fb', card: '#f7fbff', accent: '#6f9cc8' },
    { name: '米灰', page: '#f4f2ed', card: '#fffdf9', accent: '#8c8578' }
  ];

  var state = {
    mood: 'fan',
    sound: true,
    vibe: true,
    thick: false,
    popped: 0,
    combo: 0,
    maxCombo: 0,
    lastPopAt: 0,
    words: [],
    quote: '',
    paperIndex: 0,
    today: 0,
    day: '',
    cardData: '',
    sheetOpen: false,
    saveTimer: 0,
    rageToday: 0,
    view: 'home',
    home: { calmPops: 0, rageHits: 0, enterCalm: 0, enterRage: 0 }
  };

  var grid = document.getElementById('grid');
  var paperWrap = document.querySelector('.paper-wrap');
  var todayStat = document.getElementById('todayStat');
  var progress = document.getElementById('progress');
  var comboEl = document.getElementById('combo');
  var sheet = document.getElementById('sheet');
  var sheetMask = document.getElementById('sheetMask');
  var sheetTitle = document.getElementById('sheetTitle');
  var sheetLine = document.getElementById('sheetLine');
  var sheetQuote = document.getElementById('sheetQuote');
  var cardPreview = document.getElementById('cardPreview');
  var cardBtn = document.getElementById('cardBtn');
  var noteBtn = document.getElementById('noteBtn');
  var againBtn = document.getElementById('againBtn');
  var sheetKicker = document.querySelector('.sheet-kicker');
  var moodsEl = document.getElementById('moods');
  var feelEl = document.getElementById('feel');
  var newPaperBtn = document.getElementById('newPaperBtn');
  var canvas = document.getElementById('cardCanvas');
  var footNote = document.getElementById('footNote');

  var audioCtx = null;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function dayKey(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function miniTool() {
    return window.xhs && window.xhs.miniTool;
  }

  function clientVersion() {
    var launch = window.xhs && window.xhs.launchOptions;
    var build = launch && launch.miniToolEnv && Number(launch.miniToolEnv.buildVersion);
    if (!build) return 0;
    return Math.floor(build / 1000);
  }

  function shuffle(list) {
    for (var i = list.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function currentTheme() {
    var now = new Date();
    return THEMES[(now.getDay() + state.paperIndex) % THEMES.length];
  }

  function applyTheme() {
    var theme = currentTheme();
    document.body.style.background = theme.page;
    document.documentElement.style.setProperty('--accent', theme.accent);
  }

  /* ---------- 本地统计（Storage 不可用时降级为内存值） ---------- */

  function readStats() {
    var mt = miniTool();
    var version = clientVersion();
    if (!mt || typeof mt.getStorage !== 'function') return;
    if (version && version < STORAGE_MIN_VERSION) return;
    mt.getStorage({ key: STORAGE_KEY }).then(function (res) {
      if (!res || !res.data) return;
      var data;
      try {
        data = JSON.parse(res.data);
      } catch (error) {
        return;
      }
      if (data && data.day === state.day) {
        state.today = Number(data.count) || 0;
        state.rageToday = Number(data.rage) || 0;
        if (data.home) {
          for (var k in state.home) {
            if (Object.prototype.hasOwnProperty.call(state.home, k) && Number(data.home[k])) {
              state.home[k] = Number(data.home[k]);
            }
          }
        }
        updateMeta();
      }
    }).catch(function () {});
  }

  function writeStats() {
    var mt = miniTool();
    var version = clientVersion();
    if (!mt || typeof mt.setStorage !== 'function') return;
    if (version && version < STORAGE_MIN_VERSION) return;
    mt.setStorage({
      key: STORAGE_KEY,
      data: JSON.stringify({
        day: state.day,
        count: state.today,
        rage: state.rageToday,
        home: state.home
      })
    }).catch(function () {});
  }

  /* 本地埋点：首屏两个入口的曝光后行为分布，供上线后校准入口排序 */
  function track(key) {
    if (!Object.prototype.hasOwnProperty.call(state.home, key)) return;
    state.home[key] += 1;
    scheduleSave();
  }

  function scheduleSave() {
    if (state.saveTimer) return;
    state.saveTimer = window.setTimeout(function () {
      state.saveTimer = 0;
      writeStats();
    }, 1200);
  }

  /* ---------- 音效与振动 ---------- */

  function ensureAudio() {
    if (audioCtx) return audioCtx;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
    } catch (error) {
      audioCtx = null;
    }
    return audioCtx;
  }

  function playPop() {
    if (!state.sound) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume();
    var start = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    var base = state.thick ? 330 : 720;
    var end = state.thick ? 120 : 260;
    osc.type = state.thick ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(base, start);
    osc.frequency.exponentialRampToValueAtTime(end, start + 0.07);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(state.thick ? 0.22 : 0.16, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.12);
  }

  function vibrate(strong) {
    if (!state.vibe) return;
    var mt = miniTool();
    if (!mt || typeof mt.vibrateShort !== 'function') return;
    var options = strong ? { type: 'medium' } : { type: 'light' };
    try {
      var result = mt.vibrateShort(options);
      if (result && typeof result.catch === 'function') result.catch(function () {});
    } catch (error) {
      /* 低版本不支持时忽略 */
    }
  }

  /* ---------- 泡泡纸 ---------- */

  function layout() {
    var width = grid.clientWidth;
    if (!width) return;
    var size = Math.floor((width - GAP * (COLS - 1)) / COLS);
    if (size < 26) size = 26;
    grid.style.setProperty('--bub', size + 'px');
  }

  function prepareSheet() {
    var cells = grid.querySelectorAll('.bubble');
    var i;
    for (i = 0; i < cells.length; i += 1) {
      cells[i].classList.remove('is-pop');
      cells[i].classList.remove('is-face');
      cells[i].removeAttribute('data-word');
      cells[i].textContent = '';
      cells[i].setAttribute('aria-label', '泡泡');
    }

    var pool = shuffle(MOODS[state.mood].words.slice());
    var order = [];
    for (i = 0; i < cells.length; i += 1) order.push(i);
    shuffle(order);

    var wordCount = 5;
    for (i = 0; i < wordCount && i < pool.length; i += 1) {
      var cell = cells[order[i]];
      cell.setAttribute('data-word', pool[i]);
      cell.textContent = pool[i];
      cell.setAttribute('aria-label', '泡泡：' + pool[i]);
    }
    for (i = wordCount; i < wordCount + 3 && i < order.length; i += 1) {
      cells[order[i]].classList.add('is-face');
    }

    var quotes = MOODS[state.mood].quotes;
    state.quote = quotes[Math.floor(Math.random() * quotes.length)];
    state.popped = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.words = [];
    state.cardData = '';
    state.sheetOpen = false;
    cardPreview.hidden = true;
    cardPreview.removeAttribute('src');
    cardBtn.textContent = '生成情绪卡';
    updateMeta();
  }

  function updateMeta() {
    todayStat.textContent = '今日已捏 ' + state.today + ' 个';
    progress.textContent = '本张 ' + state.popped + ' / ' + TOTAL;
    var homeCalm = document.getElementById('homeCalmStat');
    var homeRage = document.getElementById('homeRageStat');
    if (homeCalm) homeCalm.textContent = '今日已捏 ' + state.today + ' 个';
    if (homeRage) homeRage.textContent = '已发泄 ' + state.rageToday + ' 次';
  }

  function floatWord(bubble, word) {
    var bubbleRect = bubble.getBoundingClientRect();
    var wrapRect = paperWrap.getBoundingClientRect();
    var span = document.createElement('span');
    span.className = 'float-word';
    span.textContent = word;
    span.style.left = Math.round(bubbleRect.left - wrapRect.left + bubbleRect.width / 2) + 'px';
    span.style.top = Math.round(bubbleRect.top - wrapRect.top + bubbleRect.height / 2) + 'px';
    paperWrap.appendChild(span);
    window.setTimeout(function () {
      if (span.parentNode) span.parentNode.removeChild(span);
    }, 900);
  }

  function showCombo(count) {
    comboEl.textContent = '连击 ×' + count;
    comboEl.classList.remove('is-on');
    /* 强制重排以重启动画 */
    void comboEl.offsetWidth;
    comboEl.classList.add('is-on');
  }

  function pop(bubble) {
    if (!bubble || bubble.classList.contains('is-pop')) return;
    bubble.classList.add('is-pop');
    state.popped += 1;
    state.today += 1;

    var word = bubble.getAttribute('data-word');
    if (word) {
      state.words.push(word);
      floatWord(bubble, word);
      bubble.setAttribute('aria-label', '已捏爆：' + word);
    } else {
      bubble.setAttribute('aria-label', '已捏爆');
    }

    playPop();

    var now = Date.now();
    if (now - state.lastPopAt < 430) state.combo += 1;
    else state.combo = 1;
    state.lastPopAt = now;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    if (state.combo >= 8 && state.combo % 8 === 0) showCombo(state.combo);

    if (word) vibrate(true);
    else if (state.combo % 10 === 0) vibrate(false);

    updateMeta();
    scheduleSave();

    if (state.popped >= TOTAL) {
      window.setTimeout(openSheet, 620);
    }
  }

  function popAt(target) {
    if (!target || !target.closest) return;
    var bubble = target.closest('.bubble');
    if (!bubble || !grid.contains(bubble)) return;
    pop(bubble);
  }

  var dragging = false;

  grid.addEventListener('pointerdown', function (event) {
    dragging = true;
    popAt(event.target);
    if (event.cancelable) event.preventDefault();
  });

  grid.addEventListener('pointermove', function (event) {
    if (!dragging) return;
    popAt(document.elementFromPoint(event.clientX, event.clientY));
  });

  window.addEventListener('pointerup', function () {
    dragging = false;
  });

  window.addEventListener('pointercancel', function () {
    dragging = false;
  });

  /* ---------- 情绪卡 ---------- */

  function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth) {
    var lines = [];
    var line = '';
    for (var i = 0; i < text.length; i += 1) {
      var test = line + text.charAt(i);
      if (line && ctx.measureText(test).width > maxWidth) {
        lines.push(line);
        line = text.charAt(i);
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawBubbleDeco(ctx, cx, cy, r, color, alpha) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - r * 0.28, cy - r * 0.32, r * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function buildCard() {
    var ctx = canvas.getContext('2d');
    var width = canvas.width;
    var height = canvas.height;
    var theme = currentTheme();
    var mood = MOODS[state.mood];
    var now = new Date();
    var week = '日一二三四五六'.charAt(now.getDay());
    var fontStack = '-apple-system, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = theme.card;
    ctx.fillRect(0, 0, width, height);

    var i;
    for (i = 0; i < 9; i += 1) {
      drawBubbleDeco(ctx, 500 + (i % 3) * 90, 110 + Math.floor(i / 3) * 90, 33, theme.accent, 0.14);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = theme.accent;
    ctx.font = '600 26px ' + fontStack;
    ctx.fillText('今日情绪卡 · ' + (now.getMonth() + 1) + '月' + now.getDate() + '日 周' + week, 64, 118);

    ctx.fillStyle = '#2b2b2b';
    ctx.font = '800 104px ' + fontStack;
    ctx.fillText(String(state.popped), 56, 262);

    ctx.font = '600 30px ' + fontStack;
    ctx.fillStyle = '#3d3a35';
    ctx.fillText('个泡泡，一个没剩', 60, 316);

    ctx.font = '400 28px ' + fontStack;
    ctx.fillStyle = '#7a766e';
    ctx.fillText('今天的心情：' + mood.label, 60, 382);

    ctx.fillStyle = theme.accent;
    ctx.font = '600 26px ' + fontStack;
    ctx.fillText('捏掉的烦', 60, 458);

    ctx.fillStyle = '#3d3a35';
    ctx.font = '400 32px ' + fontStack;
    var wordText = state.words.length ? state.words.join(' · ') : '今天没什么烦的，纯手痒';
    var wordLines = wrapLines(ctx, wordText, width - 132);
    for (i = 0; i < wordLines.length && i < 3; i += 1) {
      ctx.fillText(wordLines[i], 60, 508 + i * 46);
    }

    var boxTop = 640;
    roundRect(ctx, 56, boxTop, width - 112, 208, 24);
    ctx.fillStyle = 'rgba(0,0,0,0.04)';
    ctx.fill();

    ctx.fillStyle = '#55524d';
    ctx.font = '400 30px ' + fontStack;
    var quoteLines = wrapLines(ctx, state.quote, width - 176);
    for (i = 0; i < quoteLines.length && i < 3; i += 1) {
      ctx.fillText(quoteLines[i], 88, boxTop + 72 + i * 46);
    }

    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(56, 900);
    ctx.lineTo(width - 56, 900);
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.font = '600 26px ' + fontStack;
    ctx.fillText('小红书 · 出气小屋', 56, 948);

    ctx.fillStyle = '#a49f96';
    ctx.font = '400 24px ' + fontStack;
    ctx.textAlign = 'right';
    ctx.fillText('每天一张新纸', width - 56, 948);
    ctx.textAlign = 'left';

    return canvas.toDataURL('image/png');
  }

  function buildRageCard() {
    var ctx = canvas.getContext('2d');
    var width = canvas.width;
    var height = canvas.height;
    var now = new Date();
    var week = '日一二三四五六'.charAt(now.getDay());
    var fontStack = '-apple-system, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#2a211b';
    ctx.fillRect(0, 0, width, height);

    var i;
    for (i = 0; i < 9; i += 1) {
      drawBubbleDeco(ctx, 500 + (i % 3) * 90, 110 + Math.floor(i / 3) * 90, 33, '#ff8a5c', 0.12);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ff9d6b';
    ctx.font = '600 26px ' + fontStack;
    ctx.fillText('狂暴发泄报告 · ' + (now.getMonth() + 1) + '月' + now.getDate() + '日 周' + week, 64, 118);

    ctx.fillStyle = '#f3ede4';
    ctx.font = '800 104px ' + fontStack;
    ctx.fillText(String(rage.hits), 56, 262);

    ctx.font = '600 30px ' + fontStack;
    ctx.fillText('次发泄，怒气清零', 60, 316);

    ctx.font = '400 28px ' + fontStack;
    ctx.fillStyle = '#cbb9a6';
    ctx.fillText('对象：「' + rage.target + '」 · 最大连击 ' + rage.maxCombo + ' · 爆发 ' + rage.bursts + ' 次', 60, 386);

    ctx.fillStyle = '#ff9d6b';
    ctx.font = '600 26px ' + fontStack;
    ctx.fillText('今日战果', 60, 462);

    ctx.fillStyle = '#f3ede4';
    ctx.font = '400 32px ' + fontStack;
    var statsText = rage.bursts > 0
      ? '打出 ' + rage.bursts + ' 次全屏爆发，手速惊人'
      : '手起手落，烦恼裂开了一地';
    var statLines = wrapLines(ctx, statsText, width - 132);
    for (i = 0; i < statLines.length && i < 3; i += 1) {
      ctx.fillText(statLines[i], 60, 512 + i * 46);
    }

    var boxTop = 640;
    roundRect(ctx, 56, boxTop, width - 112, 208, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();

    var quote = RAGE_QUOTES[Math.floor(Math.random() * RAGE_QUOTES.length)];
    ctx.fillStyle = '#e9e2d8';
    ctx.font = '400 30px ' + fontStack;
    var quoteLines = wrapLines(ctx, quote, width - 176);
    for (i = 0; i < quoteLines.length && i < 3; i += 1) {
      ctx.fillText(quoteLines[i], 88, boxTop + 72 + i * 46);
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(56, 900);
    ctx.lineTo(width - 56, 900);
    ctx.stroke();

    ctx.fillStyle = '#ff9d6b';
    ctx.font = '600 26px ' + fontStack;
    ctx.fillText('小红书 · 出气小屋', 56, 948);

    ctx.fillStyle = '#8f8375';
    ctx.font = '400 24px ' + fontStack;
    ctx.textAlign = 'right';
    ctx.fillText('仅供自我解压', width - 56, 948);
    ctx.textAlign = 'left';

    return canvas.toDataURL('image/png');
  }

  function renderCard() {
    try {
      state.cardData = state.sheetMode === 'rage' ? buildRageCard() : buildCard();
    } catch (error) {
      state.cardData = '';
      return false;
    }
    cardPreview.src = state.cardData;
    cardPreview.hidden = false;
    cardBtn.textContent = '保存到相册';
    footNote.textContent = '保存后可以发到小红书，带上 #出气小屋';
    return true;
  }

  function toast(message) {
    footNote.textContent = message;
  }

  function saveCard() {
    var mt = miniTool();
    var data = state.cardData;
    if (!mt || typeof mt.saveImageToPhotosAlbum !== 'function') {
      toast('当前版本不支持直接保存，可截图保存');
      return;
    }
    var step = Promise.resolve(data);
    if (typeof mt.writeTempFile === 'function') {
      step = mt.writeTempFile({ data: data }).then(function (res) {
        return res && res.filePath ? res.filePath : data;
      });
    }
    step.then(function (filePath) {
      return mt.saveImageToPhotosAlbum({ filePath: filePath });
    }).then(function () {
      toast('已保存到相册');
    }).catch(function (error) {
      toast('保存失败：' + ((error && error.errMsg) || '请稍后重试'));
    });
  }

  function publishNote() {
    var mt = miniTool();
    if (!state.cardData) renderCard();
    if (!state.cardData) {
      toast('情绪卡生成失败，请重试');
      return;
    }
    if (!mt || typeof mt.postNote !== 'function') {
      toast('当前版本不支持一键发笔记，可保存卡片后手动发布');
      return;
    }
    var isRage = state.sheetMode === 'rage';
    var title = isRage
      ? '狂暴发泄了' + rage.hits + '次，舒坦'
      : '今天捏爆了' + state.popped + '个烦恼';
    var content = isRage
      ? '对象是「' + rage.target + '」，纯解压，勿当真。\n#出气小屋 #解压小游戏 #情绪出口'
      : '把今天的烦一个个捏掉了，' + MOODS[state.mood].label + '的时候就来捏一张。\n#出气小屋 #解压小游戏 #情绪出口';
    var step = Promise.resolve(state.cardData);
    if (typeof mt.writeTempFile === 'function') {
      step = mt.writeTempFile({ data: state.cardData }).then(function (res) {
        return res && res.filePath ? res.filePath : state.cardData;
      });
    }
    step.then(function (filePath) {
      return mt.postNote({
        title: title.slice(0, 20),
        content: content,
        pageType: 'photo_publish',
        mediaInfo: { image_resources: [{ url: filePath }] }
      });
    }).then(function () {
      toast('已打开笔记发布页');
    }).catch(function (error) {
      toast('发布失败：' + ((error && error.errMsg) || '请稍后重试'));
    });
  }

  /* ---------- 面板 ---------- */

  function openSheet() {
    if (state.sheetOpen) return;
    state.sheetOpen = true;
    state.sheetMode = 'calm';
    sheetKicker.textContent = '这张纸捏完了';

    sheetTitle.textContent = '你捏爆了 ' + state.popped + ' 个泡泡';
    if (state.words.length) {
      var unique = [];
      for (var i = 0; i < state.words.length; i += 1) {
        if (unique.indexOf(state.words[i]) === -1) unique.push(state.words[i]);
      }
      sheetLine.textContent = '今天捏掉的烦：' + unique.join('、');
    } else {
      sheetLine.textContent = '今天没什么烦的，就是手痒。';
    }
    sheetQuote.textContent = state.quote;
    footNote.textContent = '每天一张新纸 · 明天再来捏';
    cardPreview.hidden = true;
    cardPreview.removeAttribute('src');
    cardBtn.textContent = '生成情绪卡';
    againBtn.textContent = '换一张纸';
    sheet.hidden = false;
    writeStats();
  }

  function closeSheet() {
    sheet.hidden = true;
    state.sheetOpen = false;
    state.sheetMode = 'calm';
    againBtn.textContent = '换一张纸';
  }

  function nextPaper() {
    state.paperIndex += 1;
    applyTheme();
    prepareSheet();
    closeSheet();
    layout();
  }

  /* ---------- 事件绑定 ---------- */

  moodsEl.addEventListener('click', function (event) {
    var chip = event.target.closest ? event.target.closest('.chip') : null;
    if (!chip) return;
    var chips = moodsEl.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i += 1) chips[i].classList.remove('is-on');
    chip.classList.add('is-on');
    state.mood = chip.getAttribute('data-mood') || 'fan';
    prepareSheet();
  });

  feelEl.addEventListener('click', function (event) {
    var btn = event.target.closest ? event.target.closest('.feel-btn') : null;
    if (!btn) return;
    var list = feelEl.querySelectorAll('.feel-btn');
    for (var i = 0; i < list.length; i += 1) list[i].setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-pressed', 'true');
    state.thick = btn.getAttribute('data-thick') === '1';
    if (state.sound) playPop();
  });

  /* 三个视图各有一组开关，统一状态同步（大厅也能预先静音再进玩法） */
  var switchEls = document.querySelectorAll('.switch');

  function syncSwitches() {
    for (var i = 0; i < switchEls.length; i += 1) {
      var el = switchEls[i];
      var isSound = el.getAttribute('data-role') === 'sound';
      var on = isSound ? state.sound : state.vibe;
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
      el.textContent = isSound ? (on ? '🔊' : '🔇') : (on ? '📳' : '🔕');
    }
  }

  for (var si = 0; si < switchEls.length; si += 1) {
    switchEls[si].addEventListener('click', function () {
      var isSound = this.getAttribute('data-role') === 'sound';
      if (isSound) state.sound = !state.sound;
      else state.vibe = !state.vibe;
      syncSwitches();
      if (isSound && state.sound) playPop();
      if (!isSound && state.vibe) vibrate(false);
    });
  }

  cardBtn.addEventListener('click', function () {
    if (state.cardData) saveCard();
    else if (renderCard()) saveCard();
  });

  noteBtn.addEventListener('click', publishNote);
  againBtn.addEventListener('click', function () {
    if (state.sheetMode === 'rage') {
      resetRage();
      closeSheet();
      goHome();
    } else {
      nextPaper();
    }
  });
  newPaperBtn.addEventListener('click', nextPaper);
  sheetMask.addEventListener('click', closeSheet);

  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', function () {
    window.setTimeout(layout, 160);
  });

  /* ---------- 狂暴发泄模式 ---------- */

  var RAGE_METER_MAX = 30;
  var RAGE_WORDS = ['走开！', '消失吧！', '翻篇了！', '裂开了！', '拜拜了！', '不气了！', '哼！', '烦死了！', '够了！', '清空！', '退散！', '再见！'];
  var RAGE_QUOTES = [
    '气出了，日子还得往前过。',
    '砸的是假人，出的是真气。',
    '发完这场，去喝口水吧。',
    '怒气清空，血条回满。',
    '该做的事还很多，先把自己顺过来。'
  ];
  var NAME_BLOCK = ['去死', '杀死', '砍死', '打死', '操你', '草你', '傻逼', '煞笔', '智障', '贱人', '婊子', '混蛋', '王八', '废物', '畜生', '该死', '滚蛋'];
  var ITEM_COLORS = {
    tap: ['#ff8a5c', '#ffd166', '#7ad0a2', '#8ab8ff', '#f78fb3'],
    sand: ['#d9a05b', '#c98d4a', '#e8b877'],
    plate: ['#e8edf2', '#cfd6dd', '#b9c2cb'],
    stone: ['#8b8f94', '#777b80', '#9ea3a8'],
    bomb: ['#ff7a45', '#ffb26b', '#ff5c33']
  };

  var rageView = document.getElementById('rageView');
  var rageBack = document.getElementById('rageBack');
  var rageStage = document.getElementById('rageStage');
  var rageCanvas = document.getElementById('rageCanvas');
  var rageHitsEl = document.getElementById('rageHitsEl');
  var rageComboEl = document.getElementById('rageComboEl');
  var rageFill = document.getElementById('rageFill');
  var rageNum = document.getElementById('rageNum');
  var rageTip = document.getElementById('rageTip');
  var avatarBtn = document.getElementById('avatarBtn');
  var editAvatarBtn = document.getElementById('editAvatarBtn');
  var clearAvatarBtn = document.getElementById('clearAvatarBtn');
  var avatarInput = document.getElementById('avatarInput');
  var avatarImg = document.getElementById('avatarImg');
  var avatarFallback = document.getElementById('avatarFallback');
  var targetName = document.getElementById('targetName');
  var itemsEl = document.getElementById('rageItems');
  var rctx = rageCanvas.getContext('2d');

  state.sheetMode = 'calm';

  var rage = {
    on: false,
    hits: 0,
    combo: 0,
    maxCombo: 0,
    lastHitAt: 0,
    meter: 0,
    bursts: 0,
    item: 'tap',
    vw: 0,
    vh: 0,
    wobble: 0,
    tx: 0,
    ty: 0,
    tr: 60,
    particles: [],
    rings: [],
    words: [],
    shots: [],
    dots: [],
    avatar: null,
    target: '大好人'
  };
  var rageAnimId = 0;
  var rageLastFrame = 0;

  function safeName(raw) {
    var text = String(raw || '').replace(/\s+/g, '');
    if (!text) return '大好人';
    if (text.length > 8) text = text.slice(0, 8);
    for (var i = 0; i < NAME_BLOCK.length; i += 1) {
      if (text.indexOf(NAME_BLOCK[i]) !== -1) return '大好人';
    }
    return text;
  }

  function sizeRageCanvas() {
    var rect = rageStage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    rageCanvas.width = Math.round(rect.width * dpr);
    rageCanvas.height = Math.round(rect.height * dpr);
    rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rage.vw = rect.width;
    rage.vh = rect.height;
    rage.dots = [];
    for (var i = 0; i < 46; i += 1) {
      rage.dots.push({
        x: Math.random() * rect.width,
        y: Math.random() * rect.height,
        r: Math.random() * 1.6 + 0.5,
        a: Math.random() * 0.22 + 0.05
      });
    }
  }

  function startRageLoop() {
    if (rageAnimId) return;
    rageLastFrame = 0;
    rageAnimId = requestAnimationFrame(rageLoop);
  }

  function stopRageLoop() {
    if (rageAnimId) {
      window.cancelAnimationFrame(rageAnimId);
      rageAnimId = 0;
    }
  }

  function updateRageHud() {
    rageHitsEl.textContent = '击中 ' + rage.hits;
    rageComboEl.textContent = '连击 ' + rage.combo;
    var pct = Math.min(100, Math.round(rage.meter / RAGE_METER_MAX * 100));
    rageFill.style.height = pct + '%';
    rageNum.textContent = rage.meter;
  }

  function playSmash(kind) {
    if (!state.sound) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume();
    var start = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = kind === 'bomb' ? 'triangle' : 'square';
    osc.frequency.setValueAtTime(kind === 'bomb' ? 110 : 210, start);
    osc.frequency.exponentialRampToValueAtTime(kind === 'bomb' ? 38 : 70, start + 0.09);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(kind === 'bomb' ? 0.26 : 0.14, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + (kind === 'bomb' ? 0.2 : 0.11));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.22);
  }

  function spawnParticles(x, y, kind, count) {
    var colors = ITEM_COLORS[kind] || ITEM_COLORS.tap;
    var i;
    for (i = 0; i < count; i += 1) {
      var angle = Math.random() * Math.PI * 2;
      var speed = 120 + Math.random() * 260;
      rage.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        size: 3 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 8,
        life: 0.55 + Math.random() * 0.5,
        age: 0,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
    if (rage.particles.length > 260) {
      rage.particles.splice(0, rage.particles.length - 260);
    }
  }

  function spawnWord(x, y, text, size) {
    rage.words.push({
      x: x,
      y: y,
      text: text,
      size: size || 16 + Math.floor(Math.random() * 8),
      life: 1,
      color: ITEM_COLORS.tap[Math.floor(Math.random() * ITEM_COLORS.tap.length)]
    });
    if (rage.words.length > 14) rage.words.shift();
  }

  function rageHitAt(x, y, kind) {
    var now = Date.now();
    if (now - rage.lastHitAt < 430) rage.combo += 1;
    else rage.combo = 1;
    rage.lastHitAt = now;
    if (rage.combo > rage.maxCombo) rage.maxCombo = rage.combo;
    rage.hits += 1;
    state.rageToday += 1;
    rage.wobble = 1;
    if (rageTip.hidden === false) rageTip.hidden = true;

    rage.rings.push({ x: x, y: y, r: 6, max: kind === 'bomb' ? 120 : 70, life: 1 });
    spawnParticles(x, y, kind, kind === 'bomb' ? 30 : kind === 'tap' ? 9 : 16);
    spawnWord(x + (Math.random() - 0.5) * 40, y - 14, RAGE_WORDS[Math.floor(Math.random() * RAGE_WORDS.length)]);

    rage.meter += kind === 'bomb' ? 4 : kind === 'tap' ? 1 : 2;
    playSmash(kind);
    if (kind !== 'tap' || rage.hits % 5 === 0) vibrate(kind === 'bomb');
    updateRageHud();
    updateMeta();
    scheduleSave();

    if (rage.meter >= RAGE_METER_MAX) {
      rage.meter = 0;
      rage.bursts += 1;
      rage.shake = 1;
      spawnParticles(rage.tx, rage.ty, 'bomb', 60);
      spawnWord(rage.tx, rage.ty - rage.tr - 16, '爽！清空了！', 26);
      rageStage.classList.remove('is-shake');
      void rageStage.offsetWidth;
      rageStage.classList.add('is-shake');
      vibrate(true);
      updateRageHud();
    }
  }

  function drawDummyFace(cx, cy, r) {
    rctx.beginPath();
    rctx.arc(cx, cy, r, 0, Math.PI * 2);
    rctx.fillStyle = '#f3e6d4';
    rctx.fill();
    rctx.fillStyle = '#5a5248';
    rctx.beginPath();
    rctx.arc(cx - r * 0.3, cy - r * 0.16, r * 0.09, 0, Math.PI * 2);
    rctx.fill();
    rctx.beginPath();
    rctx.arc(cx + r * 0.3, cy - r * 0.16, r * 0.09, 0, Math.PI * 2);
    rctx.fill();
    rctx.strokeStyle = '#5a5248';
    rctx.lineWidth = Math.max(2, r * 0.07);
    rctx.beginPath();
    rctx.arc(cx, cy + r * 0.08, r * 0.34, 0.2 * Math.PI, 0.8 * Math.PI);
    rctx.stroke();
  }

  function drawTarget(ts) {
    var w = rage.vw;
    var h = rage.vh;
    var r = Math.max(56, Math.min(Math.min(w, h) * 0.17, 110));
    var cx = w / 2 + Math.sin(ts / 90) * rage.wobble * 7;
    var cy = h * 0.30 + Math.cos(ts / 70) * rage.wobble * 5;
    rage.tx = cx;
    rage.ty = cy;
    rage.tr = r;

    rctx.save();
    rctx.globalAlpha = 0.35;
    rctx.beginPath();
    rctx.arc(cx, cy, r * (1.45 + rage.wobble * 0.25), 0, Math.PI * 2);
    rctx.strokeStyle = 'rgba(255,138,92,0.7)';
    rctx.lineWidth = 1.5;
    rctx.stroke();
    rctx.globalAlpha = 1;

    rctx.beginPath();
    rctx.arc(cx, cy, r, 0, Math.PI * 2);
    rctx.save();
    rctx.clip();
    if (rage.avatar) {
      var iw = rage.avatar.width;
      var ih = rage.avatar.height;
      var scale = (r * 2) / Math.min(iw, ih);
      rctx.drawImage(rage.avatar, cx - (iw * scale) / 2, cy - (ih * scale) / 2, iw * scale, ih * scale);
    } else {
      drawDummyFace(cx, cy, r);
    }
    rctx.restore();

    rctx.beginPath();
    rctx.arc(cx, cy, r, 0, Math.PI * 2);
    rctx.strokeStyle = 'rgba(255,138,92,0.85)';
    rctx.lineWidth = 2;
    rctx.stroke();

    if (rage.meter > RAGE_METER_MAX * 0.6) {
      rctx.strokeStyle = 'rgba(60,48,40,0.85)';
      rctx.lineWidth = 2;
      var cracks = [
        [-0.5, -0.42, 0.5],
        [0.55, -0.2, 0.4],
        [-0.25, 0.5, 0.45]
      ];
      var c;
      for (var i = 0; i < cracks.length; i += 1) {
        c = cracks[i];
        rctx.beginPath();
        rctx.moveTo(cx, cy);
        rctx.lineTo(cx + c[0] * r, cy + c[1] * r);
        rctx.lineTo(cx + c[0] * r * (0.6 + c[2] * 0.4), cy + c[1] * r * (0.9 + c[2] * 0.3) + 6);
        rctx.stroke();
      }
    }

    rctx.fillStyle = '#f3ede4';
    rctx.font = '600 15px -apple-system, "PingFang SC", sans-serif';
    rctx.textAlign = 'center';
    rctx.fillText(rage.target, cx, cy + r + 24);
    rctx.restore();
  }

  function updateRage(dt) {
    rage.wobble = Math.max(0, rage.wobble - dt * 3);

    var i;
    for (i = rage.particles.length - 1; i >= 0; i -= 1) {
      var p = rage.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        rage.particles.splice(i, 1);
        continue;
      }
      p.vy += 520 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }

    for (i = rage.rings.length - 1; i >= 0; i -= 1) {
      var ring = rage.rings[i];
      ring.r += (ring.max - ring.r) * dt * 9;
      ring.life -= dt * 2.6;
      if (ring.life <= 0) rage.rings.splice(i, 1);
    }

    for (i = rage.words.length - 1; i >= 0; i -= 1) {
      var word = rage.words[i];
      word.y -= 42 * dt;
      word.life -= dt * 0.9;
      if (word.life <= 0) rage.words.splice(i, 1);
    }

    for (i = rage.shots.length - 1; i >= 0; i -= 1) {
      var s = rage.shots[i];
      s.t += dt / 0.28;
      if (s.t >= 1) {
        rageHitAt(s.x1, s.y1, s.item);
        rage.shots.splice(i, 1);
      }
    }
  }

  function renderRage(ts) {
    var w = rage.vw;
    var h = rage.vh;
    rctx.clearRect(0, 0, w, h);

    var i;
    for (i = 0; i < rage.dots.length; i += 1) {
      var dot = rage.dots[i];
      rctx.globalAlpha = dot.a;
      rctx.fillStyle = '#f3ede4';
      rctx.beginPath();
      rctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      rctx.fill();
    }
    rctx.globalAlpha = 1;

    for (i = 0; i < rage.shots.length; i += 1) {
      var s = rage.shots[i];
      var t = Math.min(s.t, 1);
      var mx = (s.x0 + s.x1) / 2;
      var my = Math.min(s.y0, s.y1) - 90;
      var it = 1 - t;
      var px = it * it * s.x0 + 2 * it * t * mx + t * t * s.x1;
      var py = it * it * s.y0 + 2 * it * t * my + t * t * s.y1;
      var colors = ITEM_COLORS[s.item];
      rctx.fillStyle = colors[0];
      rctx.beginPath();
      rctx.arc(px, py, s.item === 'bomb' ? 10 : 8, 0, Math.PI * 2);
      rctx.fill();
    }

    drawTarget(ts);

    for (i = 0; i < rage.rings.length; i += 1) {
      var ring = rage.rings[i];
      rctx.globalAlpha = Math.max(0, ring.life) * 0.7;
      rctx.strokeStyle = '#ffd8c2';
      rctx.lineWidth = 2;
      rctx.beginPath();
      rctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      rctx.stroke();
    }
    rctx.globalAlpha = 1;

    for (i = 0; i < rage.particles.length; i += 1) {
      var p = rage.particles[i];
      rctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      rctx.fillStyle = p.color;
      rctx.save();
      rctx.translate(p.x, p.y);
      rctx.rotate(p.rot);
      rctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      rctx.restore();
    }
    rctx.globalAlpha = 1;

    rctx.textAlign = 'center';
    for (i = 0; i < rage.words.length; i += 1) {
      var word = rage.words[i];
      rctx.globalAlpha = Math.max(0, Math.min(1, word.life * 1.6));
      rctx.fillStyle = word.color;
      rctx.font = '800 ' + word.size + 'px -apple-system, "PingFang SC", sans-serif';
      rctx.fillText(word.text, word.x, word.y);
    }
    rctx.globalAlpha = 1;
  }

  function rageLoop(ts) {
    if (!rage.on) {
      rageAnimId = 0;
      return;
    }
    var dt = rageLastFrame ? Math.min((ts - rageLastFrame) / 1000, 0.05) : 0.016;
    rageLastFrame = ts;
    updateRage(dt);
    renderRage(ts);
    rageAnimId = requestAnimationFrame(rageLoop);
  }

  function resetRage() {
    rage.hits = 0;
    rage.combo = 0;
    rage.maxCombo = 0;
    rage.lastHitAt = 0;
    rage.meter = 0;
    rage.bursts = 0;
    rage.particles = [];
    rage.rings = [];
    rage.words = [];
    rage.shots = [];
    updateRageHud();
  }

  function openRageSheet() {
    state.sheetMode = 'rage';
    state.cardData = '';
    state.sheetOpen = true;
    sheetKicker.textContent = '发泄完了';
    sheetTitle.textContent = '你发泄了 ' + rage.hits + ' 次';
    sheetLine.textContent = '对象：' + rage.target + ' · 最大连击 ' + rage.maxCombo + ' · 爆发 ' + rage.bursts + ' 次';
    sheetQuote.textContent = RAGE_QUOTES[Math.floor(Math.random() * RAGE_QUOTES.length)];
    cardPreview.hidden = true;
    cardPreview.removeAttribute('src');
    cardBtn.textContent = '生成发泄报告';
    againBtn.textContent = '回到玩法大厅';
    footNote.textContent = '气出了就翻篇，明天轻装上阵';
    sheet.hidden = false;
  }

  rageBack.addEventListener('click', function () {
    goHome();
    if (rage.hits >= 20) openRageSheet();
    else resetRage();
  });

  rageStage.addEventListener('pointerdown', function (event) {
    if (!rage.on) return;
    if (event.cancelable) event.preventDefault();
    var rect = rageCanvas.getBoundingClientRect();
    var x = event.clientX - rect.left;
    var y = event.clientY - rect.top;
    if (rage.item === 'tap') {
      rageHitAt(x, y, 'tap');
    } else {
      rage.shots.push({
        x0: rage.vw / 2,
        y0: rage.vh + 16,
        x1: x,
        y1: y,
        t: 0,
        item: rage.item
      });
      if (rage.shots.length > 6) rage.shots.shift();
    }
  });

  itemsEl.addEventListener('click', function (event) {
    var btn = event.target.closest ? event.target.closest('.item-btn') : null;
    if (!btn) return;
    var list = itemsEl.querySelectorAll('.item-btn');
    for (var i = 0; i < list.length; i += 1) list[i].classList.remove('is-on');
    btn.classList.add('is-on');
    rage.item = btn.getAttribute('data-item') || 'tap';
  });

  function syncTargetName() {
    var cleaned = safeName(targetName.value);
    if (cleaned !== targetName.value) targetName.value = cleaned;
    rage.target = cleaned;
  }
  targetName.addEventListener('input', syncTargetName);
  targetName.addEventListener('change', syncTargetName);

  avatarBtn.addEventListener('click', function () {
    avatarInput.click();
  });

  editAvatarBtn.addEventListener('click', function () {
    avatarInput.click();
  });

  clearAvatarBtn.addEventListener('click', function () {
    rage.avatar = null;
    avatarImg.removeAttribute('src');
    avatarImg.hidden = true;
    avatarFallback.hidden = false;
    clearAvatarBtn.hidden = true;
    syncMiniAvatar(null);
  });

  avatarInput.addEventListener('change', function () {
    var file = avatarInput.files && avatarInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var side = Math.min(img.width, img.height);
        if (!side) return;
        var off = document.createElement('canvas');
        off.width = 320;
        off.height = 320;
        var octx = off.getContext('2d');
        octx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 320, 320);
        var url = off.toDataURL('image/jpeg', 0.85);
        var avatar = new Image();
        avatar.onload = function () {
          rage.avatar = avatar;
          avatarImg.src = url;
          avatarImg.hidden = false;
          avatarFallback.hidden = true;
          clearAvatarBtn.hidden = false;
          syncMiniAvatar(url);
        };
        avatar.src = url;
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    avatarInput.value = '';
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopRageLoop();
    else if (rage.on) startRageLoop();
  });

  window.addEventListener('resize', function () {
    if (rage.on) sizeRageCanvas();
  });
  window.addEventListener('orientationchange', function () {
    window.setTimeout(function () {
      if (rage.on) sizeRageCanvas();
    }, 160);
  });

  /* ---------- 玩法大厅：首屏双入口 + 双玩法即时试玩 ---------- */

  var homeView = document.getElementById('homeView');
  var calmView = document.getElementById('calmView');
  var calmCard = document.getElementById('calmCard');
  var rageCard = document.getElementById('rageCard');
  var miniGrid = document.getElementById('miniGrid');
  var miniCalmFx = document.getElementById('miniCalmFx');
  var miniCalmCount = document.getElementById('miniCalmCount');
  var miniBubbles = miniGrid.querySelectorAll('.mini-bubble');
  var miniRageStage = document.getElementById('miniRageStage');
  var miniRageFx = document.getElementById('miniRageFx');
  var miniTarget = document.getElementById('miniTarget');
  var miniAvatar = document.getElementById('miniAvatar');
  var miniFace = document.getElementById('miniFace');
  var miniMeterFill = document.getElementById('miniMeterFill');
  var miniRageCount = document.getElementById('miniRageCount');

  var MINI_METER_MAX = 12;
  var MINI_WORDS = ['走开！', '翻篇了！', '不气了！', '裂开了！', '哼！', '退散！'];
  var MINI_COLORS = ['#ff8a5c', '#ffd166', '#7ad0a2', '#8ab8ff', '#f78fb3'];
  var miniCalmPopped = 0;
  var miniRageHits = 0;
  var miniRageMeter = 0;

  function showView(name) {
    state.view = name;
    homeView.hidden = name !== 'home';
    calmView.hidden = name !== 'calm';
    rageView.hidden = name !== 'rage';
    if (name === 'home') {
      document.body.style.background = '#f4f2ed';
      syncMiniAvatar(null);
    } else if (name === 'calm') {
      applyTheme();
      layout();
    }
  }

  function goHome() {
    rage.on = false;
    stopRageLoop();
    showView('home');
  }

  function enterCalm() {
    track('enterCalm');
    showView('calm');
  }

  function enterRage() {
    track('enterRage');
    rage.on = true;
    showView('rage');
    rageTip.hidden = rage.hits > 0;
    sizeRageCanvas();
    startRageLoop();
  }

  /* 卡片：试玩区只玩不跳，其余区域（含 CTA）点击进入完整玩法 */
  var cards = document.querySelectorAll('.play-card');
  for (var ci = 0; ci < cards.length; ci += 1) {
    cards[ci].addEventListener('click', function (event) {
      if (event.target.closest && event.target.closest('.mini-stage')) return;
      if (this.getAttribute('data-view') === 'rage') enterRage();
      else enterCalm();
    });
  }
  document.getElementById('calmBack').addEventListener('click', goHome);

  /* 完整模式上传的照片同步回首页靶子，两个玩法贯通 */
  function syncMiniAvatar(url) {
    var src = url || (rage.avatar && rage.avatar.src) || '';
    if (src) {
      miniAvatar.src = src;
      miniAvatar.hidden = false;
      miniFace.hidden = true;
    } else {
      miniAvatar.removeAttribute('src');
      miniAvatar.hidden = true;
      miniFace.hidden = false;
    }
  }

  function miniFloatWord(layer, x, y, text) {
    var span = document.createElement('span');
    span.className = 'fx-word';
    span.textContent = text;
    span.style.left = x + 'px';
    span.style.top = y + 'px';
    layer.appendChild(span);
    window.setTimeout(function () {
      span.style.transform = 'translate(-50%, -170%) scale(1.2)';
      span.style.opacity = '0';
    }, 20);
    window.setTimeout(function () {
      if (span.parentNode) span.parentNode.removeChild(span);
    }, 900);
  }

  /* 试玩一：迷你泡泡纸，捏完 12 颗自动复原，可无限捏 */
  function miniPop(bubble) {
    if (bubble.classList.contains('is-pop')) return;
    bubble.classList.add('is-pop');
    miniCalmPopped += 1;
    track('calmPops');
    playPop();

    var word = bubble.getAttribute('data-word');
    var rect = bubble.getBoundingClientRect();
    var layerRect = miniCalmFx.getBoundingClientRect();
    if (word) {
      miniFloatWord(miniCalmFx, rect.left - layerRect.left + rect.width / 2,
        rect.top - layerRect.top + rect.height / 2, word);
      vibrate(true);
    } else if (miniCalmPopped % 4 === 0) vibrate(false);

    miniCalmCount.textContent = '这里就能捏 · 试玩 ' + miniCalmPopped + ' / ' + miniBubbles.length;
    if (miniCalmPopped >= miniBubbles.length) {
      window.setTimeout(function () {
        for (var i = 0; i < miniBubbles.length; i += 1) {
          miniBubbles[i].classList.remove('is-pop');
        }
        miniCalmPopped = 0;
        miniCalmCount.textContent = '这里就能捏 · 试玩 0 / ' + miniBubbles.length;
      }, 620);
    }
  }

  miniGrid.addEventListener('pointerdown', function (event) {
    var bubble = event.target.closest ? event.target.closest('.mini-bubble') : null;
    if (!bubble || !miniGrid.contains(bubble)) return;
    miniPop(bubble);
    if (event.cancelable) event.preventDefault();
  });

  /* 试玩二：迷你靶子，点一下就出粒子/飘字/怒气，满格全卡爆发 */
  function miniSmash(x, y) {
    miniRageHits += 1;
    miniRageMeter += 1;
    track('rageHits');
    state.rageToday += 1;
    updateMeta();
    scheduleSave();
    playSmash('tap');
    if (miniRageHits % 4 === 0) vibrate(false);

    miniTarget.classList.remove('is-hit');
    void miniTarget.offsetWidth;
    miniTarget.classList.add('is-hit');

    miniFloatWord(miniRageFx, x, y - 14,
      MINI_WORDS[Math.floor(Math.random() * MINI_WORDS.length)]);
    for (var i = 0; i < 5; i += 1) {
      var chip = document.createElement('span');
      chip.className = 'fx-chip';
      chip.style.background = MINI_COLORS[Math.floor(Math.random() * MINI_COLORS.length)];
      chip.style.left = x + 'px';
      chip.style.top = y + 'px';
      miniRageFx.appendChild(chip);
      (function (el, dx, dy, rot) {
        window.setTimeout(function () {
          el.style.transform = 'translate(' + dx + 'px, ' + dy + 'px) rotate(' + rot + 'deg)';
          el.style.opacity = '0';
        }, 20);
        window.setTimeout(function () {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 800);
      })(chip, Math.round((Math.random() - 0.5) * 150),
        Math.round(-40 - Math.random() * 90), Math.floor(Math.random() * 360));
    }

    miniMeterFill.style.width = Math.min(100, Math.round(miniRageMeter / MINI_METER_MAX * 100)) + '%';
    miniRageCount.textContent = '这里就能砸 · 击中 ' + miniRageHits + ' 次';

    if (miniRageMeter >= MINI_METER_MAX) {
      miniRageMeter = 0;
      miniMeterFill.style.width = '0%';
      rageCard.classList.remove('is-burst');
      void rageCard.offsetWidth;
      rageCard.classList.add('is-burst');
      miniFloatWord(miniRageFx, x, y - 54, '爽！清空了！');
      vibrate(true);
    }
  }

  miniRageStage.addEventListener('pointerdown', function (event) {
    if (event.cancelable) event.preventDefault();
    var rect = miniRageStage.getBoundingClientRect();
    miniSmash(event.clientX - rect.left, event.clientY - rect.top);
  });

  /* ---------- 启动 ---------- */

  function start() {
    state.day = dayKey(new Date());
    syncSwitches();
    applyTheme();
    showView('home');
    prepareSheet();
    layout();
    readStats();
    updateMeta();
    miniCalmCount.textContent = '这里就能捏 · 试玩 0 / ' + miniBubbles.length;
    miniRageCount.textContent = '这里就能砸 · 击中 0 次';
  }

  start();
}());
