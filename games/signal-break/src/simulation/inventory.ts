import type { Stuff } from './drops.ts'
import { boltEject, boltLock, Firearm, usp, type WeaponSpec } from './firearm.ts'
import { grenades, releaseTime, supply, type GrenadeKind, type Strength, type Toss } from './grenades.ts'
import { attacks, knifeDrawTime, knifeRunSpeed, type Cut, type Swing } from './knife.ts'
import { runSpeed, tick } from './player.ts'

export type Slot = WeaponSpec['slot']
export type ScopeLevel = 0 | 1 | 2
// Everything that can be in the hands. Each has its own key.
export type Gear = Slot | 'knife' | 'device' | GrenadeKind
export type WeaponAction = Gear | 'cycle' | 'last' | 'drop'

export interface WeaponInput {
  fire: boolean
  firePressed?: boolean
  aim: boolean
  aimPressed?: boolean
  cancelThrow?: boolean
  reload: boolean
  action?: WeaponAction
}

export const deviceDrawTime = .4

function isSlot(item: Gear): item is Slot {
  return item === 'primary' || item === 'secondary'
}

export class Inventory {
  readonly slots: Partial<Record<Slot, Firearm>> = { secondary: new Firearm(usp) }
  readonly counts = { he: 0, flash: 0, smoke: 0 }
  held: Gear = 'secondary'
  // The gun that returns after a throw, and that bots keep while they hold something else.
  private selected: Slot = 'secondary'
  // What was in the hands before, the latest first.
  private recent: Gear[] = []
  private carried = false
  private nextSwing = 0
  swing: Swing | undefined
  private fireHeld = false
  private aimHeld = false
  private time = 0
  private reloadQueued = false
  private waitForRelease = false
  private mixedUntil = 0
  scopeLevel: ScopeLevel = 0
  strength: Strength | undefined
  release = 0
  draw = 0
  reload = 0
  // What left the hands in this tick.
  thrown: Stuff | undefined

  get firearm() { return this.slots[this.selected] }
  get active() { return isSlot(this.held) ? this.slots[this.held] : undefined }
  get device() { return this.held === 'device' }
  get grenade() { return grenades.find(kind => kind === this.held) }
  // It is also out for want of a gun, until one is found.
  private get unarmed() { return isSlot(this.held) && !this.active }
  get knife() { return this.held === 'knife' || this.unarmed }
  get topSpeed() { return this.knife || this.device ? knifeRunSpeed : runSpeed }
  get drawTime() {
    return this.active?.spec.drawTime ?? (this.device ? deviceDrawTime : this.grenade ? .34 : knifeDrawTime)
  }
  get boltProgress() { return this.active?.boltProgress(this.time) ?? 1 }
  get cycling() { return this.boltProgress < 1 }
  get ready() { return !this.draw && !this.reload && !this.release && !this.cycling }
  get canStow() { return this.ready && !this.strength && !this.swing }
  get reloadProgress() { return this.reload && this.active ? 1 - this.reload / this.active.spec.reloadTime : 0 }

  get striking() {
    if (!this.swing || !this.knife) return
    const { cut, start } = this.swing
    const elapsed = this.time - start
    if (elapsed >= attacks[cut].contact && elapsed - tick < attacks[cut].contact) return cut
    return undefined
  }

  attack(cut: Cut) {
    if (!this.knife || !this.ready || this.waitForRelease || this.time < this.nextSwing) return
    this.swing = { cut, start: this.time }
    this.nextSwing = this.time + attacks[cut].duration
  }

  get boltEvent() {
    const gun = this.active
    if (!gun?.hasScope || this.draw) return
    const before = gun.boltProgress(this.time - tick)
    const now = this.boltProgress
    if (before < boltEject && now >= boltEject) return 'eject'
    if (before < boltLock && now >= boltLock) return 'lock'
    return undefined
  }

  private has(item: Gear) {
    if (isSlot(item)) return !!this.slots[item]
    return item === 'knife' || (item === 'device' ? this.carried : this.counts[item] > 0)
  }

  private take(item: Gear) {
    if (isSlot(item)) this.selected = item
    if (item === this.held) return
    this.recent = [this.held, ...this.recent.filter(other => other !== item && other !== this.held)]
    this.held = item
  }

  // A new gun comes with a full magazine. Whoever buys it in the middle of a
  // round has to draw it, unless it only goes into the holster.
  issue(spec: WeaponSpec) {
    const { slot } = spec
    this.slots[slot] = new Firearm(spec)
    if (slot === 'secondary' && this.slots.primary && this.held !== slot) return
    this.take(slot)
    this.stow()
    this.release = 0
    if (!this.time) this.draw = 0
  }

  // The device knows who carries it. Whoever held it has a gun in hand again
  // once it lies on the ground. The press that planted it must not fire that.
  carry(carried: boolean) {
    this.carried = carried
    if (carried || !this.device) return
    this.waitForRelease = true
    this.returnToGun()
  }

  // What falls out of the hands of whoever goes down. A canister still in the
  // hand has no fuse, even during the release swing.
  spill() {
    const { firearm, grenade } = this, stuff: Stuff[] = []
    if (firearm) stuff.push({ gun: firearm })
    if (grenade) {
      stuff.push({ grenade })
      this.counts[grenade]--
      this.release = 0
      this.strength = undefined
      this.held = this.selected
    }
    return stuff
  }

  hasRoom(stuff: Stuff) {
    return stuff.gun ? !this.slots[stuff.gun.spec.slot] : this.counts[stuff.grenade] < supply[stuff.grenade]
  }

