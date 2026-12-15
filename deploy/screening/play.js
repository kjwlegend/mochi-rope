(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const icon = (name) => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const digits = (v) => String(v).padStart(2, '0');
  const clock = (s) => Math.floor(s / 60) + ':' + digits(Math.floor(s % 60));
  const mark = (el, enabled) =>
    enabled ? el.setAttribute('aria-current', 'true') : el.removeAttribute('aria-current');
  const web = location.protocol === 'https:' || location.protocol === 'http:';
  const srcRoot = 'soundtrack/';
  if (web) {
    // Keep download links same-origin on mirrors and staging hosts as well.
    for (const link of document.querySelectorAll('a.bundle[href*="/downloads/"]')) {
      link.href = 'downloads/' + link.href.split('/').pop();
    }
  }
  const video = $('movie'),
    audio = $('song');
  const { tracks, order, offsets, waves } = window.musicLibrary;
  const mixes = window.liveMixes;
  const lookup = Object.fromEntries(tracks.map((t) => [t.id, t]));
  const films = [
    {
      key: '01-wallride',
      thumb: 'wall',
      title: '借墙起飞',
      format: '横屏',
      duration: '19 秒',
      short: '八张图，连着换线',
      intro: '弹板起跳，撞墙折返。一头扎进冰渊九重，从横梁底下绕过去，松绳回钩。',
      chapters: [
        [0, '两连弹'],
        [5.1, '俯冲'],
        [8.77, '回钩'],
        [14.9, '穿针眼'],
      ],
    },
    {
      key: '02-three-stars',
      thumb: 'shafts',
      title: '三井三星',
      format: '竖屏',
      duration: '13.2 秒',
      short: '极寒绝壁，一趟全收',
      intro: '穿过三道风环，把三颗星都带走。看底部红点的轨迹，第二次下坠有多深，下一次就要爬多高。',
      chapters: [
        [0.65, '第一颗'],
        [3.48, '坠入二井'],
        [7.48, '反弹爬升'],
        [9.47, '摘星冲线'],
      ],
    },
    {
      key: '03-rebound',
      thumb: 'bounce',
      title: '此路不通？',
      format: '横屏',
      duration: '12.5 秒',
      short: '冥樱死阵，借力反弹',
      intro: '碰壁就掉头。借第一下反弹换边，再从两根钢柱中间弹出去。',
      chapters: [
        [0, '撞个正着'],
        [3.12, '弹回去'],
        [7.86, '借个力'],
        [10.12, '冲线'],
      ],
    },
  ];
  let film = 0,
    active = 'reel',
    segment = -1,
    revealed = false,
    resumeAt = 0;
  let music = false,
    frame = 0,
    live = false;
  const deferred = new Map();
  let slow = Boolean(
    navigator.connection?.saveData || /^(2g|slow-2g|3g)$/.test(navigator.connection?.effectiveType),
  );
  const quality = $('resolution');
  $('quality').hidden = !web;
  function stream(key) {
    if (!web) return 'masters/' + key + '.mp4';
    const lite = quality.value === 'lite' || (quality.value === 'auto' && slow);
    quality.options[0].text = lite ? '自动 · 流畅' : '自动 · 高清';
    return (lite ? 'lite/' : 'stream/') + key + '.mp4';
  }
  function switchStream() {
    const next = stream(films[film].key);
    if (next === video.getAttribute('src')) return;
    const at = video.ended ? 0 : (deferred.get(video) ?? video.currentTime);
    const resume = !music && !video.paused;
    video.pause();
    video.src = next;
    deferred.delete(video);
    if (at > 0) seek(video, at);
    if (resume) play(video);
    else {
      video.controls = false;
      $('start').hidden = false;
      $('play-label').textContent = at ? '继续播放' : '立即播放';
    }
  }
  quality.onchange = switchStream;
  // Detect lack of playback progress, including Safari staying at time 0
  // after a "playing" event. Never restart a paused or background video.
  let watchdog;
  function watch() {
    clearTimeout(watchdog);
    if (
      !web ||
      music ||
      video.paused ||
      video.ended ||
      document.hidden ||
      quality.value !== 'auto' ||
      slow
    )
      return;
    const time = video.currentTime;
    watchdog = setTimeout(() => {
      if (music || video.paused || video.ended || document.hidden || quality.value !== 'auto' || slow)
        return;
      if (video.currentTime !== time) return watch();
      slow = true;
      switchStream();
    }, 4200);
  }
  for (const name of ['play', 'pause', 'waiting', 'seeking', 'ended'])
    video.addEventListener(name, watch);
  document.addEventListener('visibilitychange', watch);
  function fail(message) {
    $('error').textContent = message;
    $('error').hidden = false;
  }
  function play(media) {
    $('error').hidden = true;
    (media === video ? audio : video).pause();
    media.play().catch((err) => {
      if (err.name === 'AbortError') return;
      fail(
        err.name === 'NotAllowedError'
          ? '浏览器暂停了自动连播，请点播放继续。'
          : '播放失败，请检查文件是否完整，或直接下载播放。',
      );
    });
  }
  function seek(media, time) {
    if (media.readyState >= 1) {
      deferred.delete(media);
      media.currentTime = Math.max(0, Math.min(time, media.duration));
    } else {
      deferred.set(media, time);
    }
  }
  for (const media of [audio, video]) {
    media.addEventListener('loadedmetadata', () => {
      if (deferred.has(media)) seek(media, deferred.get(media));
    });
    media.addEventListener('error', () =>
      fail(
        web
          ? '媒体加载失败，请重试或下载原片与单曲。'
          : '文件未能载入。请先解压整个放映包，再用支持此格式的浏览器打开。',
      ),
    );
    media.addEventListener('play', () => {
      (media === video ? audio : video).pause();
      $('error').hidden = true;
    });
  }
  function bringIntoView(el) {
    const rect = el.getBoundingClientRect();
    if (rect.top < -8 || rect.bottom > innerHeight + 8) el.scrollIntoView({ block: 'nearest' });
  }
  function page(showMusic) {
    if (music !== showMusic) {
      (showMusic ? video : audio).pause();
      window.scrollTo(0, 0);
    }
    music = showMusic;
    $('cinema').hidden = showMusic;
    $('studio').hidden = !showMusic;
    mark($('films-tab'), !showMusic);
    mark($('music-tab'), showMusic);
    document.title = (showMusic ? '游戏原声' : films[film].title) + ' · 团子飞索';
  }
  function route() {
    const selected = films.findIndex((s) => '#' + s.key.slice(3) === location.hash);
    if (selected >= 0 && selected !== film) setFilm(selected, false);
    page(location.hash === '#music');
  }
  window.addEventListener('hashchange', route);
  $('try-blind').onclick = () => {
    location.hash = 'music';
    page(true);
    revealed = false;
    choose('reel', 0);
  };

  // A chapter click always starts at the approach to a stunt.
  function runFilm(at, scroll = true) {
    if (scroll) bringIntoView($('screen'));
    if (at !== undefined && (at > 0 || video.readyState > 0)) seek(video, at);
    if (!$('start').hidden) $('play-label').textContent = '正在加载…';
    play(video);
  }
  function drawChapters() {
    const chapters = films[film].chapters;
    const t = video.currentTime;
    Array.from($('beats').children).forEach((b, i) => {
      mark(b, video.controls && t >= chapters[i][0] && t < (chapters[i + 1]?.[0] ?? Infinity));
    });
  }
  function setFilm(index, start = true, scroll = true) {
    const s = films[index],
      stem = 'masters/' + s.key;
    if (film !== index || !video.getAttribute('src')) {
      video.pause();
      video.controls = false;
      $('start').hidden = false;
      $('play-label').textContent = '立即播放';
      deferred.delete(video);
      video.poster = (web ? 'art/' + s.key : stem) + '.jpg';
      video.src = stream(s.key);
    }
    film = index;
    const hash = '#' + s.key.slice(3);
    $('films-tab').href = hash;
    if (!music) document.title = s.title + ' · 团子飞索';
    if (start && location.hash !== hash) history.replaceState(null, '', hash);
    $('screen').classList.toggle('portrait', index === 1);
    video.setAttribute('aria-label', s.title);
    $('film-title').textContent = s.title;
    $('film-idx').textContent = digits(index + 1);
    $('film-plot').textContent = s.intro;
    $('poster-link').href = stem + '.jpg';
    $('film-link').href = stem + '.mp4';
    $('film-link').download = '团子飞索-' + s.title + '.mp4';
    $('poster-link').download = '团子飞索-' + s.title + '.jpg';
    $('beats').replaceChildren(
      ...s.chapters.map(([time, label]) => {
        const b = document.createElement('button');
        b.innerHTML = '<small>' + clock(time) + '</small>' + label;
        b.onclick = () => runFilm(time);
        return b;
      }),
    );
    Array.from($('films-list').children).forEach((b, i) => mark(b, i === index));
    if (start) runFilm(0, scroll);
  }
  films.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'option';
    b.innerHTML =
      '<span class="preview"><img alt="" src="art/' +
      s.thumb +
      '.jpg"><time>' +
      s.duration +
      '</time></span><span class="desc"><small>' +
      digits(i + 1) +
      ' &nbsp; / &nbsp; ' +
      s.format +
      '</small><strong>' +
      s.title +
      '</strong><em>' +
      s.short +
      '</em></span>';
    b.onclick = () => setFilm(i);
    $('films-list').append(b);
  });
  $('start').onclick = () => runFilm(video.ended ? 0 : undefined);
  video.onplaying = () => {
    $('start').hidden = true;
    video.controls = true;
    drawChapters();
  };
  video.ontimeupdate = drawChapters;
  video.onended = () => {
    if (music) return;
    if ($('autonext').checked && film < films.length - 1) return setFilm(film + 1, true, false);
    video.controls = false;
    $('start').hidden = false;
    $('play-label').textContent = '再看一次';
    drawChapters();
  };

  // The reel deliberately has a different order from the game. Until reveal,
  // neither the cover nor the track list discloses the current excerpt.
  function currentSegment() {
    return Math.min(9, Math.floor((deferred.get(audio) ?? audio.currentTime) / 5));
  }
  function renderSegment(i) {
    if (i === segment) return;
    segment = i;
    $('which').textContent = revealed ? lookup[order[i]].title : '第 ' + digits(i + 1) + ' 段';
    $('reveal').setAttribute('aria-pressed', String(revealed));
    $('reveal').textContent = revealed ? '隐藏曲名' : '揭晓曲名';
    Array.from($('slots').children).forEach((b, k) => mark(b, i === k));
  }
  function sync() {
    const t = deferred.get(audio) ?? audio.currentTime,
      len = Number($('seek').max);
    const p = Math.min(1, t / len);
    $('seek').value = t;
    $('position').textContent = clock(audio.ended ? Math.round(len) : t);
    $('seek').setAttribute('aria-valuetext', $('position').textContent + ' / ' + clock(Math.round(len)));
    $('wave-on').style.clipPath = 'inset(0 ' + (1 - p) * 100 + '% 0 0)';
    if (active === 'reel') renderSegment(currentSegment());
  }
  function animate() {
    sync();
    if (!audio.paused && !audio.ended) frame = requestAnimationFrame(animate);
  }
  function state() {
    cancelAnimationFrame(frame);
    const playing = !audio.paused;
    $('toggle-audio').innerHTML = icon(playing ? 'pause' : 'play');
    $('toggle-audio').setAttribute('aria-label', playing ? '暂停' : '播放');
    Array.from($('tracks').children).forEach((row, i) => {
      const on = tracks[i].id === active;
      mark(row.firstElementChild, on);
      row.querySelector('.ordinal').innerHTML = on ? icon(playing ? 'pause' : 'play') : digits(i + 1);
    });
    animate();
  }
  function choose(key, at = 0, start = true, scroll = true, gameMix = false) {
    const blind = key === 'reel',
      info = lookup[key];
    const download = blind ? 'blind-50s.mp3' : (gameMix ? 'gameplay/' : srcRoot) + key + '.wav';
    const src = web && !blind && !gameMix ? 'audio/' + key + '.mp3' : download;
    if (active !== key || gameMix !== live) {
      if (active === 'reel') resumeAt = Math.min(45, currentSegment() * 5);
      audio.pause();
      deferred.delete(audio);
      active = key;
      live = gameMix;
      audio.src = src;
    }
    segment = -1;
    const duration = blind ? 50 : live ? 5 : info.seconds;
    $('elapsed').textContent = clock(Math.round(duration));
    $('seek').max = duration;
    $('save').href = download;
    $('save').download = blind ? '团子飞索-盲听.mp3' : '团子飞索-' + info.title + '.wav';
    $('save').title = blind ? '下载盲听 MP3' : '下载整首 WAV';
    $('album-kicker').textContent = blind ? 'BLIND TEST' : info.biome + '   /   ' + info.bpm + ' BPM';
    $('album-title').textContent = blind ? '50 秒盲听' : info.title;
    $('about').innerHTML = blind ? '打乱顺序，每首放五秒。<br>点数字可以跳听。' : info.description;
    $('sleeve').src = 'art/art-' + key + '.jpg';
    $('previous').setAttribute('aria-label', blind ? '上一段' : '上一首');
    $('next').setAttribute('aria-label', blind ? '下一段' : '下一首');
    $('mystery').hidden = !blind;
    $('versions').hidden = blind;
    $('compare').textContent = live ? '听同段原声' : '听实机混音';
    if (live) {
      $('album-kicker').textContent = '实机混音  /  ' + mixes[key].course + ' ' + mixes[key].map;
      $('about').textContent = '游戏音乐默认 24%。保留操作声，整体音量已调平。';
      $('save').title = '下载 5 秒游戏混音';
      $('save').download = '团子飞索-' + info.title + '-游戏混音.wav';
    }
    $('save').setAttribute('aria-label', $('save').title);
    const bars = (live ? mixes[key].wave : waves[key])
      .map((height) => '<i style="height:' + height + '%"></i>')
      .join('');
    $('wave-bg').innerHTML = bars;
    $('wave-on').innerHTML = bars;
    if (at || (start && audio.readyState > 0)) seek(audio, at);
    state();
    if (scroll && matchMedia('(max-width:800px)').matches) window.scrollTo(0, 0);
    else if (scroll) bringIntoView($('sleeve'));
    if (start) play(audio);
  }
  function switchTrack(step, scroll = true) {
    if (active === 'reel') {
      seek(audio, ((currentSegment() + step + 10) % 10) * 5);
      sync();
      play(audio);
    } else {
      const next = (tracks.findIndex((t) => t.id === active) + step + tracks.length) % tracks.length;
      choose(tracks[next].id, 0, true, scroll, live);
    }
  }
  function toggle() {
    if (audio.paused) play(audio);
    else audio.pause();
  }
  order.forEach((_, i) => {
    const b = document.createElement('button');
    b.textContent = digits(i + 1);
    b.setAttribute('aria-label', '播放第 ' + (i + 1) + ' 段');
    b.onclick = () => {
      seek(audio, i * 5);
      sync();
      play(audio);
    };
    $('slots').append(b);
  });
  tracks.forEach((t, i) => {
    const row = document.createElement('div');
    row.className = 'track';
    row.innerHTML =
      '<button class="choose"><span class="ordinal">' +
      digits(i + 1) +
      '</span><img alt="" width="44" height="44" src="art/art-' +
      t.id +
      '.jpg"><span class="trackname"><b>' +
      t.title +
      '</b><small>' +
      t.biome +
      '</small></span><span class="style">' +
      t.style +
      '</span><span class="tempo">' +
      t.bpm +
      ' BPM</span><span class="duration">' +
      clock(Math.round(t.seconds)) +
      '</span></button><a download="团子飞索-' +
      t.title +
      '.wav" href="' +
      srcRoot +
      t.id +
      '.wav" aria-label="下载' +
      t.title +
      ' WAV">' +
      icon('download') +
      ' WAV</a>';
    row.querySelector('button').onclick = () => (active === t.id && !live ? toggle() : choose(t.id));
    $('tracks').append(row);
  });
  $('previous').onclick = () => switchTrack(-1);
  $('next').onclick = () => switchTrack(1);
  $('loop').onclick = () => {
    audio.loop = !audio.loop;
    $('loop').setAttribute('aria-pressed', String(audio.loop));
  };
  $('reveal').onclick = () => {
    revealed = !revealed;
    segment = -1;
    sync();
  };
  $('open-track').onclick = () => {
    const i = currentSegment(),
      key = order[i];
    const offset = audio.ended ? 0 : Math.min(5, Math.max(0, audio.currentTime - 5 * i));
    choose(key, offsets[key] + offset);
  };
  $('compare').onclick = () => choose(active, live ? mixes[active].offset : 0, true, true, !live);
  $('listen-live').onclick = () => choose(tracks[0].id, 0, true, true, true);
  $('back-blind').onclick = () => choose('reel', resumeAt);
  $('toggle-audio').onclick = toggle;
  $('seek').oninput = (e) => {
    seek(audio, +e.target.value);
    sync();
  };
  audio.onplay = () => {
    video.pause();
    state();
  };
  audio.onpause = state;
  audio.onseeked = sync;
  audio.ontimeupdate = sync;
  audio.onended = () => {
    if (!music || active === 'reel' || active === tracks[tracks.length - 1].id) return state();
    switchTrack(1, false);
  };
  window.addEventListener('keydown', (e) => {
    if (
      e.code !== 'Space' ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.repeat ||
      e.target.closest('button, a, input, video, audio, [contenteditable]')
    )
      return;
    e.preventDefault();
    if (music) toggle();
    else if (video.paused) runFilm();
    else video.pause();
  });
  const first = films.findIndex((s) => '#' + s.key.slice(3) === location.hash);
  setFilm(Math.max(0, first), false);
  page(location.hash === '#music');
  choose('reel', 0, false, false);
})();
