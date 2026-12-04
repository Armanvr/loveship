import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { AAC_PRIMING_SECONDS, LOOP_SECONDS, type MixProfile, profiles } from '../../config/audio.ts'
import type { AudioLayerId } from '../../types/content.ts'
import {
	hasMusic,
	isMemoryConstrained,
	type LayerSource,
	layerGains,
	loopPoints,
	masterGain,
	masterTarget,
	pickLayers,
	profileFor,
	resolveVolume,
	uniqueLayers,
} from './mix.ts'

const table = {
	introduction: [2, -1, Number.NaN, 0.1, 0],
	complicity: [0.5, 0.4, 0.3, 0.2, 0.1],
	tenderness: [0, 0, 0, 0, 0],
	secondEnvelope: [0, 0, 0, 0, 0],
	promise: [0, 0, 0, 0, 0],
	bouquet: [0, 0, 0, 0, 0],
} satisfies Record<MixProfile, number[]>

const audio = {
	layers: [
		{ id: 'piano', assetId: 'p' },
		{ id: 'bass', assetId: 'b' },
	] satisfies { id: AudioLayerId; assetId: string }[],
	fallback: { assetId: 'mix' },
}

describe('audio : présence de musique', () => {
	it('sans couche ni repli, il n’y a pas de musique (donc ni contrôle ni contexte audio)', () => {
		assert.equal(hasMusic({ layers: [] }), false)
	})

	it('avec au moins une couche, il y a de la musique', () => {
		assert.equal(hasMusic({ layers: [{ id: 'piano', assetId: 'audio-piano' }] }), true)
	})

	it('un repli seul suffit', () => {
		assert.equal(hasMusic({ layers: [], fallback: { assetId: 'mix' } }), true)
	})
})

describe('audio : uniqueLayers', () => {
	it('garde la première source quand deux couches ont le même id', () => {
		const layers: LayerSource[] = [
			{ id: 'piano', assetId: 'a' },
			{ id: 'bass', assetId: 'b' },
			{ id: 'piano', assetId: 'c' },
		]
		assert.deepEqual(uniqueLayers(layers), [
			{ id: 'piano', assetId: 'a' },
			{ id: 'bass', assetId: 'b' },
		])
	})

	it('laisse une liste vide ou sans doublon inchangée', () => {
		assert.deepEqual(uniqueLayers([]), [])
		const layers: LayerSource[] = [{ id: 'other', assetId: 't' }]
		assert.deepEqual(uniqueLayers(layers), layers)
	})
})

describe('audio : layerGains', () => {
	it('ne renvoie que les couches présentes dans le contenu', () => {
		assert.deepEqual(layerGains('complicity', ['piano', 'bass'], table), { piano: 0.5, bass: 0.2 })
	})

	it('renvoie un objet vide sans couche', () => {
		assert.deepEqual(layerGains('complicity', [], table), {})
	})

	it('borne les gains à [0, 1] et ramène NaN à 0', () => {
		assert.deepEqual(layerGains('introduction', ['piano', 'guitar', 'drums', 'bass'], table), {
			piano: 1,
			guitar: 0,
			drums: 0,
			bass: 0.1,
		})
	})

	it('la couche mix vaut toujours 1', () => {
		assert.deepEqual(layerGains('introduction', ['mix'], table), { mix: 1 })
	})

	it('chaque profil réel a exactement 5 valeurs dans [0, 1]', () => {
		for (const values of Object.values(profiles)) {
			assert.equal(values.length, 5)
			for (const value of values) assert.ok(value >= 0 && value <= 1)
		}
	})

	it('utilise les profils réels par défaut : l’introduction ne joue que le piano', () => {
		assert.deepEqual(layerGains('introduction', ['piano', 'drums']), { piano: 1, drums: 0 })
	})
})

describe('audio : profileFor', () => {
	it('suit l’étape, sauf pendant LETTER où l’ambiance décide', () => {
		assert.equal(profileFor('INTRODUCTION', 'tender'), 'introduction')
		assert.equal(profileFor('SECOND_ENVELOPE', 'playful'), 'secondEnvelope')
		assert.equal(profileFor('PROMISE', 'luminous'), 'promise')
		assert.equal(profileFor('BOUQUET', 'luminous'), 'bouquet')
		assert.equal(profileFor('KEEPSAKE', 'playful'), 'bouquet')
		assert.equal(profileFor('LETTER', 'playful'), 'complicity')
		for (const mood of ['tender', 'intimate', 'admiring', 'luminous'] as const)
			assert.equal(profileFor('LETTER', mood), 'tenderness')
	})
})

