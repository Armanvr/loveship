import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { describe, it } from 'node:test'
import type { LoveshipContent } from '../../src/types/content.js'
import { isLoveshipContent, referencedAssetIds } from '../content/load.js'
import { placeholderContent } from '../content/placeholder.js'

describe('contenu placeholder', () => {
	const blocks = placeholderContent.letter

	it('est un contenu valide, marqué provisoire', () => {
		assert.equal(placeholderContent.placeholder, true)
		assert.equal(placeholderContent.anniversaryDate, '06 décembre 2026')
		assert.deepEqual(
			placeholderContent.audio.layers.map((l) => [l.id, l.assetId]),
			[
				['piano', 'audio-piano'],
				['guitar', 'audio-guitar'],
				['drums', 'audio-drums'],
				['bass', 'audio-bass'],
				['other', 'audio-other'],
			],
		)
		assert.deepEqual(placeholderContent.audio.fallback, { assetId: 'audio-mix' })
		assert.equal(isLoveshipContent(placeholderContent), true)
	})

	it('contient 25 à 35 blocs de texte et les humeurs dans l’ordre', () => {
		const text = blocks.filter((b) => b.type === 'text' || b.type === 'poetry')
		assert.ok(text.length >= 25 && text.length <= 35, String(text.length))
		const moods = text.flatMap((b) => ('mood' in b && b.mood ? [b.mood] : []))
		assert.deepEqual(moods, ['playful', 'tender', 'intimate', 'admiring', 'luminous'])
	})

	it('place six photographies puis six aquarelles dans l’ordre du cahier des charges', () => {
		const ids = (type: string) => blocks.flatMap((b) => (b.type === type && 'assetId' in b ? [b.assetId] : []))
		assert.deepEqual(ids('photograph'), [
			'photo-versailles',
			'photo-velo',
			'photo-londres',
			'photo-bretagne',
			'photo-aujourdhui',
			'photo-commencement',
		])
		assert.deepEqual(ids('watercolor'), [
			'aquarelle-repas',
			'aquarelle-film',
			'aquarelle-jeux',
			'aquarelle-astronomie-lego',
			'aquarelle-tendresse',
			'aquarelle-horizon',
		])
	})

	it('référence les fleurs dans les ressources connues', () => {
		const ids = referencedAssetIds(placeholderContent)
		assert.ok(ids.has('fleur-lys') && ids.has('fleur-gerbera') && ids.has('fleur-bouquet'))
		assert.equal(ids.size, 21) // 15 images + 5 pistes + le mixage
	})

	it('a un fichier public/placeholders/<id>.svg pour chaque image référencée (l’audio n’en a pas)', () => {
		for (const id of referencedAssetIds({ ...placeholderContent, audio: { layers: [] } })) {
			assert.ok(existsSync(`public/placeholders/${id}.svg`), id)
		}
	})
})

