// トップページの隠し要素。
//   1. プロフィール写真をクリックすると、ドット絵モードに切り替わる
//   2. ドット絵モードの ABOUT ME で、O・U と E の F の部分をドラッグして
//      「UFO」と横に並べると、画面の左の外から UFO が飛んでくる。UFO を押すとゲームへ
(function () {
  'use strict';

  const STORAGE_KEY = 'portfolioDotMode';

  // ドット文字は 1 マス 4px。各文字の元の左端（px）はマスの列から決まる
  const PIXEL_SIZE_PX = 4;
  const HOME_LEFT_PX = { O: 12 * PIXEL_SIZE_PX, U: 18 * PIXEL_SIZE_PX, F: 39 * PIXEL_SIZE_PX };
  const LETTER_WIDTH_PX = 5 * PIXEL_SIZE_PX;

  // 「並んでいる」とみなす範囲。ふつうの字送りは 24px
  const MIN_GAP_PX = 12;
  const MAX_GAP_PX = 40;
  const MAX_HEIGHT_DIFF_PX = 14;

  // UFO の絵（72px 幅）と光の筋の高さ。UFO の底が並べた文字の上に来るように置く
  const UFO_WIDTH_PX = 72;
  const UFO_LIFT_PX = 70;

  const UFO_MARGIN_PX = 8;

  // ドット絵への切り替えは、写真から円が広がって約 1 秒かけて入れ替わる
  const REVEAL_DURATION_MS = 1000;
  const REVEAL_EASING = 'cubic-bezier(0.65, 0, 0.35, 1)';
  // ドット絵の画像を待つ上限。これを過ぎたら、読み込み途中でも切り替えを始める
  const IMAGE_WAIT_LIMIT_MS = 800;

  const dotToggle = document.getElementById('dot-toggle');
  const ufo = document.getElementById('ufo');
  const letters = document.querySelectorAll('.ufo-letter');
  const pixelTitle = document.querySelector('.pixel-title');

  // ドラッグで動かした量。{ U: { x, y }, ... }
  let letterOffsets = {};

  // --- ドット絵モード ---

  function isDotMode() {
    return document.body.classList.contains('is-dot');
  }

  function setDotMode(turnOn) {
    document.body.classList.toggle('is-dot', turnOn);
    dotToggle.setAttribute('aria-pressed', String(turnOn));
    swapImages(turnOn);
    resetUfoPuzzle();
    saveDotMode(turnOn);
  }

  // data-dot-src を持つ画像だけ、写真とドット絵を入れ替える。
  // ドット絵は重いので、切り替えたときに初めて読み込む
  function swapImages(toDotArt) {
    document.querySelectorAll('img[data-dot-src]').forEach(function (img) {
      if (!img.dataset.photoSrc) {
        img.dataset.photoSrc = img.getAttribute('src');
      }
      img.setAttribute('src', toDotArt ? img.dataset.dotSrc : img.dataset.photoSrc);
    });
  }

  // 写真のところから円が広がって、ドット絵の画面が「ぬっと」現れる。
  // 戻すときは逆に、ドット絵の画面が写真へ縮んでいく。
  // View Transitions API が無いブラウザと、動きを減らす設定の人には、すぐ切り替える
  function switchDotModeWithReveal(turnOn) {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduceMotion) {
      setDotMode(turnOn);
      return;
    }

    const photo = dotToggle.getBoundingClientRect();
    const centerX = photo.left + photo.width / 2;
    const centerY = photo.top + photo.height / 2;
    const farthestCornerPx = Math.hypot(
      Math.max(centerX, window.innerWidth - centerX),
      Math.max(centerY, window.innerHeight - centerY)
    );
    const closedCircle = 'circle(0px at ' + centerX + 'px ' + centerY + 'px)';
    const openCircle = 'circle(' + farthestCornerPx + 'px at ' + centerX + 'px ' + centerY + 'px)';

    // 戻るときは、縮んでいくドット絵の画面（古い画面）を上に重ねる。CSS の .is-leaving-dot を参照
    document.documentElement.classList.toggle('is-leaving-dot', !turnOn);

    const transition = document.startViewTransition(function () {
      setDotMode(turnOn);
      return waitForOnScreenImages(IMAGE_WAIT_LIMIT_MS);
    });

    transition.ready.then(function () {
      document.documentElement.animate(
        { clipPath: turnOn ? [closedCircle, openCircle] : [openCircle, closedCircle] },
        {
          duration: REVEAL_DURATION_MS,
          easing: REVEAL_EASING,
          pseudoElement: turnOn ? '::view-transition-new(root)' : '::view-transition-old(root)'
        }
      );
    });

    transition.finished.finally(function () {
      document.documentElement.classList.remove('is-leaving-dot');
    });
  }

  // 切り替えた直後の画面に、読み込み前の空白の画像が映らないようにする。
  // 画面の外の画像は loading="lazy" で読み込まれないので、待つと上限まで止まってしまう。見えているものだけ待つ
  function waitForOnScreenImages(limitMs) {
    const onScreenImages = Array.from(document.querySelectorAll('img[data-dot-src]')).filter(function (img) {
      const rect = img.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < window.innerHeight;
    });
    const allDecoded = Promise.all(onScreenImages.map(function (img) {
      return img.decode().catch(function () {});
    }));
    const giveUp = new Promise(function (resolve) {
      setTimeout(resolve, limitMs);
    });
    return Promise.race([allDecoded, giveUp]);
  }

  // プライベートブラウズなどで localStorage が使えなくても、ページは動かす
  function loadDotMode() {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'on';
    } catch (error) {
      return false;
    }
  }

  function saveDotMode(isOn) {
    try {
      localStorage.setItem(STORAGE_KEY, isOn ? 'on' : 'off');
    } catch (error) {
      // 保存できなくても、次に開いたときに通常表示になるだけ
    }
  }

  // --- UFO の仕掛け ---

  function letterPosition(letter) {
    const offset = letterOffsets[letter] || { x: 0, y: 0 };
    return { x: HOME_LEFT_PX[letter] + offset.x, y: offset.y };
  }

  function isPlacedRightAfter(left, right) {
    const gap = right.x - left.x;
    const heightDiff = Math.abs(right.y - left.y);
    return gap > MIN_GAP_PX && gap < MAX_GAP_PX && heightDiff < MAX_HEIGHT_DIFF_PX;
  }

  function spellsUfo() {
    const u = letterPosition('U');
    const f = letterPosition('F');
    const o = letterPosition('O');
    return isPlacedRightAfter(u, f) && isPlacedRightAfter(f, o);
  }

  // 文字を画面の上のほうに並べても、UFO が画面の外に出ないようにする。
  // 戻り値は、UFO を置ける一番上（.pixel-title の上端からの px）。UFO はヘッダーより手前に出る
  function highestVisibleTop() {
    const titleTopInViewport = pixelTitle.getBoundingClientRect().top;
    return -titleTopInViewport + UFO_MARGIN_PX;
  }

  function summonUfo() {
    const u = letterPosition('U');
    const f = letterPosition('F');
    const o = letterPosition('O');
    const wordCenter = (u.x + o.x + LETTER_WIDTH_PX) / 2;
    const wordTop = Math.min(u.y, f.y, o.y);
    const ufoTop = Math.max(wordTop - UFO_LIFT_PX, highestVisibleTop());

    ufo.style.left = (wordCenter - UFO_WIDTH_PX / 2) + 'px';
    ufo.style.top = ufoTop + 'px';
    ufo.hidden = false;

    // hidden を外した直後に動かすと、飛んでくる動きが省略されるので 2 フレーム待つ
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        ufo.classList.add('is-arrived');
      });
    });
  }

  function resetUfoPuzzle() {
    letterOffsets = {};
    letters.forEach(function (element) {
      element.style.transform = '';
    });
    ufo.hidden = true;
    ufo.classList.remove('is-arrived');
  }

  function makeDraggable(element) {
    const letter = element.dataset.letter;
    let dragStart = null;

    element.addEventListener('pointerdown', function (event) {
      if (!ufo.hidden) return; // UFO が来たら文字はもう動かさない
      const offset = letterOffsets[letter] || { x: 0, y: 0 };
      dragStart = { pointerX: event.clientX, pointerY: event.clientY, offsetX: offset.x, offsetY: offset.y };
      element.setPointerCapture(event.pointerId);
      element.classList.add('is-dragging');
    });

    element.addEventListener('pointermove', function (event) {
      if (!dragStart) return;
      const offset = {
        x: dragStart.offsetX + event.clientX - dragStart.pointerX,
        y: dragStart.offsetY + event.clientY - dragStart.pointerY
      };
      letterOffsets[letter] = offset;
      element.style.transform = 'translate(' + offset.x + 'px, ' + offset.y + 'px)';
    });

    function endDrag() {
      if (!dragStart) return;
      dragStart = null;
      element.classList.remove('is-dragging');
      if (spellsUfo()) {
        summonUfo();
      }
    }

    element.addEventListener('pointerup', endDrag);
    element.addEventListener('pointercancel', endDrag);
  }

  // --- はじめに ---

  dotToggle.addEventListener('click', function () {
    switchDotModeWithReveal(!isDotMode());
  });
  letters.forEach(makeDraggable);

  if (loadDotMode()) {
    setDotMode(true);
  }
})();