describe('audio : loopPoints', () => {
	it('amorce retirée : boucle de 0 à 240 s', () => {
		assert.deepEqual(loopPoints(LOOP_SECONDS), { start: 0, end: LOOP_SECONDS })
	})

	it('amorce non retirée : on saute l’amorce', () => {
		const { start, end } = loopPoints(LOOP_SECONDS + AAC_PRIMING_SECONDS + 0.05)
		assert.equal(start, AAC_PRIMING_SECONDS)
		assert.equal(end, AAC_PRIMING_SECONDS + LOOP_SECONDS)
	})

	it('buffer court : boucle sur toute sa durée', () => {
		assert.deepEqual(loopPoints(8), { start: 0, end: 8 })
	})
})

describe('audio : pickLayers', () => {
	it('contrainte et repli présent : une seule couche mix', () => {
		assert.deepEqual(pickLayers(audio, true), [{ id: 'mix', assetId: 'mix' }])
	})

	it('contrainte sans repli, ou sans contrainte : les couches', () => {
		assert.deepEqual(pickLayers({ layers: audio.layers }, true), audio.layers)
		assert.deepEqual(pickLayers(audio, false), audio.layers)
	})

	it('aucune couche mais un repli : le repli', () => {
		assert.deepEqual(pickLayers({ layers: [], fallback: { assetId: 'mix' } }, false), [
			{ id: 'mix', assetId: 'mix' },
		])
	})
})

describe('audio : isMemoryConstrained', () => {
	const desktop = { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 0 }

	it('iPhone, iPad, iPod', () => {
		for (const ua of ['(iPhone; CPU)', '(iPad; CPU)', '(iPod touch)'])
			assert.equal(isMemoryConstrained({ userAgent: ua, maxTouchPoints: 5 }), true)
	})

	it('iPadOS déguisé en Mac, mais pas un vrai Mac', () => {
		assert.equal(isMemoryConstrained({ userAgent: '(Macintosh; Intel)', maxTouchPoints: 5 }), true)
		assert.equal(isMemoryConstrained({ userAgent: '(Macintosh; Intel)', maxTouchPoints: 0 }), false)
	})

	it('deviceMemory ≤ 4 contraint, au-delà non', () => {
		assert.equal(isMemoryConstrained({ ...desktop, deviceMemory: 4 }), true)
		assert.equal(isMemoryConstrained({ ...desktop, deviceMemory: 8 }), false)
	})

	it('Android sans deviceMemory contraint, avec 8 Go non', () => {
		assert.equal(isMemoryConstrained({ userAgent: '(Linux; Android 14)', maxTouchPoints: 5 }), true)
		assert.equal(
			isMemoryConstrained({ userAgent: '(Linux; Android 14)', maxTouchPoints: 5, deviceMemory: 8 }),
			false,
		)
	})

	it('ordinateur de bureau sans information : non contraint', () => {
		assert.equal(isMemoryConstrained(desktop), false)
	})
})

describe('audio : masterGain', () => {
	it('suit une courbe quadratique', () => {
		assert.equal(masterGain(0.5), 0.25)
		assert.equal(masterGain(1), 1)
		assert.equal(masterGain(0), 0)
	})

	it('borne les volumes hors plage et ramène NaN à 0', () => {
		assert.equal(masterGain(-3), 0)
		assert.equal(masterGain(7), 1)
		assert.equal(masterGain(Number.NaN), 0)
	})
})

describe('audio : masterTarget', () => {
	it('vaut le gain maître en lecture sur un onglet visible', () => {
		assert.equal(masterTarget(0.5, true, false), 0.25)
	})

	it('vaut 0 en pause', () => {
		assert.equal(masterTarget(0.9, false, false), 0)
	})

	it('vaut 0 quand l’onglet est masqué', () => {
		assert.equal(masterTarget(0.9, true, true), 0)
	})

	it('vaut 0 si pause et onglet masqué', () => {
		assert.equal(masterTarget(0.9, false, true), 0)
	})
})

describe('audio : resolveVolume', () => {
	it('utilise le défaut quand aucune préférence n’est enregistrée', () => {
		assert.equal(resolveVolume(null, 0.6), 0.6)
	})

	it('restitue la préférence, y compris 0 (silence voulu)', () => {
		assert.equal(resolveVolume(0, 0.6), 0)
		assert.equal(resolveVolume(0.3, 0.6), 0.3)
	})

	it('borne une valeur hors plage', () => {
		assert.equal(resolveVolume(5, 0.6), 1)
		assert.equal(resolveVolume(-1, 0.6), 0)
	})
})
