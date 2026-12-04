import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it, mock } from 'node:test'
import { fade, limiter, profiles } from '../../config/audio.ts'
import { createAudioEngine, type LoadBuffer, releaseAudio, unlockAudio } from './engine.ts'

// Faux Web Audio minimal : enregistre le graphe, les départs et les automations.
class FakeParam {
	events: { type: 'set' | 'ramp' | 'cancel'; value?: number; time: number }[] = []
	#base = 0
	ctx: FakeContext
	constructor(ctx: FakeContext) {
		this.ctx = ctx
	}
	/** Valeur courante : dernier point posé, puis interpolation de la rampe en cours. */
	get value() {
		const t = this.ctx.currentTime
		const v = this.#base
		let from = { v, t: 0 }
		for (const e of this.events) {
			if (e.type === 'cancel') continue
			if (e.type === 'set') from = { v: e.value as number, t: e.time }
			else if (t >= e.time) from = { v: e.value as number, t: e.time }
			else if (t > from.t) return from.v + ((e.value as number) - from.v) * ((t - from.t) / (e.time - from.t))
			else return from.v
		}
		return from.v
	}
	set value(v: number) {
		this.#base = v
		this.events = []
	}
	cancelScheduledValues(time: number) {
		this.events = this.events.filter((e) => e.time < time)
		this.events.push({ type: 'cancel', time })
	}
	setValueAtTime(value: number, time: number) {
		this.events.push({ type: 'set', value, time })
	}
	linearRampToValueAtTime(value: number, time: number) {
		this.events.push({ type: 'ramp', value, time })
	}
	ofType(type: string) {
		return this.events.filter((e) => e.type === type)
	}
}

class FakeNode {
	outputs: FakeNode[] = []
	ctx: FakeContext
	constructor(ctx: FakeContext) {
		this.ctx = ctx
	}
	connect(node: FakeNode) {
		this.outputs.push(node)
		return node
	}
	disconnect() {}
}

class FakeGain extends FakeNode {
	gain: FakeParam
	constructor(ctx: FakeContext) {
		super(ctx)
		this.gain = new FakeParam(ctx)
	}
}

class FakeCompressor extends FakeNode {
	threshold = { value: 0 }
	knee = { value: 0 }
	ratio = { value: 0 }
	attack = { value: 0 }
	release = { value: 0 }
}

class FakeSource extends FakeNode {
	buffer: { duration: number } | null = null
	loop = false
	loopStart = 0
	loopEnd = 0
	starts: unknown[][] = []
	stops = 0
	start(...args: unknown[]) {
		this.starts.push(args)
	}
	stop() {
		this.stops++
	}
}

class FakeContext {
	static all: FakeContext[] = []
	currentTime = 10
	state: 'suspended' | 'running' | 'closed' = 'suspended'
	destination: FakeNode = new FakeNode(this)
	gains: FakeGain[] = []
	sources: FakeSource[] = []
	compressors: FakeCompressor[] = []
	log: string[] = []
	options?: unknown
	constructor(options?: unknown) {
		this.options = options
		FakeContext.all.push(this)
	}
	createGain() {
		const g = new FakeGain(this)
		this.gains.push(g)
		return g
	}
	createDynamicsCompressor() {
		const c = new FakeCompressor(this)
		this.compressors.push(c)
		return c
	}
	createBufferSource() {
		const s = new FakeSource(this)
		this.sources.push(s)
		return s
	}
	async resume() {
		this.log.push('resume')
		this.state = 'running'
	}
	async suspend() {
		this.log.push('suspend')
		this.state = 'suspended'
	}
	async close() {
		this.log.push('close')
		this.state = 'closed'
	}
}

const g = globalThis as Record<string, unknown>
const saved: Record<string, PropertyDescriptor | undefined> = {}
const keys = ['AudioContext', 'document']
let doc: { hidden: boolean; listeners: Map<string, () => void> }

