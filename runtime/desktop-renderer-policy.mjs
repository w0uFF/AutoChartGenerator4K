const softwareRenderer = /swiftshader|llvmpipe|softpipe|software render(?:ing|er)|software rasterizer|microsoft basic render driver/i;

export function webglBacking(stage) {
  try {
    const gl = stage?.gl ?? stage?.r?.getContext?.();
    if (!gl) return /webgl/i.test(stage?.kind ?? "") ? "unknown-webgl" : "not-webgl";
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
    if (typeof renderer !== "string" || !renderer.trim()) return "unknown-webgl";
    return softwareRenderer.test(renderer) ? "software-webgl" : "other-webgl";
  } catch {
    return "unknown-webgl";
  }
}

export function desktopRendererPolicy() {
  let knownSoftware = false;
  return Object.freeze({
    avoid(renderer) { return renderer === "auto" && knownSoftware; },
    reject(stage, renderer) {
      if (renderer !== "auto" || webglBacking(stage) !== "software-webgl") return false;
      knownSoftware = true;
      return true;
    }
  });
}
