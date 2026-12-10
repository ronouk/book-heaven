import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { coverUrl, fetchBook, type BookDetail } from '../lib/archive'
import { syncListeningHeartbeat, syncProgressToServer, syncShelfToServer } from '../lib/auth'
import { getProgress, saveProgress, addListenedSeconds, localDateKey } from '../lib/listening'
import { getShelf, setShelf } from '../lib/localShelves'
import {
  deleteChapterAudio,
  fetchAudioBlob,
  getChapterAudio,
  hasChapterAudio,
  saveChapterAudio,
} from '../lib/offlineAudio'

export type SleepMode = { kind: 'off' } | { kind: 'minutes'; endsAt: number } | { kind: 'chapter' }

export interface DownloadState {
  label: string
  current: number
  total: number
  /** Overall progress 0-100 (for a single chapter this equals chapterPercent). */
  percent: number
  /** Progress of the chapter currently transferring, 0-100. */
  chapterPercent: number
  identifier: string
  kind: 'all' | 'chapter'
  chapterIndex?: number
}

interface PlayerContextValue {
  book: BookDetail | null
  chapterIndex: number
  chapter: BookDetail['chapters'][number] | null
  isPlaying: boolean
  buffering: boolean
  currentTime: number
  duration: number
  playbackRate: number
  volume: number
  sleepMode: SleepMode
  expanded: boolean
  usingOffline: boolean
  downloadState: DownloadState | null
  downloadError: string | null
  playBook: (book: BookDetail, chapterIndex?: number, startSeconds?: number) => void
  playIdentifier: (identifier: string) => Promise<void>
  playChapter: (book: BookDetail, chapterIndex: number) => void
  toggle: () => void
  stop: () => void
  seek: (seconds: number) => void
  next: () => void
  previous: () => void
  selectChapter: (index: number) => void
  setPlaybackRate: (rate: number) => void
  setVolume: (volume: number) => void
  setSleepMode: (mode: SleepMode) => void
  setExpanded: (expanded: boolean) => void
  downloadChapter: (forBook: BookDetail, chapterIndex: number) => Promise<void>
  downloadAll: (forBook: BookDetail) => Promise<void>
  cancelChapterDownload: (identifier: string, chapterIndex: number) => void
  cancelAllDownloads: (identifier: string) => void
  deleteChapterDownload: (identifier: string, chapterIndex: number) => Promise<void>
}

const PlayerContext = createContext<PlayerContextValue | null>(null)
const PREFS_KEY = 'book-heaven:player-prefs'

function loadPrefs(): { rate: number; volume: number } {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { rate?: number; volume?: number }
      return { rate: parsed.rate ?? 1, volume: parsed.volume ?? 1 }
    }
  } catch {
    // fall through to defaults
  }
  return { rate: 1, volume: 1 }
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext)
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider')
  return ctx
}

