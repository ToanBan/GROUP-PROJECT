/**
 * Keeps scrolling smooth on the animation-heavy pages (home, project creation, login).
 *
 * - While the page scrolls, <html> gets `is-scrolling` and CSS pauses every running
 *   animation, so the browser only has to paint the scroll itself.
 * - When scrolling stops, decorative blocks that are out of view get `is-offscreen`
 *   and stay paused, so animations nobody can see don't burn paint time.
 *
 * Reveal-on-scroll effects use CSS transitions, which are not affected.
 */
const SETTLE_MS = 180
const DECORATED = '.hm-hero, .hm-section, .hm-cta, .cp-bg, .cp-intro, .cp-card, .au-showcase'

let settleTimer: number | undefined

function markOffscreen() {
  const viewportHeight = window.innerHeight
  document.querySelectorAll<HTMLElement>(DECORATED).forEach((element) => {
    const rect = element.getBoundingClientRect()
    element.classList.toggle('is-offscreen', rect.bottom < -50 || rect.top > viewportHeight + 50)
  })
}

function onScroll() {
  const root = document.documentElement
  if (!root.classList.contains('is-scrolling')) root.classList.add('is-scrolling')
  window.clearTimeout(settleTimer)
  settleTimer = window.setTimeout(() => {
    root.classList.remove('is-scrolling')
    markOffscreen()
  }, SETTLE_MS)
}

export function installScrollMotionGuard() {
  window.addEventListener('scroll', onScroll, { passive: true })
  // Pages are swapped without a reload: re-check after navigation and resizes.
  window.addEventListener('resize', onScroll, { passive: true })
  window.addEventListener('popstate', () => window.setTimeout(markOffscreen, 50))
}
