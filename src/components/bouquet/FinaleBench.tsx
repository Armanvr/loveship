// Banc d'essai de la conclusion florale et de la carte : `?finale-bench`, développement uniquement (cf. main.tsx).
// Sans authentification : contenu factice, images servies par Vite depuis assets/flowers/.
import { useEffect, useState } from 'preact/hooks'
import { gsap } from '../../animations/motion'
import { ContentContext } from '../../contexts/content'
import { ExperienceProvider, useExperience } from '../../features/experience/context'
import type { LoveshipContent } from '../../types/content.ts'
import { Keepsake } from '../keepsake/Keepsake'
import { Bouquet } from './Bouquet'

const IMAGES = {
	lily: '/assets/flowers/lys.png',
	gerbera: '/assets/flowers/gerbera.png',
	bouquet: '/assets/flowers/bouquet.png',
}

const flower = (alt: string) => ({ assetId: 'banc', alt })
const CONTENT: LoveshipContent = {
	placeholder: true,
	recipient: 'Victoria',
	sender: 'Arman',
	anniversaryDate: '06 décembre 2026',
	authentication: { subtitle: '' },
	introduction: { envelopeText: '' },
	letter: [],
	transition: { content: '' },
	promise: { envelopeText: '', content: '', signature: '' },
	bouquet: { lily: flower('Un lys blanc.'), gerbera: flower('Un gerbera rose.'), final: flower('Le bouquet.') },
	audio: { layers: [] },
}

// L'export de la carte charge le bouquet par /api/assets/... (protégé) : on le redirige vers le fichier local.
const realFetch = window.fetch.bind(window)
window.fetch = (input, init) =>
	typeof input === 'string' && input.startsWith('/api/assets/')
		? realFetch(IMAGES.bouquet, init)
		: realFetch(input, init)

// Pour figer un instant depuis la console : gsap.getById('finale').pause().time(6)
Object.assign(window, { gsap })

/** Comme le parcours réel : <Bouquet /> est monté à l'étape BOUQUET, atteinte à la fin de la promesse. */
function Boot() {
	const { send } = useExperience()
	useEffect(() => send({ type: 'PROMISE_END_REACHED' }), [send])
	return null
}

export function FinaleBench() {
	const [run, setRun] = useState(0)
	return (
		<ContentContext.Provider value={CONTENT}>
			<ExperienceProvider key={run}>
				<Boot />
				<button
					type='button'
					class='text-action'
					style={{ position: 'fixed', top: '1rem', right: '1rem', zIndex: 50 }}
					onClick={() => {
						window.scrollTo(0, 0)
						setRun(run + 1)
					}}
				>
					Rejouer
				</button>
				<main>
					{/* Un peu d'espace au-dessus : la scène se déclenche en l'atteignant au défilement, comme dans le parcours. */}
					<div style={{ height: '70svh' }} aria-hidden='true' />
					<Bouquet images={IMAGES} />
					<Keepsake />
				</main>
			</ExperienceProvider>
		</ContentContext.Provider>
	)
}
