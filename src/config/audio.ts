// Réglages de la musique : seul endroit à ajuster pour mixer.
// Types uniquement importés (testable avec node:test, sans DOM).
import type { Step } from '../features/experience/reducer.ts'
import type { AudioLayerId, Mood } from '../types/content.ts'

/** Ordre des pistes dans les profils ci-dessous. */
export const STEMS = ['piano', 'guitar', 'drums', 'bass', 'other'] as const satisfies readonly AudioLayerId[]

/** Gain de chaque stem (0 à 1), dans l'ordre de STEMS, selon le profil. Valeurs PROVISOIRES, à régler à l'oreille. */
export const profiles = {
	introduction: [1, 0, 0, 0, 0],
	complicity: [1, 0.85, 0.55, 0.6, 0.35],
	tenderness: [1, 0.65, 0.2, 0.45, 0.8],
	secondEnvelope: [1, 0.2, 0, 0.2, 0.35],
	promise: [1, 0.25, 0, 0.4, 0.9],
	bouquet: [1, 0.65, 0.3, 0.65, 1],
} as const satisfies Record<string, readonly number[]>

export type MixProfile = keyof typeof profiles

/** Profil de chaque étape, sauf LETTER qui suit l'ambiance (Mood) du moment. */
export const stepProfile: Record<Exclude<Step, 'LETTER'>, MixProfile> = {
	INTRODUCTION: 'introduction',
	SECOND_ENVELOPE: 'secondEnvelope',
	PROMISE: 'promise',
	BOUQUET: 'bouquet',
	KEEPSAKE: 'bouquet',
}

/** Profil pendant l'étape LETTER. */
export const moodProfile: Record<Mood, MixProfile> = {
	playful: 'complicity',
	tender: 'tenderness',
	intimate: 'tenderness',
	admiring: 'tenderness',
	luminous: 'tenderness',
}

/** Durées de fondu en secondes. */
export const fade = {
	/** Entrée des couches au démarrage. */
	start: 4,
	/** Passage d'un profil au suivant : long (entre 5 et 8 s) pour ne jamais s'entendre comme un changement. */
	profile: 6,
	/** Coupure (pause, onglet masqué) et reprise. */
	pause: 0.6,
	resume: 0.8,
	/** Réglage du volume. */
	volume: 0.15,
} as const

/** Durée exacte de la pièce, et donc de la boucle. */
export const LOOP_SECONDS = 240

/** Amorce AAC (2112 échantillons à 44,1 kHz) que certains décodeurs ne retirent pas. */
export const AAC_PRIMING_SECONDS = 2112 / 44100

/** Limiteur de sécurité (DynamicsCompressorNode) : la somme des stems ne dépasse pas −0,2 dBFS. */
export const limiter = { threshold: -1, knee: 0, ratio: 20, attack: 0.003, release: 0.25 } as const

export const DEFAULT_VOLUME = 0.6

/** Délai d'inactivité avant de ranger le réglage de volume révélé au toucher. */
export const VOLUME_PANEL_MS = 4000
