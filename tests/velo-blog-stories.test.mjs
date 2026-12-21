import test from 'node:test'
import assert from 'node:assert/strict'
import {
  VELO_BLOG_STORY_COUNT,
  missingVeloStoryIndexes,
  veloBlogStorySlideIndexes,
  veloStoriesComplete,
} from '../app/api/social-agent/veloBlogStories.ts'

test('stories da Velo usam capa, contexto, insight e CTA do carrossel', () => {
  assert.equal(VELO_BLOG_STORY_COUNT, 4)
  assert.deepEqual(veloBlogStorySlideIndexes(8), [0, 1, 2, 7])
  assert.deepEqual(veloBlogStorySlideIndexes(7), [])
})

test('complementação nunca republica story já registrado', () => {
  assert.deepEqual(missingVeloStoryIndexes(undefined), [1, 2, 3, 4])
  assert.deepEqual(
    missingVeloStoryIndexes([{index: 1, postId: 'a'}, {index: 3, postId: 'c'}]),
    [2, 4],
  )
  assert.equal(veloStoriesComplete([
    {index: 1, postId: 'a'}, {index: 2, postId: 'b'},
    {index: 3, postId: 'c'}, {index: 4, postId: 'd'},
  ]), true)
  assert.equal(veloStoriesComplete([{index: 1, postId: 'a'}]), false)
})
