// Usage : npm run encode-audio            (macOS : utilise afconvert, fourni par le système)
//   assets/audio/<stem>.wav  ->  private/audio/<stem>.m4a   AAC-LC 192 kbps CBR, 44,1 kHz, stéréo
//                            ->  private/audio/mix.m4a      somme des cinq stems à gain unité (repli mémoire)
// Les WAV d'origine ne sont jamais modifiés. vocals.wav est ignoré (piste quasi silencieuse).
// Aucun gain, aucune normalisation, aucune coupe : chaque fichier est ensuite redécodé et comparé à sa source
// (même nombre d'échantillons, décalage nul), sinon le script échoue.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const SOURCE = 'assets/audio'
const OUT = 'private/audio'
const STEMS = ['piano', 'guitar', 'drums', 'bass', 'other']
const SEARCH = 4096 // décalage maximal recherché, en échantillons (l'amorce AAC en vaut 2112)

/** Échantillons PCM 16 bits entrelacés du bloc `data` (les blocs de métadonnées qui suivent sont ignorés). */
function readWav(path: string): Int16Array {
	const file = readFileSync(path)
	let at = 12
	while (at < file.length) {
		const id = file.toString('latin1', at, at + 4)
		const size = file.readUInt32LE(at + 4)
		if (id === 'fmt ') {
			const [format, channels, rate, bits] = [
				file.readUInt16LE(at + 8),
				file.readUInt16LE(at + 10),
				file.readUInt32LE(at + 12),
				file.readUInt16LE(at + 22),
			]
			// 0xfffe : WAVE_FORMAT_EXTENSIBLE, écrit par afconvert pour le même PCM.
			if ((format !== 1 && format !== 0xfffe) || channels !== 2 || rate !== 44100 || bits !== 16)
				throw new Error(`${path} : PCM 16 bits stéréo 44,1 kHz attendu`)
		}
		if (id === 'data') return new Int16Array(file.buffer, file.byteOffset + at + 8, size >> 1)
		at += 8 + size + (size & 1)
	}
	throw new Error(`${path} : bloc data introuvable`)
}

function writeWav(path: string, samples: Int16Array) {
	const header = Buffer.alloc(44)
	header.write('RIFF', 0, 'latin1')
	header.writeUInt32LE(36 + samples.byteLength, 4)
	header.write('WAVEfmt ', 8, 'latin1')
	header.writeUInt32LE(16, 16)
	header.writeUInt16LE(1, 20)
	header.writeUInt16LE(2, 22)
	header.writeUInt32LE(44100, 24)
	header.writeUInt32LE(44100 * 4, 28)
	header.writeUInt16LE(4, 32)
	header.writeUInt16LE(16, 34)
	header.write('data', 36, 'latin1')
	header.writeUInt32LE(samples.byteLength, 40)
	writeFileSync(path, Buffer.concat([header, Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)]))
}

/** Décalage (en échantillons) qui aligne le mieux `decoded` sur `source`, mesuré sur la seconde la plus forte. */
function lag(source: Int16Array, decoded: Int16Array): number {
	let loudest = 0
	let best = -1
	for (let second = 1; second < source.length / 88200 - 1; second++) {
		let energy = 0
		for (let i = second * 88200; i < (second + 1) * 88200; i += 2) energy += source[i] ** 2
		if (energy > best) [best, loudest] = [energy, second]
	}
	// Corrélation sur la dérivée (canal gauche) : sans elle, le pic est trop plat sur les basses pour situer un échantillon.
	const WINDOW = 32768
	const diff = (samples: Int16Array, frame: number) => (samples[frame * 2] ?? 0) - (samples[frame * 2 - 2] ?? 0)
	const start = loudest * 44100
	const reference = Float64Array.from({ length: WINDOW }, (_, i) => diff(source, start + i))
	const candidate = Float64Array.from({ length: WINDOW + 2 * SEARCH }, (_, i) => diff(decoded, start - SEARCH + i))
	let found = 0
	best = Number.NEGATIVE_INFINITY
	for (let shift = -SEARCH; shift <= SEARCH; shift++) {
		let score = 0
		for (let i = 0; i < WINDOW; i++) score += reference[i] * candidate[i + shift + SEARCH]
		if (score > best) [best, found] = [score, shift]
	}
	return found
}

const stems = STEMS.map((name) => readWav(`${SOURCE}/${name}.wav`))
const length = stems[0].length
if (stems.some((stem) => stem.length !== length)) throw new Error('Les stems n’ont pas tous la même durée.')

// Mixage de repli : somme à gain unité, c'est-à-dire la composition d'origine. Jamais écrêtée en silence.
const mix = new Int16Array(length)
for (let i = 0; i < length; i++) {
	let sum = 0
	for (const stem of stems) sum += stem[i]
	if (sum > 32767 || sum < -32768) throw new Error('La somme des stems sature : baisser le gain du mixage de repli.')
	mix[i] = sum
}

mkdirSync(OUT, { recursive: true })
const tracks = [
	...STEMS.map((name, i) => ({ name, source: stems[i], wav: `${SOURCE}/${name}.wav` })),
	{ name: 'mix', source: mix, wav: `${OUT}/mix.wav` },
]
writeWav(`${OUT}/mix.wav`, mix)

let failed = false
for (const { name, source, wav } of tracks) {
	const m4a = `${OUT}/${name}.m4a`
	const check = `${OUT}/${name}.check.wav`
	execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '192000', '-s', '0', '-q', '127', wav, m4a])
	execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16', m4a, check])
	const decoded = readWav(check)
	rmSync(check)
	const shift = lag(source, decoded)
	const ok = decoded.length === length && shift === 0
	failed ||= !ok
	console.log(
		`${ok ? 'OK ' : 'KO '} ${name}.m4a : ${decoded.length / 2} échantillons (source ${length / 2}), décalage ${shift}`,
	)
}
rmSync(`${OUT}/mix.wav`)
if (failed) {
	console.error('Durée ou synchronisation altérée par l’encodage : ne pas envoyer ces fichiers.')
	process.exit(1)
}
