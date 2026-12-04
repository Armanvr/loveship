import { useState } from 'preact/hooks'
import { ScrollTrigger } from '../../animations/motion'
import { assetSrcSet, assetUrl } from '../../lib/api'

interface PhotographProps {
	assetId: string
	alt: string
	/** Rang du tirage dans la lettre : fixe, sans aléatoire, son côté et sa pose (inclinaison, décalage). */
	index: number
	width?: number
	height?: number
	widths?: number[]
}

// Largeurs d'affichage (index.css : `.print`, `.print[data-portrait]`) ; bureau à partir de 48rem.
const SIZES = '(min-width: 48rem) 30rem, min(26rem, 100vw - 3rem)'
const SIZES_PORTRAIT = '(min-width: 48rem) 17rem, 15rem'

/** Tirage : fine bordure ivoire, ombre légère, ratio d'origine (4/3 par défaut si le contenu n'en donne pas), pas de légende. */
export function Photograph({ assetId, alt, index, width, height, widths }: PhotographProps) {
	const [loaded, setLoaded] = useState(false)
	const portrait = !!width && !!height && height > width
	return (
		<figure
			class='print'
			data-ink
			data-side={index % 2 ? 'right' : 'left'}
			data-pose={index % 3}
			data-portrait={portrait ? '' : undefined}
		>
			<div
				class={loaded ? '' : 'print-frame'}
				style={loaded ? undefined : { aspectRatio: `${width ?? 4} / ${height ?? 3}` }}
			>
				<img
					src={assetUrl(assetId)}
					srcSet={assetSrcSet(assetId, width, widths)}
					sizes={portrait ? SIZES_PORTRAIT : SIZES}
					alt={alt}
					width={width}
					height={height}
					loading='lazy'
					decoding='async'
					onLoad={() => {
						setLoaded(true)
						ScrollTrigger.refresh() // la hauteur a changé : recalcule les seuils de révélation
					}}
				/>
			</div>
		</figure>
	)
}
