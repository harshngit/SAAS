import { shotSrcSet } from './ui'
import { AnimatePresence, motion } from 'framer-motion'

/*
  Screenshot with "hotspots". Hovering (desktop), tapping (mobile) or tabbing to a
  hotspot lifts that part of the screenshot out and shows it enlarged.

  spots: [{ box: [x1, y1, x2, y2] in image pixels, title, text }]
  size:  [width, height] of the source image in pixels
  maxScale: how much to enlarge (lower it for small / low-resolution images)
  fullSize: always load the original image instead of the smaller -800 / -1200 copies
*/
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)

function geometry(spot, [W, H], maxScale) {
  const [x1, y1, x2, y2] = spot.box
  const w = x2 - x1, h = y2 - y1
  const fw = w / W, fh = h / H
  const k = Math.max(1, Math.min(maxScale, 0.92 / fw, 0.9 / fh))
  const pw = fw * k * 100, ph = fh * k * 100 // pop-out size, % of the frame
  const cx = ((x1 + w / 2) / W) * 100, cy = ((y1 + h / 2) / H) * 100
  return {
    spot: { left: `${(x1 / W) * 100}%`, top: `${(y1 / H) * 100}%`, width: `${fw * 100}%`, height: `${fh * 100}%` },
    pop: {
      left: `${clamp(cx - pw / 2, 1, 99 - pw)}%`,
      top: `${clamp(cy - ph / 2, 1.5, 98.5 - ph)}%`,
      width: `${pw}%`,
      height: `${ph}%`,
    },
    bg: {
      backgroundSize: `${100 / fw}% ${100 / fh}%`,
      backgroundPosition: `${W === w ? 0 : (x1 / (W - w)) * 100}% ${H === h ? 0 : (y1 / (H - h)) * 100}%`,
    },
    // where the name label fits: above the pop-out, below it, or inside its top-left corner
    label: (() => {
      const top = clamp(cy - ph / 2, 1.5, 98.5 - ph)
      const room = 9 * (W / H) / 2 // ~label height as % of frame height
      if (top >= room) return 'above'
      if (100 - (top + ph) >= room) return 'below'
      return 'inside'
    })(),
  }
}

export default function ZoomShot({ src, alt, size, spots = [], active, onChange, maxScale = 2.2, fullSize = false }) {
  const cur = active != null ? spots[active] : null
  const g = cur ? geometry(cur, size, maxScale) : null

  return (
    <div className="group/zoom relative select-none" style={{ aspectRatio: `${size[0]} / ${size[1]}` }}
      onMouseLeave={() => onChange(null)}>
      <img src={src} srcSet={fullSize ? undefined : shotSrcSet(src)} sizes="(min-width: 1280px) 1150px, 94vw" alt={alt} loading="lazy" decoding="async" draggable="false" className="block h-full w-full" />

      {/* dim the rest of the screen while a part is zoomed */}
      <div className={`pointer-events-none absolute inset-0 bg-navy/45 transition-opacity duration-300 ${cur ? 'opacity-100' : 'opacity-0'}`} />

      {/* clickable / hoverable areas */}
      {spots.map((s, i) => {
        const geo = geometry(s, size, maxScale)
        const on = i === active
        return (
          <button key={s.title} type="button" aria-label={`Zoom in on ${s.title}`} aria-pressed={on}
            onMouseEnter={() => onChange(i)} onFocus={() => onChange(i)}
            onClick={(e) => { e.stopPropagation(); onChange(on ? null : i) }}
            style={geo.spot}
            className={`absolute z-10 rounded-lg outline-none transition duration-200 ${on ? '' : 'ring-2 ring-transparent group-hover/zoom:ring-brand/40 hover:!ring-brand focus-visible:!ring-brand'}`}>
            {!on && (
              <span className="absolute right-1 top-1 flex h-3 w-3">
                <span className="absolute h-full w-full animate-ping rounded-full bg-brand opacity-60" />
                <span className="relative h-3 w-3 rounded-full border-2 border-white bg-brand shadow" />
              </span>
            )}
          </button>
        )
      })}

      {/* enlarged pop-out */}
      <AnimatePresence>
        {cur && (
          <motion.div key={cur.title} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            style={g.pop} className="pointer-events-none absolute z-20">
            <div className="h-full w-full overflow-hidden rounded-xl border-[3px] border-white bg-white shadow-[0_30px_60px_-15px_rgba(11,20,55,.65)] ring-2 ring-brand"
              style={{ backgroundImage: `url(${src})`, backgroundRepeat: 'no-repeat', ...g.bg }} />
            <span className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-brand px-3.5 py-1.5 text-[13px] font-extrabold text-white shadow-lg ${{ above: 'bottom-full mb-2', below: 'top-full mt-2', inside: 'top-2 !left-2 !translate-x-0' }[g.label]}`}>
              {cur.title}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
