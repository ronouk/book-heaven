export default function SeekBar({
  currentTime,
  duration,
  onSeek,
  label,
}: {
  currentTime: number
  duration: number
  onSeek: (seconds: number) => void
  label: string
}) {
  const max = duration > 0 ? duration : 0
  return (
    <input
      type="range"
      min={0}
      max={max}
      step={0.1}
      value={Math.min(currentTime, max)}
      onChange={(e) => onSeek(Number.parseFloat(e.target.value))}
      aria-label={label}
      className="h-6 w-full accent-accent"
    />
  )
}
