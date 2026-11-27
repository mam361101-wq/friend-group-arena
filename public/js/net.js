/* WebSocket client with a tiny event emitter. */
(function () {
  'use strict';
  var ws = null, handlers = {}, connected = false, queue = [];

  function emit(type, data) {
    (handlers[type] || []).forEach(function (fn) { fn(data); });
  }
  function send(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
    else queue.push(obj);
  }
  function connect() {
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(proto + '//' + location.host);
    ws.onopen = function () {
      connected = true;
      emit('open');
      while (queue.length) ws.send(JSON.stringify(queue.shift()));
    };
    ws.onclose = function () { connected = false; emit('close'); };
    ws.onerror = function () { emit('error', { msg: 'Connection lost. Refresh the page to reconnect.' }); };
    ws.onmessage = function (e) {
      var msg;
      try { msg = JSON.parse(e.data); } catch (err) { return; }
      emit(msg.t, msg);
      emit('*', msg);
    };
  }
  window.Net = {
    connect: connect,
    send: send,
    on: function (type, fn) {
      (handlers[type] = handlers[type] || []).push(fn);
    },
    isConnected: function () { return connected; }
  };
})();
