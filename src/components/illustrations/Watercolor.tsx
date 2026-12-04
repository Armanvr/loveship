import { ScrollTrigger } from '../../animations/motion'
import { assetSrcSet, assetUrl } from '../../lib/api'

interface WatercolorProps {
	assetId: string
	alt: string
	width?: number
	height?: number
	widths?: number[]
}

/**
 * Aquarelle : bords fondus dans l'ivoire par un masque (index.css), plus large que la colonne sur ordinateur.
 * Les dimensions intrinsèques réservent la hauteur avant le chargement : aucun recalcul des seuils de révélation.
 */
export function Watercolor({ assetId, alt, width, height, widths }: WatercolorProps) {
	return (
		<figure class='wash' data-wash>
			<img
				src={assetUrl(assetId)}
				srcSet={assetSrcSet(assetId, width, widths)}
				sizes='(min-width: 48rem) min(60rem, 100vw - 4rem), 100vw'
				alt={alt}
				width={width}
				height={height}
				loading='lazy'
				decoding='async'
				// Sans dimensions dans le contenu, la hauteur n'apparaît qu'au chargement : recalcule les seuils.
				onLoad={width && height ? undefined : () => ScrollTrigger.refresh()}
			/>
		</figure>
	)
}
