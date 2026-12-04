// Moteur Web Audio : couches synchronisées sur une même horloge, fondus par rampes, pause/reprise.
// Indépendant de Preact et du contenu : les buffers viennent d'une source injectable (`loadBuffer`).

import { fade, limiter, type MixProfile } from '../../config/audio.ts'
import { assetUrl } from '../api.ts'
import { type LayerSource, layerGains, loopPoints, masterTarget, uniqueLayers } from './mix.ts'

/** Fournit le buffer décodé d'une couche. Peut rejeter : la couche est alors ignorée. */
export type LoadBuffer = (assetId: string, context: AudioContext) => Promise<AudioBuffer>

const fetchBuffer: LoadBuffer = async (assetId, context) => {
	const response = await fetch(assetUrl(assetId), { credentials: 'same-origin' })
	if (!response.ok) throw new Error(`HTTP ${response.status}`)
	return context.decodeAudioData(await response.arrayBuffer())
}

// Contexte partagé, débloqué dans un geste (envoi du mot de passe) avant que le moteur n'existe.
let shared: AudioContext | undefined

function newContext() {
	const context = new AudioContext({ latencyHint: 'playback' })
	// iOS : sans cela le commutateur silencieux coupe le Web Audio.
	const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
	if (session) session.type = 'playback'
	return context
}

/** À appeler de façon synchrone dans un geste : crée (une fois) et reprend le contexte. Ni requête ni son. Ne lève jamais. */
export function unlockAudio() {
	try {
		if (!shared || shared.state === 'closed') shared = newContext()
		shared.resume().catch(() => {})
	} catch {
		// pas d'audio : le site reste utilisable
	}
}

/** Ferme le contexte débloqué si personne ne s'en sert (contenu sans musique). */
export function releaseAudio() {
	shared?.close().catch(() => {})
	shared = undefined
}

export interface AudioEngine {
	/** À appeler dans un geste de l'utilisatrice (autoplay). Idempotent. false : aucune couche n'a pu être chargée. */
	play(): Promise<boolean>
	pause(): void
	setProfile(profile: MixProfile): void
	/** Volume général de 0 à 1. */
	setVolume(volume: number): void
	/** Vrai quand le contexte tourne réellement (faux tant qu'un geste manque). */
	readonly running: boolean
	dispose(): void
}

interface Options {
	layers: readonly LayerSource[]
	profile: MixProfile
	volume: number
	loadBuffer?: LoadBuffer
	/** Mixage unique joué quand aucune couche n'a pu être chargée. */
	fallback?: LayerSource
	/** Secondes ajoutées au point de départ (dev : écouter la jointure de boucle). */
	startOffset?: number
}

/** Rampe linéaire depuis la valeur courante : jamais de saut. */
function ramp(param: AudioParam, context: AudioContext, target: number, seconds: number, from = param.value) {
	const now = context.currentTime
	param.cancelScheduledValues(now)
	param.setValueAtTime(from, now)
	param.linearRampToValueAtTime(target, now + seconds)
}

