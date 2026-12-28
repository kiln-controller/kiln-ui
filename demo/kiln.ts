// Simulated kiln, follows the behaviour of esphome-kiln-api (components/kiln_api/kiln_api.cpp)

export type Step = [ramp: number, target: number, hold: number]
export type LogLevel = 'I' | 'W'

export interface Reply {
  status: number
  body: { status: string; reason?: string }
}

const ROOM_TEMPERATURE = 20
const MAX_TEMPERATURE = 1500
const MAX_BODY_SIZE = 4096
// the PID deadband of example_kiln_api.yml plus the margin of 1 degree
const REACHED_BELOW = 2
const REACHED_ABOVE = 1.5
// heating in degrees per hour when cold, drops to 0 at the maximum temperature
const HEATING_RATE = 600
// part of the difference with the room that is lost per hour with the heater off
const COOLING_RATE = 0.25

const error = (status: number, reason: string): Reply => ({ status, body: { status: 'error', reason } })

export class Kiln {
  temperature = ROOM_TEMPERATURE
  private on = false
  private target = 0
  private step = 0
  private runtime = 0
  private remainingHold = -1
  private finishedAgo = -1
  private startTemperature = 0
  private name = ''
  private steps: Step[] = []
  private stepRuntimes: number[] = []
  private log: (level: LogLevel, message: string) => void

  constructor(log: (level: LogLevel, message: string) => void = () => {}) {
    this.log = log
  }

  // POST /kiln/schedule
  start(body: string): Reply {
    if (new TextEncoder().encode(body).length > MAX_BODY_SIZE) return error(413, 'schedule too large')

    const invalid = () => {
      this.log('W', 'Rejected invalid schedule')
      return error(400, 'expected a name and a schedule with [ramp, target, hold] steps, ramp at least 1')
    }
    let request: any
    try {
      request = JSON.parse(body)
    } catch {
      return invalid()
    }
    if (typeof request?.name !== 'string' || !Array.isArray(request.schedule)) return invalid()
    const steps: Step[] = []
    for (const step of request.schedule) {
      if (!Array.isArray(step) || step.length !== 3 || step.some((value) => typeof value !== 'number')) return invalid()
      if (Math.trunc(step[0]) <= 0) return invalid()
      if (step[1] > MAX_TEMPERATURE) {
        this.log('W', `Rejected schedule, target above the max_temperature of ${MAX_TEMPERATURE}°C`)
        return error(400, 'target above the max_temperature of the climate')
      }
      steps.push(step.map(Math.trunc) as Step)
    }
    if (steps.length === 0) return invalid()

    this.log('I', `Starting schedule ${request.name}, heating kiln`)
    this.reset()
    this.name = request.name
    this.steps = steps
    this.startTemperature = Math.trunc(this.temperature)
    this.target = this.temperature
    this.on = true
    return { status: 200, body: { status: 'ok' } }
  }

  // DELETE /kiln/schedule
  stop(): Reply {
    if (this.finishedAgo >= 0) this.log('I', `Wiped the report of schedule ${this.name}`)
    else this.log('I', `Cancelled schedule ${this.name}, shutdown kiln`)
    this.on = false
    this.reset()
    return { status: 200, body: { status: 'ok' } }
  }

  // the state event of /kiln/state
  state() {
    return {
      step: this.step,
      runtime: this.runtime,
      start_temperature: this.startTemperature,
      temperature: this.temperature,
      step_runtimes: this.stepRuntimes,
      remaining_hold: this.remainingHold,
      finished_ago: this.finishedAgo,
      schedule: { name: this.name, steps: this.steps },
    }
  }

  // runs one simulated second
  tick() {
    this.control()

    const loss = (COOLING_RATE * (this.temperature - ROOM_TEMPERATURE)) / 3600
    const heating =
      (HEATING_RATE * (1 - (this.temperature - ROOM_TEMPERATURE) / (MAX_TEMPERATURE - ROOM_TEMPERATURE))) / 3600
    const wanted = this.on ? this.target - this.temperature : -loss
    this.temperature += Math.min(Math.max(wanted, -loss), heating)
  }

  private reset() {
    this.name = ''
    this.steps = []
    this.stepRuntimes = []
    this.step = 0
    this.runtime = 0
    this.remainingHold = -1
    this.finishedAgo = -1
  }

  // KilnApi::update()
  private control() {
    if (this.steps.length === 0) return
    if (this.step >= this.steps.length) {
      // the finished run is kept as a report until it is wiped
      if (this.finishedAgo < 0) {
        this.log('I', 'Shutdown kiln')
        this.on = false
      }
      this.finishedAgo++
      return
    }
    this.runtime++
    this.stepRuntimes[this.step] = (this.stepRuntimes[this.step] ?? 0) + 1

    const [ramp, target, hold] = this.steps[this.step]
    const heating = this.step === 0 || target >= this.steps[this.step - 1][1]
    const next = this.target + (heating ? ramp : -ramp) / 3600
    const rampDone = heating ? next >= target : next <= target
    const reached = heating ? this.temperature >= target - REACHED_BELOW : this.temperature <= target + REACHED_ABOVE

    if (this.remainingHold < 0 && rampDone && reached) {
      this.log('I', 'Target reached')
      if (hold <= 0) {
        this.step++
        this.log('I', `Moving to step ${this.step} in schedule`)
        return
      }
      this.target = target
      this.remainingHold = hold * 60
      this.log('I', `Hold started, duration: ${Math.floor(hold / 60)}h ${hold % 60}m 0s`)
    }
    if (this.remainingHold === 1) {
      this.log('I', 'Hold done')
      this.remainingHold = -1
      this.step++
    } else if (this.remainingHold > 1) {
      this.remainingHold--
    } else {
      this.target = rampDone ? target : next
    }
  }
}
