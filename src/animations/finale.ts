// Timelines de la fin de l'expérience : conclusion florale, bouquet -> carte, révélation de la carte.
// Uniquement transform, opacity, variables CSS des masques (finale.css) et stroke-dashoffset.
// Créées dans un gsap.context() par les composants (revert au démontage).
import { FLOWERS, FRONT, headOrigin, poseTween, THREAD, TIMING, toPercentX, toPercentY } from '../config/finale.ts'
import { gsap } from './motion'
import { ease, washReach } from './params'

const part = (root: Element, name: string) => root.querySelector<HTMLElement>(`[data-part="${name}"]`)
const stageOf = (art: Element) => art.parentElement

/**
 * Six temps : apparition séparée, rapprochement tête contre tête, front qui bascule vers le bouquet peint, fil doré,
 * suite du front, fil effacé. Met en pause, au départ ; seule bouquet.png reste à la fin.
 */
export function bouquetTimeline(art: HTMLElement, mobile: boolean, onDone: () => void) {
	const thread = part(art, 'thread')
	const paths = thread ? [...thread.querySelectorAll('path')] : []
	const image = (name: string) => part(art, name)?.querySelector('img') ?? null
	const soft = toPercentY(FRONT.soft)
	const { appear, approach, front } = TIMING

	// Départ : bouquet masqué sous un front au-dessus de tout, fleurs isolées visibles mais encore invisibles (masque de révélation).
	gsap.set(art, { '--soft': soft, '--front': -soft })
	gsap.set(stageOf(art), { '--glow': 0 })
	gsap.set(paths, { autoAlpha: 0, strokeDashoffset: 1 }) // pathLength et dasharray valent 1 dans le SVG

	const timeline = gsap.timeline({ id: 'finale', paused: true, defaults: { ease: ease.paper }, onComplete: onDone })

	for (const [index, name] of (['lily', 'gerbera'] as const).entries()) {
		const flower = FLOWERS[name]
		const start = mobile ? flower.startMobile : flower.start
		const from = poseTween(flower, start)
		const at = index * appear.stagger
		gsap.set(part(art, name), { '--rx': toPercentX(start.at[0]), '--ry': toPercentY(start.at[1]) })
		gsap.set(image(name), { transformOrigin: headOrigin(flower), ...from })
		timeline
			.fromTo(
				part(art, name),
				{ '--reveal': washReach.from, opacity: 0 },
				{ '--reveal': washReach.to, opacity: 1, duration: appear.duration, ease: ease.wash },
				at,
			)
			.fromTo(
				image(name),
				{ yPercent: from.yPercent + toPercentY(appear.rise) },
				{ yPercent: from.yPercent, duration: appear.duration, ease: appear.ease },
				at,
			)
	}

	// Rapprochement : mêmes durée et courbe pour les deux, aucune fleur ne mène l'autre.
	timeline.addLabel('approach', `>${TIMING.breath}`)
	for (const name of ['lily', 'gerbera'] as const) {
		const end = poseTween(FLOWERS[name], FLOWERS[name].end)
		timeline.to(image(name), { ...end, duration: approach.duration, ease: approach.ease }, 'approach')
	}

	// Le front descend jusqu'au-dessus du nœud : le bouquet peint se découvre, les fleurs isolées s'effacent au même front.
	timeline
		.addLabel('joined', '>')
		.to(
			art,
			{ '--front': toPercentY(FRONT.hold - FRONT.soft), duration: front.sweep, ease: front.ease },
			`joined+=${front.pause}`,
		)
		.to(
			part(art, 'isolated'),
			{ opacity: 0, duration: front.stubs, ease: ease.soft },
			`joined+=${front.pause + front.sweep - front.stubs}`,
		)
		.to(
			stageOf(art),
			{ '--glow': TIMING.glow.to, duration: front.sweep + front.resume, ease: TIMING.glow.ease },
			'joined',
		)

	// Fil doré : seuls les passages devant les tiges ; le front reprend sous lui, le fil peint apparaît sous le SVG déjà tracé.
	timeline.addLabel('thread', `joined+=${front.pause + front.sweep}`)
	THREAD.segments.forEach((segment, index) => {
		const at = `thread+=${segment.at}`
		timeline
			.set(paths[index], { autoAlpha: 1 }, at)
			.to(paths[index], { strokeDashoffset: 0, duration: segment.duration, ease: TIMING.thread.ease }, at)
	})
	timeline
		.to(art, { '--front': 100 + soft, duration: front.resume, ease: front.ease }, `thread+=${front.resumeAt}`)
		.to(thread, { opacity: 0, duration: TIMING.thread.fade, ease: ease.soft }, `thread+=${TIMING.thread.fadeAt}`)

	// Fin : plus que bouquet.png, sans masque ni calque superflu.
	return timeline
		.set(part(art, 'isolated'), { display: 'none' })
		.set(thread, { display: 'none' })
		.set(part(art, 'whole'), { maskImage: 'none' })
}

/** Mouvement réduit : le bouquet se fond, sans chorégraphie. Même contrat que `bouquetTimeline`. */
export function bouquetFade(art: HTMLElement, onDone: () => void) {
	const whole = part(art, 'whole')
	gsap.set(whole, { opacity: 0 })
	return gsap
		.timeline({ id: 'finale', paused: true, onComplete: onDone })
		.to(whole, { opacity: 1, duration: TIMING.reduced.fade, ease: ease.soft })
}

/** Le bouquet quitte sa pose de scène (centrée, agrandie, par CSS) pour sa place sur la carte ; le halo s'éteint. */
export function morphToCard(art: Element) {
	const { morph, delay, glowFade } = TIMING.card
	return gsap
		.timeline({ defaults: { ease: ease.paper } })
		.to(art, { x: 0, y: 0, scale: 1, duration: morph, delay })
		.to(stageOf(art), { '--glow': 0, duration: glowFade }, 0)
}

/** La carte se découvre sous le bouquet : le papier d'abord, puis les lignes de texte. */
export function revealKeepsake(card: Element) {
	const { morph, delay } = TIMING.card
	const paper = card.querySelector('[data-part="paper"]')
	const lines = card.querySelectorAll('[data-part="text"]')
	const actions = card.parentElement?.querySelector('.keepsake-actions') ?? null
	return gsap
		.timeline({ defaults: { ease: ease.ink } })
		.fromTo(paper, { opacity: 0 }, { opacity: 1, duration: morph * 0.8, ease: ease.paper }, delay * 0.5)
		.fromTo(lines, { opacity: 0 }, { opacity: 1, duration: 1.2, stagger: 0.3 }, delay + morph * 0.7)
		.fromTo(actions, { opacity: 0 }, { opacity: 1, duration: 1.2 }, '>')
}
