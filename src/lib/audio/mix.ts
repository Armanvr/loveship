// Décisions pures du moteur audio : aucun import navigateur, testable avec node:test.
import {
	AAC_PRIMING_SECONDS,
	LOOP_SECONDS,
	type MixProfile,
	moodProfile,
	profiles,
	STEMS,
	stepProfile,
} from '../../config/audio.ts'
import type { Step } from '../../features/experience/reducer.ts'
import type { AudioLayerId, LoveshipContent, Mood } from '../../types/content.ts'

export interface LayerSource {
	/** 'mix' : la couche unique du repli (somme des stems). */
	id: AudioLayerId | 'mix'
	assetId: string
}

type Audio = LoveshipContent['audio']

const clamp01 = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0)

/** Sans couche ni repli, aucun contrôle, aucun contexte audio, aucune requête. */
export const hasMusic = (audio: Audio) => audio.layers.length > 0 || !!audio.fallback

/** Une seule source par couche (la première l'emporte) : deux sources de même id se doubleraient. */
export const uniqueLayers = (layers: readonly LayerSource[]) =>
	layers.filter((layer, i) => layers.findIndex((other) => other.id === layer.id) === i)

/** Gain de chaque couche présente pour un profil. Les couches absentes du contenu ne figurent pas. */
export function layerGains(
	profile: MixProfile,
	layerIds: readonly (AudioLayerId | 'mix')[],
	table: Record<MixProfile, readonly number[]> = profiles,
): Partial<Record<AudioLayerId | 'mix', number>> {
	return Object.fromEntries(
		layerIds.map((id) => [id, id === 'mix' ? 1 : clamp01(table[profile][STEMS.indexOf(id)] ?? 0)]),
	)
}

/** Profil de mixage selon la progression : l'étape, et pendant LETTER l'ambiance. */
export const profileFor = (step: Step, mood: Mood): MixProfile =>
	step === 'LETTER' ? moodProfile[mood] : stepProfile[step]

/** Bornes de boucle en secondes : saute l'amorce AAC quand le décodeur ne l'a pas retirée. */
export function loopPoints(bufferDuration: number) {
	if (bufferDuration < LOOP_SECONDS) return { start: 0, end: bufferDuration }
	const start = bufferDuration >= LOOP_SECONDS + AAC_PRIMING_SECONDS ? AAC_PRIMING_SECONDS : 0
	return { start, end: start + LOOP_SECONDS }
}

/** Les cinq stems, ou le mixage unique quand la mémoire est limitée (ou qu'il n'y a que lui). */
export function pickLayers(audio: Audio, constrained: boolean): LayerSource[] {
	const stems = uniqueLayers(audio.layers)
	const mixLayer: LayerSource[] = audio.fallback ? [{ id: 'mix', assetId: audio.fallback.assetId }] : []
	return (constrained || stems.length === 0) && mixLayer.length > 0 ? mixLayer : stems
}

/**
 * Cinq stems décodés ≈ 450 Mo : trop pour iOS et les téléphones modestes.
 * shortcut: détection par famille d'appareil faute d'API mémoire sur Safari, à revoir si une mesure réelle devient possible.
 */
export const isMemoryConstrained = (env: { deviceMemory?: number; userAgent: string; maxTouchPoints: number }) =>
	/iPhone|iPad|iPod/.test(env.userAgent) ||
	(env.userAgent.includes('Macintosh') && env.maxTouchPoints > 1) ||
	(env.deviceMemory !== undefined ? env.deviceMemory <= 4 : env.userAgent.includes('Android'))

/** Volume général perçu : courbe quadratique, plus fine dans les bas niveaux qu'un gain linéaire. */
export const masterGain = (volume: number) => clamp01(volume) ** 2

/** Gain maître visé : silence tant que la lecture est en pause ou l'onglet masqué. */
export const masterTarget = (volume: number, playing: boolean, hidden: boolean) =>
	playing && !hidden ? masterGain(volume) : 0

/** Volume restitué par le réglage (0 à 1) ; une préférence absente ou invalide vaut le défaut. */
export const resolveVolume = (stored: number | null, fallback: number) => clamp01(stored ?? fallback)
