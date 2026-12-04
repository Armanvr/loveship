import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { bouquetFade, bouquetTimeline, morphToCard } from '../../animations/finale'
import { gsap, prefersReducedMotion, ScrollTrigger } from '../../animations/motion'
import { bouquetCopy } from '../../config'
import { COMP, MOBILE_QUERY, THREAD } from '../../config/finale'
import { useContent } from '../../contexts/content'
import { useExperience } from '../../features/experience/context'
import { isAtLeast } from '../../features/experience/reducer'
import { keepsakeLayout, stageVars } from '../../lib/keepsake-layout'
import '../../styles/finale.css'

const vars = stageVars()
const { bouquet: place } = keepsakeLayout(100, { recipient: '', sender: '', dateLabel: '' })

/** URL des trois aquarelles : les deux fleurs isolées et le bouquet lié (même cadre 1024 x 1536). */
export interface BouquetImages {
	lily: string
	gerbera: string
	bouquet: string
}

/**
 * Conclusion florale : une seule timeline, jouée une fois quand la scène est atteinte ET que les trois images sont
 * décodées, puis plus aucun mouvement. Le défilement n'est jamais bloqué ni piloté.
 */
export function Bouquet({ images }: { images: BouquetImages }) {
	const { bouquet } = useContent()
	const { state, send } = useExperience()
	const art = useRef<HTMLDivElement>(null)
	const toCard = isAtLeast(state, 'KEEPSAKE')

	useLayoutEffect(() => {
		const root = art.current
		if (!root) return
		let alive = true
		const context = gsap.context(() => {
			const done = () => send({ type: 'BOUQUET_COMPLETED' })
			const timeline = prefersReducedMotion()
				? bouquetFade(root, done)
				: bouquetTimeline(root, window.matchMedia(MOBILE_QUERY).matches, done)

			let reached = false
			let decoded: boolean[] | null = null // une entrée par image : true si chargée et décodée
			let started = false
			const start = () => {
				if (started || !reached || !decoded) return
				started = true
				if (decoded.every(Boolean)) return void timeline.play()
				// Une image manque : on montre le meilleur état final possible (le bouquet, sinon les fleurs jointes) sans bloquer le parcours.
				timeline.seek(decoded[0] ? timeline.duration() : (timeline.labels.joined ?? timeline.duration()), true)
				done()
			}

			// Pas de pin, pas de scrub, pas de délai : le déclencheur ne fait que lancer la lecture.
			ScrollTrigger.create({
				trigger: root,
				start: 'top 60%',
				once: true,
				onEnter: () => {
					reached = true
					start()
				},
			})
			const sources = [...root.querySelectorAll('img')] // bouquet d'abord : voir `decoded[0]`
			Promise.all(
				sources.map((image) =>
					image.decode().then(
						() => true,
						() => false,
					),
				),
			).then((results) => {
				if (!alive) return
				decoded = results
				start()
			})
		}, root)
		return () => {
			alive = false
			context.revert()
		}
	}, [send])

	// La carte se monte : le bouquet glisse de sa pose de scène vers sa place à gauche de la carte.
	useEffect(() => {
		if (!toCard || prefersReducedMotion() || !art.current) return
		const root = art.current
		const context = gsap.context(() => void morphToCard(root), root)
		return () => context.revert()
	}, [toCard])

	const label = `${bouquet.lily.alt} ${bouquet.gerbera.alt} ${bouquetCopy.scene}`
	return (
		<section id='bouquet' class='finale-frame bouquet' style={vars}>
			<div class='finale-stage'>
				<div
					ref={art}
					class='bouquet-art'
					role='img'
					aria-label={label}
					style={{
						left: `${place.x}cqw`,
						top: `${place.y}cqw`,
						width: `${place.w}cqw`,
						height: `${place.h}cqw`,
					}}
				>
					{/* Du fond vers le dessus : bouquet lié, fleurs isolées (le lys devant le gerbera, comme dans le bouquet), fil. */}
					<div data-part='whole' class='bouquet-layer'>
						<img src={images.bouquet} alt='' draggable={false} />
					</div>
					<div data-part='isolated' class='bouquet-layer'>
						<div data-part='gerbera' class='bouquet-layer'>
							<img src={images.gerbera} alt='' draggable={false} />
						</div>
						<div data-part='lily' class='bouquet-layer'>
							<img src={images.lily} alt='' draggable={false} />
						</div>
					</div>
					<svg
						data-part='thread'
						class='bouquet-layer'
						viewBox={`0 0 ${COMP.w} ${COMP.h}`}
						aria-hidden='true'
					>
						{THREAD.segments.map((segment) => (
							<path
								key={segment.d}
								d={segment.d}
								fill='none'
								stroke={THREAD.color}
								stroke-width={THREAD.width}
								stroke-linecap='round'
								stroke-linejoin='round'
								pathLength='1'
								stroke-dasharray='1'
								stroke-dashoffset='1'
							/>
						))}
					</svg>
				</div>
			</div>
		</section>
	)
}
