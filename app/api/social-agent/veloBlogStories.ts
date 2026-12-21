// Stories complementares do carrossel do blog Velo (domingo e terça).
// Mesma lógica editorial do fluxo EY: 4 stories — capa, contexto,
// primeiro insight e CTA — derivados dos slides já aprovados do carrossel,
// sem gerar imagem nova nem custo adicional.
export const VELO_BLOG_STORY_COUNT = 4

const STORY_SLIDE_INDEXES = [0, 1, 2, 7] as const

export function veloBlogStorySlideIndexes(slideCount: number): number[] {
  return slideCount === 8 ? [...STORY_SLIDE_INDEXES] : []
}

export type VeloStoryPost = {index: number; postId: string}

// Índices (1-based) ainda não publicados. Um story já registrado nunca é
// republicado; é isso que torna a complementação idempotente.
export function missingVeloStoryIndexes(
  known: VeloStoryPost[] | undefined,
  total = VELO_BLOG_STORY_COUNT,
): number[] {
  const published = new Set(
    (known || [])
      .filter((item) => Number.isInteger(item.index) && Boolean(item.postId))
      .map((item) => item.index),
  )
  return Array.from({length: total}, (_, i) => i + 1)
    .filter((index) => !published.has(index))
}

export function veloStoriesComplete(
  known: VeloStoryPost[] | undefined,
  total = VELO_BLOG_STORY_COUNT,
): boolean {
  return missingVeloStoryIndexes(known, total).length === 0
}
