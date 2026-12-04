// Réglages de la conclusion florale : tout ce qui se règle à l'œil est ici, rien d'autre ailleurs.
// Repère de composition 1024 x 1536 (px), commun à lys.png, gerbera.png et bouquet.png ; fonctions pures, sans DOM.

export const COMP = { w: 1024, h: 1536 } as const
export const BOUQUET_ASPECT = COMP.w / COMP.h

/** Même seuil que le @media de finale.css (--scene-k) : les réglages « mobile » ci-dessous s'appliquent en dessous. */
export const MOBILE_QUERY = '(max-width: 40rem)'

type Point = readonly [x: number, y: number]

/** Où atterrit la tête de la fleur dans la composition, avec son échelle et son inclinaison (degrés, sens horaire). */
export interface Pose {
	at: Point
	scale: number
	rotation: number
}

export interface FlowerSpec {
	/** Centre de la tête dans l'image isolée : point fixe de l'échelle et de la rotation. */
	head: Point
	start: Pose
	startMobile: Pose
	/** Recalage sur la tête du bouquet.png (mesuré par corrélation d'image, vérifié en superposition). */
	end: Pose
}

// Les pieds des tiges isolées descendent en parallèle et ne coïncideront jamais avec ceux du bouquet : seules les têtes
// sont recalées, la bascule se fait sous le front (voir `front`).
export const FLOWERS = {
	lily: {
		head: [490, 330],
		start: { at: [272, 400], scale: 0.7, rotation: 3 },
		startMobile: { at: [256, 410], scale: 0.66, rotation: 3 },
		end: { at: [366, 300], scale: 0.94, rotation: -6 },
	},
	gerbera: {
		head: [480, 355],
		start: { at: [760, 420], scale: 0.6, rotation: -4 },
		startMobile: { at: [768, 430], scale: 0.57, rotation: -4 },
		end: { at: [662, 553], scale: 0.8, rotation: 12 },
	},
} as const satisfies Record<string, FlowerSpec>

/** Nœud du bouquet.png : le front s'arrête au-dessus, le fil se trace autour. */
export const KNOT: Point = [486, 1024]

/** Front doux de bascule (px de composition) : `soft` = demi-largeur du dégradé, `hold` = bas du dégradé à l'arrêt. */
export const FRONT = { soft: 45, hold: 975 } as const

export interface ThreadSegment {
	/** Tracé dans le repère de la composition, calé sur le fil peint de bouquet.png. */
	d: string
	/** Début (s, depuis le début du tracé) et durée. */
	at: number
	duration: number
}

