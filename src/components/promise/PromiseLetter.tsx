import { useLayoutEffect, useRef } from 'preact/hooks'
import { prefersReducedMotion, ScrollTrigger } from '../../animations/motion'
import { ui } from '../../config'
import { useContent } from '../../contexts/content'
import { useExperience } from '../../features/experience/context'
import { isAtLeast } from '../../features/experience/reducer'
import { useInkReveal } from '../../hooks/useInkReveal'
import '../../styles/finale.css'
import { split } from '../letter/Letter'

/**
 * La promesse intime : une feuille opaque en modale. Elle s'ouvre au montage (étape PROMISE), se referme en onglet
 * sur le bord droit (bouton ou Échap) et fait alors démarrer le bouquet. L'onglet la rouvre sans rien relancer.
 */
export function PromiseLetter() {
	const { promise } = useContent()
	const { state, send } = useExperience()
	const root = useRef<HTMLDialogElement>(null)

	// Déclaré avant useInkReveal : la feuille doit être affichée quand GSAP mesure ses paragraphes.
	const open = () => {
		const sheet = root.current
		if (!sheet) return
		sheet.showModal()
		// showModal() donne le focus au bouton de fin et fait défiler jusqu'à lui : on revient au début de la lettre.
		sheet.focus({ preventScroll: true })
		sheet.scrollTop = 0
	}
	useLayoutEffect(open, [])
	useInkReveal(root)

	const close = () => {
		// Fermée (display: none), la feuille n'est plus mesurable : les révélations en attente s'achèvent ici.
		for (const trigger of ScrollTrigger.getAll())
			if (trigger.scroller === root.current) trigger.animation?.progress(1)
		// Seule la première fermeture (étape PROMISE) lance la suite ; une relecture ne fait rien.
		if (isAtLeast(state, 'BOUQUET')) return
		send({ type: 'PROMISE_END_REACHED' })
		// Le bouquet est monté au prochain rendu : on attend la fin du lot de rendu avant de défiler.
		requestAnimationFrame(() =>
			document
				.getElementById('bouquet')
				?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' }),
		)
	}

	return (
		<>
			<dialog
				ref={root}
				id='promesse'
				tabIndex={-1}
				aria-label={promise.envelopeText}
				class='promise'
				onClose={close}
			>
				{split(promise.content).map((paragraph, index) => (
					<p key={index} class='promise-text' data-ink>
						{paragraph}
					</p>
				))}
				<p class='promise-signature' data-ink>
					{promise.signature}
				</p>
				<button type='button' class='text-action promise-close' onClick={() => root.current?.close()}>
					{ui.closePromise}
				</button>
			</dialog>
			<button type='button' class='promise-tab' aria-label={ui.reopenPromise} onClick={open}>
				<svg
					viewBox='0 0 24 24'
					width='20'
					height='20'
					aria-hidden='true'
					fill='none'
					stroke='currentColor'
					stroke-width='1.5'
				>
					<rect x='3' y='6' width='18' height='12' rx='1' />
					<path d='m3 7 9 6 9-6' />
				</svg>
			</button>
		</>
	)
}