describe('validation du contenu', () => {
	const clone = (): LoveshipContent => structuredClone(placeholderContent)

	it('refuse une forme inattendue', () => {
		assert.equal(isLoveshipContent(null), false)
		assert.equal(isLoveshipContent({}), false)
		const noSender: Record<string, unknown> = { ...clone() }
		delete noSender.sender
		assert.equal(isLoveshipContent(noSender), false)
		const badBlock = clone()
		badBlock.letter.push({ id: 'x', type: 'photograph', assetId: '../secret', alt: 'a' })
		assert.equal(isLoveshipContent(badBlock), false)
		const badLayer = clone()
		badLayer.audio.layers.push({ id: 'violon' as 'piano', assetId: 'x' })
		assert.equal(isLoveshipContent(badLayer), false)
		for (const old of ['texture', 'harmony', 'pads']) {
			const oldLayer = clone()
			oldLayer.audio.layers.push({ id: old as 'piano', assetId: 'x' })
			assert.equal(isLoveshipContent(oldLayer), false, old)
		}
	})

	it('exige le bouquet final, bien formé, et le rend servable', () => {
		for (const bad of [undefined, null, {}, { assetId: '../secret', alt: 'a' }, { assetId: 'fleur-bouquet' }]) {
			const content = clone()
			if (bad === undefined) delete (content.bouquet as Partial<LoveshipContent['bouquet']>).final
			else content.bouquet.final = bad as never
			assert.equal(isLoveshipContent(content), false, JSON.stringify(bad) ?? 'absent')
		}
		const content = clone()
		content.bouquet.final = { assetId: 'bouquet-reuni', alt: 'a' }
		assert.equal(isLoveshipContent(content), true)
		assert.ok(referencedAssetIds(content).has('bouquet-reuni'))
	})

	it('vérifie les dimensions facultatives des images', () => {
		const withSize = (size: Record<string, unknown>) => {
			const content = clone()
			content.letter.push({ id: 'x', type: 'watercolor', assetId: 'aquarelle-repas', alt: 'a', ...size } as never)
			return content
		}
		assert.equal(isLoveshipContent(withSize({ width: 1600, height: 900 })), true)
		for (const bad of [
			{ width: 0 },
			{ height: -1 },
			{ width: '1600' },
			{ height: Number.NaN },
			{ width: Infinity },
		]) {
			assert.equal(isLoveshipContent(withSize(bad)), false, JSON.stringify(bad))
		}
	})

	it('vérifie les largeurs facultatives `widths` des images', () => {
		const withWidths = (widths: unknown) => {
			const content = clone()
			content.letter.push({ id: 'x', type: 'photograph', assetId: 'photo-velo', alt: 'a', widths } as never)
			return content
		}
		for (const ok of [undefined, [], [640, 1280]])
			assert.equal(isLoveshipContent(withWidths(ok)), true, JSON.stringify(ok))
		for (const bad of [[0], [-640], [640.5], ['640'], [Number.NaN], [Infinity], 640, null, { 0: 640 }]) {
			assert.equal(isLoveshipContent(withWidths(bad)), false, JSON.stringify(bad))
		}
	})

	it('renseigne les dimensions et les largeurs de chaque image du placeholder', () => {
		for (const block of placeholderContent.letter) {
			if (block.type === 'photograph' || block.type === 'watercolor') {
				assert.ok(block.width && block.height, block.assetId)
				assert.ok(block.widths?.length, `${block.assetId} : widths`)
				assert.ok(
					block.widths.every((w) => w < (block.width as number)),
					`${block.assetId} : widths < width`,
				)
			}
		}
	})

	it('accepte un contenu définitif bien formé', () => {
		const content = clone()
		content.placeholder = false
		content.anniversaryDate = '1er janvier'
		content.audio.layers = (['piano', 'guitar', 'drums', 'bass', 'other'] as const).map((id) => ({
			id,
			assetId: `musique-${id}`,
		}))
		assert.equal(isLoveshipContent(content), true)
		const ids = referencedAssetIds(content)
		assert.ok(ids.has('musique-piano') && ids.has('musique-guitar') && ids.has('musique-other'))
	})

	it('accepte un mixage de repli et le rend servable', () => {
		const content = clone()
		assert.equal(isLoveshipContent(content), true)
		content.audio.fallback = { assetId: 'musique-mixage' }
		assert.equal(isLoveshipContent(content), true)
		assert.ok(referencedAssetIds(content).has('musique-mixage'))
		assert.equal(referencedAssetIds(placeholderContent).has('musique-mixage'), false)
	})

	it('refuse un mixage de repli mal formé', () => {
		for (const bad of [{ assetId: '../secret' }, { assetId: 42 }, {}, null, 'musique-mixage', ['musique-mixage']]) {
			const content = clone()
			content.audio.fallback = bad as never
			assert.equal(isLoveshipContent(content), false, JSON.stringify(bad))
		}
	})
})
