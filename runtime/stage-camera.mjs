const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const HIT = 0.82;
export const PERSPECTIVE_HIT = 0.875;
export const PERSPECTIVE_LANE_SPAN = 0.94;
export const DEFAULT_PERSPECTIVE_CAMERA = Object.freeze({ tilt: 80, depth: 80, width: 120 });
export const PERSPECTIVE_DEMO_WIDTH = 360, PERSPECTIVE_DEMO_HEIGHT = 525, PERSPECTIVE_PREVIEW_WIDTH = 480;
export function perspectiveFrame(width,height,widthScale = 1, referenceWidth = width) {
  const scale = Math.min(width / PERSPECTIVE_DEMO_WIDTH, height / PERSPECTIVE_DEMO_HEIGHT);
  const w = Math.min(width * (.97 / PERSPECTIVE_LANE_SPAN), PERSPECTIVE_DEMO_WIDTH * scale * widthScale);
  const h = PERSPECTIVE_DEMO_HEIGHT * Math.min(referenceWidth / PERSPECTIVE_DEMO_WIDTH, height / PERSPECTIVE_DEMO_HEIGHT);
  return { w, h, x:(width-w)*.5, y:(height-h)*.8 };
}
export function normalizePerspectiveCamera(value) {
  const num = (v, base) => typeof v === "number" && Number.isFinite(v) ? clamp(Math.round(v), -100, 200) : base;
  const width = typeof value?.width === "number" && Number.isFinite(value.width) ? clamp(Math.round(value.width), 75, 145) : DEFAULT_PERSPECTIVE_CAMERA.width;
  return { tilt: num(value?.tilt, DEFAULT_PERSPECTIVE_CAMERA.tilt), depth: num(value?.depth, DEFAULT_PERSPECTIVE_CAMERA.depth), width };
}
export function perspectiveCameraSpec(value) {
  const { tilt, depth, width } = normalizePerspectiveCamera(value);
  const convergence = depth < 0 ? 1.5 + 1.1 * depth / 100 : depth <= 100 ? 1.5 + 2.1 * depth / 100 : 3.6 + 1.05 * (depth - 100) / 100;
  const horizon = tilt < 0 ? .17 + .11 * tilt / 100 : tilt <= 100 ? .17 + .33 * tilt / 100 : .5 + .17 * (tilt - 100) / 100;
  return { convergence, horizon, spanY: PERSPECTIVE_HIT - horizon, farScale: 1 / (1 + convergence), widthScale: width / 100, key: tilt + ":" + depth };
}
export function projectedPlayfield(width, height, direction, camera, referenceWidth) {
  const mode = (["down", "up", "left", "right", "perspective"].includes(direction) ? direction : "down");
  const horizontal = mode === "left" || mode === "right", perspective = mode === "perspective";
  const spec = perspectiveCameraSpec(camera);
  const frame = perspective ? perspectiveFrame(width,height,spec.widthScale,referenceWidth) : {x:0,y:0,w:width,h:height};
  const travel = horizontal ? width : frame.h, span = horizontal ? height : frame.w;
  const depthScale = (p) => 1 / Math.max(.45, 1 + spec.convergence * (1 - clamp(p, -0.2, 1.205)));
  const project = (u, p, elevation = 0) => {
    if (perspective) {
      const ratio = depthScale(p);
      const into = (ratio - spec.farScale) / (1 - spec.farScale);
      return [frame.x + frame.w * 0.5 + (u - 0.5) * frame.w * PERSPECTIVE_LANE_SPAN * ratio, frame.y + frame.h * (spec.horizon + spec.spanY * into - elevation * ratio)];
    }
    if (mode === "up") return [u * width, height * (1 - HIT * p)];
    if (mode === "left") return [width * (1 - HIT * p), u * height];
    if (mode === "right") return [width * HIT * p, u * height];
    return [u * width, height * HIT * p];
  };
  const bounds = perspective ? [-0.03, 1.105] : [0, 1 / HIT];
  // Damp the horizontal growth of notes while leaving their lane centers and depth unchanged.
  const neutralWidth = perspective ? perspectiveFrame(width,height,DEFAULT_PERSPECTIVE_CAMERA.width / 100).w : 0;
  const noteWidthScale = frame.w > 0 && neutralWidth > 0 ? clamp(Math.pow(neutralWidth / frame.w, .6), .87, 1.08) : 1;
  return { project, depthScale, span, travel, horizontal, perspective, bounds, spec, frame, noteWidthScale };
}
