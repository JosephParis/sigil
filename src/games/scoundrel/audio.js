/**
 * Audio for Scoundrel: a thin controller over Howler.
 *
 * One module-level singleton owns every sound. Music is a single looping bed
 * that crossfades when the game phase changes; SFX are short one-shots fired
 * from gameplay. A global mute (persisted to localStorage) is the only user
 * control for now, surfaced as the TopBar speaker toggle.
 *
 * Files live under /public/audio and are loaded lazily on first play. Until a
 * file exists the Howl just errors quietly and that cue stays silent, so the
 * whole system is safe to ship before the audio has been sourced. Drop the
 * files in (see public/audio/README.md) and they start playing with no code
 * change.
 *
 * Browser autoplay policy: Howler auto-unlocks the AudioContext on the first
 * user gesture, so the opening track may not sound until the first click. That
 * is expected and unavoidable on the web.
 *
 * iOS/iPadOS: see applyAudioSession below, which decides whether the game mixes
 * with the player's own music or plays through the silent switch.
 */
import { Howl, Howler } from 'howler'
import { useSyncExternalStore } from 'react'
import { assetUrl } from '../../buildTarget.js'

const MUTE_KEY = 'scoundrel:muted'
const MUSIC_VOL_KEY = 'scoundrel:musicVolume'
const SFX_VOL_KEY = 'scoundrel:sfxVolume'
const SILENT_MODE_KEY = 'scoundrel:playInSilentMode'
const DEFAULT_MUSIC_VOLUME = 0.45
const DEFAULT_SFX_VOLUME = 0.7
const MUSIC_FADE_MS = 600

const clamp01 = v => Math.max(0, Math.min(1, v))

function loadVolume(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    const v = parseFloat(raw)
    return Number.isFinite(v) ? clamp01(v) : fallback
  } catch {
    return fallback
  }
}

function storeVolume(key, v) {
  try {
    localStorage.setItem(key, String(v))
  } catch {
    // storage disabled; the volume still applies for this session
  }
}

// Music beds, keyed to match game.phase exactly so phase changes map straight
// to a track. victory/gameover are one-shot stings (loop off); the two live
// phases loop.
//
// gameover opts out of the fade-in. It is a single bell struck once, and its
// whole character is in the attack -- fading up over 600ms turns the strike
// into a swell, which is the difference between a death sound and a piece of
// music. The file is cut to start on the transient (scripts/build-bell-cues.sh)
// so this plays the toll on the same frame the death screen appears. The
// outgoing bed still fades out underneath it.
const MUSIC = {
  sanctuary: { src: '/audio/music/sanctuary.mp3', loop: true },
  descent: { src: '/audio/music/descent.mp3', loop: true },
  victory: { src: '/audio/music/victory.mp3', loop: false },
  gameover: { src: '/audio/music/gameover.mp3', loop: false, fadeIn: false },
}

// Short one-shots. Wire these from gameplay via audio.sfx('<id>') as the game
// grows; the registry is here so adding a cue is just a file plus a call.
const SFX = {
  cardFlip: { src: '/audio/sfx/card-flip.mp3' },
  equip: { src: '/audio/sfx/equip.mp3' },
  hit: { src: '/audio/sfx/hit.mp3' },
  heal: { src: '/audio/sfx/heal.mp3' },
  flee: { src: '/audio/sfx/flee.mp3' },
  sigil: { src: '/audio/sfx/sigil.mp3' },
  // Sanctuary actions.
  boon: { src: '/audio/sfx/boon.mp3' },
  forge: { src: '/audio/sfx/forge.mp3' },
  descend: { src: '/audio/sfx/descend.mp3' },
}

// Safari 16.4+ only. Nothing else has the concept, and needs none of this.
export const hasAudioSession = () =>
  typeof navigator !== 'undefined' && !!navigator.audioSession

/**
 * Choose how the game shares the speaker on iOS/iPadOS (issue 50).
 *
 * `ambient` (the default) mixes under whatever the player is listening to, but
 * iOS silences it with the ringer switch. `playback` ignores the switch, but
 * takes the audio focus and stops the player's music or podcast. No type does
 * both, so playing through silent mode is a setting the player opts into, and
 * even then a game making no sound never takes the focus.
 */
function applyAudioSession(type) {
  try {
    if (hasAudioSession()) navigator.audioSession.type = type
  } catch {
    // Unsupported value or a locked-down session; Web Audio still works, it
    // just keeps the default category.
  }
}

function loadSilentMode() {
  try {
    return localStorage.getItem(SILENT_MODE_KEY) === 'true'
  } catch {
    return false
  }
}

function loadMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === 'true'
  } catch {
    return false
  }
}

function storeMuted(muted) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? 'true' : 'false')
  } catch {
    // storage disabled; mute still works for the session
  }
}

class AudioController {
  constructor() {
    this.muted = loadMuted()
    this.musicVolume = loadVolume(MUSIC_VOL_KEY, DEFAULT_MUSIC_VOLUME)
    this.sfxVolume = loadVolume(SFX_VOL_KEY, DEFAULT_SFX_VOLUME)
    this.silentMode = loadSilentMode()
    // Before Howler.mute() below, which is what first creates the AudioContext:
    // the session type has to be in place by then.
    this._applySession()
    this.listeners = new Set()
    this.howls = new Map() // cacheKey -> Howl
    this.currentMusicId = null
    // True while the bed is held in place by pauseMusic. Distinct from "no
    // track": currentMusicId still names the held bed, so resumeMusic knows
    // what to continue and playMusic knows not to start anything meanwhile.
    this.musicPaused = false
    // Apply the persisted mute to the global Howler bus up front so a player
    // who muted last visit never hears a stray frame on load.
    Howler.mute(this.muted)
  }

  // -- mute state (also a React store via useMuted below) --------------

  get isMuted() {
    return this.muted
  }

  setMuted(muted) {
    const next = !!muted
    if (next === this.muted) return
    this.muted = next
    storeMuted(next)
    Howler.mute(next)
    this._applySession()
    this.listeners.forEach(fn => fn())
  }

  // -- sharing the speaker (iOS/iPadOS, see applyAudioSession) ----------

  get playsInSilentMode() {
    return this.silentMode
  }

  setPlayInSilentMode(on) {
    const next = !!on
    if (next === this.silentMode) return
    this.silentMode = next
    try {
      localStorage.setItem(SILENT_MODE_KEY, String(next))
    } catch {
      // storage disabled; the choice still applies for this session
    }
    this._applySession()
    this.listeners.forEach(fn => fn())
  }

  _applySession() {
    const audible = !this.muted && (this.musicVolume > 0 || this.sfxVolume > 0)
    applyAudioSession(this.silentMode && audible ? 'playback' : 'ambient')
  }

  toggleMuted() {
    this.setMuted(!this.muted)
  }

  // -- per-channel volume (0..1) ---------------------------------------

  setMusicVolume(v) {
    const next = clamp01(v)
    if (next === this.musicVolume) return
    this.musicVolume = next
    storeVolume(MUSIC_VOL_KEY, next)
    this._applySession()
    // Apply live to the bed that's currently playing so the change is instant.
    if (this.currentMusicId) {
      const howl = this.howls.get(`music:${this.currentMusicId}`)
      if (howl && !howl._scoundrelFailed) howl.volume(next)
    }
    this.listeners.forEach(fn => fn())
  }

  setSfxVolume(v) {
    const next = clamp01(v)
    if (next === this.sfxVolume) return
    this.sfxVolume = next
    storeVolume(SFX_VOL_KEY, next)
    this._applySession()
    // One-shots read the level at play time (see sfx), so nothing to apply now.
    this.listeners.forEach(fn => fn())
  }

  subscribe(fn) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  // -- howl cache ------------------------------------------------------

  _howl(kind, id, config) {
    const cacheKey = `${kind}:${id}`
    let howl = this.howls.get(cacheKey)
    if (howl) return howl
    howl = new Howl({
      // Resolved against the deployment base rather than used as written. The
      // registry paths are absolute so the tooling can read them straight out of
      // this file (visual/audio-assets.spec.js, visual/robots-and-payload.spec.js),
      // but they are the one class of asset Vite's `base` cannot rewrite -- they
      // are strings assembled at runtime, not imports. Left alone, a build served
      // from a subdirectory requests /audio/... at the host's root and every cue
      // 404s into the silent-failure path below: no music, no error, nothing to
      // notice. assetUrl is the identity function when BASE_URL is '/'.
      src: [assetUrl(config.src)],
      loop: !!config.loop,
      volume: kind === 'music' ? this.musicVolume : this.sfxVolume,
      // Swallow load failures (e.g. file not added yet) so a missing cue is
      // silent rather than a thrown error. Mark it so we never re-fade to it.
      //
      // Silent in production is the right behaviour, but it also hid two cues
      // that were registered and never added, leaving the win and death screens
      // mute for a long time with nothing to notice (issue 03). Say so in dev, so
      // the next missing file announces itself. visual/audio-assets.spec.js
      // checks the whole registry resolves.
      onloaderror: () => {
        howl._scoundrelFailed = true
        if (!import.meta.env.PROD) {
          console.warn(`[audio] cue failed to load, will stay silent: ${config.src}`)
        }
      },
    })
    this.howls.set(cacheKey, howl)
    return howl
  }

