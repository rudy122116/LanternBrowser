// Runs at document start in website frames only. No IPC, storage or telemetry.
(() => {
  "use strict";
  const mode = "__MODE__";
  if (mode === "Off") return;
  // Leave unsupported interfaces absent. A locked property must not disable
  // protections for the remaining APIs.
  function replace(proto, key, fn) {
    if (!proto) return;
    try {
      const descriptor = Object.getOwnPropertyDescriptor(proto, key);
      if (!descriptor?.configurable || typeof descriptor.value !== "function")
        return;
      Object.defineProperty(proto, key, {
        ...descriptor,
        value: fn(descriptor.value),
      });
    } catch {}
  }
  function limit(key, value) {
    try {
      const proto = Object.getPrototypeOf(navigator),
        descriptor = Object.getOwnPropertyDescriptor(proto, key);
      if (!descriptor?.get || !descriptor.configurable) return;
      Object.defineProperty(proto, key, {
        ...descriptor,
        get() {
          Reflect.apply(descriptor.get, this, []);
          return value;
        },
      });
    } catch {}
  }
  const denied = () =>
    new DOMException("Restricted by Lantern privacy settings", "SecurityError");
  const reject = () => () => Promise.reject(denied());
  const refuse = () => () => {
    throw denied();
  };
  if (mode === "Protected") {
    limit("hardwareConcurrency", undefined);
    limit("deviceMemory", undefined);
    replace(window.NavigatorUAData?.prototype, "getHighEntropyValues", reject);
    // Decline enumeration instead of reporting invented device identities.
    replace(
      window.MediaDevices?.prototype,
      "enumerateDevices",
      () => () => Promise.resolve([]),
    );
    replace(window, "getScreenDetails", reject);
    replace(window.Navigator?.prototype, "getGamepads", () => () => []);
    replace(window.Navigator?.prototype, "requestMIDIAccess", reject);
    for (const [api, method] of [
      [window.USB, "getDevices"],
      [window.HID, "getDevices"],
      [window.Serial, "getPorts"],
      [window.Bluetooth, "getDevices"],
    ]) {
      replace(api?.prototype, method, () => () => Promise.resolve([]));
    }
  } else {
    limit("hardwareConcurrency", 4);
    limit("deviceMemory", 4);
  }
  const strict = mode === "Strict" || mode === "Protected";
  replace(Object.getPrototypeOf(navigator), "getBattery", reject);
  replace(window, "queryLocalFonts", reject);
  for (const api of [
    window.WebGLRenderingContext,
    window.WebGL2RenderingContext,
  ]) {
    const proto = api?.prototype;
    replace(
      proto,
      "getExtension",
      (original) =>
        function (name) {
          if (String(name).toLowerCase() === "webgl_debug_renderer_info")
            return null;
          return Reflect.apply(original, this, arguments);
        },
    );
    replace(
      proto,
      "getSupportedExtensions",
      (original) =>
        function () {
          const list = Reflect.apply(original, this, arguments);
          return (
            list?.filter(
              (x) => x.toLowerCase() !== "webgl_debug_renderer_info",
            ) ?? null
          );
        },
    );
    replace(
      proto,
      "getParameter",
      (original) =>
        function (key) {
          if (key === 37445 || key === 37446) return null;
          return Reflect.apply(original, this, arguments);
        },
    );
    if (strict) replace(proto, "readPixels", refuse);
  }
  if (!strict) return;
  for (const api of [
    window.CanvasRenderingContext2D,
    window.OffscreenCanvasRenderingContext2D,
  ])
    replace(api?.prototype, "getImageData", refuse);
  for (const name of ["toDataURL", "toBlob"])
    replace(window.HTMLCanvasElement?.prototype, name, refuse);
  replace(window.OffscreenCanvas?.prototype, "convertToBlob", reject);
  replace(window.OfflineAudioContext?.prototype, "startRendering", reject);
  replace(
    window.GPU?.prototype,
    "requestAdapter",
    () => () => Promise.resolve(null),
  );
})();