beforeEach(() => {
	for (const k of keys) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k)
	FakeContext.all = []
	doc = {
		hidden: false,
		listeners: new Map(),
	}
	const document = {
		get hidden() {
			return doc.hidden
		},
		addEventListener: (type: string, fn: () => void) => void doc.listeners.set(type, fn),
		removeEventListener: (type: string) => void doc.listeners.delete(type),
	}
	Object.defineProperty(globalThis, 'document', { value: document, configurable: true, writable: true })
	Object.defineProperty(globalThis, 'AudioContext', { value: FakeContext, configurable: true, writable: true })
	mock.timers.enable({ apis: ['setTimeout'] })
})

afterEach(() => {
	releaseAudio()
	mock.timers.reset()
	for (const k of keys) {
		if (saved[k]) Object.defineProperty(globalThis, k, saved[k])
		else delete g[k]
	}
})

const STEMS = ['piano', 'guitar', 'drums', 'bass', 'other'] as const
const stems = STEMS.map((id) => ({ id, assetId: `a-${id}` }))
const buffer = (duration = 240) => ({ duration }) as unknown as AudioBuffer

function setup(
	opts: {
		fail?: string[]
		layers?: typeof stems
		fallback?: { id: 'mix'; assetId: string }
		startOffset?: number
	} = {},
) {
	const requested: string[] = []
	const loadBuffer: LoadBuffer = async (assetId) => {
		requested.push(assetId)
		if (opts.fail?.includes(assetId)) throw new Error('boom')
		return buffer()
	}
	const engine = createAudioEngine({
		layers: opts.layers ?? stems,
		profile: 'introduction',
		volume: 0.5,
		loadBuffer,
		fallback: opts.fallback,
		startOffset: opts.startOffset,
	})
	return { engine, requested }
}

const ctx = () => FakeContext.all[0] as FakeContext

describe('moteur audio : contexte et démarrage', () => {
	it('ne crée qu’un seul AudioContext, même après plusieurs play()', async () => {
		const { engine } = setup()
		await engine.play()
		await engine.play()
		await engine.play()
		assert.equal(FakeContext.all.length, 1)
		assert.equal(ctx().sources.length, 5)
	})

	it('démarre les cinq sources au même instant, avec le même décalage, en boucle', async () => {
		const { engine } = setup({ startOffset: 3 })
		await engine.play()
		const { sources } = ctx()
		assert.equal(sources.length, 5)
		const [first] = sources[0]?.starts[0] ?? []
		assert.ok((first as number) > ctx().currentTime)
		for (const s of sources) {
			assert.equal(s.starts.length, 1)
			assert.equal(s.starts[0]?.[0], first)
			assert.equal(s.starts[0]?.[1], s.loopStart + 3)
			assert.equal(s.loop, true)
			assert.equal(s.loopStart, 0)
			assert.equal(s.loopEnd, 240)
		}
	})

	it('saute l’amorce AAC dans les points de boucle quand le tampon est plus long', async () => {
		const requested: string[] = []
		const engine = createAudioEngine({
			layers: stems.slice(0, 2),
			profile: 'introduction',
			volume: 1,
			loadBuffer: async (id) => (requested.push(id), buffer(240.5)),
		})
		await engine.play()
		for (const s of ctx().sources) {
			assert.ok(s.loopStart > 0)
			assert.ok(Math.abs(s.loopEnd - s.loopStart - 240) < 1e-9)
		}
	})

	it('relie source -> gain de couche -> master -> compresseur -> destination, un gain par couche', async () => {
		const { engine } = setup()
		await engine.play()
		const c = ctx()
		const [comp] = c.compressors
		assert.ok(comp)
		assert.deepEqual(comp.outputs, [c.destination])
		const master = c.gains.find((n) => n.outputs.includes(comp))
		assert.ok(master)
		const layerGains = c.gains.filter((n) => n !== master)
		assert.equal(layerGains.length, 5)
		assert.equal(new Set(layerGains).size, 5)
		for (const lg of layerGains) assert.deepEqual(lg.outputs, [master])
		const targets = c.sources.map((s) => s.outputs[0])
		assert.deepEqual([...targets].sort(), [...layerGains].sort())
		assert.equal(new Set(targets).size, 5)
		for (const [name, value] of Object.entries(limiter)) {
			assert.equal(comp[name as keyof typeof limiter].value, value)
		}
	})

	it('ne demande que les assetId fournis', async () => {
		const { engine, requested } = setup({ layers: stems.slice(0, 3) })
		await engine.play()
		assert.deepEqual([...requested].sort(), ['a-drums', 'a-guitar', 'a-piano'])
	})

	it('n’ouvre aucun contexte ni requête tant que play() n’est pas appelé', () => {
		const { requested } = setup()
		assert.equal(FakeContext.all.length, 0)
		assert.equal(requested.length, 0)
	})
})

