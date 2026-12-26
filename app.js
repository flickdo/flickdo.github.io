(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  /* ---------------- 3-word flick demo ---------------- */

  // Same positions and directions as the iPhone kana keyboard: tap, left, up, right, down.
  var KANA = {
    'あ': 'あいうえお', 'か': 'かきくけこ', 'さ': 'さしすせそ', 'た': 'たちつてと', 'な': 'なにぬねの',
    'は': 'はひふへほ', 'ま': 'まみむめも', 'や': 'や「ゆ」よ', 'ら': 'らりるれろ', 'わ': 'わをんー',
    '、': '、。？！'
  };
  var DIRS = ['tap', 'left', 'up', 'right', 'down'];
  var MARK = '゛';
  // null = a grey key that is only there to keep the real layout.
  var LAYOUT = [
    ['☆123'], 'あ', 'か', 'さ', ['⌫'],
    ['ABC'], 'た', 'な', 'は', ['空白'],
    ['あいう', 2], 'ま', 'や', 'ら', ['改行', 2],
    MARK, 'わ', '、'
  ];
  var WORDS = [
    { kana: 'ねこ', romaji: 'neko', en: 'cat', win: ['2 flicks, not 4 taps!'],
      steps: [{ key: 'な', dir: 'right', slot: 0 }, { key: 'か', dir: 'down', slot: 1 }] },
    { kana: 'すし', romaji: 'sushi', en: 'sushi', win: ['Same key, 2 flicks!'],
      steps: [{ key: 'さ', dir: 'up', slot: 0 }, { key: 'さ', dir: 'left', slot: 1 }] },
    { kana: 'みず', romaji: 'mizu', en: 'water', win: ['Clean cut!'],
      steps: [{ key: 'ま', dir: 'left', slot: 0 }, { key: 'さ', dir: 'up', slot: 1 }, { key: MARK, dir: 'tap', slot: 1 }] }
  ];

  var kb = $('kb'), keys = {};
  var phase = 'play';          // play -> between (word done) -> play ... -> done
  var wordAt = 0, stepAt = 0, startedAt = 0, timer = 0;
  var press = null;            // { id, key, x, y, dir, limit }
  var cross = null, ghost = null, lastPointer = -1e9;

  function outOf(key, dir) { return key === MARK ? MARK : (KANA[key] || '').charAt(DIRS.indexOf(dir)); }
  function step() { return WORDS[wordAt].steps[stepAt]; }

  function restart(node, cls) {
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }

  // Strings are plain text; ['な'] becomes a key chip, { b: 'right' } becomes bold.
  function talk(parts) {
    var line = el('span');
    parts.forEach(function (p) {
      if (typeof p === 'string') line.appendChild(document.createTextNode(p));
      else if (p.b) line.appendChild(el('b', '', p.b));
      else { var k = el('kbd', '', p[0]); k.lang = 'ja'; line.appendChild(k); }
    });
    $('bubble').replaceChildren(line);
    $('say').textContent = line.textContent;
  }

  function hintParts(before) {
    var s = step();
    if (s.key === MARK && before) return before.concat(['Tap ', ['゛゜']]);   // short, so it never covers the word
    if (s.key === MARK) return (['Tap ', ['゛゜'], ' to turn ', ['す'], ' into ', ['ず']]);
    return (before || []).concat([before && before.length ? 'Press ' : 'Hold ', [s.key], ' and slide ', { b: s.dir }]);
  }

  function drawWord() {
    var w = WORDS[wordAt], box = $('word'), s = phase === 'play' ? step() : null;
    box.replaceChildren();
    w.kana.split('').forEach(function (ch, i) {
      var cls = !s || i < s.slot ? 'ok' : i === s.slot ? 'now' : '';
      if (s && i === s.slot && s.key === MARK) cls += ' half';
      box.appendChild(el('span', cls, ch));
    });
    $('romaji').textContent = w.romaji;
    $('meaning').textContent = '“' + w.en + '”';
    $('count').textContent = 'Word ' + (wordAt + 1) + ' of ' + WORDS.length;
    Array.prototype.forEach.call($('pips').children, function (p, i) {
      p.className = i < wordAt || (i === wordAt && !s) ? 'ok' : i === wordAt ? 'now' : '';
    });
  }

  function clearHint() {
    if (ghost) { ghost.remove(); ghost = null; }
    Object.keys(keys).forEach(function (k) { keys[k].classList.remove('next'); });
  }

  function offset(dir, w, h) {
    return { x: dir === 'left' ? -w : dir === 'right' ? w : 0, y: dir === 'up' ? -h : dir === 'down' ? h : 0 };
  }

  function showHint() {
    clearHint();
    if (phase !== 'play') return;
    var s = step(), k = keys[s.key], o = offset(s.dir, k.offsetWidth * 0.8, k.offsetHeight * 0.85);
    k.classList.add('next');
    ghost = el('i', s.dir === 'tap' ? 'ghost tap' : 'ghost');
    ghost.style.left = k.offsetLeft + k.offsetWidth / 2 + 'px';
    ghost.style.top = k.offsetTop + k.offsetHeight / 2 + 'px';
    ghost.style.setProperty('--dx', o.x + 'px');
    ghost.style.setProperty('--dy', o.y + 'px');
    kb.appendChild(ghost);
  }

  function slash(dir) {
    var rot = { left: '-14deg', right: '14deg', up: '-72deg', down: '72deg', tap: '-32deg' }[dir];
    $('slash').style.setProperty('--rot', rot);
    restart($('slash'), 'go');
  }

  function startWord(i) {
    clearTimeout(timer);
    wordAt = i; stepAt = 0; phase = 'play';
    $('bamboo').classList.remove('cut');
    $('card').classList.remove('win', 'bad');
    $('slash').classList.remove('go');
    $('pal').classList.remove('hop');
    drawWord();
    talk(hintParts());
    showHint();
  }

  function leaveWord() {
    clearTimeout(timer);
    if (phase !== 'between') return;
    if (wordAt + 1 < WORDS.length) startWord(wordAt + 1); else finish();
  }

  function finish() {
    phase = 'done';
    var sec = (lastHitAt - startedAt) / 1000;
    $('stats').textContent = (sec < 100 ? '3 words in ' + sec.toFixed(1) + ' seconds. ' : '') +
      '12 letters in romaji, only 7 moves with flicks.';
    $('game').hidden = true;
    $('done').hidden = false;
    $('say').textContent = 'You just flick-typed Japanese! All 3 words cleared.';
  }
  var lastHitAt = 0;

  function commit(key, dir) {
    if (phase !== 'play') return;
    var out = outOf(key, dir), s = step();
    if (!out) { talk(hintParts()); showHint(); return; }
    if (!startedAt) startedAt = performance.now();
    if (key !== s.key || (dir !== s.dir && key !== MARK)) {
      restart($('card'), 'bad');
      talk(hintParts(['That was ', [out === MARK ? '゛゜' : out], '. ']));
      showHint();
      return;
    }
    lastHitAt = performance.now();
    slash(s.dir);
    stepAt += 1;
    if (stepAt < WORDS[wordAt].steps.length) {
      drawWord();
      talk(hintParts());
      showHint();
      return;
    }
    phase = 'between';
    clearHint();
    drawWord();
    restart($('card'), 'win');
    restart($('pal'), 'hop');
    $('bamboo').classList.add('cut');
    talk(WORDS[wordAt].win);
    timer = setTimeout(leaveWord, 1100);
  }

  /* --- cross guide --- */
  function openCross(key) {
    var k = keys[key];
    cross = el('div', 'cross');
    cross.style.left = k.offsetLeft + 'px';
    cross.style.top = k.offsetTop + 'px';
    cross.style.width = k.offsetWidth + 'px';
    cross.style.height = k.offsetHeight + 'px';
    var s = step();
    DIRS.forEach(function (d) {
      var ch = outOf(key, d);
      if (!ch) return;
      var arm = el('span', { tap: 'c', left: 'l', up: 'u', right: 'r', down: 'd' }[d]);
      arm.dataset.dir = d;
      if (key === s.key && d === s.dir) arm.classList.add('want');
      arm.appendChild(el('i', '', ch));
      cross.appendChild(arm);
    });
    kb.appendChild(cross);
  }

  function markArm(dir) {
    if (!cross) return;
    Array.prototype.forEach.call(cross.children, function (a) { a.classList.toggle('on', a.dataset.dir === dir); });
  }

  function dirOf(dx, dy, limit) {
    if (Math.sqrt(dx * dx + dy * dy) < limit) return 'tap';
    return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  }

  function endPress() {
    var p = press;
    press = null;
    lastPointer = performance.now();
    if (cross) { cross.remove(); cross = null; }
    if (p) keys[p.key].classList.remove('down');
    return p;
  }

  function cancelPress() {
    if (!press) return;
    endPress();
    if (phase === 'play') { talk(hintParts()); showHint(); }
  }

  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var node = e.target.closest ? e.target.closest('.key') : null;
    if (press && !node) return;          // a palm on a grey key must not end the flick
    // A second finger finishes the first key, like the iPhone keyboard.
    if (press) { var before = endPress(); commit(before.key, before.dir); }
    if (phase === 'between') leaveWord();
    if (phase !== 'play' || !node) return;
    var active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA)$/.test(active.tagName)) active.blur();
    var key = node.dataset.key;
    if (!startedAt) startedAt = performance.now();
    press = {
      id: e.pointerId, key: key, x: e.clientX, y: e.clientY, dir: 'tap',
      // Same rule as the app: 22% of the key's short side, kept between 12 and 18 px.
      limit: Math.min(18, Math.max(12, Math.min(node.offsetWidth, node.offsetHeight) * 0.22))
    };
    clearHint();
    node.classList.add('down');
    if (key !== MARK) {
      openCross(key);
      markArm('tap');
      if (key === step().key) talk(['Now slide ', { b: step().dir }, ' and let go']);
    }
  }

  function onMove(e) {
    if (!press || e.pointerId !== press.id) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { cancelPress(); return; }
    var d = dirOf(e.clientX - press.x, e.clientY - press.y, press.limit);
    if (d !== press.dir) { press.dir = d; markArm(d); }
  }

  function onUp(e) {
    if (!press || e.pointerId !== press.id) return;
    var d = dirOf(e.clientX - press.x, e.clientY - press.y, press.limit);
    commit(endPress().key, d);
  }

  function buildKeys() {
    LAYOUT.forEach(function (item) {
      if (typeof item !== 'string') {
        var u = el('span', 'util' + (/[A-Z1]/.test(item[0]) ? ' latin' : ''), item[0]);
        u.setAttribute('aria-hidden', 'true');
        if (item[1]) u.style.gridRow = 'span ' + item[1];
        kb.appendChild(u);
        return;
      }
      var b = el('button', 'key');
      b.type = 'button';
      b.dataset.key = item;
      b.appendChild(document.createTextNode(item === MARK ? '小゛゜' : item === '、' ? '、。?!' : item));
      if (KANA[item] && item !== '、') {
        b.setAttribute('aria-label', item);
        DIRS.slice(1).forEach(function (d) {
          if (outOf(item, d)) b.appendChild(el('small', d.charAt(0), outOf(item, d)));
        });
      } else b.className += ' sym';
      keys[item] = b;
      kb.appendChild(b);
    });
  }

  function initDemo() {
    buildKeys();
    $('game').hidden = false;

    kb.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', function (e) { if (press && e.pointerId === press.id) cancelPress(); });
    window.addEventListener('blur', cancelPress);
    // Only a new width moves the keys. iOS also fires this when its toolbar or keyboard slides away.
    var width = window.innerWidth;
    window.addEventListener('resize', function () {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      cancelPress();
      showHint();
    });
    document.addEventListener('visibilitychange', cancelPress);

    // touch-action alone is not honoured by every in-app browser, so stop scroll and zoom here too.
    ['touchstart', 'touchmove'].forEach(function (t) {
      kb.addEventListener(t, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
    });
    ['contextmenu', 'dragstart', 'selectstart'].forEach(function (t) {
      kb.addEventListener(t, function (e) { e.preventDefault(); });
    });

    // Without a pointer: Enter/Space (or a screen reader) taps, arrow keys flick.
    function direct(key, dir) {
      if (press) return;
      if (phase === 'between') leaveWord();
      commit(key, dir);
    }
    kb.addEventListener('click', function (e) {
      var node = e.target.closest('.key');
      if (node && (e.detail === 0 || performance.now() - lastPointer > 600)) direct(node.dataset.key, 'tap');
    });
    kb.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: 'left', ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down' }[e.key];
      var node = e.target.closest('.key');
      if (!d || !node) return;
      e.preventDefault();
      if (!e.repeat) direct(node.dataset.key, d);
    });

    $('again').addEventListener('click', function () {
      startedAt = 0;
      $('done').hidden = true;
      $('game').hidden = false;
      startWord(0);
      $('demo').scrollIntoView({ block: 'nearest' });
    });
    startWord(0);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!press) showHint(); });
  }

  /* ---------------- Sign-up form ---------------- */

  var ENDPOINT = 'https://formsubmit.co/ajax/FlickDo2026@gmail.com';
  var TIMEOUT_MS = 20000;

  function initForm() {
    var form = $('form'), email = $('email'), send = $('send'), sending = false, joined = false;
    var label = send.textContent;
    form.noValidate = true;     // our own message instead of the browser's bubble

    function emailError(text) {
      $('email-error').textContent = text;
      $('email-error').hidden = !text;
      if (text) email.setAttribute('aria-invalid', 'true'); else email.removeAttribute('aria-invalid');
    }
    function fail(text) {
      $('fail-text').textContent = text;
      $('fail').hidden = !text;
    }
    email.addEventListener('input', function () { emailError(''); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (sending || joined) return;
      fail('');
      email.value = email.value.trim();
      if (!email.checkValidity() || !/\.[^.@\s]+$/.test(email.value)) {
        emailError(email.value ? 'Please check your email address.' : 'Please enter your email address.');
        email.focus();
        return;
      }
      emailError('');

      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = String(v).trim(); });

      sending = true;
      send.disabled = true;
      send.textContent = 'Sending…';
      var stop = new AbortController();
      var limit = setTimeout(function () { stop.abort(); }, TIMEOUT_MS);

      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(data),
        signal: stop.signal
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) { return { ok: res.ok, body: body || {} }; });
      }).then(function (r) {
        // FormSubmit answers 200 with success: "false" (a string) when the form is not activated yet.
        if (r.ok && String(r.body.success) === 'true') {
          joined = true;
          form.hidden = true;
          $('thanks').hidden = false;
          $('thanks').focus({ preventScroll: true });
          $('thanks').scrollIntoView({ block: 'center' });
        } else if (/activat/i.test(String(r.body.message))) {
          fail('Sign-ups are not open yet, so this was not saved. Please try again later, or send us a quick email.');
        } else {
          fail('Something went wrong on our side. Please try again in a minute.');
        }
      }).catch(function () {
        fail('We could not confirm your sign-up. Check your connection and try again.');
      }).then(function () {
        clearTimeout(limit);
        sending = false;
        send.disabled = false;
        send.textContent = label;
      });
    });
  }

  initForm();
  initDemo();
})();
