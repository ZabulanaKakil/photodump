(function () {
  var state = {
    guestId: "",
    savedName: "",
    files: [],
    busy: false,
    alert: "",
    nameError: false,
    replacingId: 0,
    previewUrl: "",
    sendWhenReady: false,
    lastFocus: null,
    memoryOk: true,
    seq: 0
  };

  var HINT = "Letters and numbers, like Tanvir.";

  function $(id) { return document.getElementById(id); }

  function nameValue() {
    return $("guest-name").value;
  }

  function makeGuestId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    var hex = Array.prototype.map.call(bytes, function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
    return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
  }

  function nowHhmm(date) {
    var clock = date || new Date();
    return String(clock.getHours()).padStart(2, "0") + String(clock.getMinutes()).padStart(2, "0");
  }

  function findFile(id) {
    var found = null;
    state.files.forEach(function (file) {
      if (file.localId === id) found = file;
    });
    return found;
  }

  function nextSerial() {
    var used = {};
    state.files.forEach(function (file) { used[file.serial] = true; });
    var n;
    for (n = 1; n <= MAX_FILES; n += 1) {
      var serial = String(n).padStart(2, "0");
      if (!used[serial]) return serial;
    }
    return "";
  }

  function releasePreview(item) {
    if (item && item.objectUrl && item.thumb) URL.revokeObjectURL(item.thumb);
  }

  function caption(item) {
    if (item.status === "preparing") return "Preparing";
    if (item.status === "saving") return "Sending";
    var name = sanitizeName(nameValue());
    if (item.blob || !item.filename) {
      if (!name) return "Add a name";
      return fileBase(name, nowHhmm(new Date()), item.serial) + ".jpg";
    }
    return item.filename;
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error("no-idb"));
        return;
      }
      var request = indexedDB.open("photodrop", 1);
      request.onupgradeneeded = function () {
        if (!request.result.objectStoreNames.contains("session")) {
          request.result.createObjectStore("session");
        }
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  function idbGet() {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var request = db.transaction("session", "readonly").objectStore("session").get("current");
        request.onsuccess = function () { resolve(request.result || null); };
        request.onerror = function () { reject(request.error); };
      });
    });
  }

  function idbSet(value) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("session", "readwrite");
        tx.objectStore("session").put(value, "current");
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function snapshot() {
    return {
      guestId: state.guestId,
      displayName: state.savedName,
      files: state.files.filter(function (file) { return file.fileId; }).map(function (file) {
        return {
          serial: file.serial,
          fileId: file.fileId,
          filename: file.filename,
          hhmm: file.hhmm,
          thumb: file.thumb
        };
      })
    };
  }

  var WELCOME_KEY = "photodrop-welcome";

  function readWelcome() {
    try {
      var raw = localStorage.getItem(WELCOME_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch (error) {
      return null;
    }
  }

  function writeWelcome(displayName) {
    try {
      localStorage.setItem(WELCOME_KEY, JSON.stringify({
        done: true,
        displayName: String(displayName || "").trim().slice(0, 24)
      }));
      return true;
    } catch (error) {
      return false;
    }
  }

  function persist() {
    var welcome = readWelcome();
    if (welcome && welcome.done === true && state.savedName) {
      var shown = String(nameValue() || "").trim();
      if (sanitizeName(shown) === state.savedName) writeWelcome(shown);
    }
    if (!state.memoryOk) return Promise.resolve();
    return idbSet(snapshot()).catch(function () {
      state.memoryOk = false;
      state.alert = MSG.memory;
    });
  }

  var GAS_EXEC = "https://script.google.com/macros/s/AKfycbzYxa6iJP0WKROKeDfc5uObNhK3Sii3TWyucIeJzHd7oZ4bS6ttHOHjhn3S4q6oFrOB/exec";

  function callServer(name, payload) {
    if (navigator.onLine === false) {
      return Promise.resolve({ ok: false, code: "OFFLINE", message: MSG.offline });
    }
    if (typeof google !== "undefined" && google.script && google.script.run) {
      return new Promise(function (resolve) {
        google.script.run
          .withSuccessHandler(function (result) {
            resolve(result || { ok: false, code: "DRIVE", message: MSG.sendFail });
          })
          .withFailureHandler(function () {
            resolve({ ok: false, code: "DRIVE", message: MSG.sendFail });
          })[name](payload);
      });
    }
    var onPages = location.hostname.endsWith("github.io");
    return fetch(onPages ? GAS_EXEC : "/api/" + name, {
      method: "POST",
      headers: { "Content-Type": onPages ? "text/plain;charset=utf-8" : "application/json" },
      body: JSON.stringify(onPages ? { action: name, payload: payload } : payload),
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined
    }).then(function (response) {
      return response.json();
    }).catch(function () {
      return { ok: false, code: "DRIVE", message: MSG.sendFail };
    });
  }

  function loadImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      var timer = setTimeout(function () {
        URL.revokeObjectURL(url);
        reject(new Error(MSG.unsupported));
      }, 12000);
      img.onload = function () {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        reject(new Error(MSG.unsupported));
      };
      img.src = url;
    });
  }

  function canvasFrom(source, max) {
    var scale = Math.min(1, max / Math.max(source.width, source.height));
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  function drawnFile(source) {
    var full = canvasFrom(source, 1600);
    var thumb = canvasFrom(source, 320);
    if (source.close) source.close();
    return new Promise(function (resolve, reject) {
      full.toBlob(function (blob) {
        if (!blob) {
          reject(new Error(MSG.unsupported));
          return;
        }
        resolve({ blob: blob, thumb: thumb.toDataURL("image/jpeg", 0.6) });
      }, "image/jpeg", 0.8);
    });
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error(MSG.unsupported)); }, ms);
      promise.then(function (value) {
        clearTimeout(timer);
        resolve(value);
      }, function (error) {
        clearTimeout(timer);
        reject(error);
      });
    });
  }

  function prepareFile(file) {
    var name = file && file.name ? file.name : "";
    if (!file || /svg/i.test(file.type || "") || /\.svg$/i.test(name)) {
      return Promise.reject(new Error(MSG.unsupported));
    }
    var decoded = window.createImageBitmap
      ? withTimeout(createImageBitmap(file), 8000).then(drawnFile).catch(function () {
        return loadImage(file).then(drawnFile);
      })
      : loadImage(file).then(drawnFile);
    return decoded.catch(function () {
      if (file.type === "image/jpeg" && file.size && file.size <= MAX_BYTES) {
        return file.arrayBuffer().then(function (buffer) {
          if (!isJpeg(new Uint8Array(buffer))) return Promise.reject(new Error(MSG.unsupported));
          return { blob: file, thumb: URL.createObjectURL(file), objectUrl: true };
        });
      }
      return Promise.reject(new Error(MSG.unsupported));
    });
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var text = String(reader.result || "");
        var comma = text.indexOf(",");
        resolve(comma === -1 ? text : text.slice(comma + 1));
      };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsDataURL(blob);
    });
  }

  function setAlert(message) {
    state.alert = message || "";
    render();
  }

  function showNameError(on) {
    state.nameError = on;
    var field = $("guest-name");
    field.setAttribute("aria-invalid", on ? "true" : "false");
    var line = $("name-error");
    line.textContent = on ? MSG.name : HINT;
    line.classList.toggle("is-error", on);
  }

  function render() {
    var saved = state.files.filter(function (file) { return file.fileId; }).length;
    if (!saved) state.notice = "";
    var shown = state.files.length;
    $("count").textContent = shown + " of " + MAX_FILES;
    var offline = $("offline");
    if (navigator.onLine === false) {
      offline.hidden = false;
      offline.textContent = MSG.offline;
    } else {
      offline.hidden = true;
    }
    var alert = $("alert");
    alert.hidden = !state.alert;
    alert.textContent = state.alert;
    var notice = $("notice");
    if (notice) {
      notice.hidden = !state.notice;
      notice.textContent = state.notice || "";
    }
    var list = $("grid");
    list.replaceChildren();
    if (!state.files.length) {
      var empty = document.createElement("li");
      empty.className = "empty";
      var frame = document.createElement("div");
      frame.className = "frame frame-empty needs-input";
      var copy = document.createElement("p");
      copy.textContent = "No photos yet. Take one or choose some from your gallery.";
      empty.appendChild(frame);
      empty.appendChild(copy);
      list.appendChild(empty);
    }
    state.files.forEach(function (item, index) {
      var li = document.createElement("li");
      var frameEl = document.createElement("div");
      frameEl.className = "frame";
      var preview = document.createElement("button");
      preview.type = "button";
      preview.className = "preview-hit";
      preview.setAttribute("data-action", "preview");
      preview.setAttribute("data-id", String(item.localId));
      preview.setAttribute("aria-label", "Preview photo " + (index + 1));
      var img = document.createElement("img");
      img.src = item.thumb;
      img.alt = "";
      preview.appendChild(img);
      var corner = document.createElement("div");
      corner.className = "corner";
      corner.appendChild(iconButton("change", item.localId, "Change photo " + (index + 1), arrowSvg()));
      corner.appendChild(iconButton("remove", item.localId, "Remove photo " + (index + 1), closeSvg()));
      frameEl.appendChild(preview);
      frameEl.appendChild(corner);
      if (item.fileId) {
        var tick = document.createElement("label");
        tick.className = "tick";
        var box = document.createElement("input");
        box.type = "checkbox";
        box.checked = item.selected;
        box.setAttribute("data-id", String(item.localId));
        box.setAttribute("aria-label", "Select photo " + (index + 1));
        tick.appendChild(box);
        frameEl.appendChild(tick);
      }
      var cap = document.createElement("p");
      cap.className = "caption";
      cap.textContent = caption(item);
      li.appendChild(frameEl);
      li.appendChild(cap);
      list.appendChild(li);
    });
    var pending = state.files.some(function (file) { return file.blob; });
    var renamed = sanitizeName(nameValue()) !== state.savedName && saved > 0;
    var preparing = state.files.some(function (file) { return file.status === "preparing"; });
    var send = $("send");
    var holding = state.busy || preparing || state.sendWhenReady;
    var settled = saved > 0 && state.notice && !pending && !renamed && !holding;
    send.setAttribute("aria-busy", holding ? "true" : "false");
    send.classList.toggle("is-save", !holding && !settled);
    if (state.busy) send.textContent = "Sending";
    else if (preparing || state.sendWhenReady) send.textContent = "Preparing";
    else if (settled) send.textContent = "Sent";
    else send.textContent = "Save changes";
    var selected = state.files.some(function (file) { return file.selected; });
    $("delete-selected").hidden = !selected;
    $("count").dataset.saved = String(saved);
    $("guest-name").classList.toggle("needs-input", !sanitizeName(nameValue()));
    var choices = document.querySelector(".choices");
    if (choices) choices.classList.toggle("needs-input", shown === 0);
    var modal = $("progress");
    if (modal) {
      modal.hidden = !state.progress;
      if (state.progress) {
        $("progress-title").textContent = state.progress.title;
        $("progress-label").textContent = state.progress.label;
        var pct = state.progress.total ? Math.round((100 * state.progress.done) / state.progress.total) : 0;
        $("progress-fill").style.width = pct + "%";
        $("progress-bar").setAttribute("aria-valuenow", String(pct));
      }
    }
    fitDock();
  }

  function fitDock() {
    var dock = document.querySelector(".dock");
    if (!dock) return;
    var height = dock.hidden ? 0 : dock.offsetHeight;
    document.documentElement.style.setProperty("--dock", height + "px");
  }

  function iconButton(action, id, label, svg) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "icon-btn " + (action === "remove" ? "icon-remove" : "icon-change");
    button.setAttribute("data-action", action);
    button.setAttribute("data-id", String(id));
    button.setAttribute("aria-label", label);
    button.innerHTML = svg;
    return button;
  }

  function arrowSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a7 7 0 0 0-12-5M5 4.5V9h4.5M4 12a7 7 0 0 0 12 5M19 19.5V15H14.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
  }

  function closeSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"></path></svg>';
  }

  function showProgress(title, done, total) {
    state.progress = {
      title: title,
      done: done,
      total: total,
      label: done + " of " + total
    };
    render();
  }

  var seenUsers = null;
  var seenImages = null;
  var pendingNotice = "";
  var toastPending = false;
  var toastTimer = 0;

  function welcomeOpen() {
    var dialog = $("welcome");
    return welcomeLocked || !!(dialog && dialog.open);
  }

  function syncToastSpace(force) {
    var toast = $("event-toast");
    var card = toast && toast.querySelector(".event-toast-card");
    var open = force || (toast && toast.classList.contains("is-open"));
    var height = open && card ? card.offsetHeight : 0;
    document.documentElement.style.setProperty("--toast", height + "px");
  }

  function revealEventToast() {
    var toast = $("event-toast");
    if (!toast) return;
    if (welcomeOpen() || document.body.classList.contains("is-sheet")) {
      toastPending = true;
      return;
    }
    toastPending = false;
    var text = $("event-toast-text");
    if (text) text.textContent = pendingNotice;
    toast.inert = false;
    toast.setAttribute("aria-hidden", "false");
    toast.classList.add("is-open");
    syncToastSpace(true);
    var card = toast.querySelector(".event-toast-card");
    if (toast.classList.contains("is-shown") && card) {
      card.style.animation = "none";
      void card.offsetWidth;
      card.style.animation = "";
    } else {
      toast.classList.add("is-shown");
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(collapseEventToast, 6000);
  }

  function collapseEventToast() {
    var toast = $("event-toast");
    if (!toast) return;
    clearTimeout(toastTimer);
    var active = document.activeElement;
    toast.classList.remove("is-shown");
    toast.setAttribute("aria-hidden", "true");
    if (active && toast.contains(active)) {
      var field = $("guest-name");
      if (field && !welcomeOpen()) field.focus();
    }
    var settled = false;
    function finish() {
      if (settled || toast.classList.contains("is-shown")) return;
      settled = true;
      toast.inert = true;
      toast.classList.remove("is-open");
      syncToastSpace(false);
    }
    toast.addEventListener("transitionend", function onEnd(event) {
      if (event.target !== toast || event.propertyName !== "transform") return;
      toast.removeEventListener("transitionend", onEnd);
      finish();
    });
    setTimeout(finish, 400);
  }

  function paintCount(id, value) {
    var el = $(id);
    if (!el) return;
    var next = String(value);
    var previous = el.textContent;
    if (previous && previous !== "…" && previous !== next) {
      el.classList.remove("is-changed");
      void el.offsetWidth;
      el.classList.add("is-changed");
    }
    el.textContent = next;
  }

  function countPhrase(delta, one, many) {
    var count = Math.abs(delta);
    return count + " " + (count === 1 ? one : many);
  }

  function changeNotice(prevUsers, prevImages, users, images) {
    var parts = [];
    var guests = users - prevUsers;
    var photos = images - prevImages;
    if (guests > 0) parts.push(countPhrase(guests, "guest joined", "guests joined"));
    else if (guests < 0) parts.push(countPhrase(guests, "guest left", "guests left"));
    if (photos > 0) parts.push(countPhrase(photos, "new photo added", "new photos added"));
    else if (photos < 0) parts.push(countPhrase(photos, "photo removed", "photos removed"));
    return parts.join(" · ");
  }

  function refreshStats() {
    callServer("eventStats", {}).then(function (result) {
      if (!result || !result.ok) return;
      paintCount("rail-users", result.users);
      paintCount("rail-images", result.images);
      var usersHit = $("rail-users-hit");
      var imagesHit = $("rail-images-hit");
      if (usersHit) usersHit.setAttribute("aria-label", result.users + " guests uploaded");
      if (imagesHit) imagesHit.setAttribute("aria-label", result.images + " photos uploaded");
      if (seenUsers === null) {
        seenUsers = result.users;
        seenImages = result.images;
        return;
      }
      var message = changeNotice(seenUsers, seenImages, result.users, result.images);
      seenUsers = result.users;
      seenImages = result.images;
      if (!message && !toastPending) return;
      if (message) pendingNotice = message;
      revealEventToast();
    });
  }

  function addPrepared(list) {
    var incoming = Array.prototype.slice.call(list || []);
    var room = MAX_FILES - state.files.length;
    if (room <= 0) {
      setAlert(MSG.limit);
      return Promise.resolve();
    }
    var chosen = incoming.slice(0, room);
    var overflow = incoming.length > room;
    state.alert = overflow ? MSG.limit : "";
    state.notice = "";
    var jobs = [];
    chosen.forEach(function (file) {
      var serial = nextSerial();
      if (!serial) return;
      var item = {
        localId: ++state.seq,
        serial: serial,
        fileId: "",
        filename: "",
        hhmm: "",
        thumb: URL.createObjectURL(file),
        blob: null,
        status: "preparing",
        selected: false,
        objectUrl: true
      };
      state.files.push(item);
      jobs.push({ item: item, file: file });
    });
    render();
    var chain = Promise.resolve();
    jobs.forEach(function (job) {
      chain = chain.then(function () {
        if (!findFile(job.item.localId)) return null;
        return prepareFile(job.file).then(function (prepared) {
          if (!findFile(job.item.localId)) return null;
          releasePreview(job.item);
          job.item.thumb = prepared.thumb;
          job.item.blob = prepared.blob;
          job.item.objectUrl = !!prepared.objectUrl;
          job.item.status = "ready";
          render();
        }).catch(function (error) {
          releasePreview(job.item);
          state.files = state.files.filter(function (file) { return file.localId !== job.item.localId; });
          state.alert = error.message || MSG.unsupported;
          render();
        });
      });
    });
    return chain.then(function () {
      var still = state.files.some(function (file) { return file.status === "preparing"; });
      if (state.sendWhenReady && !still) {
        state.sendWhenReady = false;
        sendAll();
      }
    });
  }

  function startReplace(id) {
    if (state.busy) return;
    state.replacingId = id;
    $("replace-input").click();
  }

  function removeItem(id) {
    if (state.busy) return;
    var item = findFile(id);
    if (!item) return;
    state.busy = true;
    showProgress("Removing photo", 0, 1);
    var done = Promise.resolve({ ok: true });
    if (item.fileId) {
      done = callServer("trashFile", { guestId: state.guestId, fileId: item.fileId });
    }
    done.then(function (result) {
      if (result && !result.ok && result.code !== "MISSING") {
        state.alert = result.message || MSG.sendFail;
        return;
      }
      showProgress("Removing photo", 1, 1);
      releasePreview(item);
      state.files = state.files.filter(function (file) { return file.localId !== id; });
      return persist().then(function () {
        if (!state.alert || (result && result.code === "MISSING")) state.alert = "";
      });
    }).then(function () {
      state.busy = false;
      state.progress = null;
      render();
      refreshStats();
    });
  }

  function deleteSelected() {
    if (state.busy) return;
    var chosen = state.files.filter(function (file) { return file.selected && file.fileId; });
    if (!chosen.length) return;
    state.busy = true;
    var removed = 0;
    showProgress("Removing photos", 0, chosen.length);
    var failed = false;
    var chain = Promise.resolve();
    chosen.forEach(function (item) {
      chain = chain.then(function () {
        if (failed) return null;
        return callServer("trashFile", { guestId: state.guestId, fileId: item.fileId }).then(function (result) {
          if (result && !result.ok && result.code !== "MISSING") {
            failed = true;
            state.alert = result.message || MSG.sendFail;
            return;
          }
          state.files = state.files.filter(function (file) { return file.localId !== item.localId; });
          removed += 1;
          showProgress("Removing photos", removed, chosen.length);
        });
      });
    });
    chain.then(function () { return persist(); }).then(function () {
      state.busy = false;
      state.progress = null;
      render();
      refreshStats();
    });
  }

  function openPreview(id) {
    var item = findFile(id);
    if (!item) return;
    if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
    state.previewUrl = "";
    var img = $("preview-img");
    if (item.blob) {
      state.previewUrl = URL.createObjectURL(item.blob);
      img.src = state.previewUrl;
    } else {
      img.src = item.thumb;
    }
    var text = caption(item);
    img.alt = text;
    $("preview-caption").textContent = text;
    state.lastFocus = document.activeElement;
    $("preview").showModal();
  }

  function sendAll() {
    if (state.busy) return;
    var typed = nameValue();
    if (!sanitizeName(typed)) {
      showNameError(true);
      state.alert = MSG.name;
      render();
      $("guest-name").focus();
      return;
    }
    showNameError(false);
    if (state.files.some(function (file) { return file.status === "preparing"; })) {
      state.sendWhenReady = true;
      state.alert = "Photos will send when they are ready.";
      render();
      return;
    }
    state.sendWhenReady = false;
    var pending = state.files.filter(function (file) { return file.blob; });
    var saved = state.files.filter(function (file) { return file.fileId; });
    var renamed = sanitizeName(typed) !== state.savedName && saved.length > 0;
    if (!pending.length && !renamed) {
      setAlert(state.files.length ? MSG.nothing : MSG.empty);
      return;
    }
    state.busy = true;
    state.alert = "";
    state.notice = "";
    var steps = pending.length + (renamed ? 1 : 0);
    var finished = 0;
    showProgress("Sending photos", 0, steps);
    var chain = Promise.resolve(true);
    pending.forEach(function (item) {
      chain = chain.then(function (keepGoing) {
        if (!keepGoing) return false;
        item.status = "saving";
        render();
        var hhmm = nowHhmm(new Date());
        return blobToBase64(item.blob).then(function (base64) {
          var payload = {
            guestId: state.guestId,
            displayName: typed,
            serial: item.serial,
            hhmm: hhmm,
            mimeType: "image/jpeg",
            base64: base64
          };
          var call = item.fileId
            ? callServer("replaceFile", Object.assign({ fileId: item.fileId }, payload))
            : callServer("uploadFile", payload);
          return call.then(function (result) {
            if (!result || !result.ok) {
              item.status = "error";
              state.alert = (result && result.message) || MSG.sendFail;
              return false;
            }
            item.fileId = result.file.id;
            item.filename = result.file.name;
            item.hhmm = result.file.hhmm;
            item.serial = result.file.serial;
            item.blob = null;
            item.status = "saved";
            item.selected = false;
            finished += 1;
            showProgress("Sending photos", finished, steps);
            return persist().then(function () { return true; });
          });
        });
      });
    });
    chain.then(function (keepGoing) {
      if (!keepGoing) return null;
      if (!renamed && sanitizeName(typed) === state.savedName) {
        state.savedName = sanitizeName(typed);
        return persist();
      }
      var files = state.files.filter(function (file) { return file.fileId; });
      if (!files.length) {
        state.savedName = sanitizeName(typed);
        return persist();
      }
      if (sanitizeName(typed) === state.savedName) return persist();
      return callServer("renameSet", {
        guestId: state.guestId,
        displayName: typed,
        files: files.map(function (file) { return { fileId: file.fileId }; })
      }).then(function (result) {
        if (!result || !result.ok) {
          state.alert = (result && result.message) || MSG.sendFail;
          return null;
        }
        result.files.forEach(function (file) {
          var item = null;
          state.files.forEach(function (current) {
            if (current.fileId === file.id) item = current;
          });
          if (item) item.filename = file.name;
        });
        state.savedName = sanitizeName(typed);
        finished += 1;
        showProgress("Sending photos", finished, steps);
        return persist();
      });
    }).catch(function () {
      state.alert = MSG.sendFail;
    }).then(function () {
      state.busy = false;
      state.progress = null;
      if (!state.alert && state.files.some(function (file) { return file.fileId; })) {
        state.notice = "Sent.";
      }
      refreshStats();
      state.files.forEach(function (file) {
        if (file.status === "saving") file.status = "ready";
      });
      render();
    });
  }

  function syncView() {
    var table = location.hash === "#table";
    document.body.classList.toggle("is-sheet", table);
    $("app").hidden = table;
    $("sheet").hidden = !table;
    document.querySelector(".dock").hidden = table;
    fitDock();
    if (!table) {
      if (toastPending) revealEventToast();
      return;
    }
    var url = String(window.PHOTO_DROP_URL || (location.origin + location.pathname)).split("#")[0];
    $("sheet-url").textContent = url;
    var qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    $("qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  }

  var welcomeLocked = false;

  function welcomeFocusables() {
    var dialog = $("welcome");
    if (!dialog) return [];
    return Array.prototype.filter.call(dialog.querySelectorAll("input, button, a, select, textarea"), function (el) {
      return !el.disabled && el.getAttribute("tabindex") !== "-1";
    });
  }

  function showWelcomeError(on) {
    var field = $("welcome-name");
    var line = $("welcome-name-error");
    if (!field || !line) return;
    field.setAttribute("aria-invalid", on ? "true" : "false");
    field.classList.toggle("needs-input", on);
    line.textContent = on ? MSG.name : HINT;
    line.classList.toggle("is-error", on);
  }

  function onWelcomeKeydown(event) {
    var dialog = $("welcome");
    if (!welcomeLocked || !dialog || !dialog.open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key !== "Tab") return;
    var list = welcomeFocusables();
    if (!list.length) {
      event.preventDefault();
      return;
    }
    var first = list[0];
    var last = list[list.length - 1];
    var active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !dialog.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !dialog.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  function onWelcomeFocusIn(event) {
    var dialog = $("welcome");
    if (!welcomeLocked || !dialog || !dialog.open) return;
    if (dialog.contains(event.target)) return;
    var field = $("welcome-name");
    if (field) field.focus();
  }

  function openWelcome(prefill) {
    var dialog = $("welcome");
    var input = $("welcome-name");
    if (!dialog || !input) return;
    input.value = prefill || "";
    showWelcomeError(false);
    welcomeLocked = true;
    if (!dialog.open) dialog.showModal();
    input.focus();
  }

  function finishWelcome(event) {
    if (event) event.preventDefault();
    var input = $("welcome-name");
    var typed = input ? input.value : "";
    if (!sanitizeName(typed)) {
      showWelcomeError(true);
      if (input) input.focus();
      return;
    }
    showWelcomeError(false);
    var cleaned = String(typed).trim().slice(0, 24);
    $("guest-name").value = cleaned;
    if (!state.files.some(function (file) { return file.fileId; })) {
      state.savedName = sanitizeName(cleaned);
    }
    writeWelcome(cleaned);
    welcomeLocked = false;
    var dialog = $("welcome");
    if (dialog && dialog.open) dialog.close();
    showNameError(false);
    if (state.alert === MSG.name) state.alert = "";
    render();
    persist();
    $("guest-name").focus();
    if (toastPending) revealEventToast();
  }

  function applyRememberedName(welcome) {
    if (!welcome || !sanitizeName(welcome.displayName)) return;
    if (sanitizeName(nameValue())) return;
    $("guest-name").value = String(welcome.displayName).trim().slice(0, 24);
    if (!state.files.some(function (file) { return file.fileId; })) {
      state.savedName = sanitizeName(welcome.displayName);
    }
  }

  function boot(saved) {
    if (saved && saved.guestId) {
      state.guestId = saved.guestId;
      state.savedName = saved.displayName || "";
      $("guest-name").value = state.savedName;
      (saved.files || []).forEach(function (file) {
        state.files.push({
          localId: ++state.seq,
          serial: file.serial,
          fileId: file.fileId,
          filename: file.filename,
          hhmm: file.hhmm,
          thumb: file.thumb,
          blob: null,
          status: "saved",
          selected: false
        });
      });
    } else {
      state.guestId = makeGuestId();
    }
    var welcome = readWelcome();
    applyRememberedName(welcome);
    render();
    syncView();
    refreshStats();
    window.setInterval(refreshStats, 20000);
    window.addEventListener("resize", function () { syncToastSpace(); });
    if (!welcome || welcome.done !== true) {
      openWelcome(nameValue());
    }
    if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
      var note = document.querySelector(".foot.note");
      if (note) note.textContent = "This preview saves photos on this computer. The published page saves them in Google Drive.";
    }
    persist();
  }

  document.addEventListener("DOMContentLoaded", function () {
    $("drop").addEventListener("submit", function (event) {
      event.preventDefault();
      sendAll();
    });
    $("guest-name").addEventListener("blur", function () {
      if (!sanitizeName(nameValue())) showNameError(true);
    });
    $("guest-name").addEventListener("input", function () {
      if (sanitizeName(nameValue())) {
        if (state.nameError) showNameError(false);
        if (state.alert === MSG.name) state.alert = "";
      }
      render();
    });
    $("camera-input").addEventListener("change", function (event) {
      var files = Array.prototype.slice.call(event.target.files || []);
      event.target.value = "";
      if (files.length) addPrepared(files);
    });
    $("gallery-input").addEventListener("change", function (event) {
      var files = Array.prototype.slice.call(event.target.files || []);
      event.target.value = "";
      if (files.length) addPrepared(files);
    });
    $("replace-input").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      event.target.value = "";
      var item = findFile(state.replacingId);
      if (!file || !item) return;
      prepareFile(file).then(function (prepared) {
        item.blob = prepared.blob;
        item.thumb = prepared.thumb;
        item.status = "ready";
        state.alert = "";
        render();
      }).catch(function (error) {
        setAlert(error.message || MSG.unsupported);
      });
    });
    $("grid").addEventListener("click", function (event) {
      var button = event.target.closest("button");
      if (!button) return;
      var id = Number(button.getAttribute("data-id"));
      var action = button.getAttribute("data-action");
      if (action === "preview") openPreview(id);
      if (action === "change") startReplace(id);
      if (action === "remove") removeItem(id);
    });
    $("grid").addEventListener("change", function (event) {
      var box = event.target;
      if (!box || box.type !== "checkbox") return;
      var item = findFile(Number(box.getAttribute("data-id")));
      if (item) item.selected = box.checked;
      render();
    });
    $("delete-selected").addEventListener("click", deleteSelected);
    $("close-preview").addEventListener("click", function () { $("preview").close(); });
    $("preview").addEventListener("close", function () {
      if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
      state.previewUrl = "";
      if (state.lastFocus && state.lastFocus.focus) state.lastFocus.focus();
    });
    $("preview").addEventListener("click", function (event) {
      if (event.target === $("preview")) $("preview").close();
    });
    $("print-card").addEventListener("click", function () { window.print(); });
    var welcomeForm = $("welcome-form");
    if (welcomeForm) welcomeForm.addEventListener("submit", finishWelcome);
    var welcomeName = $("welcome-name");
    if (welcomeName) {
      welcomeName.addEventListener("input", function () {
        if (sanitizeName(welcomeName.value)) showWelcomeError(false);
      });
    }
    var welcomeDialog = $("welcome");
    if (welcomeDialog) {
      welcomeDialog.addEventListener("cancel", function (event) {
        event.preventDefault();
      });
      welcomeDialog.addEventListener("click", function (event) {
        if (event.target === welcomeDialog) $("welcome-name").focus();
      });
    }
    document.addEventListener("keydown", onWelcomeKeydown, true);
    document.addEventListener("focusin", onWelcomeFocusIn);
    var toastDismiss = $("event-toast-dismiss");
    if (toastDismiss) toastDismiss.addEventListener("click", collapseEventToast);
    window.addEventListener("hashchange", syncView);
    window.addEventListener("online", render);
    window.addEventListener("offline", render);
    idbGet().then(boot).catch(function () {
      state.memoryOk = false;
      state.alert = MSG.memory;
      boot(null);
    });
  });
}());
