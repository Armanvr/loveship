import type { RefObject } from 'preact'
import { useLayoutEffect } from 'preact/hooks'
import { gsap, NO_PREFERENCE, ScrollTrigger } from '../animations/motion'
import { distance, duration, ease, REVEAL_START, washReach } from '../animations/params'

/**
 * Révélation « encre sur papier » des éléments `[data-ink]` du conteneur (et des aquarelles `[data-wash]`), au défilement.
 * Le contenu est lisible par défaut : l'état masqué n'est posé que par GSAP, une fois prêt, et jamais en
 * prefers-reduced-motion. `once` : ce qui est découvert ne disparaît jamais, même en remontant.
 */
export function useInkReveal(container: RefObject<HTMLElement | null>) {
	useLayoutEffect(() => {
		const root = container.current
		if (!root) return
		// Une feuille modale défile elle-même : ses déclencheurs écoutent son défilement, pas celui de la page.
		const scroller = root.closest('dialog') ?? window
		const mm = gsap.matchMedia()
		mm.add(NO_PREFERENCE, () => {
			// Aquarelle : une tache s'étend depuis le centre (variable CSS du masque, index.css) + léger glissement.
			for (const element of root.querySelectorAll<HTMLElement>('[data-wash]')) {
				gsap.fromTo(
					element,
					{ opacity: 0, y: distance.wash, '--wash-r': washReach.from },
					{
						opacity: 1,
						y: 0,
						'--wash-r': washReach.to,
						duration: duration.wash,
						ease: ease.wash,
						clearProps: 'opacity,transform,--wash-r',
						scrollTrigger: { trigger: element, scroller, start: REVEAL_START, once: true },
					},
				)
			}
			for (const element of root.querySelectorAll<HTMLElement>('[data-ink]')) {
				gsap.fromTo(
					element,
					{ opacity: 0, y: distance.reveal, filter: `blur(${distance.blur}px)` },
					{
						opacity: 1,
						y: 0,
						filter: 'blur(0px)',
						duration: duration.reveal,
						ease: ease.ink,
						clearProps: 'filter,transform,opacity',
						scrollTrigger: { trigger: element, scroller, start: REVEAL_START, once: true },
					},
				)
			}
		})
		return () => {
			mm.revert()
			ScrollTrigger.refresh()
		}
	}, [container])
}
