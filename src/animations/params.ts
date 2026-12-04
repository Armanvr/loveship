// Paramètres d'animation centralisés : durées (s), eases GSAP, distances (px).
export const duration = {
	reveal: 1.1,
	wash: 2.6, // aquarelle : plus lente que le texte
	flap: 1.1,
	sheet: 1.3,
	handover: 1.6, // enveloppe -> lettre
} as const

export const ease = {
	soft: 'power2.out',
	paper: 'power2.inOut',
	ink: 'sine.out',
	wash: 'power2.inOut',
} as const

export const distance = {
	reveal: 14,
	blur: 2.5,
	wash: 8,
} as const

/** Rayon (en % du rayon jusqu'au coin) de la tache qui révèle l'aquarelle ; `to` reprend la valeur au repos de `.wash` (index.css). */
export const washReach = { from: -30, to: 110 } as const

/** Seuil de déclenchement de la révélation : le bloc apparaît quand son haut atteint ce point du viewport. */
export const REVEAL_START = 'top 88%'