describe('moteur audio : contexte débloqué', () => {
	it('réutilise le contexte débloqué : un seul AudioContext au total', async () => {
		unlockAudio()
		const { engine } = setup()
		assert.equal(await engine.play(), true)
		assert.equal(FakeContext.all.length, 1)
		assert.ok(ctx().log.includes('resume'))
		assert.equal(ctx().sources.length, 5)
	})

	it('sans déblocage, crée son propre contexte', async () => {
		const { engine } = setup()
		await engine.play()
		assert.equal(FakeContext.all.length, 1)
	})

	it('après dispose, un nouveau unlockAudio recrée un contexte', async () => {
		unlockAudio()
		const { engine } = setup()
		await engine.play()
		engine.dispose()
		unlockAudio()
		assert.equal(FakeContext.all.length, 2)
		assert.notEqual(FakeContext.all[1]?.state, 'closed')
	})

	it('unlockAudio est idempotent et sans AudioContext ne lève pas', () => {
		unlockAudio()
		unlockAudio()
		assert.equal(FakeContext.all.length, 1)
		releaseAudio()
		delete g.AudioContext
		assert.doesNotThrow(unlockAudio)
	})

	it('sans AudioContext, play() résout false au lieu de lever', async () => {
		delete g.AudioContext
		const { engine, requested } = setup()
		assert.equal(await engine.play(), false)
		assert.equal(requested.length, 0)
	})
})

describe('moteur audio : profils', () => {
	it('setProfile planifie une rampe de fade.profile secondes depuis la valeur courante', async () => {
		const { engine } = setup()
		await engine.play()
		const c = ctx()
		c.currentTime = 20
		const layerGains = c.gains.filter((n) => c.sources.some((s) => s.outputs[0] === n))
		const before = layerGains.map((n) => n.gain.value)
		engine.setProfile('complicity')
		assert.ok(fade.profile >= 5 && fade.profile <= 8)
		layerGains.forEach((n, i) => {
			const ramp = n.gain.ofType('ramp').find((e) => e.time > c.currentTime)
			assert.ok(ramp)
			assert.equal(ramp.time - c.currentTime, fade.profile)
			const anchors = n.gain.ofType('set').filter((e) => e.time >= c.currentTime)
			assert.deepEqual(
				anchors.map((e) => e.value),
				[before[i]],
			)
			assert.equal(ramp.value, profiles.complicity[i])
		})
	})

	it('deux setProfile rapprochés annulent la rampe précédente et repartent de la valeur courante', async () => {
		const { engine } = setup()
		await engine.play()
		const c = ctx()
		c.currentTime = 20
		const piano = c.gains.find((n) => c.sources[0]?.outputs[0] === n)
		assert.ok(piano)
		engine.setProfile('complicity')
		c.currentTime = 22
		const mid = piano.gain.value
		engine.setProfile('tenderness')
		const live = piano.gain.events.filter((e) => e.time >= 22)
		assert.equal(live[0]?.type, 'cancel')
		const sets = live.filter((e) => e.type === 'set')
		assert.deepEqual(
			sets.map((e) => e.value),
			[mid],
		)
		const ramps = live.filter((e) => e.type === 'ramp')
		assert.equal(ramps.length, 1)
		assert.equal(ramps[0]?.time, 22 + fade.profile)
	})
})

