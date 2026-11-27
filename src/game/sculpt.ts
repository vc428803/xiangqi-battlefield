import type { Faction, PieceType } from './pieces'
import { createSculptKit } from './sculptKit'

type Kit = ReturnType<typeof createSculptKit>
const models: Record<PieceType, (kit: Kit) => void> = {
  GENERAL({ lacquer, trim, box, oval, taper, helmet }) {
    taper(lacquer,[0,.21,0],.11,.21,.42)
    box(trim,[0,.37,0],[.32,.17,.20])
    for (const x of [-.16,.16]) oval(lacquer,[x,.42,0],[.09,.068,.115])
    helmet(0,.54,0)
    box(trim,[0,.655,0],[.24,.055,.15])
    oval(lacquer,[0,.735,-.035],[.045,.11,.10],[-.32,0,0])
  },
  ADVISOR({ lacquer, trim, ivory, box, oval, taper, helmet }) {
    taper(lacquer,[0,.21,0],.09,.17,.42)
    helmet(0,.46,0)
    oval(trim,[-.12,.27,.095],[.135,.205,.045],[0,0,-.12])
    oval(lacquer,[-.12,.27,.134],[.105,.162,.019])
    box(ivory,[.155,.42,.02],[.048,.43,.025],[0,0,-.22])
  },
  ELEPHANT({ lacquer, ivory, legs, box, oval, taper }) {
    legs('#787572',.14,.16)
    oval('#86827c',[0,.30,-.02],[.24,.20,.265])
    box(lacquer,[0,.48,-.06],[.29,.095,.28])
    oval('#96918a',[0,.36,.20],[.15,.16,.13])
    for(const side of [-1,1]) {
      oval('#77736f',[side*.15,.37,.16],[.092,.14,.055])
      taper(ivory,[side*.089,.275,.302],.035,.005,.14,7,[-.82,0,0])
    }
    oval('#86827c',[0,.242,.307],[.052,.14,.05],[-.20,0,0])
  },
  CHARIOT({ lacquer, trim, wood, wheels, flag, box }) {
    wheels(-.105,.145)
    box(wood,[0,.21,0],[.38,.10,.46])
    for(const x of [-.17,.17]) box(lacquer,[x,.32,-.04],[.045,.17,.35])
    box(trim,[0,.32,.15],[.36,.16,.05])
    for(const x of [-.11,.11]) box(wood,[x,.17,.235],[.035,.045,.23])
    flag(-.085,.69,-.13)
  },
  HORSE({ lacquer, wood, iron, legs, oval, taper, helmet }) {
    legs(wood,.088,.155)
    oval(wood,[0,.265,0],[.132,.13,.23])
    oval(wood,[0,.40,.14],[.088,.16,.09],[.36,0,0])
    oval(wood,[0,.51,.22],[.081,.082,.13])
    for(const x of [-.043,.043]) taper(wood,[x,.594,.16],0,.033,.10)
    oval(iron,[0,.24,-.224],[.042,.13,.045],[.4,0,0])
    taper(lacquer,[0,.439,-.07],.07,.11,.19)
    helmet(0,.555,-.07)
  },
  CANNON({ lacquer, trim, wood, iron, wheels, box, taper }) {
    wheels(.01,.157)
    box(wood,[0,.13,-.075],[.25,.09,.39])
    taper(iron,[0,.26,.05],.10,.12,.51,12,[1.27,0,0])
    taper(trim,[0,.325,.26],.12,.12,.065,12,[1.27,0,0])
    taper('#191c1e',[0,.338,.297],.076,.076,.018,12,[1.27,0,0])
    box(lacquer,[0,.11,-.245],[.135,.11,.18])
  },
  SOLDIER({ lacquer, trim, wood, ivory, iron, box, taper, helmet }) {
    for(const x of [-.06,.06]) box(iron,[x,.08,0],[.077,.16,.10])
    taper(lacquer,[0,.238,0],.102,.125,.22)
    helmet(0,.39,0)
    box(trim,[.09,.255,.01],[.13,.06,.075])
    taper(wood,[.152,.28,.03],.014,.018,.55)
    taper(ivory,[.152,.608,.03],0,.045,.14,4)
  },
}

export function sculpt(type: PieceType, faction: Faction) {
  const kit = createSculptKit(faction)
  models[type](kit)
  return kit.finish()
}
