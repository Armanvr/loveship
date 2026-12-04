import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assetSrcSet } from './api.ts'

describe('assetSrcSet', () => {
	it('liste les variantes réduites puis le fichier complet à sa largeur', () => {
		assert.equal(
			assetSrcSet('photo-velo', 1600, [640, 1024]),
			'/api/assets/photo-velo?w=640 640w, /api/assets/photo-velo?w=1024 1024w, /api/assets/photo-velo 1600w',
		)
	})

	it('renvoie undefined sans widths, avec widths vide ou sans largeur d’origine', () => {
		assert.equal(assetSrcSet('photo-velo', 1600), undefined)
		assert.equal(assetSrcSet('photo-velo', 1600, []), undefined)
		assert.equal(assetSrcSet('photo-velo', undefined, [640]), undefined)
	})
})
