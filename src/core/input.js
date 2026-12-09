const shortcuts = new Map([
  ['Escape', 'pause'], ['KeyP', 'pause'], ['KeyC', 'camera'], ['KeyR', 'reset'],
  ['KeyF', 'photo'], ['F3', 'debug'], ['Enter', 'capture'],
])
const drivingKeys = new Set([
  'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp',
  'Space', 'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE', 'KeyI', 'KeyK',
])
const gamepadActions = [
  [9, 'pause'], [3, 'camera'], [8, 'reset'], [12, 'photo'], [0, 'capture'],
]

function deadzone(value, threshold = 0.12) {
  const magnitude = Math.abs(value)
  return magnitude > threshold ? Math.sign(value) * (magnitude - threshold) / (1 - threshold) : 0
}

export function createInput(actionCallback) {
  const held = new Set()
  const state = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false, pitch: 0, roll: 0 }
  let activePad = -1
  let lastButtons = 0

  function clear() {
    held.clear()
    state.throttle = state.brake = state.steer = state.pitch = state.roll = 0
    state.boost = state.handbrake = false
  }
  function keyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
    const tag = event.target?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) {
      if (event.code !== 'Escape') return
    }
    if ((tag === 'BUTTON' || tag === 'A') && (event.code === 'Enter' || event.code === 'Space')) return
    const action = shortcuts.get(event.code)
    if (action) {
      event.preventDefault()
      if (!event.repeat) actionCallback(action)
    } else if (drivingKeys.has(event.code)) {
      event.preventDefault()
      held.add(event.code)
    }
  }
  function keyUp(event) { held.delete(event.code) }
  function visibilityChanged() { if (document.hidden) clear() }
  window.addEventListener('keydown', keyDown)
  window.addEventListener('keyup', keyUp)
  window.addEventListener('blur', clear)
  document.addEventListener('visibilitychange', visibilityChanged)

  let gamepadSupported = typeof navigator.getGamepads === 'function'
  function read() {
    let pad
    if (gamepadSupported) {
      try {
        const devices = navigator.getGamepads()
        pad = devices[activePad]
        if (!pad?.connected) {
          activePad = -1
          lastButtons = 0
          for (let i = 0; i < devices.length; i++) {
            if (devices[i]?.connected) { pad = devices[i]; activePad = i; break }
          }
        }
      } catch {
        // Embedded browsers may disallow access under their permissions policy.
        gamepadSupported = false
      }
    }
    const buttons = pad?.buttons
    const axes = pad?.axes
    if (buttons) {
      let pressed = 0
      for (let i = 0; i < gamepadActions.length; i++) {
        const binding = gamepadActions[i]
        if (buttons[binding[0]]?.pressed) {
          const bit = 1 << i
          pressed |= bit
          if (!(lastButtons & bit)) actionCallback(binding[1])
        }
      }
      lastButtons = pressed
    }
    const steer = Number(held.has('KeyD') || held.has('ArrowRight')) - Number(held.has('KeyA') || held.has('ArrowLeft'))
    state.throttle = Math.max(Number(held.has('KeyW')), buttons?.[7]?.value || 0)
    state.brake = Math.max(Number(held.has('KeyS') || held.has('ArrowDown')), buttons?.[6]?.value || 0)
    state.steer = steer || deadzone(axes?.[0] || 0)
    state.handbrake = held.has('Space') || !!buttons?.[1]?.pressed
    state.boost = held.has('ArrowUp') || held.has('ShiftLeft') || held.has('ShiftRight') || !!buttons?.[4]?.pressed
    state.pitch = Number(held.has('KeyI')) - Number(held.has('KeyK')) || -deadzone(axes?.[3] || 0)
    state.roll = Number(held.has('KeyE')) - Number(held.has('KeyQ')) || deadzone(axes?.[2] || 0)
    return state
  }
  function dispose() {
    clear()
    window.removeEventListener('keydown', keyDown)
    window.removeEventListener('keyup', keyUp)
    window.removeEventListener('blur', clear)
    document.removeEventListener('visibilitychange', visibilityChanged)
  }
  return { read, clear, dispose }
}
