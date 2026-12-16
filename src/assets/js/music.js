// /music: the dining room's music player (src/music.njk). Plays the tracks in
// src/_data/music.json shuffled, never the same artist twice running, and
// starts a fresh shuffle when the list runs out, so it loops forever. Each song
// streams from the Free Music Archive; `gain` (0-1, measured from each file)
// evens out the volume. The order and place are kept on the device, so closing
// the app picks up at the same song.
(function () {
  'use strict';
  var tracks = JSON.parse(document.getElementById('mu-data').textContent);
  var KEY = 'cafe-music-v1';
  var $ = function (id) { return document.getElementById(id); };
  var audio = new Audio();
  audio.preload = 'auto';
  var order = [], pos = 0, failures = 0, wakeLock = null, wantPlaying = false;

  function shuffle(prevLast) {
    for (var tries = 0; tries < 50; tries++) {
      var o = tracks.map(function (_, i) { return i; });
      for (var i = o.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = o[i]; o[i] = o[j]; o[j] = t;
      }
      // Spread artists out: move a song away from a neighbour by the same artist.
      for (var k = 1; k < o.length; k++) {
        if (tracks[o[k]].artist === tracks[o[k - 1]].artist) {
          for (var m = k + 1; m < o.length; m++) {
            if (tracks[o[m]].artist !== tracks[o[k - 1]].artist &&
                (m + 1 >= o.length || tracks[o[k]].artist !== tracks[o[m + 1]].artist)) {
              var s = o[k]; o[k] = o[m]; o[m] = s; break;
            }
          }
        }
      }
      if (prevLast == null || tracks[o[0]].artist !== tracks[prevLast].artist) return o;
    }
    return o;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ n: tracks.length, order: order, pos: pos })); } catch (e) {}
  }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.n === tracks.length && s.order.length === tracks.length) { order = s.order; pos = s.pos % order.length; return; }
    } catch (e) {}
    order = shuffle(); pos = 0;
  }

  function cur() { return tracks[order[pos]]; }
  function fmt(s) {
    s = Math.max(0, Math.floor(s || 0));
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  function show() {
    var t = cur();
    $('mu-title').textContent = t.title;
    $('mu-artist').textContent = t.artist;
    $('mu-credit').innerHTML = '<a href="' + esc(t.url) + '">' + esc(t.title) + '</a> by ' + esc(t.artist) +
      ' · <a href="' + esc(t.licenseUrl) + '">' + esc(t.license) + '</a> · Free Music Archive';
    var q = '';
    for (var i = 1; i <= 5; i++) {
      var n = tracks[order[(pos + i) % order.length]];
      q += '<li>' + esc(n.title) + ' <span>· ' + esc(n.artist) + '</span></li>';
    }
    $('mu-queue').innerHTML = q;
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title, artist: t.artist, album: 'The Café',
        artwork: [{ src: '/assets/music/icon-512.png', sizes: '512x512', type: 'image/png' }]
      });
    }
  }

  function load_track() {
    var t = cur();
    audio.src = t.stream;
    audio.volume = Math.min(1, Math.max(0.05, t.gain || 1));
    show(); save();
  }

  function play() {
    wantPlaying = true;
    var p = audio.play();
    if (p && p.catch) p.catch(function () {});
    keepAwake();
  }
  function pause() {
    wantPlaying = false;
    audio.pause();
    if (wakeLock) { wakeLock.release().catch(function () {}); wakeLock = null; }
  }
  function go(step) {
    pos = (pos + step + order.length) % order.length;
    if (step > 0 && pos === 0) { order = shuffle(order[order.length - 1]); }
    load_track();
    if (wantPlaying) play();
  }
  function next() { go(1); }
  function prev() {
    if (audio.currentTime > 5) { audio.currentTime = 0; return; }
    go(-1);
  }

  // Keeps the iPad's screen on while music plays, where Safari allows it.
  function keepAwake() {
    if (!('wakeLock' in navigator) || wakeLock) return;
    navigator.wakeLock.request('screen').then(function (l) {
      wakeLock = l;
      l.addEventListener('release', function () { wakeLock = null; });
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && wantPlaying) keepAwake();
  });

  audio.addEventListener('play', function () { show(); document.body.classList.add('is-playing'); $('mu-play').setAttribute('aria-label', 'Pause'); });
  audio.addEventListener('pause', function () { document.body.classList.remove('is-playing'); $('mu-play').setAttribute('aria-label', 'Play'); });
  audio.addEventListener('playing', function () { failures = 0; });
  audio.addEventListener('ended', next);
  audio.addEventListener('timeupdate', function () {
    var d = audio.duration || cur().sec;
    $('mu-fill').style.width = (d ? (100 * audio.currentTime / d) : 0) + '%';
    $('mu-time').textContent = fmt(audio.currentTime) + ' / ' + fmt(d);
  });
  // A song that won't load is skipped. If many fail in a row the wifi (or the
  // Free Music Archive) is down: say so and try again in a minute.
  audio.addEventListener('error', function () {
    failures++;
    if (failures >= 5) {
      $('mu-credit').textContent = "Can't reach the music right now. Check the wifi; trying again in a minute.";
      failures = 0;
      setTimeout(function () { if (wantPlaying) next(); }, 60000);
    } else {
      setTimeout(function () { if (wantPlaying) next(); }, 1500);
    }
  });

  $('mu-play').addEventListener('click', function () { audio.paused ? play() : pause(); });
  $('mu-next').addEventListener('click', function () { wantPlaying = true; next(); });
  $('mu-prev').addEventListener('click', function () { wantPlaying = true; prev(); if (audio.paused) play(); });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', play);
      navigator.mediaSession.setActionHandler('pause', pause);
      navigator.mediaSession.setActionHandler('nexttrack', function () { wantPlaying = true; next(); });
      navigator.mediaSession.setActionHandler('previoustrack', function () { wantPlaying = true; prev(); });
    } catch (e) {}
  }

  load();
  load_track();
  $('mu-title').textContent = 'Tap play to start';
  $('mu-artist').textContent = 'Up first: ' + cur().title + ' · ' + cur().artist;
})();
