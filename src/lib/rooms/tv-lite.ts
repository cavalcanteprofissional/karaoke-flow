import type { PlayerState } from "./playback";
import { TV_PAIRING_TTL_MINUTES } from "./tv-pairing";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeJsonForHtml(value: unknown): string {
  return (JSON.stringify(value) ?? "null")
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function tvLiteStartSeconds(state: PlayerState, now = Date.now()): number {
  const current = state.current;
  if (!current) return 0;
  if (state.room.playback_status === "playing" && current.started_at) {
    const started = Date.parse(current.started_at);
    if (Number.isFinite(started)) {
      return Math.max(0, Math.floor((now - started) / 1000));
    }
  }
  return Math.max(0, current.elapsed_seconds ?? 0);
}

const TV_LITE_CSS = `
html,body{margin:0;padding:0;background:#000;color:#fff;font-family:Arial,Helvetica,sans-serif}
*{box-sizing:border-box}
a{color:#fff}
button{font-family:inherit}
.kf-pairing{text-align:center;min-height:100vh}
.kf-pair-wrap{max-width:900px;margin:0 auto;padding:40px 20px}
.kf-pair-wrap h1{font-size:40px;margin:0 0 12px}
.kf-pair-wrap p{font-size:20px;color:#bbb;line-height:1.5;margin:10px 0}
.kf-pair-wrap .kf-code{font-family:"Courier New",monospace;font-size:96px;font-weight:700;letter-spacing:14px;margin:28px 0;color:#fff}
.kf-button{font-size:22px;padding:14px 28px;border-radius:12px;border:2px solid #fff;background:#fff;color:#000;cursor:pointer;margin:8px}
.kf-button:focus{outline:4px solid #f0f}
.kf-button[disabled]{opacity:.5}
.kf-link{display:inline-block;font-size:22px;padding:14px 28px;border-radius:12px;border:2px solid #fff;text-decoration:none;margin:8px}
.kf-pair-wrap .kf-error{color:#f88}
.kf-pair-wrap .kf-notice{color:#fd8}
.kf-player{overflow:hidden}
#kf-stage{position:fixed;top:0;left:0;right:0;bottom:96px;background:#000}
#kf-player{position:absolute;top:0;left:0;width:100%;height:100%}
#kf-player iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:0}
.kf-overlay{position:absolute;top:0;left:0;right:0;bottom:0;display:table;width:100%;height:100%;background:rgba(0,0,0,.88);z-index:10;text-align:center}
.kf-overlay-inner{display:table-cell;vertical-align:middle;padding:24px}
.kf-overlay .kf-kicker{font-size:16px;color:#999;text-transform:uppercase;letter-spacing:2px;margin:0}
.kf-overlay h1{font-size:38px;margin:12px 0;line-height:1.2}
.kf-overlay p{font-size:20px;color:#bbb;margin:8px 0}
#kf-qr{width:180px;height:180px;background:#fff;padding:8px;margin:12px auto;display:block;image-rendering:pixelated}
.kf-overlay .kf-room-code{font-family:"Courier New",monospace;font-size:30px;letter-spacing:8px;color:#fff;margin:8px 0}
#kf-start{font-size:24px;padding:16px 32px;border-radius:12px;border:2px solid #fff;background:#fff;color:#000;cursor:pointer;margin-top:12px}
#kf-start:focus{outline:4px solid #f0f}
#kf-start[disabled]{opacity:.5}
#kf-bar{position:fixed;left:0;right:0;bottom:0;height:96px;background:#111;border-top:2px solid #333;display:table;width:100%;z-index:20}
.kf-bar-main{display:table-cell;vertical-align:middle;padding:8px 16px}
.kf-cell{display:inline-block;vertical-align:middle;margin-right:28px;max-width:34%}
.kf-label{display:block;font-size:13px;color:#888;text-transform:uppercase;letter-spacing:1px}
.kf-cell strong{display:block;font-size:22px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:520px}
.kf-meta{display:block;font-size:14px;color:#aaa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:520px}
.kf-actions{display:table-cell;vertical-align:middle;text-align:right;padding-right:16px;width:1%;white-space:nowrap}
.kf-actions button{font-size:16px;padding:10px 16px;border-radius:10px;border:2px solid #fff;background:#222;color:#fff;cursor:pointer;margin-left:8px}
.kf-actions button:focus{outline:4px solid #f0f}
#kf-disconnect{position:fixed;top:0;left:0;right:0;bottom:0;background:#000;z-index:40;display:table;text-align:center}
#kf-disconnect .kf-overlay-inner{display:table-cell;vertical-align:middle}
#kf-disconnect h1{font-size:38px;margin:12px 0}
#kf-disconnect p{font-size:20px;color:#bbb;margin:8px 0}
.kf-status{position:fixed;left:16px;bottom:108px;background:#333;color:#fff;padding:8px 12px;border-radius:8px;font-size:16px;display:none;z-index:30}
@media (max-width:700px){
.kf-pair-wrap .kf-code{font-size:48px;letter-spacing:6px}
.kf-pair-wrap h1{font-size:30px}
.kf-pair-wrap p{font-size:17px}
.kf-overlay h1{font-size:28px}
.kf-overlay p{font-size:16px}
.kf-cell{max-width:100%;margin-right:0;display:block}
.kf-cell strong,.kf-meta{max-width:100%}
.kf-actions{display:block;text-align:left;padding:0 16px 8px}
#kf-bar{height:132px;display:block}
#kf-stage{bottom:132px}
.kf-bar-main{display:block;padding:8px 16px}
}
`;

const TV_LITE_SCRIPT = String.raw`
(function () {
  "use strict";

  var initial = window.__KF_TV__ || null;
  var state = initial && initial.state ? initial.state : null;
  var isPrimary = !!(initial && initial.isPrimary);
  var roomCode = (initial && initial.roomCode) || "";
  var roomName = (initial && initial.roomName) || null;
  var startSeconds = (initial && initial.startSeconds) || 0;

  var player = null;
  var apiReady = false;
  var apiRequested = false;
  var currentVideoId = null;
  var pending = null;
  var started = false;
  var claiming = false;
  var pollTimer = null;
  var statusTimer = null;

  var el = {
    overlay: document.getElementById("kf-overlay"),
    overlayTitle: document.getElementById("kf-overlay-title"),
    overlayHelp: document.getElementById("kf-overlay-help"),
    start: document.getElementById("kf-start"),
    qr: document.getElementById("kf-qr"),
    nowTitle: document.getElementById("kf-now-title"),
    nowMeta: document.getElementById("kf-now-meta"),
    nextTitle: document.getElementById("kf-next-title"),
    nextMeta: document.getElementById("kf-next-meta"),
    refresh: document.getElementById("kf-refresh"),
    release: document.getElementById("kf-release"),
    disconnect: document.getElementById("kf-disconnect"),
    status: document.getElementById("kf-status")
  };

  function show(node, visible) {
    if (!node) return;
    node.style.display = visible ? "" : "none";
  }

  function setText(node, value) {
    if (node) node.textContent = value == null ? "" : String(value);
  }

  function note(message) {
    if (!el.status) return;
    el.status.textContent = message || "";
    el.status.style.display = message ? "block" : "none";
    if (statusTimer) clearTimeout(statusTimer);
    if (message) {
      statusTimer = setTimeout(function () { el.status.style.display = "none"; }, 6000);
    }
  }

  function parse(text) {
    if (!text) return null;
    try { return JSON.parse(text); } catch (e) { return null; }
  }

  function request(method, path, body, callback) {
    var xhr = new XMLHttpRequest();
    xhr.open(method, path, true);
    if (method === "POST") xhr.setRequestHeader("Content-Type", "application/json");
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      callback(xhr.status, parse(xhr.responseText));
    };
    xhr.onerror = function () { callback(0, null); };
    xhr.send(body ? JSON.stringify(body) : null);
  }

  function currentItem() {
    return state && state.current ? state.current : null;
  }

  function nextItem() {
    if (!state || !state.queue) return null;
    var now = currentItem();
    var nowId = now ? now.id : null;
    for (var i = 0; i < state.queue.length; i += 1) {
      if (state.queue[i].id !== nowId) return state.queue[i];
    }
    return null;
  }

  function apply(payload) {
    if (!payload || payload.ok !== true || !payload.state) return;
    state = payload.state;
    isPrimary = payload.isPrimary === true;
    if (payload.roomCode) roomCode = payload.roomCode;
    if (payload.roomName) roomName = payload.roomName;
    if (typeof payload.startSeconds === "number") startSeconds = payload.startSeconds;
    render();
  }

  function disconnected() {
    if (player) { try { player.stopVideo(); } catch (e) {} }
    show(el.disconnect, true);
    if (pollTimer) clearInterval(pollTimer);
  }

  function claim(finishedItemId) {
    if (claiming || !isPrimary) return;
    claiming = true;
    request("POST", "/api/tv/claim", { finishedItemId: finishedItemId || null }, function (status, data) {
      claiming = false;
      if (status === 410) { disconnected(); return; }
      if (status === 200 && data && data.ok) { apply(data); return; }
      if (status !== 0) note((data && data.error) || "Não foi possível avançar a fila.");
    });
  }

  function release() {
    if (!isPrimary) return;
    request("POST", "/api/tv/release", {}, function (status, data) {
      if (status === 410) { disconnected(); return; }
      if (status === 200 && data && data.ok) {
        started = false;
        currentVideoId = null;
        if (player) { try { player.stopVideo(); } catch (e) {} }
        note("TV travada. Toque para começar de novo.");
        apply(data);
        return;
      }
      if (status !== 0) note((data && data.error) || "Não foi possível travar a TV.");
    });
  }

  function loadApi() {
    if (apiReady || apiRequested) return;
    apiRequested = true;
    var tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    var first = document.getElementsByTagName("script")[0];
    if (first && first.parentNode) first.parentNode.insertBefore(tag, first);
    else document.body.appendChild(tag);
  }

  function createPlayer(data) {
    if (!data || !data.videoId) return;
    if (!apiReady) { pending = data; loadApi(); return; }
    if (player) {
      if (currentVideoId !== data.videoId) {
        currentVideoId = data.videoId;
        try {
          player.loadVideoById({ videoId: data.videoId, startSeconds: data.startSeconds || 0 });
        } catch (e) {}
      }
      try { player.playVideo(); } catch (e) {}
      return;
    }
    currentVideoId = data.videoId;
    player = new YT.Player("kf-player", {
      width: "100%",
      height: "100%",
      videoId: data.videoId,
      playerVars: {
        autoplay: 1,
        controls: 0,
        rel: 0,
        showinfo: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        fs: 0,
        start: data.startSeconds || 0
      },
      events: {
        onReady: function (event) {
          try { event.target.playVideo(); } catch (e) {}
        },
        onStateChange: function (event) {
          if (event.data === 1) {
            show(el.overlay, false);
            note("");
          } else if (event.data === 0) {
            onEnded();
          } else if (event.data === 3) {
            note("Carregando...");
          }
        },
        onError: function () {
          show(el.overlay, true);
          setText(el.start, "Tentar de novo");
          note("Não foi possível tocar este vídeo. O host pode pular.");
        }
      }
    });
  }

  function play(item) {
    if (!item || !item.youtube_video_id) return;
    createPlayer({
      videoId: item.youtube_video_id,
      startSeconds: currentVideoId === item.youtube_video_id ? 0 : startSeconds
    });
  }

  function onEnded() {
    var now = currentItem();
    if (!isPrimary || !now) return;
    claim(now.id);
  }

  function render() {
    var now = currentItem();
    var next = nextItem();
    var paused = !!(state && state.room && state.room.playback_status === "paused");
    var queueLength = state && state.queue ? state.queue.length : 0;

    setText(el.nowTitle, now ? now.title : "Nada tocando");
    setText(el.nowMeta, now ? (paused ? "Pausado" : "Tocando agora") : "");
    setText(el.nextTitle, next ? next.title : "Fila vazia");
    setText(el.nextMeta, state && state.pending_count ? state.pending_count + " pedido(s) na fila" : "");
    if (el.release) show(el.release, isPrimary);

    if (!now) {
      if (player) { try { player.stopVideo(); } catch (e) {} }
      currentVideoId = null;
      setText(el.overlayTitle, queueLength > 0 ? "Músicas na fila" : "Peça sua música");
      setText(el.overlayHelp, queueLength > 0
        ? "Toque no botão para começar a primeira música."
        : "Escaneie o QR code com o celular para entrar na sala.");
      show(el.qr, queueLength === 0);
      setText(el.start, queueLength > 0 ? "Toque para começar" : "Aguardando músicas");
      if (el.start) el.start.disabled = queueLength === 0;
      show(el.overlay, true);
      if (started && isPrimary && queueLength > 0) claim(null);
      return;
    }

    if (el.start) el.start.disabled = false;
    if (!started) {
      setText(el.overlayTitle, now.title);
      setText(el.overlayHelp, "Toque no botão para começar o vídeo nesta TV.");
      show(el.qr, false);
      setText(el.start, "Toque para começar");
      show(el.overlay, true);
      return;
    }

    if (currentVideoId !== now.youtube_video_id) {
      play(now);
    } else if (paused) {
      if (player) { try { player.pauseVideo(); } catch (e) {} }
    } else if (state && state.room && state.room.playback_status === "playing") {
      if (player) { try { player.playVideo(); } catch (e) {} }
    }
  }

  function start() {
    if (!state) return;
    var now = currentItem();
    started = true;
    if (!now) {
      if (isPrimary && state.queue && state.queue.length > 0) claim(null);
      return;
    }
    setText(el.overlayHelp, "Carregando o vídeo...");
    loadApi();
    play(now);
  }

  function poll() {
    if (document.visibilityState === "hidden") return;
    request("GET", "/api/tv/state", null, function (status, data) {
      if (status === 410) { disconnected(); return; }
      if (status === 200 && data && data.ok) apply(data);
    });
  }

  window.onYouTubeIframeAPIReady = function () {
    apiReady = true;
    if (pending) {
      var data = pending;
      pending = null;
      createPlayer(data);
    }
  };

  if (el.start) el.start.onclick = start;
  if (el.refresh) el.refresh.onclick = poll;
  if (el.release) el.release.onclick = release;

  render();
  pollTimer = setInterval(poll, 5000);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") poll();
  });
  window.addEventListener("online", poll);
  window.addEventListener("focus", poll);
})();
`;

type ShellInput = {
  title: string;
  bodyClass: string;
  body: string;
  script?: string;
  refreshSeconds?: number;
};

function shell(input: ShellInput): string {
  const refresh = input.refreshSeconds
    ? `<meta http-equiv="refresh" content="${input.refreshSeconds}">`
    : "";
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
${refresh}
<title>${escapeHtml(input.title)}</title>
<style>${TV_LITE_CSS}</style>
</head>
<body class="${input.bodyClass}">
${input.body}
${input.script ? `<script>${input.script}</script>` : ""}
</body>
</html>`;
}

export function renderTvLiteStartPage(input: {
  error?: string | null;
  notice?: string | null;
}): string {
  const error = input.error ? `<p class="kf-error">${escapeHtml(input.error)}</p>` : "";
  const notice = input.notice
    ? `<p class="kf-notice">${escapeHtml(input.notice)}</p>`
    : "";
  return shell({
    title: "Conectar TV do karaokê",
    bodyClass: "kf-pairing",
    body: `<main class="kf-pair-wrap">
<h1>Conectar esta TV</h1>
<p>Esta TV usa um navegador antigo. Gere um código aqui e digite no painel do apresentador.</p>
${notice}
${error}
<form method="post" action="/tv/lite">
<button class="kf-button" type="submit" autofocus>Gerar código</button>
</form>
</main>`,
  });
}

export function renderTvLitePendingPage(input: {
  code: string;
  expiresAt: string | null;
}): string {
  const expires = input.expiresAt ? Date.parse(input.expiresAt) : NaN;
  const minutes = Number.isFinite(expires)
    ? Math.max(1, Math.ceil((expires - Date.now()) / 60000))
    : TV_PAIRING_TTL_MINUTES;
  return shell({
    title: "Conectar TV do karaokê",
    bodyClass: "kf-pairing",
    refreshSeconds: 3,
    body: `<main class="kf-pair-wrap">
<h1>Conectar esta TV</h1>
<p>No painel do apresentador, abra <strong>Player da TV</strong> e digite o código abaixo.</p>
<p class="kf-code">${escapeHtml(input.code)}</p>
<p>O código expira em ${minutes} minuto(s). Esta página recarrega sozinha.</p>
<form method="post" action="/tv/lite">
<button class="kf-button" type="submit">Gerar outro código</button>
</form>
</main>`,
  });
}

export function renderTvLitePlayerPage(input: {
  roomCode: string;
  roomName: string | null;
  state: PlayerState;
  isPrimary: boolean;
  origin: string;
  qrDataUrl: string;
  startSeconds: number;
}): string {
  const title = input.roomName ? `${input.roomName} · ${input.roomCode}` : input.roomCode;
  const now = input.state.current;
  const queue = input.state.queue.filter((item) => item.id !== now?.id);
  const next = queue[0] ?? null;
  const payload = {
    ok: true,
    roomCode: input.roomCode,
    roomName: input.roomName,
    isPrimary: input.isPrimary,
    roomActive: true,
    startSeconds: input.startSeconds,
    state: input.state,
  };
  const script = `window.__KF_TV__=${escapeJsonForHtml(payload)};\n${TV_LITE_SCRIPT}`;
  const release = input.isPrimary
    ? `<button id="kf-release" type="button">Trancar TV</button>`
    : "";
  const qr = input.qrDataUrl
    ? `<img id="kf-qr" src="${escapeHtml(input.qrDataUrl)}" alt="QR code para entrar na sala">`
    : "";
  return shell({
    title,
    bodyClass: "kf-player",
    script,
    body: `<div id="kf-stage">
<div id="kf-player"></div>
<div id="kf-overlay" class="kf-overlay">
<div class="kf-overlay-inner">
<p class="kf-kicker">Sala <strong>${escapeHtml(input.roomCode)}</strong></p>
<h1 id="kf-overlay-title">${now ? escapeHtml(now.title) : "Peça sua música"}</h1>
<p id="kf-overlay-help">${
      now
        ? "Toque no botão para começar o vídeo nesta TV."
        : "Escaneie o QR code com o celular para entrar na sala."
    }</p>
${qr}
<p class="kf-room-code">${escapeHtml(input.roomCode)}</p>
<button id="kf-start" type="button" autofocus>${
      now ? "Toque para começar" : "Aguardando músicas"
    }</button>
</div>
</div>
</div>
<div id="kf-bar">
<div class="kf-bar-main">
<div class="kf-cell">
<span class="kf-label">Tocando agora</span>
<strong id="kf-now-title">${escapeHtml(now?.title ?? "Nada tocando")}</strong>
<span id="kf-now-meta" class="kf-meta">${
      now
        ? input.state.room.playback_status === "paused"
          ? "Pausado"
          : "Tocando agora"
        : ""
    }</span>
</div>
<div class="kf-cell">
<span class="kf-label">A seguir</span>
<strong id="kf-next-title">${escapeHtml(next?.title ?? "Fila vazia")}</strong>
<span id="kf-next-meta" class="kf-meta">${
      input.state.pending_count > 0
        ? `${input.state.pending_count} pedido(s) na fila`
        : ""
    }</span>
</div>
</div>
<div class="kf-actions">
<button id="kf-refresh" type="button">Atualizar</button>
${release}
</div>
</div>
<div id="kf-disconnect" style="display:none">
<div class="kf-overlay-inner">
<h1>TV desconectada</h1>
<p>Esta TV foi desconectada ou a sala foi encerrada.</p>
<a class="kf-link" href="/tv/lite">Recarregar</a>
</div>
</div>
<div id="kf-status" class="kf-status"></div>`,
  });
}

export function renderTvLiteInactivePage(input: { roomName: string | null }): string {
  const name = input.roomName
    ? `A sala ${input.roomName} foi encerrada.`
    : "A sala desta TV foi encerrada.";
  return shell({
    title: "Sala encerrada",
    bodyClass: "kf-pairing",
    body: `<main class="kf-pair-wrap">
<h1>Sala encerrada</h1>
<p>${escapeHtml(name)} Gere um novo código para conectar outra sala.</p>
<form method="post" action="/tv/lite">
<button class="kf-button" type="submit">Gerar código</button>
</form>
</main>`,
  });
}

export function renderTvLiteErrorPage(input: { error: string }): string {
  return shell({
    title: "Player indisponível",
    bodyClass: "kf-pairing",
    body: `<main class="kf-pair-wrap">
<h1>Player indisponível</h1>
<p class="kf-error">${escapeHtml(input.error)}</p>
<a class="kf-link" href="/tv/lite">Recarregar</a>
</main>`,
  });
}
