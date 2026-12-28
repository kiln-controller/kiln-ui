// Replaces the connection to the kiln with a simulated one, runs completely in the browser
import { Kiln, type LogLevel } from './kiln'

// Simulated seconds per second, change it with ?speed=
const DEFAULT_SPEED = 120
const speed = Number(new URLSearchParams(location.search).get('speed')) || DEFAULT_SPEED

const EXAMPLE_SCHEDULES = {
  Bisque: [[60, 120, 60], [100, 600, 0], [150, 1000, 10]],
  Glaze: [[150, 600, 0], [100, 1220, 15], [80, 1000, 0]],
  'Too hot (gets rejected)': [[100, 1600, 0]],
}

class MockEventSource extends EventTarget {
  static sources: MockEventSource[] = []
  readonly path: string

  constructor(url: string | URL) {
    super()
    this.path = new URL(url, location.href).pathname
    MockEventSource.sources.push(this)
  }
  close() {
    MockEventSource.sources = MockEventSource.sources.filter((source) => source !== this)
  }
  static send(path: string, event: string, data: string) {
    for (const source of this.sources) {
      if (source.path === path) source.dispatchEvent(new MessageEvent(event, { data }))
    }
  }
}

// Same format as the ESPHome logger, including the colors
function log(level: LogLevel, message: string) {
  const color = { I: '\x1b[0;32m', W: '\x1b[0;33m' }[level]
  MockEventSource.send('/events', 'log', `${color}[${level}][kiln_api_demo:001]: ${message}\x1b[0m`)
}

const kiln = new Kiln(log)
const sendState = () => MockEventSource.send('/kiln/state', 'state', JSON.stringify(kiln.state()))

const realFetch = window.fetch.bind(window)
window.fetch = async (input, init) => {
  const request = new Request(input, init)
  if (new URL(request.url).pathname !== '/kiln/schedule') return realFetch(input, init)

  const body = await request.text()
  await new Promise((resolve) => setTimeout(resolve, 200)) // the ESP8266 isn't instant either
  if (request.method !== 'POST' && request.method !== 'DELETE') return new Response(null, { status: 405 })
  const reply = request.method === 'POST' ? kiln.start(body) : kiln.stop()
  sendState()
  return Response.json(reply.body, { status: reply.status })
}
window.EventSource = MockEventSource as unknown as typeof EventSource

// The firmware upload is a normal form, which would leave the page
document.addEventListener('submit', (event) => {
  event.preventDefault()
  alert('This is a demo, there is no kiln to upload firmware to')
})

if ((localStorage.getItem('schedules') ?? '{}') === '{}') {
  localStorage.setItem('schedules', JSON.stringify(EXAMPLE_SCHEDULES))
}

// The UI places the graph at now minus the runtime, so its clock has to run as fast as the kiln
const realNow = Date.now.bind(Date)
let simulatedNow = realNow()
Date.now = () => simulatedNow

// Browsers slow down timers in background tabs, so follow the real clock
let last = realNow()
let pending = 0
setInterval(() => {
  const now = realNow()
  // at most a day at once, for a computer that was asleep
  pending = Math.min(pending + ((now - last) / 1000) * speed, 24 * 3600)
  last = now
  for (; pending >= 1; pending--) {
    kiln.tick()
    simulatedNow += 1000
  }
  sendState()
}, 1000)
