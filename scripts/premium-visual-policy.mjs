// The owner approved this policy on 2026-12-03. Aesthetic scoring is advisory
// below the target; only explicit serious defects or invalid review block.
export const PREMIUM_VISUAL_TARGET = 65
export function assessPremiumVisual(verdict) {
  const score = verdict?.score
  const valid = typeof score === 'number' && Number.isFinite(score) &&
    score >= 0 && score <= 100 && typeof verdict?.critical === 'boolean'
  const usable = valid && verdict.critical === false
  return { usable, preferred: usable && score >= PREMIUM_VISUAL_TARGET }
}
