// Usage : npm run optimize-images [-- --upload]   (prérequis : `brew install webp`, qui fournit cwebp et dwebp)
//   assets/<dossier>/<n>.png  ->  private/assets/<id>.webp          pleine résolution d'origine, jamais agrandie
//                             ->  private/assets/<id>@<largeur>.webp variantes réduites, servies par `?w=<largeur>`
//                             ->  private/assets/dimensions.json     id -> dimensions, variantes, boîte des fleurs
// Les originaux ne sont jamais modifiés. Métadonnées supprimées, proportions conservées.
// Chaque sortie est ensuite redécodée et vérifiée (existence, dimensions ; transparence pour les fleurs), sinon exit 1.
// --upload envoie ensuite chaque private/assets/*.webp vers le Blob privé (assets/<nom>). Sans lui : aucun accès réseau.
// Jeton : BLOB_READ_WRITE_TOKEN (chargé depuis .env.local par le script npm).
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { put } from '@vercel/blob'

const OUT = 'private/assets'

type Kind = 'photo' | 'aquarelle' | 'fleur'

// Seul endroit qui connaît les noms physiques des originaux : source -> identifiant -> type.
const MANIFEST: [source: string, id: string, kind: Kind][] = [
	['assets/memories/1.png', 'photo-versailles', 'photo'],
	['assets/memories/2.png', 'photo-velo', 'photo'],
	['assets/memories/3.png', 'photo-londres', 'photo'],
	['assets/memories/4.png', 'photo-bretagne', 'photo'],
	['assets/memories/5.png', 'photo-aujourdhui', 'photo'],
	['assets/memories/6.png', 'photo-commencement', 'photo'],
	['assets/aquarelles/1.png', 'aquarelle-repas', 'aquarelle'],
	['assets/aquarelles/2.png', 'aquarelle-film', 'aquarelle'],
	['assets/aquarelles/3.png', 'aquarelle-jeux', 'aquarelle'],
	['assets/aquarelles/4.png', 'aquarelle-astronomie-lego', 'aquarelle'],
	['assets/aquarelles/5.png', 'aquarelle-tendresse', 'aquarelle'],
	['assets/aquarelles/6.png', 'aquarelle-horizon', 'aquarelle'],
	['assets/flowers/lys.png', 'fleur-lys', 'fleur'],
	['assets/flowers/gerbera.png', 'fleur-gerbera', 'fleur'],
	['assets/flowers/bouquet.png', 'fleur-bouquet', 'fleur'],
]

// Photos : q88 + sharp_yuv (chrominance fidèle sur peaux et contours). Aquarelles : q90 (dégradés pâles, sans bandes).
// Fleurs : sans perte, car l'alpha et les pigments restent exacts pour 0,45 à 0,9 Mo ; elles n'ont pas de variantes
// (affichées par <image> SVG, sans srcset).
const KINDS: Record<Kind, { widths: number[]; args: string[] }> = {
	photo: { widths: [640, 960], args: ['-q', '88', '-m', '6', '-sharp_yuv'] },
	aquarelle: { widths: [768, 1152], args: ['-q', '90', '-m', '6', '-sharp_yuv'] },
	fleur: { widths: [], args: ['-lossless', '-z', '9'] },
}

const SMALLER = 0.8 // une variante n'est produite que si elle fait au plus 80 % de la largeur d'origine
const ALPHA_MIN = 8 // alpha au-dessus duquel un pixel compte comme contenu (boîte englobante)
const VEIL = 15 // alpha en dessous duquel un pixel est quasi invisible (6 %)
const ENCODE = ['-quiet', '-metadata', 'none']

type Box = { x: number; y: number; width: number; height: number }
type Entry = { width: number; height: number; widths: number[]; box?: Box }

function fail(message: string): never {
	console.error(message)
	process.exit(1)
}

const upload = process.argv.includes('--upload')
if (process.argv.slice(2).some((arg) => arg !== '--upload')) fail('Usage : npm run optimize-images [-- --upload]')

const ko = (path: string) => `${Math.round(statSync(path).size / 1024)} Ko`

function pngSize(path: string): { width: number; height: number } {
	const file = readFileSync(path)
	if (file.toString('latin1', 1, 4) !== 'PNG') fail(`${path} : PNG attendu`)
	return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) }
}

/** Redécode un WebP en RGBA (format PAM sur stdout). */
function decode(path: string): { width: number; height: number; rgba: Buffer } {
	const out = execFileSync('dwebp', ['-pam', '-o', '-', path], {
		maxBuffer: 1 << 28,
		stdio: ['ignore', 'pipe', 'ignore'],
	})
	const end = out.indexOf('ENDHDR\n') + 7
	const header = /WIDTH (\d+)\nHEIGHT (\d+)/.exec(out.toString('latin1', 0, end))
	if (!header || end < 7) fail(`${path} : décodage impossible`)
	return { width: Number(header[1]), height: Number(header[2]), rgba: out.subarray(end) }
}

