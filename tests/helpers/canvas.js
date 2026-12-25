/** Lets texture-painting code run in Node: every drawing call is accepted and draws nothing. */
export function installFakeCanvas() {
  const context = () => new Proxy({}, {
    get(target, name) {
      if (name in target) return target[name];
      if (name === 'getImageData' || name === 'createImageData') return (a, b, w = a, h = b) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
      if (name === 'measureText') return () => ({ width: 10 });
      if (/Gradient|Pattern/.test(String(name))) return () => ({ addColorStop() {} });
      return () => {};
    },
    set(target, name, value) { target[name] = value; return true; },
  });
  globalThis.document ??= {
    createElement: () => {
      const canvas = { width: 1, height: 1, style: {}, addEventListener() {} };
      const ctx = context();
      ctx.canvas = canvas;
      canvas.getContext = () => ctx;
      return canvas;
    },
  };
}
