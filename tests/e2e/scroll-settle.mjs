// Shared helper for the real-browser specs (not a spec itself: Playwright only
// collects *.spec.mjs).
//
// Several landing actions start a smooth scrollIntoView (the purpose-browse
// panel, the pathway disclosure). Measured at 390px, that scroll keeps moving
// for 40+ frames after the click. A click issued meanwhile is aimed at where
// the target was when Playwright measured it, so on a slow runner (WebKit CI)
// it can land on a different element and be lost without an error. Call this
// after an action that scrolls and before the next pointer action.
export async function waitForScrollIdle(page, { stableFrames = 5, timeout = 5_000 } = {}) {
  await page.waitForFunction((needed) => new Promise((resolve) => {
    let lastX = window.scrollX, lastY = window.scrollY, still = 0;
    const tick = () => {
      if (window.scrollX === lastX && window.scrollY === lastY) still += 1;
      else { still = 0; lastX = window.scrollX; lastY = window.scrollY; }
      if (still >= needed) resolve(true); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), stableFrames, { timeout });
}
