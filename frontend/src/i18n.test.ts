import { describe, expect, it } from 'vitest'
import { DICTS } from './i18n'
import { normalize } from './media'

const MODELS = ['popularity', 'content_based', 'user_cf', 'item_cf', 'knn_baseline',
  'svd', 'svdpp', 'nmf', 'neural_cf', 'hybrid']

describe('translations', () => {
  it('both languages describe all 10 models', () => {
    for (const d of Object.values(DICTS)) {
      expect(Object.keys(d.desc).sort()).toEqual([...MODELS].sort())
    }
  })
  it('both languages have the same keys', () => {
    expect(Object.keys(DICTS.en).sort()).toEqual(Object.keys(DICTS.vi).sort())
  })
})

describe('normalize', () => {
  it('drops accents, brackets and punctuation for matching song names', () => {
    expect(normalize('Björk')).toBe('bjork')
    expect(normalize('Only Wanna Be With You (LP Version)')).toBe('only wanna be with you')
  })
})