export function createAudioEngine({
	layers: allLayers,
	profile: initialProfile,
	volume: initialVolume,
	loadBuffer = fetchBuffer,
	fallback,
	startOffset = 0,
}: Options): AudioEngine {
	const layers = uniqueLayers(allLayers)
	let profile = initialProfile
	let volume = initialVolume
	let playing = false
	let hidden = document.hidden
	let disposed = false
	let suspendTimer: ReturnType<typeof setTimeout> | undefined

	let context: AudioContext | undefined
	let master: GainNode | undefined
	const gains = new Map<LayerSource['id'], GainNode>()
	const sources: AudioBufferSourceNode[] = []
	let loading: Promise<boolean> | undefined

	/** Aligne le contexte et le gain maître sur l'intention courante (lecture voulue, onglet visible). */
	function sync() {
		if (!context || !master || disposed) return
		clearTimeout(suspendTimer)
		const audible = playing && !hidden
		if (audible) {
			// Sans condition : un suspend() en cours laisse encore `state` à 'running' et la reprise serait perdue.
			context.resume().catch(() => {})
			ramp(master.gain, context, masterTarget(volume, playing, hidden), fade.resume)
		} else {
			ramp(master.gain, context, 0, fade.pause)
			// Suspendre après le fondu : le processeur audio s'arrête vraiment (batterie, onglet masqué).
			suspendTimer = setTimeout(() => context?.suspend().catch(() => {}), fade.pause * 1000 + 50)
		}
	}

	function applyProfile(seconds: number) {
		if (!context) return
		const targets = layerGains(profile, [...gains.keys()])
		for (const [id, gain] of gains) ramp(gain.gain, context, targets[id] ?? 0, seconds)
	}

	function addGain(ctx: AudioContext, id: LayerSource['id']) {
		const gain = ctx.createGain()
		gain.gain.value = 0
		// biome-ignore lint/style/noNonNullAssertion: `master` est posé avant tout chargement
		gain.connect(master!)
		gains.set(id, gain)
	}

	/** Une couche en échec est ignorée : l'expérience continue avec les autres, ou en silence. */
	async function decode(ctx: AudioContext, list: readonly LayerSource[]) {
		const results = await Promise.allSettled(list.map(async (layer) => loadBuffer(layer.assetId, ctx)))
		return list.flatMap((layer, i) => {
			const result = results[i]
			return result?.status === 'fulfilled' ? [{ id: layer.id, buffer: result.value }] : []
		})
	}

	async function load(ctx: AudioContext) {
		let loaded = await decode(ctx, layers)
		if (disposed) return false
		// Repli à l'exécution : aucun stem décodé (mémoire, réseau) -> le mixage unique, s'il n'était pas déjà la couche jouée.
		if (loaded.length === 0 && fallback && layers.every((layer) => layer.assetId !== fallback.assetId)) {
			addGain(ctx, 'mix')
			loaded = await decode(ctx, [{ ...fallback, id: 'mix' }])
			if (disposed) return false
		}
		if (loaded.length === 0) return false

		// Horloge commune : tous les départs sont planifiés au même instant, les boucles tournent ensuite sans dérive.
		const t0 = ctx.currentTime + 0.15
		for (const { id, buffer } of loaded) {
			const source = ctx.createBufferSource()
			source.buffer = buffer
			source.loop = true
			const { start, end } = loopPoints(buffer.duration)
			source.loopStart = start
			source.loopEnd = end
			const gain = gains.get(id)
			if (!gain) continue
			source.connect(gain)
			source.start(t0, start + startOffset)
			sources.push(source)
			// Entrée en fondu depuis le silence, sans toucher aux couches qui échouent.
			ramp(gain.gain, ctx, layerGains(profile, [id])[id] ?? 0, fade.start, 0)
		}
		return true
	}

	function onVisibility() {
		hidden = document.hidden
		sync()
	}
	document.addEventListener('visibilitychange', onVisibility)

	/** Réutilise le contexte débloqué, sinon en crée un (play() dans un geste). */
	function ensureContext() {
		if (!context) {
			context = shared && shared.state !== 'closed' ? shared : newContext()
			master = context.createGain()
			master.gain.value = 0
			// Limiteur de sécurité : la somme des stems est déjà sous 0 dBFS.
			const limiterNode = context.createDynamicsCompressor()
			for (const [name, value] of Object.entries(limiter)) limiterNode[name as keyof typeof limiter].value = value
			master.connect(limiterNode).connect(context.destination)
			for (const { id } of layers) addGain(context, id)
			loading = load(context)
		}
		return context
	}

	return {
		play() {
			playing = true
			if (disposed) return Promise.resolve(false)
			try {
				ensureContext()
			} catch {
				return Promise.resolve(false) // pas d'AudioContext (vieux Safari) : bouton coupé, site intact
			}
			sync()
			// biome-ignore lint/style/noNonNullAssertion: `loading` est posé avec le contexte
			return loading!
		},
		pause() {
			playing = false
			sync()
		},
		setProfile(next) {
			profile = next
			applyProfile(fade.profile)
		},
		setVolume(next) {
			volume = next
			if (context && master && playing && !hidden)
				ramp(master.gain, context, masterTarget(volume, playing, hidden), fade.volume)
		},
		get running() {
			return context?.state === 'running' && playing && !hidden
		},
		dispose() {
			disposed = true
			clearTimeout(suspendTimer)
			document.removeEventListener('visibilitychange', onVisibility)
			for (const source of sources) {
				try {
					source.stop()
					source.disconnect()
				} catch {
					// déjà arrêtée
				}
			}
			if (context === shared) shared = undefined
			context?.close().catch(() => {})
		},
	}
}
