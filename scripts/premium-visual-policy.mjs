// The owner approved this policy on 2026-12-03. Aesthetic scoring is advisory
// below the target; only explicit serious defects or invalid review block.
export const PREMIUM_VISUAL_TARGET = 65
// Explicit positive clipping evidence is critical even when the model score is high.
// Do not override "no clipping" observations; uncertain verdicts fail closed in the caller.
export function hasClippedText(issues) {
  if(!Array.isArray(issues))return false
  return issues.some(issue=>{
    const t=String(issue).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    if(/\b(?:sem|nenhum|nenhuma|nao ha|nao apresenta|no|not)\s+(?:sinais? de\s+)?(?:texto\s+)?(?:cort|recort|trunc|clipp|cropp)/.test(t))return false
    return /(?:texto|frase|titulo|headline|cta|palavra|text|copy|letter).{0,100}(?:cortad|recortad|truncad|clipp|cropp|cut off|interrompid|incomplet)|(?:corte|recorte|truncamento|clipping|cropping).{0,50}(?:texto|frase|titulo|cta|text|copy)/.test(t)
  })
}
export function assessPremiumVisual(verdict) {
  const score = verdict?.score
  const valid = typeof score === 'number' && Number.isFinite(score) &&
    score >= 0 && score <= 100 && typeof verdict?.critical === 'boolean'
  const usable = valid && verdict.critical === false && verdict?.textComplete !== false && !hasClippedText(verdict?.issues)
  return { usable, preferred: usable && score >= PREMIUM_VISUAL_TARGET }
}