  // -- music -----------------------------------------------------------

  /**
   * Crossfade to the track for `id` (a game.phase value). Same id while it is
   * already current is a no-op, so this is safe to call from a phase effect on
   * every render. Unknown id stops music.
   */
  playMusic(id) {
    if (id === this.currentMusicId) return
    const config = MUSIC[id]
    this.stopMusic()
    this.currentMusicId = config ? id : null
    if (!config) return
    const howl = this._howl('music', id, config)
    if (howl._scoundrelFailed) return
    // Phase moved while the game is paused (retiring from the pause menu, say).
    // Select the bed but leave it silent -- resumeMusic starts it when the menu
    // closes. Without this the new track would play over a paused game.
    if (this.musicPaused) return
    // A cue marked fadeIn: false starts at full level, for cues whose attack is
    // the point (see MUSIC). Everything else eases in.
    if (config.fadeIn === false) {
      howl.volume(this.musicVolume)
      howl.play()
      return
    }
    howl.volume(0)
    howl.play()
    howl.fade(0, this.musicVolume, MUSIC_FADE_MS)
  }

  stopMusic() {
    const prev = this.currentMusicId
    this.currentMusicId = null
    if (!prev) return
    const howl = this.howls.get(`music:${prev}`)
    if (!howl || howl._scoundrelFailed) return
    // A held bed has nothing to fade: Howler only runs a fade on a playing
    // sound, so the 'fade' event would never arrive and the track would sit
    // paused forever instead of stopping. Halt it flat instead.
    if (!howl.playing()) {
      howl.stop()
      return
    }
    // Fade out, then halt so a re-entry to this track restarts cleanly.
    howl.fade(howl.volume(), 0, MUSIC_FADE_MS)
    howl.once('fade', () => howl.stop())
  }

  /** The Howl for the current bed, or null if there is none worth touching. */
  _currentMusicHowl() {
    if (!this.currentMusicId) return null
    const howl = this.howls.get(`music:${this.currentMusicId}`)
    return howl && !howl._scoundrelFailed ? howl : null
  }

  /**
   * Hold the bed where it is. Unlike stopMusic this keeps the playhead, so
   * resumeMusic continues the bar the player left rather than restarting the
   * track from the top. Idempotent, and safe with no track playing.
   */
  pauseMusic() {
    if (this.musicPaused) return
    this.musicPaused = true
    const howl = this._currentMusicHowl()
    if (howl?.playing()) howl.pause()
  }

  /**
   * Release the hold. Resumes from the playhead, or starts the bed that
   * playMusic selected while paused (that one begins at full level: it has no
   * position to continue from, and easing in behind an already-dismissed menu
   * would just delay the music).
   */
  resumeMusic() {
    if (!this.musicPaused) return
    this.musicPaused = false
    const howl = this._currentMusicHowl()
    if (!howl || howl.playing()) return
    howl.volume(this.musicVolume)
    howl.play()
  }

  // -- sfx -------------------------------------------------------------

  sfx(id) {
    const config = SFX[id]
    if (!config) return
    const howl = this._howl('sfx', id, config)
    if (howl._scoundrelFailed) return
    // Read the current level at play time so a volume change applies to the
    // very next cue without touching the cached Howl elsewhere.
    howl.volume(this.sfxVolume)
    howl.play()
  }
}

export const audio = new AudioController()

// React bindings: subscribe a component to a piece of audio state. All three
// share the one listener set, so any change re-renders the bound controls.
// Server snapshots match the client defaults to keep hydration consistent.
export function useMuted() {
  return useSyncExternalStore(
    fn => audio.subscribe(fn),
    () => audio.isMuted,
    () => false,
  )
}

export function useMusicVolume() {
  return useSyncExternalStore(
    fn => audio.subscribe(fn),
    () => audio.musicVolume,
    () => DEFAULT_MUSIC_VOLUME,
  )
}

export function useSfxVolume() {
  return useSyncExternalStore(
    fn => audio.subscribe(fn),
    () => audio.sfxVolume,
    () => DEFAULT_SFX_VOLUME,
  )
}

export function usePlayInSilentMode() {
  return useSyncExternalStore(
    fn => audio.subscribe(fn),
    () => audio.playsInSilentMode,
    () => false,
  )
}