describe('moteur audio : pause et reprise', () => {
	it('pause() ramène le master à 0 puis suspend ; play() reprend sans recréer les sources', async () => {
		const { engine } = setup()
		await engine.play()
		const c = ctx()
		const master = c.gains.find((n) => n.outputs.includes(c.compressors[0] as FakeNode)) as FakeGain
		assert.ok(master.gain.ofType('ramp').at(-1)?.value === 0.25)
		const startsBefore = c.sources.map((s) => s.starts.length)

		engine.pause()
		assert.equal(master.gain.ofType('ramp').at(-1)?.value, 0)
		assert.equal(c.state, 'running')
		mock.timers.tick(fade.pause * 1000 + 60)
		assert.equal(c.state, 'suspended')

		await engine.play()
		assert.equal(c.state, 'running')
		assert.equal(master.gain.ofType('ramp').at(-1)?.value, 0.25)
		assert.equal(FakeContext.all.length, 1)
		assert.equal(c.sources.length, 5)
		assert.deepEqual(
			c.sources.map((s) => s.starts.length),
			startsBefore,
		)
		assert.ok(c.sources.every((s) => s.stops === 0))
	})

	it('play() juste après pause() annule la suspension planifiée', async () => {
		const { engine } = setup()
		await engine.play()
		const c = ctx()
		engine.pause()
		await engine.play()
		mock.timers.tick(5000)
		assert.equal(c.state, 'running')
	})

	it('onglet masqué : silence puis suspension ; visible : reprise', async () => {
		const { engine } = setup()
		await engine.play()
		const c = ctx()
		doc.hidden = true
		doc.listeners.get('visibilitychange')?.()
		mock.timers.tick(fade.pause * 1000 + 60)
		assert.equal(c.state, 'suspended')
		assert.equal(engine.running, false)
		doc.hidden = false
		doc.listeners.get('visibilitychange')?.()
		assert.equal(c.state, 'running')
		assert.equal(engine.running, true)
	})
})

describe('moteur audio : échecs de chargement', () => {
	it('ignore un stem en échec, les autres jouent', async () => {
		const { engine } = setup({ fail: ['a-drums'] })
		assert.equal(await engine.play(), true)
		assert.equal(ctx().sources.length, 4)
	})

	it('tous les stems en échec + repli : le mixage est joué en couche unique à gain 1', async () => {
		const { engine, requested } = setup({
			fail: stems.map((s) => s.assetId),
			fallback: { id: 'mix', assetId: 'a-mix' },
		})
		assert.equal(await engine.play(), true)
		assert.equal(requested.at(-1), 'a-mix')
		const c = ctx()
		assert.equal(c.sources.length, 1)
		const gain = c.sources[0]?.outputs[0] as FakeGain
		assert.equal(gain.gain.ofType('ramp').at(-1)?.value, 1)
	})

	it('tous en échec sans repli : play() résout false', async () => {
		const { engine } = setup({ fail: stems.map((s) => s.assetId) })
		assert.equal(await engine.play(), false)
		assert.equal(ctx().sources.length, 0)
	})
})

describe('moteur audio : dispose', () => {
	it('arrête les sources et ferme le contexte', async () => {
		const { engine } = setup()
		await engine.play()
		engine.dispose()
		const c = ctx()
		assert.ok(c.sources.every((s) => s.stops === 1))
		assert.ok(c.log.includes('close'))
		assert.equal(doc.listeners.size, 0)
	})

	it('play() après dispose ne crée rien et résout false', async () => {
		const { engine } = setup()
		engine.dispose()
		assert.equal(await engine.play(), false)
		assert.equal(FakeContext.all.length, 0)
	})
})
