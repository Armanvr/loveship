import { useEffect, useState } from 'preact/hooks'

const TARGET = new Date(2026, 11, 6).getTime()

const remaining = () => Math.max(0, TARGET - Date.now())

export default function Waiting({ onEnter }: { onEnter: () => void }) {
	const [ms, setMs] = useState(remaining)

	useEffect(() => {
		const id = setInterval(() => setMs(remaining()), 1000)
		return () => clearInterval(id)
	}, [])

	const reached = ms === 0
	const total = Math.ceil(ms / 1000)
	const cells = [
		[Math.floor(total / 86400), 'jours'],
		[Math.floor(total / 3600) % 24, 'heures'],
		[Math.floor(total / 60) % 60, 'minutes'],
		[total % 60, 'secondes'],
	]

	return (
		<div className='min-h-screen flex items-center justify-center bg-gradient-to-br from-rose-50 to-pink-50 p-8'>
			<div className='max-w-md w-full space-y-8 text-center'>
				<h1 className='text-3xl font-light text-gray-800 tracking-wide'>
					{reached ? 'Le voyage peut commencer' : "Tu es arrivée trop tôt, le voyage ne commencera qu'à cette date"}
				</h1>
				<p className='text-rose-500 font-light'>6 décembre 2026 à minuit</p>

				<div role='timer' className='grid grid-cols-4 gap-2'>
					{cells.map(([value, label]) => (
						<div key={label} className='rounded-lg bg-white/50 backdrop-blur-sm py-3 px-1'>
							<div className='text-2xl font-light text-gray-800 tabular-nums'>{String(value).padStart(2, '0')}</div>
							<div className='text-xs text-gray-600'>{label}</div>
						</div>
					))}
				</div>

				<button
					type='button'
					onClick={onEnter}
					className={
						reached
							? 'px-8 py-3 bg-rose-500 text-white rounded-lg hover:bg-rose-600 transition-colors duration-300 font-light tracking-wide'
							: 'text-sm text-gray-500 underline-offset-4 hover:underline hover:text-gray-700 transition-colors duration-300 font-light'
					}
				>
					{reached ? 'Commencer le voyage →' : 'Entrer quand même →'}
				</button>
			</div>
		</div>
	)
}
