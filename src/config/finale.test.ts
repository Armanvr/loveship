import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { COMP, FLOWERS, FRONT, KNOT, poseTween, THREAD, TIMING, toPercentX, toPercentY } from './finale.ts'

const inFrame = ([x, y]: readonly [number, number]) => x >= 0 && x <= COMP.w && y >= 0 && y <= COMP.h
const numbers = (d: string) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)

describe('conclusion florale : poseTween', () => {
	const flower = FLOWERS.lily

	it('ne décale pas la tête quand la pose est sa position d’origine', () => {
		const tween = poseTween(flower, { at: flower.head, scale: 1, rotation: 0 })
		assert.deepEqual(tween, { xPercent: 0, yPercent: 0, scale: 1, rotation: 0 })
	})

	it('exprime le décalage en pourcentage linéaire de la composition', () => {
		const tween = poseTween(flower, {
			at: [flower.head[0] + COMP.w / 2, flower.head[1] - COMP.h / 4],
			scale: 1,
			rotation: 0,
		})
		assert.equal(tween.xPercent, 50)
		assert.equal(tween.yPercent, -25)
	})

	it('amène la tête exactement sur pose.at pour toutes les poses de la config', () => {
		for (const f of Object.values(FLOWERS)) {
			for (const pose of [f.start, f.startMobile, f.end]) {
				const { xPercent, yPercent } = poseTween(f, pose)
				assert.ok(Math.abs(f.head[0] + (xPercent / 100) * COMP.w - pose.at[0]) < 1e-9)
				assert.ok(Math.abs(f.head[1] + (yPercent / 100) * COMP.h - pose.at[1]) < 1e-9)
			}
		}
	})

	it('convertit les px de composition en pourcentages', () => {
		assert.equal(toPercentX(COMP.w / 2), 50)
		assert.equal(toPercentY(COMP.h), 100)
	})
})

describe('conclusion florale : cohérence de la config', () => {
	it('garde toutes les poses et le nœud dans le cadre, avec des échelles positives', () => {
		for (const [name, f] of Object.entries(FLOWERS)) {
			assert.ok(inFrame(f.head), `${name} : head`)
			for (const [label, pose] of [
				['start', f.start],
				['startMobile', f.startMobile],
				['end', f.end],
			] as const) {
				assert.ok(inFrame(pose.at), `${name}.${label} dans le cadre`)
				assert.ok(pose.scale > 0, `${name}.${label} échelle > 0`)
			}
		}
		assert.ok(inFrame(KNOT))
	})

	it('place le lys à gauche et la gerbera à droite du centre, en bureau comme en mobile', () => {
		const centre = COMP.w / 2
		for (const pose of [FLOWERS.lily.start, FLOWERS.lily.startMobile]) assert.ok(pose.at[0] < centre)
		for (const pose of [FLOWERS.gerbera.start, FLOWERS.gerbera.startMobile]) assert.ok(pose.at[0] > centre)
	})

	it('arrête le front au-dessus du nœud, à distance raisonnable, dans le cadre', () => {
		assert.ok(FRONT.hold > 0 && FRONT.hold <= COMP.h)
		assert.ok(FRONT.hold < KNOT[1])
		assert.ok(KNOT[1] - FRONT.hold <= 150)
	})

	it('fait finir le fondu des moignons avant ou avec la fin du balayage du front', () => {
		assert.ok(TIMING.front.stubs <= TIMING.front.sweep)
	})
})

describe('conclusion florale : fil', () => {
	it('ne trace que des points dans le cadre', () => {
		for (const [i, { d }] of THREAD.segments.entries()) {
			// Les arcs relatifs (`a`) ne sont vérifiés que par leur point de départ absolu.
			const absolute = d.includes('a') ? d.slice(0, d.indexOf('a')) : d
			const n = numbers(absolute)
			assert.ok(n.length >= 2 && n.length % 2 === 0, `segment ${i} : coordonnées par paires`)
			for (let k = 0; k < n.length; k += 2) {
				assert.ok(inFrame([n[k] as number, n[k + 1] as number]), `segment ${i} : point ${k / 2} hors cadre`)
			}
		}
	})

	it('a des délais positifs ou nuls et des durées strictement positives', () => {
		for (const s of THREAD.segments) {
			assert.ok(s.at >= 0)
			assert.ok(s.duration > 0)
		}
	})

	it('s’efface après le début du dernier segment', () => {
		const lastStart = Math.max(...THREAD.segments.map((s) => s.at))
		assert.ok(TIMING.thread.fadeAt >= lastStart)
	})
})
