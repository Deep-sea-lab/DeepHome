'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import Card from '@/components/card'
import { useCenterStore } from '@/hooks/use-center'
import { useConfigStore } from '../app/(home)/stores/config-store'
import { CARD_SPACING } from '@/consts'
import MusicSVG from '@/svgs/music.svg'
import PlaySVG from '@/svgs/play.svg'
import { Loader2, Pause, SkipBack, SkipForward, RotateCcw } from 'lucide-react'
import { HomeDraggableLayer } from '../app/(home)/home-draggable-layer'
import { usePathname } from 'next/navigation'
import clsx from 'clsx'

// Meting API（自部署）
const METING_API = 'https://meting.deep-sea.cc.cd/meting/'
// 歌单配置（server / type / id）
const MUSIC_SERVER = 'netease'
const MUSIC_TYPE = 'playlist'
const MUSIC_ID = '13711424033'

// 展开后的卡片高度
const EXPANDED_HEIGHT = 460

type Track = { name: string; artist: string; url: string; pic: string; lrc: string }

const fmtTime = (s: number) => {
	if (!isFinite(s) || s < 0) return '00:00'
	const m = Math.floor(s / 60)
	const sec = Math.floor(s % 60)
	return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

export default function MusicCard() {
	const pathname = usePathname()
	const center = useCenterStore()
	const { cardStyles, siteContent } = useConfigStore()
	const styles = cardStyles.musicCard
	const hiCardStyles = cardStyles.hiCard
	const clockCardStyles = cardStyles.clockCard
	const calendarCardStyles = cardStyles.calendarCard

	const [expanded, setExpanded] = useState(false)
	const [tracks, setTracks] = useState<Track[]>([])
	const [loading, setLoading] = useState(true)
	const [loadError, setLoadError] = useState(false)
	const [currentIndex, setCurrentIndex] = useState(0)
	const [isPlaying, setIsPlaying] = useState(false)
	const [progress, setProgress] = useState(0)
	const [currentTime, setCurrentTime] = useState(0)
	const [duration, setDuration] = useState(0)

	const audioRef = useRef<HTMLAudioElement | null>(null)
	const currentIndexRef = useRef(0)
	const cardWrapRef = useRef<HTMLDivElement>(null)

	const isHomePage = pathname === '/'

	// 拉取歌单（挂载即预加载，sessionStorage 缓存 5 分钟）
	const loadPlaylist = useCallback(() => {
		const cacheKey = `meting-playlist-${MUSIC_ID}`
		setLoading(true)
		setLoadError(false)

		const cached = sessionStorage.getItem(cacheKey)
		if (cached) {
			try {
				const { time, data } = JSON.parse(cached)
				if (Date.now() - time < 5 * 60 * 1000 && Array.isArray(data) && data.length) {
					setTracks(data)
					setLoading(false)
					return
				}
			} catch {}
		}

		fetch(`${METING_API}?server=${MUSIC_SERVER}&type=${MUSIC_TYPE}&id=${MUSIC_ID}`)
			.then(res => res.json())
			.then((data: Track[]) => {
				if (!Array.isArray(data) || !data.length) throw new Error('empty playlist')
				setTracks(data)
				sessionStorage.setItem(cacheKey, JSON.stringify({ time: Date.now(), data }))
			})
			.catch(() => setLoadError(true))
			.finally(() => setLoading(false))
	}, [])

	useEffect(() => {
		loadPlaylist()
	}, [loadPlaylist])

	// 音频实例与事件
	useEffect(() => {
		const audio = new Audio()
		audio.preload = 'none'
		audioRef.current = audio

		const onTime = () => {
			setCurrentTime(audio.currentTime)
			if (audio.duration) setProgress((audio.currentTime / audio.duration) * 100)
		}
		const onMeta = () => setDuration(audio.duration || 0)
		const onEnd = () => {
			// 循环播放下一首
			const list = usePlaylistSnapshot()
			const next = (currentIndexRef.current + 1) % Math.max(1, list)
			if (list) playIndexRef.current?.(next)
		}
		const onError = () => setIsPlaying(false)

		audio.addEventListener('timeupdate', onTime)
		audio.addEventListener('loadedmetadata', onMeta)
		audio.addEventListener('ended', onEnd)
		audio.addEventListener('error', onError)

		return () => {
			audio.pause()
			audio.removeAttribute('src')
			audio.removeEventListener('timeupdate', onTime)
			audio.removeEventListener('loadedmetadata', onMeta)
			audio.removeEventListener('ended', onEnd)
			audio.removeEventListener('error', onError)
			audioRef.current = null
		}
	}, [])

	// 歌单长度快照（供 ended 事件回调读取最新值）
	const tracksLenRef = useRef(0)
	tracksLenRef.current = tracks.length
	const usePlaylistSnapshot = () => tracksLenRef.current

	const playIndexRef = useRef<((i: number) => void) | null>(null)

	const playIndex = useCallback(
		(i: number) => {
			const audio = audioRef.current
			const track = tracks[i]
			if (!audio || !track) return
			currentIndexRef.current = i
			setCurrentIndex(i)
			setProgress(0)
			setCurrentTime(0)
			setDuration(0)
			audio.src = track.url
			audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false))
		},
		[tracks]
	)
	playIndexRef.current = playIndex

	const togglePlay = () => {
		const audio = audioRef.current
		if (!audio) return
		if (isPlaying) {
			audio.pause()
			setIsPlaying(false)
		} else {
			if (!audio.getAttribute('src') && tracks.length) {
				playIndex(currentIndexRef.current)
			} else {
				audio.play().then(() => setIsPlaying(true)).catch(() => {})
			}
		}
	}

	const playPrev = () => {
		if (!tracks.length) return
		playIndex((currentIndexRef.current - 1 + tracks.length) % tracks.length)
	}

	const playNext = () => {
		if (!tracks.length) return
		playIndex((currentIndexRef.current + 1) % tracks.length)
	}

	const seek = (v: number) => {
		const audio = audioRef.current
		if (!audio || !duration) return
		audio.currentTime = (v / 100) * duration
		setProgress(v)
	}

	// 展开时点击空白处收回（点击其他卡片不收回）
	useEffect(() => {
		if (!expanded) return

		const onPointerDown = (e: MouseEvent | TouchEvent) => {
			const target = e.target as Node
			if (cardWrapRef.current?.contains(target)) return
			if (target instanceof Element && target.closest('.card')) return
			setExpanded(false)
		}

		document.addEventListener('mousedown', onPointerDown)
		document.addEventListener('touchstart', onPointerDown)
		return () => {
			document.removeEventListener('mousedown', onPointerDown)
			document.removeEventListener('touchstart', onPointerDown)
		}
	}, [expanded])

	const height = expanded ? EXPANDED_HEIGHT : styles.height

	const position = useMemo(() => {
		let x: number, y: number

		if (!isHomePage) {
			x = center.width - styles.width - 16
			y = center.height - height - 16
		} else {
			x = styles.offsetX !== null ? center.x + styles.offsetX : center.x + CARD_SPACING + hiCardStyles.width / 2 - styles.offset
			const collapsedY = styles.offsetY !== null ? center.y + styles.offsetY : center.y - clockCardStyles.offset + CARD_SPACING + calendarCardStyles.height + CARD_SPACING

			// 展开时保持底边固定、向上生长，不遮挡下方的点赞/社交按钮
			y = expanded ? collapsedY + styles.height - height : collapsedY
		}

		// 视口边界保护：窄窗口下卡片不溢出屏幕
		x = Math.min(Math.max(x, 16), Math.max(16, center.width - styles.width - 16))
		y = Math.min(Math.max(y, 16), Math.max(16, center.height - height - 16))

		return { x, y }
	}, [expanded, height, isHomePage, center, styles, hiCardStyles, clockCardStyles, calendarCardStyles])

	const { x, y } = position

	// Hide component if not on home page and not expanded
	if (!isHomePage && !expanded) {
		return null
	}

	const currentTrack = tracks[currentIndex]
	const hasTracks = tracks.length > 0

	return (
		<HomeDraggableLayer cardKey='musicCard' x={x} y={y} width={styles.width} height={height}>
			<div ref={cardWrapRef}>
				<Card order={styles.order} width={styles.width} height={height} x={x} y={y} className={clsx(!expanded && 'flex items-center gap-3', !isHomePage && 'fixed')}>
					{siteContent.enableChristmas && (
						<>
							<img
								src='/images/christmas/snow-10.webp'
								alt='Christmas decoration'
								className='pointer-events-none absolute'
								style={{ width: 120, left: -8, top: -12, opacity: 0.8 }}
							/>
							<img
								src='/images/christmas/snow-11.webp'
								alt='Christmas decoration'
								className='pointer-events-none absolute'
								style={{ width: 80, right: -10, top: -12, opacity: 0.8 }}
							/>
						</>
					)}

					{!expanded ? (
						<button onClick={() => setExpanded(true)} className='flex w-full cursor-pointer items-center gap-3'>
							<MusicSVG className='h-8 w-8' />

							<div className='min-w-0 flex-1'>
								<div className='text-secondary truncate text-sm'>{isPlaying && currentTrack ? currentTrack.name : '点击展开歌单'}</div>

								<div className='mt-1 h-2 rounded-full bg-white/60'>
									<div className={clsx('h-full rounded-full transition-all duration-300', isPlaying ? 'bg-linear animate-pulse' : 'bg-linear w-full')} style={isPlaying ? { width: `${progress}%` } : undefined} />
								</div>
							</div>

							<span className='flex h-10 w-10 items-center justify-center rounded-full bg-white transition-opacity hover:opacity-80'>
								{isPlaying ? <Pause className='text-brand h-4 w-4' /> : <PlaySVG className='text-brand ml-1 h-4 w-4' />}
							</span>
						</button>
					) : (
						<div className='flex h-full flex-col'>
							{loading ? (
								<div className='flex flex-1 flex-col items-center justify-center gap-2'>
									<Loader2 className='text-brand h-6 w-6 animate-spin' />
									<span className='text-secondary text-xs'>歌单加载中…</span>
								</div>
							) : loadError ? (
								<div className='flex flex-1 flex-col items-center justify-center gap-3'>
									<span className='text-secondary text-sm'>歌单加载失败</span>
									<button onClick={loadPlaylist} className='text-brand flex items-center gap-1.5 text-xs hover:opacity-80'>
										<RotateCcw className='h-3.5 w-3.5' /> 重试
									</button>
								</div>
							) : (
								<>
									{/* 当前曲目 */}
									<div className='flex items-center gap-3'>
										{currentTrack?.pic ? (
											<img src={currentTrack.pic} alt='' className='h-12 w-12 object-cover' />
										) : (
											<div className='bg-brand/15 text-brand flex h-12 w-12 items-center justify-center rounded-xl'>
												<MusicSVG className='h-5 w-5' />
											</div>
										)}

										<div className='min-w-0 flex-1'>
											<div className='truncate text-sm font-medium'>{currentTrack?.name || '未选择歌曲'}</div>
											<div className='text-secondary truncate text-xs'>{currentTrack?.artist || '—'}</div>
										</div>

										<button onClick={togglePlay} className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white transition-opacity hover:opacity-80' aria-label={isPlaying ? '暂停' : '播放'}>
											{isPlaying ? <Pause className='text-brand h-4 w-4' /> : <PlaySVG className='text-brand ml-1 h-4 w-4' />}
										</button>
									</div>

									{/* 控制条 + 进度 */}
									<div className='mt-2 flex items-center gap-2'>
										<button onClick={playPrev} className='text-secondary hover:text-brand transition-colors' aria-label='上一首'>
											<SkipBack className='h-3.5 w-3.5' />
										</button>
										<input
											type='range'
											min={0}
											max={100}
											step={0.1}
											value={progress}
											onChange={e => seek(parseFloat(e.target.value))}
											className='range-track'
											aria-label='播放进度'
										/>
										<button onClick={playNext} className='text-secondary hover:text-brand transition-colors' aria-label='下一首'>
											<SkipForward className='h-3.5 w-3.5' />
										</button>
									</div>
									<div className='text-secondary/70 mt-1 flex justify-between text-[10px] tabular-nums'>
										<span>{fmtTime(currentTime)}</span>
										<span>{fmtTime(duration)}</span>
									</div>

									{/* 歌单列表 */}
									{hasTracks && (
										<div className='scrollbar-none mt-2 min-h-0 flex-1 overflow-y-auto'>
											{tracks.map((t, i) => (
												<button
													key={`${i}-${t.url}`}
													onClick={() => playIndex(i)}
													className={clsx('flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors', i === currentIndex ? 'bg-brand/10' : 'hover:bg-black/5')}>
													<span className={clsx('w-5 text-center text-xs tabular-nums', i === currentIndex ? 'text-brand' : 'text-secondary/60')}>{i + 1}</span>
													<span className={clsx('min-w-0 flex-1 truncate text-xs', i === currentIndex ? 'text-brand font-medium' : '')}>
														{t.name}
														<span className='text-secondary/70'> - {t.artist}</span>
													</span>
													{i === currentIndex && isPlaying && <span className='bg-linear h-1.5 w-1.5 shrink-0 animate-pulse rounded-full' />}
												</button>
											))}
										</div>
									)}
								</>
							)}
						</div>
					)}
				</Card>
			</div>
		</HomeDraggableLayer>
	)
}
