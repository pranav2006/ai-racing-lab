import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, Bot, CarFront, ChevronDown, CircleHelp, Gauge, Pause, Play, RotateCcw, Settings2, Trophy, Zap } from 'lucide-react'
import {
  TRACKS,
  sampleTrack,
  makeCar,
  step,
  observe,
  observeDriver,
  generateRacingLine,
  getAIDriverInput,
  type Car,
  type Track,
  type Vec,
  buildTrackGeometry
} from './sim'

function fmt(t: number) {
  if (!Number.isFinite(t) || t <= 0) return '--:--.---'

  const minutes = Math.floor(t / 60)
  const seconds = t % 60

  return `${minutes}:${seconds.toFixed(3).padStart(6, '0')}`
}
function draw(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  track: Track,
  pts: Vec[],
  racingLine: Vec[],
  car: Car,
  showLine: boolean,
  camera: boolean
) {
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#0c121b'; ctx.fillRect(0, 0, w, h)
  const scale = Math.min(w / 760, h / 570) * 0.91
  const cx = camera ? w / 2 : w / 2, cy = camera ? h / 2 : h / 2
  const ox = camera ? car.x : 0, oy = camera ? car.y : 0
  const tr = (p: Vec) => ({ x: cx + (p.x - ox) * scale, y: cy + (p.y - oy) * scale })
  ctx.save()
  ctx.strokeStyle = 'rgba(148,163,184,.08)'; ctx.lineWidth = 1
  for (let x = 0; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
  for (let y = 0; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
  const path = (offset: number) => { ctx.beginPath(); pts.forEach((p, i) => { const prev = pts[(i + pts.length - 1) % pts.length], next = pts[(i + 1) % pts.length], dx = next.x - prev.x, dy = next.y - prev.y, l = Math.hypot(dx, dy) || 1; const q = tr({ x: p.x - dy / l * offset, y: p.y + dx / l * offset }); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y) }); ctx.closePath() }
  path(0); ctx.strokeStyle = '#273344'; ctx.lineWidth = track.width * scale; ctx.lineJoin = 'round'; ctx.stroke()
  path(track.width / 2); ctx.strokeStyle = '#d1d9e5'; ctx.lineWidth = 2; ctx.stroke()
  path(-track.width / 2); ctx.strokeStyle = '#d1d9e5'; ctx.lineWidth = 2; ctx.stroke()
  path(0); ctx.setLineDash([12, 12]); ctx.strokeStyle = 'rgba(226,232,240,.25)'; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([])
  const start = tr(pts[0]), next = tr(pts[4]), ang = Math.atan2(next.y - start.y, next.x - start.x)
  ctx.save(); ctx.translate(start.x, start.y); ctx.rotate(ang); ctx.fillStyle = '#e8edf5'; ctx.fillRect(-3, -track.width * scale / 2, 6, track.width * scale); ctx.restore()
  if (showLine) {
    ctx.beginPath()

    for (let i = 0; i < racingLine.length; i += 2) {
      const p = tr(racingLine[i])
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)
    }

    ctx.closePath()
    ctx.strokeStyle = 'rgba(56,189,248,.95)'
    ctx.lineWidth = 2.5
    ctx.setLineDash([])
    ctx.stroke()
}
  const p = tr(car)
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(car.heading)
  ctx.shadowColor = '#000'; ctx.shadowBlur = 14
  ctx.fillStyle = '#f04d4d'; ctx.beginPath(); ctx.moveTo(18 * scale, -7 * scale); ctx.lineTo(7 * scale, -9 * scale); ctx.lineTo(-13 * scale, -8 * scale); ctx.lineTo(-17 * scale, -5 * scale); ctx.lineTo(-17 * scale, 5 * scale); ctx.lineTo(-13 * scale, 8 * scale); ctx.lineTo(7 * scale, 9 * scale); ctx.closePath(); ctx.fill()
  ctx.shadowBlur = 0; ctx.fillStyle = '#fca5a5'; ctx.fillRect(-3 * scale, -5 * scale, 8 * scale, 10 * scale)
  ctx.fillStyle = '#171d28'; ctx.fillRect(-12 * scale, -11 * scale, 7 * scale, 4 * scale); ctx.fillRect(-12 * scale, 7 * scale, 7 * scale, 4 * scale); ctx.fillRect(8 * scale, -11 * scale, 7 * scale, 4 * scale); ctx.fillRect(8 * scale, 7 * scale, 7 * scale, 4 * scale)
  ctx.restore()
  if (car.offTrack) { ctx.fillStyle = '#fb7185'; ctx.font = '600 12px sans-serif'; ctx.fillText('OFF TRACK', p.x + 20, p.y - 20) }
  ctx.restore()
}
export default function App() {
  const [trackId, setTrackId] = useState(TRACKS[0].id), track = TRACKS.find(t => t.id === trackId)!, pts = useMemo(() => sampleTrack(track), [track])
  const racingLine = useMemo(
  () => generateRacingLine(pts, track.width),
  [pts, track.width]
)
  const [car, setCar] = useState<Car>(() => makeCar(sampleTrack(TRACKS[0])))
  const [running, setRunning] = useState(false), [showLine, setShowLine] = useState(false), [camera, setCamera] = useState(false)
  const [mode, setMode] = useState<'human' | 'ai'>('human')
  const [keys, setKeys] = useState<Record<string, boolean>>({})
  const [fps, setFps] = useState(60)
  const canvas = useRef<HTMLCanvasElement>(null), carRef = useRef(car), timeRef = useRef(0), raf = useRef<number>(0), keysRef = useRef(keys)
  carRef.current = car; keysRef.current = keys
  const reset = useCallback(() => { const c = makeCar(pts); carRef.current = c; setCar(c); timeRef.current = 0 }, [pts])
  useEffect(() => { reset(); setRunning(false) }, [trackId, reset])
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault(); setKeys(k => ({ ...k, [e.key.toLowerCase()]: true })) }
    const up = (e: KeyboardEvent) => setKeys(k => ({ ...k, [e.key.toLowerCase()]: false }))
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [])
  useEffect(() => {
    let last = performance.now()
    let frames = 0
    let stamp = last

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.04)
      last = now

      if (running) {
        const k = keysRef.current

        const humanInput = {
          steer:
            (k.a || k.arrowleft ? -1 : 0) +
            (k.d || k.arrowright ? 1 : 0),

          throttle: k.w || k.arrowup ? 1 : 0,
          brake: k.s || k.arrowdown ? 1 : 0
        }

        const currentCar = carRef.current

        const input =
          mode === 'ai'
            ? getAIDriverInput(
                currentCar,
                observeDriver(currentCar, track, pts, racingLine)
              )
            : humanInput

        const nextCar = step(currentCar, track, pts, input, dt)

        carRef.current = nextCar
        setCar(nextCar)
      }

      const el = canvas.current

      if (el) {
        const rect = el.getBoundingClientRect()
        const dpr = Math.min(window.devicePixelRatio || 1, 2)

        if (
          el.width !== Math.round(rect.width * dpr) ||
          el.height !== Math.round(rect.height * dpr)
        ) {
          el.width = Math.round(rect.width * dpr)
          el.height = Math.round(rect.height * dpr)
        }

        const ctx = el.getContext('2d')

        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

          draw(
            ctx,
            rect.width,
            rect.height,
            track,
            pts,
            racingLine,
            carRef.current,
            showLine,
            camera
          )
        }
      }

      frames++

      if (now - stamp > 1000) {
        setFps(frames)
        frames = 0
        stamp = now
      }

      raf.current = requestAnimationFrame(loop)
    }

    raf.current = requestAnimationFrame(loop)

    return () => cancelAnimationFrame(raf.current)
  }, [running, track, pts, racingLine, showLine, camera, mode])
  const obs = observe(car, track, pts)

  const aiObs = observeDriver(
    car,
    track,
    pts,
    racingLine
  )
  const speed = car.speed * 3.6
  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><CarFront size={21} /></div><div><div className="brand-name">AI RACING <span>LAB</span></div><div className="brand-sub">AUTONOMOUS MOTORSPORT RESEARCH</div></div></div>
      <div className="top-status"><span className="live-dot" /><span>SIMULATION CORE</span><b>v0.3.0</b></div>
    </header>
    <main className="layout">
      <section className="main-column">
        <div className="page-heading"><div><div className="eyebrow">PLAYGROUND / SIMULATOR</div><h1>Race <em>simulation</em></h1><p>Test vehicle dynamics, explore circuits and prepare your first autonomous driver.</p></div><div className="sim-tag"><Activity size={14} /> 2D PHYSICS</div></div>
        <div className="track-toolbar">
          <div className="track-select"><label>SELECT CIRCUIT</label><select value={trackId} onChange={e => setTrackId(e.target.value)}>{TRACKS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select><ChevronDown size={15} /></div>
          <div className="toolbar-actions"><button className={showLine ? 'active' : ''} onClick={() => setShowLine(v => !v)}> <span className="line-icon" /> Racing line</button><button className={camera ? 'active' : ''} onClick={() => setCamera(v => !v)}>◎ Follow car</button></div>
        </div>
        <div className="canvas-wrap"><canvas ref={canvas} /><div className="canvas-label"><span className="live-dot" /> LIVE VIEW <span>·</span> {track.name.toUpperCase()}</div><div className="canvas-coords">X {car.x.toFixed(0)} · Y {car.y.toFixed(0)}</div><div className="canvas-help">{mode === 'ai' ? 'AUTONOMOUS DRIVER ACTIVE': 'WASD / ARROWS TO DRIVE'}</div></div>
        <div className="control-row">
          <div className="primary-controls"><button className="start-btn" onClick={() => setRunning(v => !v)}>{running ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}{running ? 'Pause' : 'Start driving'}</button><button className="icon-btn" onClick={reset} title="Reset car"><RotateCcw size={16} /></button></div>
          <div className="drive-mode">
            <span>DRIVER</span>

            <button
              className={mode === 'human' ? 'selected' : ''}
              onClick={() => {
                setMode('human')
                setKeys({})
              }}
            >
              Human
            </button>

            <button
              className={mode === 'ai' ? 'selected' : ''}
              onClick={() => {
                setMode('ai')
                setKeys({})
              }}
            >
              <Bot size={14} /> AI
            </button>
          </div>
        </div>
        <div className="track-description"><div className="track-icon"><Zap size={17} /></div><div><b>{track.name}</b><p>{track.description}</p></div><div className="track-width">WIDTH <b>{track.width} m</b></div></div>
      </section>
      <aside className="side-column">
        <div className="panel-title"><span>VEHICLE TELEMETRY</span><Settings2 size={16} /></div>
        <div className="speed-card"><div className="metric-label"><Gauge size={14} /> SPEED</div><div className="speed-value">{Math.round(speed)}<small>km/h</small></div><div className="speed-bar"><i style={{ width: `${Math.min(speed / 330 * 100, 100)}%` }} /></div><div className="speed-scale"><span>0</span><span>330 KM/H</span></div></div>

        <div className="metric-grid">
          <Metric
            label="THROTTLE"
            value={`${Math.round(car.throttle * 100)}%`}
            color="green"
          />

          <Metric
            label="BRAKE"
            value={`${Math.round(car.brake * 100)}%`}
            color="red"
          />

          <Metric
            label="STEERING"
            value={`${(car.steer * 100).toFixed(0)}%`}
            color="blue"
          />

          <Metric
            label="LATERAL SPEED"
            value={`${car.vy.toFixed(2)} m/s`}
          />

          <Metric
            label="LONGITUDINAL SPEED"
            value={`${car.vx.toFixed(2)} m/s`}
          />

          <Metric
            label="YAW RATE"
            value={`${car.yawRate.toFixed(2)} rad/s`}
          />
        </div>

        <div className="panel-section">
          <div className="section-heading">SESSION</div>
          <div className="session-row">
            <span>Current lap</span>
            <b>{car.lap + 1}</b>
          </div>
          <div className="session-row">
            <span>Lap time</span>
            <b className="mono">{fmt(car.lapStarted ? car.lapTime : 0)}</b>
          </div>
          <div className="session-row">
            <span>Best lap</span>
            <b className="mono">{fmt(car.bestLap)}</b>
          </div>
          <div className="session-row">
            <span>Last lap</span>
            <b className="mono">{fmt(car.lastLap)}</b>
          </div>
          <div className="session-row">
            <span>Track position</span>
            <b>{Math.round(car.progress * 100)}%</b>
          </div>
          <div className="session-row">
            <span>Track status</span>
            <b className={car.offTrack ? 'warning' : 'good'}>
              {car.offTrack ? 'OFF TRACK' : 'ON TRACK'}
            </b>
          </div>
        </div>

        <div className="panel-section">
          <div className="section-heading">
            AI OBSERVATION PREVIEW
            <span className="soon">STATE</span>
          </div>

          <div className="session-row">
            <span>Lateral offset</span>
            <b className="mono">{obs.offset.toFixed(2)} m</b>
          </div>

          <div className="session-row">
            <span>Heading error</span>
            <b className="mono">
              {(obs.headingError * 180 / Math.PI).toFixed(1)}°
            </b>
          </div>

          <div className="session-row">
            <span>Curvature ahead</span>
            <b className="mono">{obs.curvature.toFixed(4)}</b>
          </div>

          <div className="session-row">
            <span>Track progress</span>
            <b className="mono">
              {(car.progress * 100).toFixed(1)}%
            </b>
          </div>

          <div className="session-row">
            <span>Distance remaining</span>
            <b className="mono">
              {(
                (1 - car.progress) *
                buildTrackGeometry(pts).totalLength
              ).toFixed(1)} units
            </b>
          </div>

          <div className="session-row">
            <span>Slip angle</span>
            <b className="mono">
              {(obs.slipAngle * 180 / Math.PI).toFixed(2)}°
            </b>
          </div>

          <div className="session-row">
            <span>Lateral acceleration</span>
            <b className="mono">
              {obs.lateralAccel.toFixed(2)} m/s²
            </b>
          </div>

          <div className="session-row">
            <span>Grip utilization</span>
            <b className="mono">
              {(obs.gripUtilization * 100).toFixed(1)}%
            </b>
          </div>

          <div className="session-row">
            <span>Lookahead samples</span>
            <b>5 points</b>
          </div>

          <div className="session-row">
            <span>AI target X</span>
            <b className="mono">{aiObs.targetPoint.x.toFixed(1)}</b>
          </div>

          <div className="session-row">
            <span>AI target Y</span>
            <b className="mono">{aiObs.targetPoint.y.toFixed(1)}</b>
          </div>

          <div className="session-row">
            <span>Target curvature</span>
            <b className="mono">{aiObs.targetCurvature.toFixed(4)}</b>
          </div>

          <div className="session-row">
            <span>Target heading</span>
            <b className="mono">
              {(aiObs.targetHeading * 180 / Math.PI).toFixed(1)}°
            </b>
          </div>
        </div>

        <div className="panel-section"><div className="section-heading">SIMULATION STATUS</div><div className="session-row"><span>Render rate</span><b>{fps} FPS</b></div><div className="session-row"><span>Physics</span><b className="good">BICYCLE MODEL</b></div><div className="session-row"><span>Grip coefficient</span><b>1.35 μ</b></div></div>
        <div className="notice"><CircleHelp size={15} /><span>Early prototype: balanced kinematic bicycle dynamics with a simplified lateral grip limit. Not yet a full tyre or suspension model.</span></div>
      </aside>
    </main>
    <footer><span>AI RACING LAB <b>·</b> OPEN DEVELOPMENT</span><span>BUILT FOR GENERAL-PURPOSE AUTONOMOUS RACING</span></footer>
  </div>
}
function Metric({ label, value, color = '' }: { label: string, value: string, color?: string }) { return <div className="metric-box"><span>{label}</span><b className={color}>{value}</b></div> }