  // Stow what was caught or found, and hand out the gun that it replaces. After
  // throwing the last gun the knife is a fallback. Anything can take its place,
  // but never that of a knife that was drawn on purpose.
  receive(stuff: Stuff) {
    const { unarmed } = this
    let found: Gear
    let left: Firearm | undefined
    if (stuff.gun) {
      found = stuff.gun.spec.slot
      left = this.slots[found]
      if (!this.firearm) this.selected = found
      this.slots[found] = stuff.gun
      if (left && this.held === found) this.stow()
    } else {
      found = stuff.grenade
      this.counts[found]++
    }
    if (unarmed) {
      this.take(found)
      this.swing = undefined
      this.draw = this.drawTime
    }
    return left
  }

  private returnToGun() {
    this.take(this.slots.primary ? 'primary' : 'secondary')
    this.draw = this.drawTime
  }

  // Let go of what is in the hands. Only the knife stays. The disruptor looks
  // after itself.
  private discard(): Stuff | undefined {
    const { active, grenade } = this
    if (this.strength || (!active && !grenade)) return
    if (grenade) this.counts[grenade]--
    else if (active) delete this.slots[active.spec.slot]
    this.returnToGun()
    this.stow()
    return grenade ? { grenade } : { gun: active! }
  }

  private find(action: Exclude<WeaponAction, 'drop'>) {
    if (action === 'cycle') {
      const start = this.grenade ? grenades.indexOf(this.grenade) + 1 : 0
      return [...grenades.slice(start), ...grenades.slice(0, start)].find(kind => this.counts[kind])
    }
    if (action !== 'last') return this.has(action) ? action : undefined
    // Skip what has been thrown or dropped since. At first nothing came before.
    const order: readonly Gear[] = [...this.recent, 'primary', 'secondary', 'knife']
    return order.find(item => item !== this.held && this.has(item))
  }

  equip(action: Exclude<WeaponAction, 'drop'>) {
    const item = this.find(action)
    if (!item || item === this.held) return
    const { knife } = this
    this.take(item)
    if (!knife || !this.knife) this.stow()
  }

  // Break off whatever the hands were doing and bring up what they hold now.
  // Only a completed reload replaces the magazine. Moving a gun between a slot
  // and the ground transfers the same instance, including its ammo.
  private stow() {
    this.reload = 0
    this.swing = undefined
    this.draw = this.drawTime
    this.scopeLevel = 0
    this.reloadQueued = false
    if (this.strength) this.waitForRelease = true
    this.strength = undefined
    this.mixedUntil = 0
  }

  // Bots share equipment timing with the player, but Guard owns their
  // trigger and magazine. A throw consumes its slot only when it leaves.
  stepGear(input: WeaponInput, time: number, stowed = false): Toss | undefined {
    this.time = time
    if (this.swing && time >= this.nextSwing) this.swing = undefined
    this.thrown = undefined

    this.draw = Math.max(0, this.draw - tick)
    // Releasing commits the throw. Holding either button never starts a fuse.
    if (this.grenade && this.strength && this.release) {
      this.release = Math.max(0, this.release - tick)
      if (this.release) return
      const toss = { kind: this.grenade, strength: this.strength }
      this.counts[this.grenade]--
      this.strength = undefined
      this.returnToGun()
      return toss
    }
    if (input.cancelThrow) {
      this.strength = undefined
      this.mixedUntil = 0
    }
    if (input.action === 'drop') this.thrown = this.discard()
    else if (input.action) this.equip(input.action)
    if (!input.fire && !input.aim) this.waitForRelease = false
    if (stowed) this.scopeLevel = 0
    if (stowed || this.draw || this.waitForRelease || !this.grenade) return
    if (input.fire || input.aim) {
      // A two-button release can straddle adjacent simulation ticks.
      if (input.fire && input.aim) this.mixedUntil = time + .065
      this.strength = time < this.mixedUntil ? 'mixed' : input.fire ? 'overhand' : 'underhand'
    } else if (this.strength) this.release = releaseTime
    return undefined
  }

  step(input: WeaponInput, time: number, stowed = false): Firearm | Toss | undefined {
    const pressed = input.firePressed ?? (input.fire && !this.fireHeld)
    const toggle = input.aimPressed ?? (input.aim && !this.aimHeld)
    this.fireHeld = input.fire
    this.aimHeld = input.aim

    const toss = this.stepGear(input, time, stowed)
    // Stowed guns still settle, but an empty magazine must not start an automatic reload.
    if (toss || stowed || this.draw || this.waitForRelease || this.grenade || this.device) return toss
    if (this.knife) {
      if (input.aim || toggle) this.attack('stab')
      else if (input.fire || pressed) this.attack('slash')
      return
    }
    const gun = this.active
    if (!gun) return

    // During a bolt cycle a tap cancels either pending zoom instead of
    // advancing it. Otherwise each press selects the next optical stop.
    if (gun.hasScope && toggle && gun.ammo && !this.reload && !this.reloadQueued) {
      if (!this.scopeLevel) this.scopeLevel = 1
      else this.scopeLevel = this.scopeLevel === 1 && !this.cycling ? 2 : 0
    }
    if (this.cycling) {
      if (input.reload) this.reloadQueued = true
      if (this.reloadQueued) this.scopeLevel = 0
      return
    }

    if (this.reload > 0) {
      this.reload = Math.max(0, this.reload - tick)
      if (!this.reload) gun.ammo = gun.spec.capacity
    } else if ((input.reload || this.reloadQueued || !gun.ammo) && gun.ammo < gun.spec.capacity) {
      this.reload = gun.spec.reloadTime
      this.scopeLevel = 0
      this.reloadQueued = false
    }

    if (this.reload || !input.fire || !gun.fire(time, pressed)) return
    if (!gun.ammo) this.scopeLevel = 0
    return gun
  }
}
