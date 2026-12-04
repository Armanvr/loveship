import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isOpen, OPENING } from './index.ts'

describe('ouverture de la v2', () => {
	it('reste fermée une milliseconde avant l’ouverture', () => {
		assert.equal(isOpen(OPENING - 1), false)
	})

	it('s’ouvre exactement à l’ouverture', () => {
		assert.equal(isOpen(OPENING), true)
	})

	it('correspond à minuit, heure locale, le 6 décembre 2026', () => {
		const d = new Date(OPENING)
		assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()], [2026, 11, 6, 0, 0, 0])
	})
})