// Seuls les passages devant les tiges sont tracés : le fil repasse derrière entre la fin de `low` et le haut de `wrapA`.
export const THREAD = {
	color: '#d4ae5f',
	width: 4.6, // un peu plus que le fil peint (≈ 4,5) pour le recouvrir sans doublon visible
	segments: [
		{
			d: 'M445 959C445 961 444 967 444 972C444 977 442 983 444 987C446 991 451 994 454 997C457 1000 459 1003 462 1006C465 1009 467 1013 470 1015C474 1017 480 1018 483 1019C486 1020 485 1021 486 1021',
			at: 0,
			duration: 0.8,
		},
		{
			d: 'M444 978C443 981 442 988 442 992C443 996 444 1001 446 1005C448 1008 452 1012 455 1014C459 1016 464 1016 468 1018C472 1020 477 1025 480 1026C483 1028 485 1026 486 1026',
			at: 0.3,
			duration: 0.7,
		},
		{
			d: 'M484 1028C482 1029 477 1032 474 1035C470 1038 467 1040 464 1043C460 1046 456 1050 453 1053C449 1056 446 1059 443 1062C440 1065 437 1069 434 1072C432 1076 429 1079 428 1083C426 1087 425 1093 425 1096C424 1099 425 1099 425 1100',
			at: 0.9,
			duration: 0.8,
		},
		{
			d: 'M490 1023C492 1023 498 1021 502 1019C506 1017 509 1014 513 1012C517 1011 522 1010 526 1009C530 1008 534 1007 538 1007C542 1006 546 1006 550 1007C553 1008 559 1011 558 1013C558 1016 552 1020 548 1022C545 1024 539 1023 535 1023C531 1024 526 1024 522 1024C517 1024 513 1023 509 1023C505 1023 500 1021 497 1022C494 1022 490 1025 488 1025',
			at: 1.5,
			duration: 1,
		},
		{
			d: 'M489 1031C490 1033 492 1040 494 1044C496 1048 498 1052 501 1055C504 1058 509 1059 512 1062C515 1065 517 1070 521 1073C524 1076 528 1077 531 1080C535 1082 539 1084 543 1086C546 1088 550 1091 553 1093C557 1095 561 1097 565 1099C569 1101 573 1103 577 1105C580 1108 584 1110 587 1113C590 1116 594 1118 597 1121C600 1124 603 1127 606 1130C609 1133 611 1137 613 1141C615 1145 617 1149 618 1153C620 1157 621 1161 621 1165C622 1169 622 1175 622 1177',
			at: 1.8,
			duration: 1.2,
		},
		{
			d: 'M523 1076C523 1078 523 1084 524 1088C524 1092 525 1096 526 1100C527 1105 528 1109 528 1113C528 1118 528 1122 527 1127C527 1131 527 1135 526 1140C525 1144 523 1147 521 1151C519 1155 517 1158 515 1162C512 1165 509 1168 506 1171C504 1174 499 1176 498 1177',
			at: 2.2,
			duration: 0.9,
		},
		// Petit nœud, en dernier : il recouvre la jonction des brins.
		{ d: 'M491 1024a5 5 0 1 1-10 0a5 5 0 1 1 10 0', at: 3, duration: 0.5 },
	],
} as const satisfies { color: string; width: number; segments: ThreadSegment[] }

/** Durées (s), délais et courbes GSAP de chaque phase. */
export const TIMING = {
	appear: { duration: 1.5, stagger: 0.3, rise: 40, ease: 'power2.out' }, // rise : px de composition
	breath: 0.8,
	approach: { duration: 2.8, ease: 'sine.inOut' },
	// Le front descend jusqu'à `hold`, attend la fin du recalage, puis `resume` repart `resumeAt` s après le début du fil.
	// `stubs` : fondu des bas de tiges isolées restés sous le front, achevé quand il s'arrête (sinon ils pendent, détachés).
	front: { pause: 0.2, sweep: 2.4, stubs: 1.4, resume: 3, resumeAt: 0.25, ease: 'sine.inOut' },
	thread: { fadeAt: 3.2, fade: 1.1, ease: 'power1.inOut' }, // fadeAt : s après le début du tracé
	glow: { to: 1, ease: 'sine.inOut' }, // opacité du halo champagne, de l'arrêt du rapprochement à la fin du bouquet
	card: { morph: 2.6, delay: 0.7, glowFade: 1.4 }, // bouquet -> carte ; delay = respiration avant le glissement
	reduced: { fade: 0.9 }, // prefers-reduced-motion : simple fondu du bouquet
} as const

/** Tween GSAP (pourcentages de la composition, donc indépendants de la taille affichée) qui amène la tête sur `pose`. */
export const poseTween = (flower: FlowerSpec, pose: Pose) => ({
	xPercent: ((pose.at[0] - flower.head[0]) / COMP.w) * 100,
	yPercent: ((pose.at[1] - flower.head[1]) / COMP.h) * 100,
	scale: pose.scale,
	rotation: pose.rotation,
})

export const headOrigin = (flower: FlowerSpec) => `${toPercentX(flower.head[0])}% ${toPercentY(flower.head[1])}%`

/** px de composition -> % de la largeur / de la hauteur (unité des variables CSS --front, --soft, --rx, --ry). */
export const toPercentX = (x: number) => (x / COMP.w) * 100
export const toPercentY = (y: number) => (y / COMP.h) * 100