/** Transparence, boîte du contenu et fond résiduel éventuel d'une fleur décodée. Renvoie les lignes à afficher. */
function inspectFlower(id: string, entry: Entry, rgba: Buffer, failures: string[], warnings: string[]): string[] {
	const { width, height } = entry
	let transparent = 0
	let veil = 0 // alpha 1 à VEIL : quasi invisible, reste de détourage
	let semi = 0 // alpha VEIL+1 à 249 : visible sur un fond (bords adoucis, halo)
	let ring = 0 // alpha maximal sur le cadre d'un pixel
	let corners = 0 // alpha maximal dans les quatre coins (16 x 16)
	let [x0, y0, x1, y1] = [width, height, -1, -1]
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const alpha = rgba[(y * width + x) * 4 + 3]
			if (alpha === 0) transparent++
			else if (alpha <= VEIL) veil++
			else if (alpha < 250) semi++
			if (alpha > ALPHA_MIN)
				[x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
			if (x === 0 || y === 0 || x === width - 1 || y === height - 1) ring = Math.max(ring, alpha)
			if ((x < 16 || x >= width - 16) && (y < 16 || y >= height - 16)) corners = Math.max(corners, alpha)
		}
	}
	const total = width * height
	if (transparent === 0) failures.push(`${id} : aucun pixel transparent (alpha perdu ou fond opaque)`)
	if (x1 < 0) {
		failures.push(`${id} : aucun pixel opaque`)
		return []
	}
	entry.box = { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }
	const pct = (n: number, of: number) => ((100 * n) / of).toFixed(1)
	const margins = { gauche: x0, haut: y0, droite: width - 1 - x1, bas: height - 1 - y1 }
	// Signalements, non bloquants : à regarder à l'œil avant d'envoyer.
	if (corners > ALPHA_MIN) warnings.push(`${id} : coins non transparents (alpha ${corners}) : fond résiduel possible`)
	else if (ring > ALPHA_MIN) warnings.push(`${id} : le contenu touche le bord de l'image (alpha ${ring})`)
	if (semi / (total - transparent - veil) > 0.25)
		warnings.push(
			`${id} : ${pct(semi, total - transparent - veil)} % des pixels visibles sont semi-transparents : halo possible`,
		)
	if (veil / total > 0.1)
		warnings.push(
			`${id} : voile quasi invisible (alpha 1 à ${VEIL}) sur ${pct(veil, total)} % de l'image : à contrôler sur fond sombre`,
		)
	return [
		`      boîte x=${x0} y=${y0} ${entry.box.width}x${entry.box.height}`,
		`      marges  ${Object.entries(margins)
			.map(([side, px]) => `${side} ${pct(px, side === 'gauche' || side === 'droite' ? width : height)} %`)
			.join(' · ')}`,
		`      alpha   transparent ${pct(transparent, total)} % · voile ${pct(veil, total)} % · semi ${pct(semi, total)} % · opaque ${pct(total - transparent - veil - semi, total)} %`,
	]
}

try {
	execFileSync('cwebp', ['-version'], { stdio: 'ignore' })
	execFileSync('dwebp', ['-version'], { stdio: 'ignore' })
} catch {
	fail('cwebp et dwebp requis : brew install webp')
}

mkdirSync(OUT, { recursive: true })
const dimensions: Record<string, Entry> = {}
const failures: string[] = []
const warnings: string[] = []

for (const [source, id, kind] of MANIFEST) {
	const src = pngSize(source)
	const { widths, args } = KINDS[kind]
	const variants = widths.filter((w) => w <= src.width * SMALLER)
	const entry: Entry = { width: src.width, height: src.height, widths: variants }
	dimensions[id] = entry

	const jobs = [
		{ file: `${OUT}/${id}.webp`, width: src.width, resize: [] as string[] },
		...variants.map((w) => ({ file: `${OUT}/${id}@${w}.webp`, width: w, resize: ['-resize', String(w), '0'] })),
	]
	const lines: string[] = []
	for (const { file, width, resize } of jobs) {
		execFileSync('cwebp', [...args, ...ENCODE, ...resize, source, '-o', file])
		const decoded = decode(file)
		const height = Math.round((src.height * width) / src.width)
		const ok = decoded.width === width && Math.abs(decoded.height - height) <= 1
		if (!ok) failures.push(`${file} : ${decoded.width}x${decoded.height} obtenu, ${width}x${height} attendu`)
		lines.push(
			`${ok ? 'OK ' : 'KO '} ${file.slice(OUT.length + 1).padEnd(34)} ${decoded.width}x${decoded.height}  ${ko(file)}`,
		)
		if (kind === 'fleur' && width === src.width) {
			lines.push(...inspectFlower(id, entry, decoded.rgba, failures, warnings))
		}
	}
	console.log(`${id}  (${source}, ${src.width}x${src.height}, ${ko(source)})`)
	for (const line of lines) console.log(`  ${line}`)
}

writeFileSync(`${OUT}/dimensions.json`, `${JSON.stringify(dimensions, null, '\t')}\n`)
console.log(`\n${OUT}/dimensions.json écrit (${Object.keys(dimensions).length} ressources).`)
for (const warning of warnings) console.warn(`ATTENTION ${warning}`)
if (failures.length) {
	for (const failure of failures) console.error(`ECHEC ${failure}`)
	fail('Vérification échouée : ne pas envoyer ces fichiers.')
}

if (upload) {
	// shortcut: tout est renvoyé à chaque fois, sans comparer à l'existant ; ajouter un contrôle de taille/empreinte si l'envoi devient lent.
	for (const name of readdirSync(OUT)
		.filter((n) => n.endsWith('.webp'))
		.sort()) {
		const stem = name.slice(0, -'.webp'.length)
		if (!/^[a-z0-9-]{1,64}(@[1-9]\d{2,3})?$/.test(stem)) fail(`Nom refusé : ${name}`)
		try {
			const body = readFileSync(`${OUT}/${name}`)
			const blob = await put(`assets/${stem}`, body, {
				access: 'private',
				contentType: 'image/webp',
				addRandomSuffix: false,
				allowOverwrite: true,
			})
			console.log(`OK ${blob.pathname} (image/webp, ${body.length} octets)`)
		} catch (error) {
			fail(
				`Envoi impossible (BLOB_READ_WRITE_TOKEN défini ?) : ${error instanceof Error ? error.message : error}`,
			)
		}
	}
}