export default function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [book, setBook] = useState<BookDetail | null>(null)
  const [chapterIndex, setChapterIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDurationBytes] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [usingOffline, setUsingOffline] = useState(false)
  const [sleepMode, setSleepModeState] = useState<SleepMode>({ kind: 'off' })
  const [playbackRate, setPlaybackRateState] = useState(() => loadPrefs().rate)
  const [volume, setVolumeState] = useState(() => loadPrefs().volume)
  const [downloadState, setDownloadState] = useState<DownloadState | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const bookRef = useRef<BookDetail | null>(null)
  const chapterIndexRef = useRef(0)
  const sleepRef = useRef<SleepMode>(sleepMode)
  const desiredPlayingRef = useRef(false)
  const objectUrlRef = useRef<string | null>(null)
  const triedFallbackRef = useRef(false)
  const usingOfflineRef = useRef(false)
  const pendingSeekRef = useRef<number | null>(null)
  const suppressFlushRef = useRef(false)
  const sessionSecondsRef = useRef(0)
  const lastTimeRef = useRef<number | null>(null)
  const lastUiRef = useRef(0)
  // Live download controllers, keyed `${identifier}:all` or `${identifier}:${chapterIndex}`.
  const downloadAbortRef = useRef(new Map<string, AbortController>())

  const flushProgress = useCallback(() => {
    const currentBook = bookRef.current
    const audio = audioRef.current
    if (!currentBook || !audio) return

    const secondsListened = sessionSecondsRef.current
    sessionSecondsRef.current = 0
    if (secondsListened > 0) {
      addListenedSeconds(secondsListened)
      void syncListeningHeartbeat(secondsListened, localDateKey())
    }

    const index = chapterIndexRef.current
    const position = audio.currentTime || 0
    const previous = getProgress(currentBook.identifier)
    const chapterWatched = {
      ...(previous?.chapterWatched ?? {}),
      [index]: Math.max(previous?.chapterWatched[index] ?? 0, position),
    }
    const progress = {
      identifier: currentBook.identifier,
      title: currentBook.title,
      author: currentBook.author,
      coverUrl: coverUrl(currentBook.identifier),
      genres: currentBook.subjects,
      totalChapters: currentBook.chapters.length,
      totalDurationSeconds: currentBook.totalDurationSeconds,
      currentChapter: index,
      currentSeconds: position,
      chapterWatched,
      updatedAt: new Date().toISOString(),
    }
    saveProgress(progress)
    void syncProgressToServer(progress)

    const chapterDuration = currentBook.chapters[index]?.durationSeconds ?? 0
    const isLastChapter = index >= currentBook.chapters.length - 1
    const finished =
      isLastChapter && chapterDuration > 0 && position >= chapterDuration * 0.95
    const listenedBefore = currentBook.chapters
      .slice(0, index)
      .reduce((sum, chapter) => sum + chapter.durationSeconds, 0)
    const started = listenedBefore + position > 30 || index > 0

    const shelf = getShelf(currentBook.identifier)
    const meta = {
      identifier: currentBook.identifier,
      title: currentBook.title,
      author: currentBook.author,
      coverUrl: coverUrl(currentBook.identifier),
      genres: currentBook.subjects,
      language: currentBook.language,
      totalChapters: currentBook.chapters.length,
    }
    if (finished && shelf?.status !== 'FINISHED_READING') {
      setShelf(meta, 'FINISHED_READING')
      void syncShelfToServer(meta, 'FINISHED_READING')
    } else if (started && shelf?.status !== 'CURRENTLY_READING' && shelf?.status !== 'FINISHED_READING') {
      setShelf(meta, 'CURRENTLY_READING')
      void syncShelfToServer(meta, 'CURRENTLY_READING')
    }
  }, [])

  const loadChapter = useCallback(
    async (index: number, autoplay: boolean, startAt = 0) => {
      const currentBook = bookRef.current
      const audio = audioRef.current
      if (!currentBook || !audio) return
      const chapter = currentBook.chapters[index]
      if (!chapter) return

      // Save the outgoing chapter before any refs move to the new one.
      if (audio.src) flushProgress()
      suppressFlushRef.current = true
      chapterIndexRef.current = index
      setChapterIndex(index)
      setCurrentTime(startAt)
      setDurationBytes(chapter.durationSeconds)
      pendingSeekRef.current = startAt > 0 ? startAt : null
      lastTimeRef.current = null
      triedFallbackRef.current = false
      desiredPlayingRef.current = autoplay

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
        objectUrlRef.current = null
      }

      let url = chapter.url
      let offline = false
      try {
        const blob = await getChapterAudio(currentBook.identifier, index)
        if (blob) {
          url = URL.createObjectURL(blob)
          objectUrlRef.current = url
          offline = true
        }
      } catch {
        // IndexedDB unavailable; stream instead.
      }
      // A newer loadChapter call may have superseded this one while awaiting IndexedDB.
      if (chapterIndexRef.current !== index || bookRef.current !== currentBook) {
        if (objectUrlRef.current === url) {
          URL.revokeObjectURL(url)
          objectUrlRef.current = null
        }
        return
      }
      usingOfflineRef.current = offline
      setUsingOffline(offline)
      audio.src = url
      audio.playbackRate = playbackRate
      if (autoplay) {
        audio.play().catch(() => {
          desiredPlayingRef.current = false
          setIsPlaying(false)
        })
      }
    },
    [flushProgress, playbackRate],
  )

  const playBook = useCallback(
    (detail: BookDetail, requestedIndex?: number, startSeconds?: number) => {
      if (bookRef.current && bookRef.current.identifier !== detail.identifier) flushProgress()
      bookRef.current = detail
      setBook(detail)

      const progress = getProgress(detail.identifier)
      let index = requestedIndex ?? progress?.currentChapter ?? 0
      index = Math.min(Math.max(index, 0), Math.max(detail.chapters.length - 1, 0))
      let start = startSeconds ?? (progress?.currentChapter === index ? progress.currentSeconds : 0)

      // Resume past a virtually-finished chapter.
      const chapterDuration = detail.chapters[index]?.durationSeconds ?? 0
      if (startSeconds === undefined && chapterDuration > 0 && start >= chapterDuration * 0.95 && index < detail.chapters.length - 1) {
        index += 1
        start = 0
      }
      void loadChapter(index, true, start)
    },
    [flushProgress, loadChapter],
  )

  const playIdentifier = useCallback(
    async (identifier: string) => {
      const detail = await fetchBook(identifier)
      playBook(detail)
    },
    [playBook],
  )

  const playChapter = useCallback(
    (detail: BookDetail, index: number) => {
      const progress = getProgress(detail.identifier)
      const start = progress?.currentChapter === index ? progress.currentSeconds : 0
      playBook(detail, index, start)
    },
    [playBook],
  )

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio || !bookRef.current) return
    if (audio.paused) {
      desiredPlayingRef.current = true
      audio.play().catch(() => {
        desiredPlayingRef.current = false
        setIsPlaying(false)
      })
    } else {
      desiredPlayingRef.current = false
      flushProgress()
      audio.pause()
    }
  }, [flushProgress])

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = seconds
    lastTimeRef.current = seconds
    setCurrentTime(seconds)
  }, [])

  const next = useCallback(() => {
    const currentBook = bookRef.current
    if (!currentBook) return
    flushProgress()
    const target = Math.min(chapterIndexRef.current + 1, currentBook.chapters.length - 1)
    if (target !== chapterIndexRef.current) void loadChapter(target, true)
  }, [flushProgress, loadChapter])

  const previous = useCallback(() => {
    const audio = audioRef.current
    const currentBook = bookRef.current
    if (!audio || !currentBook) return
    if (audio.currentTime > 10) {
      seek(0)
      return
    }
    flushProgress()
    const target = Math.max(chapterIndexRef.current - 1, 0)
    if (target !== chapterIndexRef.current) void loadChapter(target, true)
    else seek(0)
  }, [flushProgress, loadChapter, seek])

  const selectChapter = useCallback(
    (index: number) => {
      const currentBook = bookRef.current
      if (!currentBook) return
      flushProgress()
      const progress = getProgress(currentBook.identifier)
      const start = progress?.currentChapter === index ? progress.currentSeconds : 0
      void loadChapter(index, true, start)
    },
    [flushProgress, loadChapter],
  )

  const persistPrefs = useCallback((rate: number, vol: number) => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ rate, volume: vol }))
    } catch {
      // prefs are best-effort
    }
  }, [])

  const setPlaybackRate = useCallback(
    (rate: number) => {
      setPlaybackRateState(rate)
      if (audioRef.current) audioRef.current.playbackRate = rate
      persistPrefs(rate, volume)
    },
    [persistPrefs, volume],
  )

  const setVolume = useCallback(
    (vol: number) => {
      const clamped = Math.min(1, Math.max(0, vol))
      setVolumeState(clamped)
      if (audioRef.current) audioRef.current.volume = clamped
      persistPrefs(playbackRate, clamped)
    },
    [persistPrefs, playbackRate],
  )

  const setSleepMode = useCallback((mode: SleepMode) => {
    sleepRef.current = mode
    setSleepModeState(mode)
  }, [])

  // Stop playback, save position, and remove the player from view entirely.
  const stop = useCallback(() => {
    const audio = audioRef.current
    desiredPlayingRef.current = false
    if (bookRef.current) flushProgress()
    bookRef.current = null
    chapterIndexRef.current = 0
    suppressFlushRef.current = true
    audio?.pause()
    if (audio) {
      audio.removeAttribute('src')
      audio.load()
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
    pendingSeekRef.current = null
    triedFallbackRef.current = false
    usingOfflineRef.current = false
    sessionSecondsRef.current = 0
    lastTimeRef.current = null
    setBook(null)
    setChapterIndex(0)
    setIsPlaying(false)
    setBuffering(false)
    setCurrentTime(0)
    setDurationBytes(0)
    setExpanded(false)
    setUsingOffline(false)
    setSleepMode({ kind: 'off' })
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = null
  }, [flushProgress, setSleepMode])

  const downloadChapter = useCallback(async (forBook: BookDetail, index: number) => {
    const chapter = forBook.chapters[index]
    if (!chapter) return
    if (await hasChapterAudio(forBook.identifier, index)) return
    const controller = new AbortController()
    const key = `${forBook.identifier}:${index}`
    downloadAbortRef.current.set(key, controller)
    setDownloadError(null)
    setDownloadState({
      label: `Downloading chapter ${index + 1}…`,
      current: index + 1,
      total: forBook.chapters.length,
      percent: 0,
      chapterPercent: 0,
      identifier: forBook.identifier,
      kind: 'chapter',
      chapterIndex: index,
    })
    try {
      const blob = await fetchAudioBlob(
        chapter.url,
        (loaded, total) => {
          const chapterPercent = total ? Math.min(100, Math.round((loaded / total) * 100)) : 0
          setDownloadState({
            label: `Downloading chapter ${index + 1}…`,
            current: index + 1,
            total: forBook.chapters.length,
            percent: chapterPercent,
            chapterPercent,
            identifier: forBook.identifier,
            kind: 'chapter',
            chapterIndex: index,
          })
        },
        controller.signal,
      )
      if (controller.signal.aborted) return
      await saveChapterAudio(forBook.identifier, index, blob, {
        title: forBook.title,
        author: forBook.author,
        language: forBook.language,
        totalChapters: forBook.chapters.length,
      })
    } catch (err) {
      // A user-cancelled download is not a failure — no error banner.
      if (!controller.signal.aborted && (err as Error).name !== 'AbortError') {
        setDownloadError('Download failed. Check your connection and try again.')
      }
    } finally {
      if (downloadAbortRef.current.get(key) === controller) downloadAbortRef.current.delete(key)
      setDownloadState(null)
    }
  }, [])

  const downloadAll = useCallback(async (forBook: BookDetail) => {
    const controller = new AbortController()
    const key = `${forBook.identifier}:all`
    downloadAbortRef.current.set(key, controller)
    setDownloadError(null)
    const total = forBook.chapters.length
    try {
      for (let i = 0; i < total; i += 1) {
        if (controller.signal.aborted) break
        if (await hasChapterAudio(forBook.identifier, i)) continue
        const chapter = forBook.chapters[i]
        // Publish the cancel/progress state before the first byte arrives, so
        // the fill indicators appear immediately rather than on first chunk.
        setDownloadState({
          label: `Downloading chapter ${i + 1} of ${total}…`,
          current: i + 1,
          total,
          percent: Math.round((i / total) * 100),
          chapterPercent: 0,
          identifier: forBook.identifier,
          kind: 'all',
          chapterIndex: i,
        })
        try {
          const blob = await fetchAudioBlob(
            chapter.url,
            (loadedBytes, totalBytes) => {
              const chapterFraction = totalBytes ? Math.min(1, loadedBytes / totalBytes) : 0
              setDownloadState({
                label: `Downloading chapter ${i + 1} of ${total}…`,
                current: i + 1,
                total,
                percent: Math.round(((i + chapterFraction) / total) * 100),
                chapterPercent: Math.round(chapterFraction * 100),
                identifier: forBook.identifier,
                kind: 'all',
                chapterIndex: i,
              })
            },
            controller.signal,
          )
          if (controller.signal.aborted) break
          await saveChapterAudio(forBook.identifier, i, blob, {
            title: forBook.title,
            author: forBook.author,
            language: forBook.language,
            totalChapters: forBook.chapters.length,
          })
        } catch (err) {
          if (controller.signal.aborted || (err as Error).name === 'AbortError') break
          setDownloadError('Download failed. Check your connection and try again.')
          break
        }
      }
    } finally {
      if (downloadAbortRef.current.get(key) === controller) downloadAbortRef.current.delete(key)
      setDownloadState(null)
    }
  }, [])

  const cancelChapterDownload = useCallback((identifier: string, chapterIndex: number) => {
    downloadAbortRef.current.get(`${identifier}:${chapterIndex}`)?.abort()
  }, [])

  const cancelAllDownloads = useCallback((identifier: string) => {
    downloadAbortRef.current.get(`${identifier}:all`)?.abort()
  }, [])

  const deleteChapterDownload = useCallback(async (identifier: string, index: number) => {
    await deleteChapterAudio(identifier, index)
  }, [])

  // Initial volume from prefs (React state initializer already ran).
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume
      audioRef.current.playbackRate = playbackRate
    }
    // Runs once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Periodic progress + listening-time flush (spec: every 15s while playing).
  useEffect(() => {
    const id = window.setInterval(() => {
      if (sessionSecondsRef.current > 0) flushProgress()
    }, 15_000)
    return () => window.clearInterval(id)
  }, [flushProgress])

  useEffect(() => {
    const onUnload = () => flushProgress()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [flushProgress])

  // Sleep timer (minutes mode).
  useEffect(() => {
    if (sleepMode.kind !== 'minutes') return
    const id = window.setInterval(() => {
      if (Date.now() >= sleepMode.endsAt) {
        desiredPlayingRef.current = false
        flushProgress()
        audioRef.current?.pause()
        setSleepMode({ kind: 'off' })
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [sleepMode, flushProgress, setSleepMode])

  // Wake lock only while the expanded player is open, playing, with a sleep timer.
  useEffect(() => {
    if (!expanded || !isPlaying || sleepMode.kind === 'off') return
    let sentinel: { release: () => Promise<void> } | null = null
    let cancelled = false
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> }
    }
    nav.wakeLock
      ?.request('screen')
      .then((lock) => {
        if (cancelled) void lock.release()
        else sentinel = lock
      })
      .catch(() => {
        // Wake lock unavailable (unsupported/low battery); playback continues.
      })
    return () => {
      cancelled = true
      void sentinel?.release()
    }
  }, [expanded, isPlaying, sleepMode.kind])

  const chapter = book?.chapters[chapterIndex] ?? null

  // Media Session: lock-screen info + hardware controls.
  useEffect(() => {
    if (!book || !chapter || !('mediaSession' in navigator)) return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: chapter.title,
      artist: book.author,
      album: book.title,
      artwork: [{ src: coverUrl(book.identifier), sizes: '512x512', type: 'image/jpeg' }],
    })
    const session = navigator.mediaSession
    session.setActionHandler('play', () => {
      desiredPlayingRef.current = true
      void audioRef.current?.play()
    })
    session.setActionHandler('pause', () => {
      desiredPlayingRef.current = false
      flushProgress()
      audioRef.current?.pause()
    })
    session.setActionHandler('seekbackward', () => seek(Math.max(0, (audioRef.current?.currentTime ?? 0) - 15)))
    session.setActionHandler('seekforward', () => seek((audioRef.current?.currentTime ?? 0) + 30))
    session.setActionHandler('previoustrack', previous)
    session.setActionHandler('nexttrack', next)
    return () => {
      session.setActionHandler('play', null)
      session.setActionHandler('pause', null)
      session.setActionHandler('seekbackward', null)
      session.setActionHandler('seekforward', null)
      session.setActionHandler('previoustrack', null)
      session.setActionHandler('nexttrack', null)
    }
  }, [book, chapter, flushProgress, next, previous, seek])

  const handleTimeUpdate = () => {
    const audio = audioRef.current
    if (!audio) return
    const now = audio.currentTime
    const last = lastTimeRef.current
    if (last !== null) {
      const delta = now - last
      if (delta > 0 && delta < 2) sessionSecondsRef.current += delta
    }
    lastTimeRef.current = now
    const timestamp = performance.now()
    if (timestamp - lastUiRef.current >= 250) {
      lastUiRef.current = timestamp
      setCurrentTime(now)
    }
  }

  const handleLoadedMetadata = () => {
    const audio = audioRef.current
    if (!audio) return
    if (pendingSeekRef.current !== null) {
      audio.currentTime = pendingSeekRef.current
      lastTimeRef.current = pendingSeekRef.current
      setCurrentTime(pendingSeekRef.current)
      pendingSeekRef.current = null
    }
    if (audio.duration && Number.isFinite(audio.duration)) setDurationBytes(audio.duration)
  }

  const handleEnded = () => {
    desiredPlayingRef.current = false
    const currentBook = bookRef.current
    if (!currentBook) return
    if (sleepRef.current.kind === 'chapter') {
      setSleepMode({ kind: 'off' })
      flushProgress()
      setIsPlaying(false)
      return
    }
    const nextIndex = chapterIndexRef.current + 1
    if (nextIndex < currentBook.chapters.length) {
      flushProgress()
      void loadChapter(nextIndex, true)
    } else {
      flushProgress()
      setIsPlaying(false)
    }
  }

  const handleError = () => {
    const audio = audioRef.current
    const currentBook = bookRef.current
    const currentChapter = currentBook?.chapters[chapterIndexRef.current]
    if (!audio || !currentBook || !currentChapter) return
    // Primary node failed (e.g. transient Archive timeout): retry via the canonical download host.
    if (!triedFallbackRef.current && !usingOfflineRef.current) {
      triedFallbackRef.current = true
      pendingSeekRef.current = audio.currentTime || 0
      audio.src = `https://archive.org/download/${currentBook.identifier}/${encodeURIComponent(currentChapter.fileName)}`
      if (desiredPlayingRef.current) audio.play().catch(() => setIsPlaying(false))
      return
    }
    setBuffering(false)
    setIsPlaying(false)
  }

  const value: PlayerContextValue = {
    book,
    chapterIndex,
    chapter,
    isPlaying,
    buffering,
    currentTime,
    duration: duration || chapter?.durationSeconds || 0,
    playbackRate,
    volume,
    sleepMode,
    expanded,
    usingOffline,
    downloadState,
    downloadError,
    playBook,
    playIdentifier,
    playChapter,
    toggle,
    stop,
    seek,
    next,
    previous,
    selectChapter,
    setPlaybackRate,
    setVolume,
    setSleepMode,
    setExpanded,
    downloadChapter,
    downloadAll,
    cancelChapterDownload,
    cancelAllDownloads,
    deleteChapterDownload,
  }

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onDurationChange={handleLoadedMetadata}
        onPlay={() => {
          suppressFlushRef.current = false
          setIsPlaying(true)
        }}
        onPause={() => {
          setIsPlaying(false)
          if (suppressFlushRef.current) return
          flushProgress()
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
        onEnded={handleEnded}
        onError={handleError}
      />
    </PlayerContext.Provider>
  )
}
