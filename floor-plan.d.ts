import type { ComputedRef, InjectionKey, MaybeRefOrGetter, Ref } from 'vue'
import type { NkProductTheme } from './tokens'

/**
 * `@nordikode/components/floor-plan` (SIGN-2041): ONE implementation of the
 * floor plan — the drawing, the editing rules, the geometry, the furniture
 * symbols, the editor and the 3D view — for every app that shows or edits
 * rooms (floor plans in Sign, sketches in Sketch).
 *
 * This file is maintained by hand, like `index.d.ts` and `web.d.ts`: the
 * build does not write it. It is checked, though — `npm run type-check`
 * fails when the values declared here are not the ones `src/floor-plan`
 * exports (`src/floor-plan/declarations.check.ts`). A type changed in the
 * source is changed here in the same pull request.
 */

/** Flattens an intersection of props into one object type (the generic components below). */
type FloorPlanPrettify<T> = (T extends any ? { [K in keyof T]: T[K] } : { [K in keyof T as K]: T[K] }) & {}

/* ---------- The room document (src/floor-plan/model.ts) ---------- */

/**
 * The room document (SIGN-794, shared since SIGN-2041): the rooms of a floor
 * plan or a sketch, exactly as the API answers them. One or more rooms lie in
 * ONE common coordinate system — metres, seen from above, x to the right and
 * y downwards — so an SVG draws the numbers as they are.
 *
 * Everything is SI (metres, m², m³), and nothing is stored with a unit. What
 * a thing is stands in its type field (`kind`, `category`) — never in a
 * name. A type the code does not know is drawn neutrally; it is not guessed.
 *
 * The apps get the document from their own API (Sign: the floor plans in
 * cases, Sketch: the sketches) and hand it to the drawing and the editing
 * rules here. The types below are that document, field for field: an app
 * whose API type drifts from them fails its own type check. They are type
 * aliases, not interfaces, so they behave exactly like the object types an
 * API client generates.
 */
export type FloorPlanPoint = {
  x: number
  y: number
}
/** One point on a wall's upper edge (SIGN-1982): how far along the wall (0–1), and the height there. */
export type FloorPlanWallProfilePoint = {
  at: number
  height: number
}
export type FloorPlanWall = {
  id: string
  start: FloorPlanPoint
  end: FloorPlanPoint
  /** Metres. Null = not measured. */
  height: number | null
  /** The wall's upper edge when it is not level; null = level at `height`. */
  profile: FloorPlanWallProfilePoint[] | null
  /** `#rrggbb`. Null = the room's wall colour. */
  color: string | null
}
export type FloorPlanOpening = {
  id: string
  /** `door`, `window` or `opening` — see `toFloorPlanOpeningKind`. */
  kind: string
  start: FloorPlanPoint
  end: FloorPlanPoint
  height: number | null
  /** Metres from the floor to the lower edge. */
  sill: number | null
  /** For a door: the end it is hinged at — see `toFloorPlanDoorHinge`. */
  hinge: string | null
  /** For a door: the side it opens to — see `toFloorPlanDoorSwing`. */
  swing: string | null
}
export type FloorPlanObject = {
  id: string
  /** See `toFloorPlanObjectCategory`. */
  category: string
  center: FloorPlanPoint
  width: number
  depth: number
  /** Radians. */
  rotation: number
  height: number | null
  /** Which form of its category the object is — see `toFloorPlanObjectVariant`. */
  variant: string | null
  /** Metres from the floor to the object's underside. Null = it stands on the floor. */
  elevation: number | null
}
/** The measurements of one room, computed by the server from the geometry. Null = not measured, never 0. */
export type FloorPlanMeasurements = {
  floorArea: number | null
  wallArea: number | null
  wallAreaGross: number | null
  ceilingArea: number | null
  perimeter: number | null
  ceilingHeight: number | null
  ceilingHeightMin: number | null
  volume: number | null
}
export type FloorPlanRoom = {
  id: string
  name: string
  /** See `toFloorPlanRoomCategory`. */
  category: string | null
  floorColor: string | null
  wallColor: string | null
  ceilingColor: string | null
  /** The floor as a polygon, in order. */
  outline: FloorPlanPoint[]
  walls: FloorPlanWall[]
  openings: FloorPlanOpening[]
  objects: FloorPlanObject[]
  /** The trades' layers (SIGN-2033). Left out = the room was read without them. */
  points?: FloorPlanLayerPoint[]
  runs?: FloorPlanLayerRun[]
  zones?: FloorPlanLayerZone[]
  measurements: FloorPlanMeasurements
}
/**
 * What the drawing, the 3D view and the editing rules need of a plan: its
 * rooms. The app's own plan type (with id, name, timestamps …) is passed as
 * it is — everything here that changes a plan gives the same type back.
 */
export type FloorPlanDocument = {
  rooms: FloorPlanRoom[]
}
/** One room as it is saved: the document without the measurements, which the server computes. */
export type FloorPlanRoomInput = {
  id: string
  name: string
  category: string | null
  floorColor: string | null
  wallColor: string | null
  ceilingColor: string | null
  outline: FloorPlanPoint[]
  walls: FloorPlanWall[]
  openings: FloorPlanOpening[]
  objects: FloorPlanObject[]
  /** Sent only when the room has the list: a list that is left out is kept by the server, an empty one removes its elements. */
  points?: FloorPlanLayerPoint[]
  runs?: FloorPlanLayerRun[]
  zones?: FloorPlanLayerZone[]
}
/** Åpningstypene tegningen har egne tegn for; alt annet tegnes som en nøytral åpning. */
export declare const FLOOR_PLAN_OPENING_KINDS: readonly ["door", "window", "opening"]
export type FloorPlanOpeningKind = (typeof FLOOR_PLAN_OPENING_KINDS)[number]
export declare const toFloorPlanOpeningKind: (kind: string | null | undefined) => FloorPlanOpeningKind | null
/**
 * Hvilken ende av åpningen en dør er hengslet i, og hvilken side den slår
 * mot (SIGN-1982): venstre eller høyre for linja fra åpningens start til
 * slutt, slik planen er tegnet (x mot høyre, y nedover). Med retningen
 * (dx, dy) er venstre den siden (dy, −dx) peker mot. Nøklene eies av koden;
 * en verdi appen ikke kjenner, er «ikke oppgitt».
 */
export declare const FLOOR_PLAN_DOOR_HINGES: readonly ["start", "end"]
export type FloorPlanDoorHinge = (typeof FLOOR_PLAN_DOOR_HINGES)[number]
export declare const toFloorPlanDoorHinge: (hinge: string | null | undefined) => FloorPlanDoorHinge | null
export declare const FLOOR_PLAN_DOOR_SWINGS: readonly ["left", "right"]
export type FloorPlanDoorSwing = (typeof FLOOR_PLAN_DOOR_SWINGS)[number]
export declare const toFloorPlanDoorSwing: (swing: string | null | undefined) => FloorPlanDoorSwing | null
/** Antall åpninger av én type i rommet — telt på typefeltet, aldri på navn. */
export declare const countOpenings: (room: Pick<FloorPlanRoom, "openings">, kind: FloorPlanOpeningKind) => number
/** Et mål som faktisk er målt: et tall, ikke null og ikke NaN. Null er «ikke målt», aldri 0. */
export declare const measured: (value: number | null | undefined) => number | null
/**
 * Samlet gulvareal for plantegningen. Mangler ett rom arealet, finnes ikke
 * summen: et tall som bare gjelder noen av rommene ville sett ut som hele.
 */
export declare const totalFloorArea: (plan: FloorPlanDocument) => number | null
export interface FloorPlanBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}
/**
 * Rammen rundt alt tegningen viser: gulv, vegger og åpninger. Inventar
 * teller ikke — det står inne i rommene. Null når planen ikke har et
 * eneste punkt.
 */
export declare const floorPlanBounds: (plan: FloorPlanDocument) => FloorPlanBounds | null
/** Romtypene koden eier (`category` på rommet). */
export declare const FLOOR_PLAN_ROOM_CATEGORIES: readonly ["living_room", "bedroom", "bathroom", "kitchen", "dining_room"]
export type FloorPlanRoomCategory = (typeof FLOOR_PLAN_ROOM_CATEGORIES)[number]
export declare const toFloorPlanRoomCategory: (category: string | null | undefined) => FloorPlanRoomCategory | null
/** Inventartypene koden eier (`category` på inventaret): møbler og utstyr, med symbol i `floorPlanFurniture.json`. */
export declare const FLOOR_PLAN_FURNITURE_CATEGORIES: readonly ["storage", "refrigerator", "stove", "bed", "sink", "washer_dryer", "toilet", "bathtub", "oven", "dishwasher", "table", "sofa", "chair", "fireplace", "television", "stairs"]
/**
 * The structural object categories (SIGN-2014, contract 1.6): a column
 * carries the ceiling and a beam hangs under it. They are part of the
 * building, so «remove all furniture» never removes them, and they are drawn
 * by code — not by a symbol in `floorPlanFurniture.json`.
 */
export declare const FLOOR_PLAN_STRUCTURAL_OBJECT_CATEGORIES: readonly ["column", "beam"]
export type FloorPlanStructuralObjectCategory = (typeof FLOOR_PLAN_STRUCTURAL_OBJECT_CATEGORIES)[number]
/** Every object category the code owns: the furniture, then the structural ones. */
export declare const FLOOR_PLAN_OBJECT_CATEGORIES: readonly ["storage", "refrigerator", "stove", "bed", "sink", "washer_dryer", "toilet", "bathtub", "oven", "dishwasher", "table", "sofa", "chair", "fireplace", "television", "stairs", "column", "beam"]
export type FloorPlanObjectCategory = (typeof FLOOR_PLAN_OBJECT_CATEGORIES)[number]
export declare const toFloorPlanObjectCategory: (category: string | null | undefined) => FloorPlanObjectCategory | null
/** Is the object part of the building (a column, a beam)? Decided by the type field, never by a name. */
export declare const isStructuralObjectCategory: (category: string | null | undefined) => category is FloorPlanStructuralObjectCategory
/** One room as it is saved (SIGN-1980) — the same document for a floor plan and a sketch (SIGN-2014). The measurements are not sent. */
export declare const toFloorPlanRoomInput: (room: FloorPlanRoom) => FloorPlanRoomInput


/* ---------- Geometry (floorPlanGeometry.ts) ---------- */

/**
 * Geometrien bak plantegningen (SIGN-794). Alt regnes i planens egne tall —
 * meter, x mot høyre, y nedover — og tegneren avgjør selv hvor mange piksler
 * en meter er.
 */
export declare const distance: (from: FloorPlanPoint, to: FloorPlanPoint) => number
export declare const midpoint: (from: FloorPlanPoint, to: FloorPlanPoint) => FloorPlanPoint
export declare const isInside: (point: FloorPlanPoint, outline: readonly FloorPlanPoint[]) => boolean
/**
 * Punktet «midt i rommet», der navnet står. Tyngdepunktet holder for de
 * fleste rom; i et vinkelrom kan det havne utenfor gulvet, og da brukes
 * midten av det bredeste gulvstykket på samme høyde.
 */
export declare const roomCenter: (outline: readonly FloorPlanPoint[]) => FloorPlanPoint | null
/**
 * Enhetsvektoren vinkelrett på linjen, på den siden `toward` ligger
 * (`away: true` gir motsatt side). Null for en linje uten lengde.
 */
export declare const normalToward: (start: FloorPlanPoint, end: FloorPlanPoint, toward: FloorPlanPoint | null, away?: boolean) => FloorPlanPoint | null
export interface DoorSwing {
  /** Dørbladet: fra hengselet og rett inn i rommet, like langt som åpningen er bred. */
  leaf: {
    from: FloorPlanPoint
    to: FloorPlanPoint
  }
  /** Kvartsirkelen bladet slår, som SVG-sti i planens egne tall. */
  arc: string
}
/**
 * Enhetsvektoren vinkelrett på linjen fra `start` til `end`, på venstre
 * side slik planen er tegnet (x mot høyre, y nedover): med retningen
 * (dx, dy) er venstre den siden (dy, −dx) peker mot. Null for en linje uten
 * lengde.
 */
export declare const leftNormal: (start: FloorPlanPoint, end: FloorPlanPoint) => FloorPlanPoint | null
/** Det døra selv sier om hengsel og slag (SIGN-1982); null eller ukjent verdi er «ikke oppgitt». */
export interface DoorLeafFields {
  hinge?: string | null
  swing?: string | null
}
/**
 * Dørsymbolet: bladet står vinkelrett ut fra hengselet, like langt som
 * åpningen er bred, og buen går fra bladets ende til åpningens andre ende.
 * Hengselet er enden døra sier (`hinge`), og bladet står på siden den sier
 * (`swing`). Sier døra ingenting — en dør fra før feltene fantes — tegnes
 * tegnet for «dør» som før: hengslet i åpningens start, inn mot rommets
 * midte.
 */
export declare const doorSwing: (start: FloorPlanPoint, end: FloorPlanPoint, roomMiddle: FloorPlanPoint | null, door?: DoorLeafFields) => DoorSwing | null
/**
 * Vinkelen teksten langs en linje skrives i, i grader. Teksten står aldri
 * opp ned: vinkelen legges i (−90°, 90°]. Langs en loddrett linje leses den
 * nedenfra og opp (−90°) — på begge sider av planen, som på en tegning man
 * leser fra høyre.
 */
export declare const readableAngle: (start: FloorPlanPoint, end: FloorPlanPoint) => number
/** Hvor langt utenfor en vegg det sjekkes om det ligger et annet rom, i meter. */
export declare const SHARED_WALL_PROBE = 0.3
/**
 * Er veggen delt med et annet rom? Et punkt 0,3 m utenfor veggens midte —
 * på siden som vender bort fra rommets midte — ligger da på gulvet i et av
 * de andre rommene. En delt vegg får ikke mål i tegningen av hele planen;
 * målet står i tegningen av rommet alene.
 */
export declare const isSharedWall: (start: FloorPlanPoint, end: FloorPlanPoint, roomMiddle: FloorPlanPoint | null, otherOutlines: readonly (readonly FloorPlanPoint[])[]) => boolean
/**
 * Et mål rundet til to desimaler, nøyaktig slik serveren gjør det:
 * `floor(v × 100 + 0,5) / 100`. Samme formel, så forhåndsvisningen viser det
 * tallet lagringen kommer til å svare med.
 */
export declare const roundMeasurement: (value: number) => number
/** Avstanden fra et punkt til et linjestykke, og hvor langt ut på stykket (0–1) det nærmeste punktet ligger. */
export declare const distanceToSegment: (point: FloorPlanPoint, start: FloorPlanPoint, end: FloorPlanPoint) => {
  distance: number
  share: number
}
/** Flaten av en mangekant (skolissformelen), alltid positiv. */
export declare const polygonArea: (outline: readonly FloorPlanPoint[]) => number
export interface RoomMeasurements {
  floorArea: number | null
  wallArea: number | null
  wallAreaGross: number | null
  ceilingArea: number | null
  perimeter: number | null
  ceilingHeight: number | null
  ceilingHeightMin: number | null
  volume: number | null
}
interface MeasuredRoom {
  outline: readonly FloorPlanPoint[]
  walls: readonly {
    start: FloorPlanPoint
    end: FloorPlanPoint
    height?: number | null
    profile?: readonly WallProfilePoint[] | null
  }[]
  openings: readonly {
    start: FloorPlanPoint
    end: FloorPlanPoint
    height?: number | null
  }[]
}
/**
 * Rommets mål, regnet av geometrien slik serveren regner dem ved lagring
 * (SIGN-1980) — her bare for å vise tallene mens man redigerer; serverens
 * svar er fasiten. Meter, to desimaler (`roundMeasurement`). Et mål som
 * ikke kan regnes er null, aldri 0.
 *
 * - gulv: flaten av omrisset — null når den rundes til 0,00; tak = gulv
 * - omkrets: summen av vegglengdene når rommet har vegger med lengde, ellers omrissets omkrets
 * - takhøyde: medianen av veggenes positive høyder
 * - volum: gulv × takhøyde (urundet)
 * - vegger med åpninger: Σ lengde × høyde over veggene med positiv høyde
 * - vegger: det samme minus Σ bredde × høyde over ALLE åpningene, aldri under 0
 *
 * Et rom under skråtak (SIGN-1982) — minst én vegg har en overkant som ikke
 * er vannrett — måles etter den virkelige formen: en vegg teller med
 * gjennomsnittshøyden sin, takhøyden er veggenes høyeste punkt og
 * `ceilingHeightMin` det laveste, og takflaten og volumet er de til taket
 * veggene bærer (`floorPlanCeiling`). Kan taket ikke bygges over omrisset, er
 * taket lik gulvet og volumet ukjent. Ellers er `ceilingHeightMin` null.
 */
export declare const roomMeasurements: (room: MeasuredRoom) => RoomMeasurements


/* ---------- Ceilings and sloped walls (floorPlanCeiling.ts) ---------- */

/**
 * Taket i et rom under skråtak (SIGN-1982), regnet ut av veggene. En
 * skanning ser vegger og gulv, aldri taket: det den gir, er overkanten på
 * hver vegg (`profile`), og taket er flaten som hviler på overkantene.
 *
 * Regelen er kontraktens («Sloped ceilings» i cases `docs/API_CONTRACT.md`),
 * lik i cases, her og i Sign-appen:
 *
 * - **Et rom har skråtak** når minst én vegg har en overkant som ikke er
 *   vannrett. Alle andre rom har flatt tak, og ingenting av dette gjelder.
 * - **Spennretningen** er retningen de skrå veggene går i, vektet med
 *   lengden: halve vinkelen til Σ lengde × (cos 2θ, sin 2θ). Blir summen
 *   ingenting, avgjør den lengste skrå veggen (den første av to like lange).
 *   Mønet går på tvers av spennretningen.
 * - **En vegg bærer én kant av omrisset:** den kanten veggens midtpunkt er
 *   nærmest, innenfor 0,15 m. Takets høyde i et punkt på omrisset leses av
 *   overkanten til veggen som bærer kanten og er nærmest punktet (innenfor
 *   0,15 m). Uten en slik vegg, eller når den ikke har høyde, gjelder rommets
 *   vannrette høyde: medianen av de vannrette veggenes høyder — eller av de
 *   skrå veggenes høyeste punkt når ingen vegg er vannrett.
 * - **Inne i rommet** går høyden jevnt mellom de to stedene linja gjennom
 *   punktet, langs mønet, treffer omrisset.
 *
 * Flaten bygges i stykker: rommet deles i striper på tvers av spennretningen
 * ved hvert hjørne i omrisset, hver ende av en bærende vegg og hver knekk i
 * en overkant. I en stripe kommer omrissets kanter i par, og hvert par
 * avgrenser et firkantet stykke med en høyde i hvert hjørne.
 */
export interface CeilingPoint {
  x: number
  y: number
}
export interface WallProfilePoint {
  /** Andelen av veggens lengde fra start: 0 ved veggens start, 1 ved slutten. */
  at: number
  /** Høyden over gulvet der, i meter. */
  height: number
}
export interface CeilingWall {
  start: CeilingPoint
  end: CeilingPoint
  height?: number | null
  profile?: readonly WallProfilePoint[] | null
}
export interface CeilingRoom {
  outline: readonly CeilingPoint[]
  walls: readonly CeilingWall[]
}
/** Et punkt i taket: x og y som i planen, og høyden over gulvet. */
export type CeilingCorner = [number, number, number]
export interface CeilingPiece {
  /** Rundt stykket: langs den første kanten fra stripens start til slutt, og tilbake langs den andre. */
  corners: [CeilingCorner, CeilingCorner, CeilingCorner, CeilingCorner]
  /** Stripens bredde langs spennretningen. */
  span: number
}
/** En vegg bærer omrisskanten midtpunktet er så nær, i meter. */
export declare const CEILING_WALL_TOLERANCE = 0.15
/**
 * Veggens overkant når den ikke er vannrett; null for alt annet — ingen
 * overkant, færre enn to punkter, et punkt som ikke er tall, eller alle
 * punktene i samme høyde (da er veggen et rektangel, og `height` sier det).
 */
export declare const slopedProfile: (wall: Pick<CeilingWall, "profile">) => readonly WallProfilePoint[] | null
export declare const isSlopedRoom: (room: Pick<CeilingRoom, "walls">) => boolean
/** Høyden på veggens overkant `share` av veien fra start (0) til slutt (1); null for en vannrett vegg uten høyde. */
export declare const profileHeight: (wall: Pick<CeilingWall, "height" | "profile">, share: number) => number | null
/** Veggens gjennomsnittshøyde langs lengden (flaten under overkanten delt på lengden); null uten høyde. */
export declare const meanWallHeight: (wall: Pick<CeilingWall, "height" | "profile">) => number | null
/** Det laveste og det høyeste punktet på veggenes overkanter; null uten en eneste høyde. */
export declare const wallHeightRange: (walls: readonly Pick<CeilingWall, "height" | "profile">[]) => {
  min: number
  max: number
} | null
/** Rommets vannrette høyde: medianen av de vannrette veggenes høyder, eller av de skrå veggenes høyeste punkt. */
export declare const levelHeight: (walls: readonly Pick<CeilingWall, "height" | "profile">[]) => number | null
/**
 * Taket som firkantede stykker. Tomt for et rom uten skråtak, og for et
 * omriss som ikke omslutter noe.
 */
export declare const ceilingPieces: (room: CeilingRoom) => CeilingPiece[]
/**
 * Stykkene som trekanter, til å måle flaten og til å tegne den: fire per
 * stykke, fra hver side til punktet midt i stykket (snittet av de fire
 * hjørnene). En trekant uten flate på gulvet er ikke med.
 */
export declare const ceilingTriangles: (pieces: readonly CeilingPiece[]) => [CeilingCorner, CeilingCorner, CeilingCorner][]
/** Takets flate i m². Et stykke som ligger i ett plan måles nøyaktig; et som vrir seg, tett på. */
export declare const ceilingArea: (pieces: readonly CeilingPiece[]) => number
/**
 * Volumet mellom gulvet og taket i m³, nøyaktig for regelen: tvers over et
 * stykke endrer både bredden (langs mønet) og snittet av de to kanthøydene
 * seg jevnt, så volumet under det er spenn ÷ 6 × (w₀m₀ + 4·w½m½ + w₁m₁).
 */
export declare const ceilingVolume: (pieces: readonly CeilingPiece[]) => number
/**
 * Takets høyde over et punkt i rommet. Null for et rom uten skråtak, og når
 * punktet ikke kan plasseres mot omrisset.
 */
export declare const ceilingHeightAt: (room: CeilingRoom, point: CeilingPoint) => number | null
/** Så mange punkter kan en overkant ha. */
export declare const PROFILE_MAX_POINTS = 12
/**
 * En overkant uten punkter den ikke trenger: et punkt som ligger på den
 * rette linja mellom naboene (innenfor 5 mm) tas bort, og blir det likevel
 * flere enn tolv, tas de som betyr minst bort først. Endene står alltid.
 */
export declare const simplifyProfile: (points: readonly WallProfilePoint[], maxPoints?: number) => WallProfilePoint[]
/**
 * Overkanten en ny vegg fra `from` til `to` gjennom rommet får: takets høyde
 * ved hver ende og ved hver stripegrense veggen krysser, på hele
 * centimeter. Null for et rom uten skråtak og for en vegg uten lengde.
 */
export declare const ceilingProfileAlong: (room: CeilingRoom, from: CeilingPoint, to: CeilingPoint) => WallProfilePoint[] | null


/* ---------- The editing rules (floorPlanEditing.ts) ---------- */

/**
 * Redigeringsreglene for plantegninger (SIGN-1980), som rene funksjoner på
 * et rom eller en plan. De samme reglene er skrevet i Swift for Sign-appen
 * (`SignKit`), og oppførselen skal være lik på begge sider — fasiten er
 * kontrakten «Editing floor plans» (kapittel 3).
 *
 * Hver funksjon gir et NYTT rom (eller en ny plan) og rører aldri det den
 * fikk. En endring som ikke kan gjøres — ukjent id, ugyldig verdi, siste rom
 * — gir det samme objektet tilbake, så den som kaller ser på identiteten at
 * ingenting skjedde. Tall utenfor et gyldig område klemmes inn i området.
 *
 * Alt er meter, x mot høyre og y nedover, og alle posisjoner legges på
 * nærmeste hele centimeter. Målene (`measurements`) røres ikke her: de
 * regnes av geometrien (`roomMeasurements`) for visning, og av serveren ved
 * lagring.
 */
/** Rutenettet alle posisjoner legges på, i meter. */
export declare const GRID = 0.01
/** En veggende «står i» et hjørne når den er nærmere enn dette. */
export declare const CORNER_TOLERANCE = 0.05
/** En åpning «står på» veggen midtpunktet dens er nærmest, innenfor dette. */
export declare const OPENING_WALL_TOLERANCE = 0.15
/** Et hjørne som dras, legger seg på nabohjørnets x eller y innenfor dette. */
export declare const SNAP_TOLERANCE = 0.05
/** En åpning står alltid minst så langt fra hver veggende. */
export declare const OPENING_MARGIN = 0.05
/** En vegg kortere enn dette får ingen ny åpning. */
export declare const OPENING_MIN_WALL = 0.3
/** Den smaleste åpningen et menneske kan sette. */
export declare const OPENING_MIN_WIDTH = 0.05
export declare const CEILING_HEIGHT_RANGE: {
  readonly min: 0.5
  readonly max: 30
}
export declare const WALL_LENGTH_RANGE: {
  readonly min: 0.1
  readonly max: 200
}
export declare const OBJECT_SIZE_RANGE: {
  readonly min: 0.05
  readonly max: 20
}
/** Hvor høyt over gulvet inventarets underside kan være (SIGN-1987). */
export declare const OBJECT_ELEVATION_RANGE: {
  readonly min: 0
  readonly max: 20
}
export declare const OPENING_HEIGHT_RANGE: {
  readonly min: 0.05
  readonly max: 30
}
export declare const OPENING_SILL_RANGE: {
  readonly min: 0
  readonly max: 30
}
export declare const ROOM_NAME_MAX_LENGTH = 120
export declare const PLAN_NAME_MAX_LENGTH = 120
/** Høyden i ett punkt på en veggs overkant: taket kan gå helt ned til gulvet. */
export declare const WALL_PROFILE_HEIGHT_RANGE: {
  readonly min: 0
  readonly max: 30
}
export declare const WALL_PROFILE_MAX_POINTS = 12
/** Et knekkpunkt står minst så langt fra naboene, som andel av veggens lengde. */
export declare const WALL_PROFILE_MIN_GAP = 0.001
/** Grensene en plan har i kontrakten: rom per plan, og punkter, vegger, åpninger og inventar per rom. */
export declare const PLAN_MAX_ROOMS = 50
export declare const ROOM_MAX_OUTLINE_POINTS = 200
export declare const ROOM_MAX_WALLS = 200
export declare const ROOM_MAX_OPENINGS = 200
export declare const ROOM_MAX_OBJECTS = 300
/** Det minste gulvet et rom kan ha etter en deling, i m². */
export declare const ROOM_MIN_AREA = 0.01
/** To rom kan slås sammen når de har hver sin kant langs samme linje, høyst så langt fra hverandre (veggen mellom dem). */
export declare const MERGE_GAP = 0.4
/** … og kantene ligger langs hverandre minst så langt. */
export declare const MERGE_MIN_OVERLAP = 0.1
/** Det som kan velges i tegningen. */
export type FloorPlanSelection = {
  kind: 'room'
  roomId: string
} | {
  kind: 'wall'
  roomId: string
  wallId: string
} | {
  kind: 'corner'
  roomId: string
  index: number
} | {
  kind: 'opening'
  roomId: string
  openingId: string
} | {
  kind: 'object'
  roomId: string
  objectId: string
} | {
  /** The trades' layers (SIGN-2034): a point, a run or a zone, by its id. */
  kind: FloorPlanLayerKind
  roomId: string
  elementId: string
}
/**
 * En posisjon eller lengde lagt på nærmeste hele centimeter: `v × 100` rundet
 * til nærmeste heltall, halve bort fra null (Swift: `(v * 100).rounded() / 100`).
 */
export declare const snap: (value: number) => number
/** Nye id-er er UUID-er, som ellers i planen. */
export declare const newFloorPlanId: () => string
/**
 * En farge er data personen har valgt: `#` og seks heksadesimale sifre.
 * Tas imot med store eller små bokstaver, lagres med små. Alt annet er
 * ingen farge (null).
 */
export declare const normalizeColor: (color: string | null | undefined) => string | null
/** Nytt navn på plantegningen: 1–120 tegn etter at mellomrom i endene er fjernet. */
export declare const renamePlan: <P extends {
  name: string
}>(plan: P, name: string) => P
/** Nytt navn: 1–120 tegn etter at mellomrom i endene er fjernet. */
export declare const renameRoom: (room: FloorPlanRoom, name: string) => FloorPlanRoom
/** Romtypen, eller ingen (null). En type koden ikke kjenner settes ikke. */
export declare const setRoomCategory: (room: FloorPlanRoom, category: string | null) => FloorPlanRoom
export declare const setRoomFloorColor: (room: FloorPlanRoom, color: string | null) => FloorPlanRoom
export declare const setRoomWallColor: (room: FloorPlanRoom, color: string | null) => FloorPlanRoom
/** Takfargen (SIGN-1981). Taket tegnes ikke i planen; fargen vises i 3D-visningen. */
export declare const setRoomCeilingColor: (room: FloorPlanRoom, color: string | null) => FloorPlanRoom
/** Takhøyden: høyden på hver vegg i rommet, 0,5–30 m. Taket blir flatt: en skrå overkant på en vegg fjernes. */
export declare const setCeilingHeight: (room: FloorPlanRoom, height: number) => FloorPlanRoom
/** Sletter rommet. Det siste rommet i en plan kan ikke slettes — da slettes planen. */
export declare const deleteRoom: <P extends FloorPlanDocument>(plan: P, roomId: string) => P
/** Bytter ut ett rom i planen med det `edit` gir; gir samme plan tilbake når rommet er urørt. */
export declare const updateRoom: <P extends FloorPlanDocument>(plan: P, roomId: string, edit: (room: FloorPlanRoom) => FloorPlanRoom) => P
export interface OpeningSeat {
  wall: FloorPlanWall
  /** Avstanden langs veggen fra veggens start til åpningens nærmeste ende. */
  distance: number
  width: number
  /** Åpningens start ligger lenger ut på veggen enn slutten. */
  reversed: boolean
}
/**
 * Veggen åpningen står på: den hvis linjestykke åpningens midtpunkt er
 * nærmest, innenfor 0,15 m (er to like nær, vinner den første). Null når
 * ingen vegg er nær nok.
 */
export declare const openingSeat: (room: Pick<FloorPlanRoom, "walls">, opening: Pick<FloorPlanOpening, "start" | "end">) => OpeningSeat | null
interface OpeningDefaults {
  width: number
  height: number
  sill: number
}
/** Størrelsen en ny åpning får: dør 0,8 × 2,0 m, vindu 1,0 × 1,2 m med brystning 0,9 m, åpning 0,9 × 2,0 m. */
export declare const OPENING_DEFAULTS: Record<FloorPlanOpeningKind, OpeningDefaults>
/**
 * Ny åpning midt på veggen, i typens standardstørrelse — smalere når veggen
 * er kort (alltid minst 0,05 m til hver veggende). En vegg kortere enn 0,3 m
 * får ingen åpning.
 */
export declare const addOpening: (room: FloorPlanRoom, wallId: string, kind: FloorPlanOpeningKind, id?: string) => FloorPlanRoom
/** Skyver åpningen langs veggen sin: `distanceFromWallStart` er avstanden fra veggens start til åpningens nærmeste ende. */
export declare const moveOpening: (room: FloorPlanRoom, openingId: string, distanceFromWallStart: number) => FloorPlanRoom
/** Ny bredde rundt samme midtpunkt, klemt så åpningen står inne i veggen. */
export declare const resizeOpening: (room: FloorPlanRoom, openingId: string, width: number) => FloorPlanRoom
/** Åpningens avstand fra veggens start når midtpunktet dras til `point` — det `moveOpening` skal ha. */
export declare const openingDistanceAt: (room: FloorPlanRoom, openingId: string, point: FloorPlanPoint) => number | null
/**
 * Typen: dør, vindu eller åpning. Størrelsen står. Bare en dør har blad: blir
 * åpningen en dør, sier den hvordan den står (hengslet i starten, inn mot
 * rommet); blir den noe annet, er hengsel og slag borte.
 */
export declare const setOpeningKind: (room: FloorPlanRoom, openingId: string, kind: string) => FloorPlanRoom
/**
 * Siden av åpningen rommet ligger på: venstre eller høyre for linja fra
 * åpningens start til slutt (se `leftNormal`), etter rommets midte. Kan det
 * ikke avgjøres — ingen midte, eller midten ligger på linja — er det venstre.
 */
export declare const openingRoomSide: (room: Pick<FloorPlanRoom, "outline">, opening: Pick<FloorPlanOpening, "start" | "end">) => FloorPlanDoorSwing
/**
 * Slik døra står: enden den er hengslet i, og siden den slår mot. Det døra
 * selv sier gjelder; sier den ingenting, er den hengslet i starten og slår
 * inn mot rommet — slik en dør uten feltene alltid har vært tegnet.
 */
export declare const doorLeaf: (room: Pick<FloorPlanRoom, "outline">, opening: Pick<FloorPlanOpening, "start" | "end" | "hinge" | "swing">) => {
  hinge: FloorPlanDoorHinge
  swing: FloorPlanDoorSwing
}
/** Enden døra er hengslet i: åpningens start eller slutt. Bare dører; en ukjent verdi endrer ingenting. */
export declare const setDoorHinge: (room: FloorPlanRoom, openingId: string, hinge: string) => FloorPlanRoom
/** Siden døra slår mot: venstre eller høyre for linja fra åpningens start til slutt. Bare dører; en ukjent verdi endrer ingenting. */
export declare const setDoorSwing: (room: FloorPlanRoom, openingId: string, swing: string) => FloorPlanRoom
/**
 * Slik et menneske sier det, stående i rommet med ansiktet mot døra: er
 * hengslene til venstre eller til høyre, og slår døra inn i rommet (mot en)
 * eller ut av det?
 */
export declare const doorHingeSide: (room: Pick<FloorPlanRoom, "outline">, opening: Pick<FloorPlanOpening, "start" | "end" | "hinge" | "swing">) => "left" | "right"
export declare const doorOpensInward: (room: Pick<FloorPlanRoom, "outline">, opening: Pick<FloorPlanOpening, "start" | "end" | "hinge" | "swing">) => boolean
/** Hengslene til venstre eller høyre, sett fra rommet. */
export declare const setDoorHingeSide: (room: FloorPlanRoom, openingId: string, side: "left" | "right") => FloorPlanRoom
/** Døra slår inn i rommet (`true`) eller ut av det. */
export declare const setDoorOpensInward: (room: FloorPlanRoom, openingId: string, inward: boolean) => FloorPlanRoom
/** Åpningens høyde (0,05–30 m), eller ikke målt (null). */
export declare const setOpeningHeight: (room: FloorPlanRoom, openingId: string, height: number | null) => FloorPlanRoom
/** Brystningen: høyden fra gulvet til åpningens underkant (0–30 m), eller ikke målt (null). */
export declare const setOpeningSill: (room: FloorPlanRoom, openingId: string, sill: number | null) => FloorPlanRoom
export declare const deleteOpening: (room: FloorPlanRoom, openingId: string) => FloorPlanRoom
/**
 * Flytter hjørnet `cornerIndex` i omrisset til `to`. Hver veggende som sto i
 * det gamle hjørnet (innenfor 0,05 m) følger med, og åpningene på veggene
 * som flyttet seg settes tilbake på veggens nye linje.
 */
export declare const moveCorner: (room: FloorPlanRoom, cornerIndex: number, to: FloorPlanPoint) => FloorPlanRoom
/**
 * Hvor et hjørne som dras skal stå: på nærmeste centimeter, og på
 * nabohjørnets x eller y når det er innenfor 0,05 m — så rette vinkler
 * holder seg rette. Er begge naboene nær nok på samme akse, vinner den
 * nærmeste.
 */
export declare const snapCorner: (room: Pick<FloorPlanRoom, "outline">, cornerIndex: number, to: FloorPlanPoint) => FloorPlanPoint
/**
 * Ny lengde på veggen (0,1–200 m): starten står, og enden flyttes langs
 * veggens egen retning. Ligger veggen langs omrisset og ender i et hjørne,
 * SKYVES naboveggen i det hjørnet parallelt med seg selv (SIGN-2048): alle
 * vegger holder retningen sin — rette vinkler er fortsatt rette — og rommet
 * blir større eller mindre langs veggen. Veggen på den andre siden av
 * naboveggen blir like mye lengre eller kortere. Åpningene på en vegg som
 * bare blir lengre eller kortere, står der de sto; inventar den skjøvne
 * veggen ville gått over, flyttes foran den.
 *
 * Kan rommet ikke få lengden uten at en vegg snur eller forsvinner, er
 * rommet det samme. En vegg som ikke følger omrisset, endres alene.
 *
 * Denne regelen ser bare ett rom. Der planen har flere rom, brukes
 * `setWallLengthInPlan`, som også tar naborommene med.
 */
export declare const setWallLength: (room: FloorPlanRoom, wallId: string, length: number) => FloorPlanRoom
/**
 * Do the two floors lie on top of each other? Rooms that only meet along a
 * wall do not, and neither do rooms that reach a couple of centimetres into
 * each other — a scan is never that exact.
 */
export declare const roomsOverlap: (first: Pick<FloorPlanRoom, "outline">, second: Pick<FloorPlanRoom, "outline">) => boolean
/**
 * What became of a new wall length: the wall got it (`resized`), nothing was
 * to change (`unchanged`), or it was turned down — the room would lie on top
 * of a neighbouring room (`overlap`), or its own shape does not allow the
 * length (`shape`).
 */
export type WallLengthOutcome = 'resized' | 'unchanged' | 'overlap' | 'shape'
export interface WallLengthResult<P extends FloorPlanDocument> {
  /** The plan with the new length — the SAME plan when the outcome is anything but `resized`. */
  plan: P
  outcome: WallLengthOutcome
}
/**
 * A new length for a wall in a plan with several rooms (SIGN-2048). The room
 * is changed as `setWallLength` says: the wall next to the end is pushed,
 * parallel to itself. Then the rooms around it are looked at:
 *
 * - A wall between two rooms is ONE wall. A neighbouring room whose edge is
 *   the pushed wall seen from the other side follows: its edge is pushed the
 *   same way, so that room becomes as much smaller or larger and the two
 *   still meet along the wall.
 * - No room may end up on top of another (`roomsOverlap`) that it did not
 *   lie on before. A neighbour that cannot follow — it would lose its floor,
 *   or its edge runs on past the wall — stays, and when the room would then
 *   grow into it, the length is turned down: the plan is the same, and the
 *   outcome says why.
 */
export declare const setWallLengthInPlan: <P extends FloorPlanDocument>(plan: P, roomId: string, wallId: string, length: number) => WallLengthResult<P>
/** Høyden på én vegg (0,5–30 m), eller ikke målt (null). Veggen blir et rektangel: en skrå overkant fjernes. */
export declare const setWallHeight: (room: FloorPlanRoom, wallId: string, height: number | null) => FloorPlanRoom
/**
 * Veggens overkant som punkter, uansett vegg: en vannrett vegg er to
 * punkter i veggens høyde. Null for en vegg uten høyde.
 */
export declare const wallProfile: (wall: Pick<FloorPlanWall, "height" | "profile">) => FloorPlanWallProfilePoint[] | null
/**
 * Setter veggens overkant: punkter fra veggens start (`at` 0) til slutt
 * (`at` 1). Null gjør veggen til et rektangel i den høyden den har (det
 * høyeste punktet). Punkter som ikke er en overkant, endrer ingenting.
 */
export declare const setWallProfile: (room: FloorPlanRoom, wallId: string, profile: readonly FloorPlanWallProfilePoint[] | null) => FloorPlanRoom
/**
 * Høyden i ett punkt på overkanten (0–30 m). `index` teller punktene slik
 * `wallProfile` gir dem: 0 er veggens start og det siste er veggens slutt —
 * slik blir en vannrett vegg skrå ved å endre høyden i den ene enden.
 */
export declare const setWallProfileHeight: (room: FloorPlanRoom, wallId: string, index: number, height: number) => FloorPlanRoom
/**
 * Flytter et knekkpunkt langs veggen: `at` er andelen av veggens lengde fra
 * start, klemt så punktet står mellom naboene. Endene kan ikke flyttes.
 */
export declare const moveWallProfilePoint: (room: FloorPlanRoom, wallId: string, index: number, at: number) => FloorPlanRoom
/**
 * Nytt knekkpunkt midt på det lengste strekket av overkanten (det første av
 * to like lange), i høyden overkanten har der — veggen ser lik ut til
 * punktet flyttes eller får en annen høyde. Tolv punkter er det meste.
 *
 * Et punkt på en vannrett vegg ville vært borte igjen med det samme (alle
 * punktene i samme høyde er et rektangel), så der løftes ingenting: en
 * vannrett vegg må først få ulik høyde i endene.
 */
export declare const addWallProfilePoint: (room: FloorPlanRoom, wallId: string) => FloorPlanRoom
/** Fjerner et knekkpunkt. Endene kan ikke fjernes. */
export declare const removeWallProfilePoint: (room: FloorPlanRoom, wallId: string, index: number) => FloorPlanRoom
/**
 * Stykket av en overkant fra andelen `from` til andelen `to` av veggen, som
 * en egen overkant fra 0 til 1 — baklengs når `from` er størst. Brukes når
 * en vegg deles eller kortes.
 */
export declare const sliceProfile: (wall: Pick<FloorPlanWall, "height" | "profile">, from: number, to: number) => FloorPlanWallProfilePoint[] | null
/** Stykket av veggen mellom to andeler av lengden, med sin del av overkanten. */
export declare const wallSlice: (wall: FloorPlanWall, from: number, to: number, id: string) => FloorPlanWall
/** Veggens egen farge, som vinner over rommets veggfarge — eller ingen (null). */
export declare const setWallColor: (room: FloorPlanRoom, wallId: string, color: string | null) => FloorPlanRoom
/** Størrelsen nytt inventar får, bredde × dybde i meter. */
export declare const OBJECT_DEFAULT_SIZES: Record<FloorPlanObjectCategory, {
  width: number
  depth: number
}>
/** How tall a new beam is, in metres; it hangs under the ceiling. */
export declare const BEAM_DEFAULT_HEIGHT = 0.25
/** Nytt inventar midt i rommet, i typens standardstørrelse, uten dreining. */
export declare const addObject: (room: FloorPlanRoom, category: FloorPlanObjectCategory, id?: string) => FloorPlanRoom
/** Flytter inventarets midtpunkt. */
export declare const moveObject: (room: FloorPlanRoom, objectId: string, center: FloorPlanPoint) => FloorPlanRoom
/** Setter dreiningen, i radianer rundt inventarets midtpunkt. */
export declare const rotateObject: (room: FloorPlanRoom, objectId: string, radians: number) => FloorPlanRoom
/** «Snu 90°»: en kvart omdreining til. Fire steg er tilbake der det startet. */
export declare const turnObject: (room: FloorPlanRoom, objectId: string) => FloorPlanRoom
/**
 * «Bytt forside» (SIGN-1987): symbolet dreies en kvart omdreining INNE I
 * det samme rektangelet — bredde og dybde bytter plass mens dreiningen går
 * et kvart steg, så inventaret dekker nøyaktig den samme flaten, men
 * baksiden (sisternen, hodeenden, ryggen) står mot neste side. Skannet vet
 * ikke alltid hvilken side som er forsiden; dette retter det uten å flytte
 * noe. Fire steg er tilbake der det startet.
 */
export declare const faceObject: (room: FloorPlanRoom, objectId: string) => FloorPlanRoom
/** Ny bredde og/eller dybde, 0,05–20 m. */
export declare const resizeObject: (room: FloorPlanRoom, objectId: string, size: {
  width?: number
  depth?: number
}) => FloorPlanRoom
/** Hvor høyt inventaret er (0,05–20 m, SIGN-1981), eller ukjent (null). */
export declare const setObjectHeight: (room: FloorPlanRoom, objectId: string, height: number | null) => FloorPlanRoom
/** Hvor høyt over gulvet inventarets underside er (0–20 m, SIGN-1987), eller på gulvet (null). */
export declare const setObjectElevation: (room: FloorPlanRoom, objectId: string, elevation: number | null) => FloorPlanRoom
/**
 * Hva inventaret er. Størrelsen står. Utformingen står når den nye typen
 * også har den; ellers er den ikke oppgitt lenger (et rundt bord som blir
 * en sofa, er ikke en rund sofa).
 */
export declare const setObjectCategory: (room: FloorPlanRoom, objectId: string, category: string) => FloorPlanRoom
/**
 * Hvilken utforming av typen inventaret har (SIGN-1987) — et rundt bord, en
 * lenestol, en hylle — eller ikke oppgitt (null). En utforming typen ikke
 * har, endrer ingenting: den velges, den gjettes aldri av mål eller navn.
 */
export declare const setObjectVariant: (room: FloorPlanRoom, objectId: string, variant: string | null) => FloorPlanRoom
export declare const deleteObject: (room: FloorPlanRoom, objectId: string) => FloorPlanRoom
/** Is there furniture in the room? Columns and beams are part of the building and do not count. */
export declare const hasFurniture: (room: Pick<FloorPlanRoom, "objects">) => boolean
/** Fjerner alt inventar i rommet. Bærende objekter (søyler, bjelker) er en del av bygget og står (SIGN-2014). */
export declare const removeAllObjects: (room: FloorPlanRoom) => FloorPlanRoom
/** «Fjern alt inventar»: fjerner inventaret i alle rommene i planen. */
export declare const removeAllObjectsInPlan: <P extends FloorPlanDocument>(plan: P) => P
export interface OutlineSpot {
  /** Kanten i omrisset stedet ligger på: fra punkt `edge` til det neste. */
  edge: number
  /** Stedet, på hele centimeter — eller hjørnet selv når stedet er et hjørne. */
  point: FloorPlanPoint
  /** Hjørnet stedet er (innenfor 0,05 m), ellers null. */
  corner: number | null
}
/**
 * Stedet på rommets omriss nærmest `point` — der en skillelinje kan starte
 * eller slutte. Innenfor 0,05 m fra et hjørne er stedet hjørnet. Null for et
 * omriss uten kanter.
 *
 * En skillevegg ender aldri midt i en dør eller et vindu: havner stedet i en
 * åpning på kanten (begge endene av åpningen innenfor 0,15 m fra kanten),
 * eller nærmere den enn 0,05 m, flyttes det til 0,05 m utenfor den nærmeste
 * enden av åpningen — den nærmest kantens start når det er like langt.
 */
export declare const outlineSpot: (room: Pick<FloorPlanRoom, "outline"> & Partial<Pick<FloorPlanRoom, "openings">>, point: FloorPlanPoint) => OutlineSpot | null
/** Hvor nær omrisset et trykk må være for å avslutte en skillelinje som har startet, når den som kaller ikke sier noe annet. Meter. */
export declare const SPLIT_END_REACH = 0.25
/** Så nær en rett vinkel eller et hjørnes linje fester et knekkpunkt seg. Meter. */
export declare const SPLIT_ALIGN_TOLERANCE = 0.15
/** De flest knekkpunktene en skillelinje kan ha. */
export declare const SPLIT_MAX_BENDS = 12
export interface SplitTarget {
  /** `start`: linja starter her, på omrisset. `bend`: et knekkpunkt inne i rommet. `end`: linja ender her, på omrisset. */
  kind: 'start' | 'bend' | 'end'
  point: FloorPlanPoint
}
/**
 * Hva et trykk i tegningen betyr mens et rom deles (SIGN-2056). `path` er
 * linja så langt: stedet den startet og knekkpunktene etter det. Null når
 * trykket ikke kan være en start, et knekkpunkt eller en ende.
 */
export declare const splitTarget: (room: Pick<FloorPlanRoom, "outline"> & Partial<Pick<FloorPlanRoom, "openings">>, path: readonly FloorPlanPoint[], point: FloorPlanPoint, reach?: number) => SplitTarget | null
export interface SplitRoomOptions {
  /** Navnet det nye rommet får: 1–120 tegn. Teksten kommer fra den som kaller (språkfilene). */
  name: string
  /** Id-en det nye rommet får. */
  roomId?: string
  /**
   * Knekkpunktene til skillelinja, inne i rommet, i rekkefølge fra `from` til
   * `to` (SIGN-2056). Uten dem er linja rett.
   */
  via?: readonly FloorPlanPoint[]
  /** Lager id-er til de nye veggene. */
  newId?: () => string
}
/**
 * Deler et rom i to med en skillelinje mellom to steder på omrisset.
 * `from` og `to` legges på omrisset (`outlineSpot`), og linja må gå gjennom
 * rommet: den kan ikke følge en kant, krysse omrisset eller gå utenfor, og
 * hvert av de to rommene må få et gulv på minst 0,01 m².
 *
 * - Omrisset deles i to langs linja. Rommet med størst gulv beholder id,
 *   navn, romtype og farger; det andre er nytt, med navnet fra `options`,
 *   samme farger og ingen romtype. Det nye står rett etter det gamle i planen.
 * - En vegg linja ender midt på (mer enn 0,05 m fra veggens ender), deles i
 *   to der; den første delen beholder id-en. En skrå overkant deles med.
 * - Vegger og åpninger følger rommet de står i: det rommet hvis egne kanter
 *   (ikke skillelinja) midtpunktet er nærmest, når det er innenfor 0,15 m;
 *   ellers rommet midtpunktet ligger inne i. Inventar følger midtpunktet sitt.
 * - Skillelinja blir en vegg i hvert av rommene. Under skråtak får den takets
 *   høyde langs linja som overkant; ellers rommets takhøyde (medianen av
 *   veggenes høyder), eller ingen høyde når ingen vegg har en.
 *
 * Kan rommet ikke deles slik, er planen den samme.
 */
export declare const splitRoom: <P extends FloorPlanDocument>(plan: P, roomId: string, from: FloorPlanPoint, to: FloorPlanPoint, options: SplitRoomOptions) => P
/** Rommene `roomId` kan slås sammen med: de som møter det langs en kant (`mergeRooms`). */
export declare const mergeableRoomIds: (plan: FloorPlanDocument, roomId: string) => string[]
/**
 * Slår to rom sammen til ett — det motsatte av å dele. Rommene må møtes
 * langs en kant (`sharedEdge`): veggen mellom dem blir borte, og omrisset
 * går rundt begge.
 *
 * - Rommet `roomId` består, med id, navn, romtype og farger; `otherRoomId`
 *   blir borte, og det som sto i det (vegger, åpninger, inventar) flyttes over.
 * - Stykket der kantene lå langs hverandre er ikke lenger vegg: vegger langs
 *   det kortes, deles eller fjernes i begge rommene, og åpninger som sto der
 *   (midtpunktet innenfor 0,15 m fra kanten, på stykket) fjernes.
 *
 * Møtes rommene ikke langs en kant, eller blir rommet for stort for
 * kontrakten, er planen den samme.
 */
export declare const mergeRooms: <P extends FloorPlanDocument>(plan: P, roomId: string, otherRoomId: string, newId?: () => string) => P
/** Tar bort like punkter etter hverandre og punkter som ligger på den rette linja mellom naboene. */
export declare const tidyOutline: (points: readonly FloorPlanPoint[]) => FloorPlanPoint[]
/**
 * A room divided into the rooms its walls enclose (SIGN-2263). A scan of a
 * whole floor can be stored as ONE room, with the partitions as walls inside
 * the floor; `divideRoom` makes each enclosed floor a room of its own. The
 * rule is specified, step by step, at the top of
 * `src/floor-plan/floorPlanRooms.ts`, and is the same in the Sign app.
 */
/** Wall ends this near each other are one corner, and an end this near a wall stands on it. Metres. */
export declare const ROOMS_JOIN_TOLERANCE = 0.1
/** Two walls go the same way when the |sine| of the angle between them is at most this (about 3°). */
export declare const ROOMS_PARALLEL_TOLERANCE = 0.05
/** The smallest floor that is a room of its own, in m². */
export declare const ENCLOSED_ROOM_MIN_AREA = 1
/** … and the narrowest: floor area ÷ perimeter, in metres. */
export declare const ENCLOSED_ROOM_MIN_WIDTH = 0.05
/**
 * The room without the doubled walls a scan leaves behind: two walls along
 * the same line that cover each other are one wall — the longer one, made to
 * cover both. A room with nothing to tidy is the same object.
 */
export declare const tidyWalls: (room: FloorPlanRoom) => FloorPlanRoom
/** How many rooms the walls of the room enclose: 0 or 1 for a room that is one room already. Cheaper than dividing it. */
export declare const enclosedRoomCount: (room: FloorPlanRoom) => number
export interface DivideRoomOptions {
  /**
   * The name each new room gets: 1–120 characters. `index` counts the new
   * rooms from 1, in the order they come out (the room that keeps the id is
   * not counted). The text comes from the caller (the language files).
   */
  name: (index: number) => string
  /** Makes the ids of the new rooms, walls and openings. */
  newId?: () => string
}
/**
 * The rooms the walls of the room enclose, the largest first. The largest
 * keeps the id. A room that cannot be divided is given back alone, as it is:
 * `[room]`.
 */
export declare const roomsWithin: (source: FloorPlanRoom, options: DivideRoomOptions) => FloorPlanRoom[]
/**
 * Can the room be divided into the rooms its walls enclose? True when
 * `divideRoom` would divide it — `plan`, when given, is the plan the room is
 * in, and its limit on rooms counts too.
 */
export declare const canDivideRoom: (room: FloorPlanRoom, plan?: FloorPlanDocument | null) => boolean
/**
 * Divides a room into the rooms its walls enclose: the largest keeps the id,
 * name, category and colours, the others are new, and they stand where the
 * room stood, the largest first. A room whose walls enclose fewer than two
 * rooms, or a plan that would get more rooms than a plan can have, is not
 * divided: the plan is the same object.
 */
export declare const divideRoom: <P extends FloorPlanDocument>(plan: P, roomId: string, options: DivideRoomOptions) => P
/**
 * Hva et trykk i tegningen treffer. Rekkefølgen er fast: hjørne foran
 * åpning foran inventar foran vegg foran rom. `tolerance` er hvor langt fra
 * et hjørne, en åpning eller en vegg trykket kan være, i meter (tegningen
 * regner den om fra piksler). Innen samme slag vinner det nærmeste; står to
 * like nær — en vegg to rom deler — vinner rommet i `preferRoomId`, ellers
 * det første. Inventar og rom som ligger oppå hverandre: det som er tegnet
 * sist (øverst) vinner.
 */
export declare const hitTest: (plan: FloorPlanDocument, point: FloorPlanPoint, tolerance: number, preferRoomId?: string | null, 
/** Without corners (SIGN-2017): where the drawing only picks elements, a corner is not something to pick. */
corners?: boolean) => FloorPlanSelection | null
/** Finnes det som er valgt fortsatt i planen? Etter angring kan det være borte. */
export declare const selectionExists: (plan: FloorPlanDocument, selection: FloorPlanSelection | null) => boolean


/* ---------- The trades' layers (floorPlanLayers.ts, floorPlanLayerTexts.ts, floorPlanLayerOptions.ts) ---------- */

/**
 * The trades' layers on a room (SIGN-2033, drawn since SIGN-2034): what an
 * electrician, a plumber, a ventilation fitter, a painter or a tiler draws
 * on top of the room the carpenter sees. Three lists per room:
 *
 * - `points` — something on a wall, in the ceiling or in the floor at a
 *   height: a socket, a switch, a floor drain, a valve.
 * - `runs`   — a line between places: a pipe, a cable, a duct. Schematic.
 * - `zones`  — a surface or a part of one: tiles up to 1.2 m, underfloor
 *   heating in a field of the floor.
 *
 * Every element belongs to one `layer` — a trade key from the platform's
 * trade list, which the app has; this package has no list of trades — and
 * has a `type` from the catalogue or no type and a `label` the person
 * wrote. Layer and type are keys; the label is text and is never read to
 * find out what the element is (SIGN-1899).
 *
 * The catalogue (`floorPlanLayers.json`) is the server's file, byte for
 * byte (`nordikode/floor-plan`, `resources/layers.json`); the test locks
 * its fingerprint. The symbols (`floorPlanLayerSymbols.json`) are this
 * package's own.
 *
 * The rules here are the server's (`FloorPlanLayers`, `SketchLayerEditing`):
 * the same limits, the same measures, and the same answer to what happens
 * to an element when the room around it changes shape.
 */
export type FloorPlanLayerPoint = {
    id: string;
    /** A trade key from the platform's trade list. */
    layer: string;
    /** A key from the catalogue of points; null when the point has only a label. */
    type: string | null;
    label: string | null;
    position: FloorPlanPoint;
    /** `wall`, `floor` or `ceiling` — see `toFloorPlanLayerMount`. */
    mount: string;
    /** Metres above the floor. Null = nobody said. */
    height: number | null;
};
export type FloorPlanLayerRun = {
    id: string;
    layer: string;
    type: string | null;
    label: string | null;
    /** The places it goes through, 2–50, in order. */
    path: FloorPlanPoint[];
    mount: string | null;
    height: number | null;
    /** Metres, computed by the server on every save. */
    length: number | null;
};
export type FloorPlanLayerZone = {
    id: string;
    layer: string;
    type: string | null;
    label: string | null;
    /** `floor`, `ceiling` or `wall`. */
    surface: string;
    /** On a floor or a ceiling: the zone as a polygon. Null on a wall. */
    outline: FloorPlanPoint[] | null;
    /** On a wall: the stretch along the wall, and the heights it lies between. Null otherwise. */
    start: FloorPlanPoint | null;
    end: FloorPlanPoint | null;
    bottom: number | null;
    top: number | null;
    /** m², computed by the server on every save. */
    area: number | null;
};
/** The three lists of a room, as the room carries them. A room read without them has none. */
export type FloorPlanLayers = {
    points?: FloorPlanLayerPoint[];
    runs?: FloorPlanLayerRun[];
    zones?: FloorPlanLayerZone[];
};
export declare const FLOOR_PLAN_LAYER_LISTS: readonly ["points", "runs", "zones"];
export type FloorPlanLayerList = (typeof FLOOR_PLAN_LAYER_LISTS)[number];
/** What an element of a layer is, in a selection and in a change. */
export declare const FLOOR_PLAN_LAYER_KINDS: readonly ["point", "run", "zone"];
export type FloorPlanLayerKind = (typeof FLOOR_PLAN_LAYER_KINDS)[number];
export declare const LAYER_LIST_OF: Record<FloorPlanLayerKind, FloorPlanLayerList>;
export declare const FLOOR_PLAN_LAYER_MOUNTS: readonly ["wall", "floor", "ceiling"];
export type FloorPlanLayerMount = (typeof FLOOR_PLAN_LAYER_MOUNTS)[number];
export declare const toFloorPlanLayerMount: (mount: string | null | undefined) => FloorPlanLayerMount | null;
/** The limits of the contract. */
export declare const ROOM_MAX_POINTS = 300;
export declare const ROOM_MAX_RUNS = 100;
export declare const ROOM_MAX_ZONES = 100;
export declare const RUN_PATH_RANGE: {
    readonly min: 2;
    readonly max: 50;
};
export declare const ZONE_OUTLINE_RANGE: {
    readonly min: 3;
    readonly max: 50;
};
export declare const LAYER_LABEL_MAX_LENGTH = 120;
export declare const LAYER_HEIGHT_RANGE: {
    readonly min: 0;
    readonly max: 20;
};
/** How far from a wall's line something on the wall may be, in metres. */
export declare const LAYER_WALL_TOLERANCE = 0.15;
/** How near a wall a new point must be put to sit on it, in metres. */
export declare const LAYER_WALL_REACH = 0.3;
export interface FloorPlanLayerPointType {
    /** The trade the type belongs to by default. */
    layer: string;
    mounts: readonly string[];
    mount: string;
    /** How high it usually sits; null = no usual height. */
    height: number | null;
}
export interface FloorPlanLayerType {
    layer: string;
}
/** The type keys of one list, in the catalogue's order. */
export declare const layerTypes: (list: FloorPlanLayerList) => string[];
/** What the catalogue knows about a point type; null for a type it does not have. */
export declare const layerPointType: (type: string | null | undefined) => FloorPlanLayerPointType | null;
/** The trade a type belongs to by default; null for a type the catalogue does not have. */
export declare const layerOfType: (list: FloorPlanLayerList, type: string | null | undefined) => string | null;
/** The type keys of a list that belong to a layer by default. */
export declare const layerTypesOf: (list: FloorPlanLayerList, layer: string) => string[];
/**
 * The layers the catalogue has types for, in the order they first appear —
 * the order that gives a layer its colour, so the same trade has the same
 * colour in every drawing.
 */
export declare const CATALOG_LAYERS: readonly string[];
/**
 * The colours the layers are drawn in. Like a floor colour they are part
 * of the drawing, not of the app's theme: the same in the editor, in a
 * downloaded picture and in the offer's PDF (the server has the same list).
 * Dark enough to read on a light drawing, light enough on a dark one.
 */
export declare const FLOOR_PLAN_LAYER_TONES: readonly string[];
/** The colour of a layer: its place in the catalogue's layers, and for any other trade a place worked out from its key. */
export declare const layerTone: (layer: string) => string;
export type LayerGlyphShape = {
    kind: 'circle';
    cx: number;
    cy: number;
    r: number;
    fill: boolean;
} | {
    kind: 'line';
    x1: number;
    y1: number;
    x2: number;
    y2: number;
} | {
    kind: 'path';
    points: number[][];
    closed: boolean;
    fill: boolean;
};
export declare const RUN_STYLES: readonly ["solid", "dashed", "dotted", "dash_dot", "double", "double_dashed"];
export type RunStyle = (typeof RUN_STYLES)[number];
export declare const ZONE_PATTERNS: readonly ["plain", "lines", "diagonal", "cross", "grid", "dots", "waves"];
export type ZonePattern = (typeof ZONE_PATTERNS)[number];
/** The symbol of a point, in a box from −1 to 1 around its position. A point without a type the symbols know is a diamond. */
export declare const pointGlyph: (type: string | null | undefined) => LayerGlyphShape[];
/** How the line of a run is drawn. */
export declare const runStyle: (type: string | null | undefined) => RunStyle;
/** How the surface of a zone is filled. */
export declare const zonePattern: (type: string | null | undefined) => ZonePattern;
export declare const roomPoints: (room: FloorPlanLayers) => FloorPlanLayerPoint[];
export declare const roomRuns: (room: FloorPlanLayers) => FloorPlanLayerRun[];
export declare const roomZones: (room: FloorPlanLayers) => FloorPlanLayerZone[];
/** Does the room have anything in the trades' layers? */
export declare const hasLayers: (room: FloorPlanLayers) => boolean;
/** Every layer key the plan uses, each once: the catalogue's layers first in their order, then the rest by key. */
export declare const layersUsed: (plan: FloorPlanDocument) => string[];
/** How many elements each layer has in the plan. */
export declare const layerCounts: (plan: FloorPlanDocument) => Record<string, number>;
/** The length of a path, in metres. */
export declare const pathLength: (path: readonly FloorPlanPoint[]) => number;
/** The area of a zone, in m². On a wall the openings that stand in the zone are taken out. */
export declare const zoneArea: (zone: Pick<FloorPlanLayerZone, "surface" | "outline" | "start" | "end" | "bottom" | "top">, openings?: readonly FloorPlanOpening[]) => number;
/** The room with the lengths of its runs and the areas of its zones computed from the geometry — for showing; the server's are the answer. */
export declare const withLayerMeasures: <R extends FloorPlanRoom>(room: R) => R;
/** The place an element is counted to lie at: a point's position, the middle of a run or a zone. */
export declare const layerElementMiddle: (kind: FloorPlanLayerKind, element: FloorPlanLayerPoint | FloorPlanLayerRun | FloorPlanLayerZone) => FloorPlanPoint;
/** The wall nearest a place and the place on it; null when no wall is within `reach`. */
export declare const nearestWall: (room: Pick<FloorPlanRoom, "walls">, place: FloorPlanPoint, reach?: number) => {
    wall: FloorPlanWall;
    point: FloorPlanPoint;
} | null;
/**
 * The room's layers after some of its walls moved: what sits on a wall — a
 * point mounted on it, a zone on it, the places of a run that goes along
 * it — follows the wall. What sits in the floor or the ceiling stays.
 */
export declare const layersFollowingWalls: (room: FloorPlanRoom, walls: readonly FloorPlanWall[], moved: ReadonlySet<string>, 
/** Per wall: how far its start moved along the wall's own line — the same number the openings on it are put back with. */
startShift?: ReadonlyMap<string, number>) => FloorPlanLayers;
/** The layers of one part of a divided room: every element goes to the part it lies in. */
export declare const layersInPart: (room: FloorPlanRoom, part: number, partOf: (place: FloorPlanPoint) => number) => FloorPlanLayers;
/** The layers of two rooms that became one; null when the room would hold more than a room can. */
export declare const layersMerged: (room: FloorPlanRoom, other: FloorPlanRoom) => FloorPlanLayers | null;
/** What a new element is: its layer, and its type or — without one — the text the person wrote. */
export interface NewLayerElement {
    id: string;
    layer: string;
    type: string | null;
    label?: string | null;
}
/**
 * A new point at `at`. Near a wall (0.3 m) a type that can sit on a wall is
 * put on the wall's line; otherwise it sits where the type usually does and
 * is allowed to. The height is the type's usual one.
 */
export declare const addLayerPoint: <R extends FloorPlanRoom>(room: R, element: NewLayerElement, at: FloorPlanPoint) => R;
/** Moves a point to `to`. A point on a wall stays on a wall: it goes to the nearest wall's line. */
export declare const moveLayerPoint: <R extends FloorPlanRoom>(room: R, id: string, to: FloorPlanPoint) => R;
/** Moves a run or a zone on a floor or a ceiling so that its middle stands at `to`. A zone on a wall is not moved this way. */
export declare const moveLayerElement: <R extends FloorPlanRoom>(room: R, kind: FloorPlanLayerKind, id: string, to: FloorPlanPoint) => R;
/** A new run through `path` (2–50 places). */
export declare const addLayerRun: <R extends FloorPlanRoom>(room: R, element: NewLayerElement, path: readonly FloorPlanPoint[], mount?: FloorPlanLayerMount | null) => R;
/** A new zone on the floor or the ceiling with the corners `outline` (3–50). */
export declare const addLayerZone: <R extends FloorPlanRoom>(room: R, element: NewLayerElement, surface: "floor" | "ceiling", outline: readonly FloorPlanPoint[]) => R;
/** A new zone on the whole floor or the whole ceiling of the room. */
export declare const addLayerZoneOnWholeSurface: <R extends FloorPlanRoom>(room: R, element: NewLayerElement, surface: "floor" | "ceiling") => R;
/** A new zone on a wall, end to end, from the floor up to 1.2 m — or to the wall's height when it is lower. */
export declare const addLayerZoneOnWall: <R extends FloorPlanRoom>(room: R, element: NewLayerElement, wallId: string) => R;
/** What a person can change about an element after it is drawn. */
export interface LayerElementChange {
    layer?: string;
    type?: string | null;
    label?: string | null;
    mount?: FloorPlanLayerMount | null;
    height?: number | null;
    bottom?: number;
    top?: number;
}
/**
 * Changes an element. A type is a key from the element's own list, and an
 * element is never left with neither a type nor a label. Heights are kept
 * inside 0–20 m, and a wall zone's top stays above its bottom.
 */
export declare const updateLayerElement: <R extends FloorPlanRoom>(room: R, kind: FloorPlanLayerKind, id: string, change: LayerElementChange) => R;
export declare const deleteLayerElement: <R extends FloorPlanRoom>(room: R, kind: FloorPlanLayerKind, id: string) => R;
export declare const findLayerElement: (room: FloorPlanLayers, kind: FloorPlanLayerKind, id: string) => FloorPlanLayerPoint | FloorPlanLayerRun | FloorPlanLayerZone | null;
export interface LayerHit {
    kind: FloorPlanLayerKind;
    roomId: string;
    elementId: string;
}
/**
 * The element of a layer at a place: a point first (it is the smallest),
 * then a run, then a zone — the topmost of each. A zone on a floor is hit
 * anywhere inside it, a zone on a wall along its line. Elements of a hidden
 * layer are not there.
 */
export declare const hitLayerElement: (plan: FloorPlanDocument, place: FloorPlanPoint, tolerance: number, hidden?: ReadonlySet<string>) => LayerHit | null;
/** The room a place is in: the one whose floor it lies on, otherwise the one whose middle is nearest. Null for a plan without rooms. */
export declare const roomAt: (plan: FloorPlanDocument, place: FloorPlanPoint) => FloorPlanRoom | null;
/**
 * What the trades' layers are called (SIGN-2034): the types of the
 * catalogue, and the texts of the layer panel and the drawing tools — one
 * file per language in `texts/layers`. The names of the trades themselves
 * are not here: the platform's trade list has them, and the app passes them
 * in. A text with a placeholder (`{layer}`) is filled with
 * `fillFloorPlanText`.
 */
export interface FloorPlanLayerTexts {
    /** Per list: catalogue type → name. */
    points: Record<string, string>;
    runs: Record<string, string>;
    zones: Record<string, string>;
    kinds: Record<FloorPlanLayerKind, string>;
    /** An element without a type: «Own point». */
    custom: Record<FloorPlanLayerKind, string>;
    mounts: Record<FloorPlanLayerMount, string>;
    surfaces: Record<FloorPlanLayerMount, string>;
    panel: {
        title: string;
        empty: string;
        more: string;
        /** `{layer}`. */
        show: string;
        hide: string;
        drawIn: string;
        active: string;
        /** `{count}`. */
        count: string;
    };
    legend: string;
    tools: {
        title: string;
        point: string;
        run: string;
        zone: string;
        type: string;
        where: string;
        wholeFloor: string;
        wholeCeiling: string;
        partOfFloor: string;
        partOfCeiling: string;
        onWall: string;
        label: string;
        done: string;
        stop: string;
        selectLayerFirst: string;
    };
    /** The palette of the layer panel (SIGN-2079): the headings of the three kinds, and how an element gets into the drawing. */
    palette: {
        point: string;
        run: string;
        zone: string;
        hint: string;
        all: string;
        own: string;
        drag: string;
    };
    hints: {
        point: string;
        run: string;
        zone: string;
        wall: string;
        undo: string;
    };
    fields: {
        layer: string;
        type: string;
        noType: string;
        label: string;
        mount: string;
        notStated: string;
        height: string;
        bottom: string;
        top: string;
        length: string;
        area: string;
        delete: string;
    };
    /** `{name}`, `{room}`. */
    item: string;
}
/** The texts in the user's language (`no`, `sv`, `pt-BR`), with the source language as the reserve. */
export declare const floorPlanLayerTexts: (locale?: string | null) => FloorPlanLayerTexts;
/**
 * What an element is called: the name of its type, the text the person
 * wrote when it has no type, and «Own point» when it has neither a known
 * type nor a text. The text is shown, never read (SIGN-1899).
 */
export declare const layerElementName: (texts: FloorPlanLayerTexts, kind: FloorPlanLayerKind, element: {
    type: string | null;
    label: string | null;
}) => string;
/** A layer a person can draw in: a trade from the platform's trade list, with its name in the user's language. */
export interface FloorPlanLayerOption {
    /** The trade key. */
    key: string;
    name: string;
}
/**
 * The layers the editor offers (SIGN-2034), handed from the work surface to
 * the parts that name a layer. The app owns the list — the trades are the
 * platform's, read from core — and gives the company's own trades first.
 */
export interface FloorPlanLayerChoices {
    /** The layers shown at once: the company's own trades. */
    layers: readonly FloorPlanLayerOption[];
    /** The rest of the platform's trades, behind «More trades». */
    more: readonly FloorPlanLayerOption[];
}
export declare const FLOOR_PLAN_LAYER_CHOICES: InjectionKey<ComputedRef<FloorPlanLayerChoices | null>>;
/** The name of a layer: the trade's name when the app has it, otherwise the key itself — never a guess. */
export declare const layerName: (choices: FloorPlanLayerChoices | null, key: string) => string;

/* ---------- The furniture symbols (floorPlanFurniture.ts) ---------- */

/**
 * Inventaret i en plantegning tegnet som det det er (SIGN-1987): et toalett
 * som et toalett, en seng som en seng — i stedet for et rektangel og en boks.
 *
 * SYMBOLENE ER DATA, ikke kode: `floorPlanFurniture.json` beskriver for hver
 * type (`category`) og utforming (`category:variant`) formene symbolet består
 * av, sett ovenfra (`plan`), og delene 3D-formen er satt sammen av (`solid`).
 * Den samme fila ligger byte for byte i Sign-appen
 * (`Sources/SignKit/Resources/FloorPlanFurniture.json`), og begge klientene
 * prøves mot de samme svarene — så et toalett er likt i Sign web og i appen.
 * En type eller utforming uten symbol tegnes som før: et rektangel og en boks.
 *
 * Alt regnes i inventarets egen ramme, i meter: x langs bredden, y langs
 * dybden, origo i midten. BAKSIDEN — siden som står mot veggen: sisternen på
 * toalettet, hodeenden på senga, ryggen på sofaen — er kanten ved −y, og
 * forsiden kanten ved +y. Den som tegner, flytter og dreier ramma dit
 * inventaret står.
 *
 * Et tall i dataene er enten en andel av inventarets utstrekning langs aksen
 * (0 er den ene kanten, 1 den andre) eller et par `[andel, meter]`: andelen
 * pluss så mange meter. `[1, -0.17]` er 17 cm inn fra den borteste kanten —
 * et armlene er 17 cm bredt enten sofaen er 1,4 eller 3 meter. Meterne
 * klemmes til 45 % av utstrekningen, så delene aldri bytter side på et lite
 * inventar. Radier regnes av den korteste av bredden og dybden.
 */
/** `solid` and `dashed` are only used by the structural objects (SIGN-2014), which are drawn by code. */
export type FurnitureFill = 'body' | 'soft' | 'solid' | 'none'
export type FurnitureStroke = 'outline' | 'detail' | 'dashed' | 'none'
export type FurnitureTone = 'base' | 'soft' | 'strong'
/** Én form i symbolet, i inventarets egen ramme (meter, origo i midten). */
export type FurnitureShape = {
  kind: 'rect'
  x: number
  y: number
  width: number
  height: number
  radius: number
  fill: FurnitureFill
  stroke: FurnitureStroke
} | {
  kind: 'ellipse'
  cx: number
  cy: number
  rx: number
  ry: number
  fill: FurnitureFill
  stroke: FurnitureStroke
} | {
  kind: 'path'
  points: {
    x: number
    y: number
  }[]
  closed: boolean
  fill: FurnitureFill
  stroke: FurnitureStroke
}
/**
 * Én del av 3D-formen, i inventarets egen ramme: x langs bredden og z langs
 * dybden (origo i midten), y oppover fra inventarets underside. En sylinder
 * fyller boksen sin som en mangekant rundt aksen (`y` står, `z` ligger og
 * vender forsiden fram).
 */
export interface FurniturePart {
  kind: 'box' | 'cylinder'
  min: [number, number, number]
  max: [number, number, number]
  axis: 'y' | 'z'
  sides: number
  tone: FurnitureTone
}
/** Utformingene hver type kan ha (`variant` på inventaret); en type som ikke står her, har ingen. */
export declare const FLOOR_PLAN_OBJECT_VARIANTS: Readonly<Record<string, readonly string[]>>
/** Utformingene typen kan ha, i den rekkefølgen de vises; tom for en type uten utforminger. */
export declare const objectVariantsFor: (category: string | null | undefined) => readonly string[]
/** Utformingen når typen har den; ellers null (ikke oppgitt, ukjent, eller en annen types utforming). */
export declare const toFloorPlanObjectVariant: (category: string | null | undefined, variant: string | null | undefined) => string | null
/** Har typen sitt eget symbol? (Ellers tegnes den som et rektangel og en boks.) */
export declare const hasFurnitureSymbol: (category: string) => boolean
export interface FurnitureFootprint {
  category: string
  variant?: string | null
  /** Meter langs inventarets egen x-akse. */
  width: number
  /** Meter langs inventarets egen y-akse. */
  depth: number
}
/**
 * Formene symbolet består av, i den rekkefølgen de tegnes, i inventarets
 * egen ramme. Et inventar uten bredde eller dybde har ingen former.
 */
export declare const furniturePlan: (object: FurnitureFootprint) => FurnitureShape[]
/**
 * Delene 3D-formen er satt sammen av, i inventarets egen ramme, `height`
 * meter høy. Et inventar uten bredde, dybde eller høyde har ingen deler; en
 * type uten symbol er én boks.
 */
export declare const furnitureSolid: (object: FurnitureFootprint, height: number) => FurniturePart[]


/* ---------- Colours (floorPlanColors.ts) ---------- */

/**
 * Fargene i en plantegning (SIGN-1980). En gulv- eller veggfarge er DATA
 * personen har valgt, lagret som `#rrggbb` — ikke en del av appens tema.
 * Paletten under er de ferdige tonene redigeringen tilbyr; ved siden av den
 * kan personen velge en hvilken som helst farge, eller ingen (da tegnes
 * planen i temaets egne toner).
 *
 * Tonene er valgt for å ligne det som faktisk ligger på gulv og vegger:
 * hvitt og gråtoner, tre i tre toner, og noen dempede farger. Navnet på hver
 * tone står i pakkas språkfiler (`texts/editor/<språk>.json`, `tones.<key>`).
 */
export interface FloorPlanTone {
  /** Stabil nøkkel for navnet i språkfilene. */
  key: string
  /** Fargen slik den lagres: `#rrggbb` med små bokstaver. */
  hex: string
}
export declare const FLOOR_PLAN_TONES: readonly FloorPlanTone[]
/** Tonen en lagret farge er, når den er en av de ferdige. */
export declare const toneOf: (color: string | null | undefined) => FloorPlanTone | null
/** Blekket som står oppå en lys farge, og det som står oppå en mørk. */
export declare const INK_ON_LIGHT = "rgb(13 28 38)"
export declare const INK_ON_DARK = "rgb(255 255 255)"
/** Fargens lyshet slik øyet ser den (WCAG relativ luminans), 0–1. Null for noe som ikke er `#rrggbb`. */
export declare const relativeLuminance: (color: string | null | undefined) => number | null
/**
 * Blekket som leses best oppå en farge personen har valgt: mørkt på lyse
 * farger, hvitt på mørke — det av de to som gir størst kontrast. Null for
 * «ingen farge»: da gjelder temaets eget blekk.
 */
export declare const readableInk: (color: string | null | undefined) => string | null


/* ---------- What a sketch has changed, as marks (sketchMarks.ts) ---------- */

/**
 * What a sketch has changed, as marks for the drawings (SIGN-2014).
 *
 * The server works out what differs between the rooms a sketch started from
 * (`baseRooms`) and the rooms as they are now (`rooms`), and answers it as
 * `changes`. This file only turns that list into something to draw — it
 * never compares the two documents itself, so Sign on the web, the Sign app
 * and the customer's offer always mark the same elements.
 *
 * An element is addressed by its type and id (`wall:<id>`). A type or a
 * change the app does not know is left unmarked; it is not guessed.
 */
/** What an element is (`elementType`). */
export declare const SKETCH_ELEMENT_TYPES: readonly ["room", "wall", "opening", "object", "point", "run", "zone"]
/** The shape a mark on an element of a layer takes (SIGN-2034). */
export declare const layerElementShape: (kind: FloorPlanLayerKind, element: FloorPlanLayerPoint | FloorPlanLayerRun | FloorPlanLayerZone) => FloorPlanGhost["shape"] | null
export type SketchElementType = (typeof SKETCH_ELEMENT_TYPES)[number]
export declare const toSketchElementType: (type: string | null | undefined) => SketchElementType | null
/** How an element differs from the rooms the sketch started from (`change`). */
export declare const SKETCH_CHANGES: readonly ["added", "removed", "moved", "changed"]
export type SketchChangeKind = (typeof SKETCH_CHANGES)[number]
export declare const toSketchChange: (change: string | null | undefined) => SketchChangeKind | null
/** How an element of the plan that is drawn differs from the base. */
export type FloorPlanMarkChange = 'added' | 'moved' | 'changed'
/** A base element drawn as a ghost under the plan, in the plan's own numbers (metres). */
export interface FloorPlanGhost {
  /** `sketchElementKey` of the element. */
  key: string
  /** `removed`: it is gone (dashed, the error tone). `moved`: where a moved element stood (faint, neutral). */
  change: 'removed' | 'moved'
  shape: {
    kind: 'outline'
    points: FloorPlanPoint[]
  } | {
    kind: 'line'
    of: 'wall' | 'opening'
    start: FloorPlanPoint
    end: FloorPlanPoint
  } | {
    kind: 'box'
    center: FloorPlanPoint
    width: number
    depth: number
    rotation: number
  }
}
/** The `marks` of `FloorPlanDrawing`: everything the drawing shows on top of the plan itself. */
export interface FloorPlanMarks {
  /** The elements of the plan that is drawn, and how each differs from the base. Keyed by `sketchElementKey`. */
  elements: Record<string, FloorPlanMarkChange>
  /** Base elements drawn as ghosts: what was removed, and where what was moved stood. */
  ghosts: FloorPlanGhost[]
  /** Elements to draw attention to — the candidates of a question: a pulsing outline. */
  attention?: readonly string[]
  /** Elements the person has pointed at — the chips of the composer: an outline in the action colour. */
  picked?: readonly string[]
}
/** The key of one element: its type (`room`, `wall`, `opening`, `object`) and id. */
export declare const sketchElementKey: (elementType: string, elementId: string) => string
interface SketchChangeLike {
  elementType: string
  elementId: string
  roomId?: string | null
  change: string
}
interface SketchLike {
  rooms: readonly FloorPlanRoom[]
  baseRooms: readonly FloorPlanRoom[]
  changes: readonly SketchChangeLike[]
}
/**
 * The marks for the «after» drawing of a sketch, built from the server's
 * `changes`: what is new or different is marked on the element itself, what
 * was removed is drawn as a ghost from the base rooms, and what was moved
 * gets a faint ghost where it stood.
 */
export declare const sketchMarks: (sketch: SketchLike) => FloorPlanMarks
export interface SketchChangeCounts {
  /** What is new. */
  added: number
  /** What stands somewhere else. */
  moved: number
  /** What is changed in another way (a colour, a height, a size). */
  changed: number
  /** What is gone. */
  removed: number
  total: number
}
/** The four kinds of change, in the order the legend names them. */
export declare const SKETCH_CHANGE_TONES: readonly ["added", "moved", "changed", "removed"]
export type SketchChangeTone = (typeof SKETCH_CHANGE_TONES)[number]
/** The server's own summary of what a sketch has changed (`changeSummary`). */
export interface SketchChangeSummary {
  added: number
  moved: number
  changed: number
  removed: number
}
/** How many elements of each kind the list of differences holds. A type or a change the app does not know is not counted. */
export declare const sketchChangeCounts: (changes: readonly Pick<SketchChangeLike, "elementType" | "change">[]) => SketchChangeCounts
/**
 * How much a sketch has changed, as the person asked for it — for the
 * legend, the cards and the text read aloud. The numbers are the server's
 * own summary (`changeSummary`): it counts what was asked for, so a wall two
 * rooms share that was removed is ONE removed wall, though it is two rows in
 * `changes` (one per room). `changes` is still what the drawing marks.
 * Without a summary — an older answer — the rows are counted.
 */
export declare const sketchChangeTotals: (sketch: {
  changes: readonly Pick<SketchChangeLike, "elementType" | "change">[]
  changeSummary?: Partial<SketchChangeSummary> | null
}) => SketchChangeCounts
/** The marks of the 3D view: what is new (tinted) and what is gone (translucent ghosts). */
export interface SketchMarks3d {
  /** `sketchElementKey` of the walls, openings and objects that are new. */
  added: ReadonlySet<string>
  /** The base rooms, holding only the walls and objects that were removed. */
  removed: FloorPlanRoom[]
}
/**
 * The same changes for the 3D view: the keys of what is new, and the base
 * rooms reduced to the walls and objects that are gone, so the view can draw
 * them as ghosts where they stood.
 */
export declare const sketchMarks3d: (sketch: SketchLike) => SketchMarks3d


/* ---------- Measurements (measurements.ts) ---------- */

/**
 * Den ene formatteren for lengder, flater og volumer i Sign (SIGN-794).
 *
 * Mål lagres og sendes alltid i SI: meter, kvadratmeter og kubikkmeter, uten
 * enhet ved siden av. Her — og bare her — blir tallet til tekst for
 * brukeren: tallet skrives slik brukerens språk skriver det (desimaltegn,
 * tusenskille, mellomrom foran enheten), og enheten kommer fra `Intl`, aldri
 * fra en mal eller en språkfil.
 *
 * `Intl` har lengdeenheten (`meter`), men ingen enhet for flate eller volum
 * («square-meter» og «cubic-meter» finnes ikke i enhetslisten nettleserne
 * støtter, og gir `RangeError`). Flate og volum skrives derfor med
 * lengdeenheten fra `Intl` og potensen bak: «m» blir «m²» og «m³». Det er
 * SI-skrivemåten i alle språk plattformen har.
 *
 * Plattformen har ikke noe målesystem på firma eller bruker ennå; alt vises
 * metrisk. Kommer det (fot og tommer), er dette det ene stedet det kobles
 * inn: regn om SI-verdien og bytt enhet i `LENGTH_UNIT`. Ingen visning
 * trenger å endres.
 */
export type MeasurementQuantity = 'length' | 'area' | 'volume'
export interface FormatMeasurementOptions {
  /** Antall desimaler; standard er to for lengde og én for flate og volum. */
  fractionDigits?: number
}
/**
 * `value` er SI: meter for lengde, m² for flate, m³ for volum. Et mål som
 * ikke finnes (null, undefined, NaN) er en tom streng — aldri «0 m».
 */
export declare const formatMeasurement: (value: number | null | undefined, quantity: MeasurementQuantity, locale: string, options?: FormatMeasurementOptions) => string
export declare const formatLength: (meters: number | null | undefined, locale: string, options?: FormatMeasurementOptions) => string
export declare const formatArea: (squareMeters: number | null | undefined, locale: string, options?: FormatMeasurementOptions) => string
export declare const formatVolume: (cubicMeters: number | null | undefined, locale: string, options?: FormatMeasurementOptions) => string
/**
 * Enheten et mål vises i («m», «m²», «m³»), slik brukerens språk skriver den
 * — til etiketten bak et felt der tallet skrives uten enhet.
 */
export declare const measurementUnit: (quantity: MeasurementQuantity, locale: string) => string
/**
 * Tallet alene, uten enhet, slik det står i et felt brukeren skriver i:
 * brukerens desimaltegn, ingen tusenskille. `value` er SI, som i
 * `formatMeasurement`; et mål som ikke finnes er en tom streng.
 */
export declare const formatMeasurementInput: (value: number | null | undefined, quantity: MeasurementQuantity, locale: string, options?: FormatMeasurementOptions) => string
/**
 * Leser et tall brukeren har skrevet, slik brukerens språk skriver det:
 * språkets desimaltegn og tusenskille (hentet fra `Intl`, aldri en egen
 * liste). Et komma eller punktum som ikke kan være tusenskille i språket
 * leses som desimaltegn, så «2.4» og «2,4» gir det samme for en som skriver
 * med feil tegn. Tom tekst og alt som ikke er et tall er null — aldri 0.
 * Den ene tallparseren i Sign: `Number()` rett på det brukeren skrev er feil.
 */
export declare const parseLocaleNumber: (text: string | null | undefined, locale: string) => number | null
/**
 * Leser et mål brukeren har skrevet, og gir SI-verdien (meter, m², m³).
 * Tallet leses med `parseLocaleNumber`, med eller uten enheten bak.
 *
 * Dette er motstykket til `formatMeasurement`, og det samme ene stedet et
 * målesystem kobles inn: regn om fra brukerens enhet til SI her.
 */
export declare const parseMeasurement: (text: string | null | undefined, quantity: MeasurementQuantity, locale: string) => number | null
/**
 * Et tall med en enhet `Intl` kjenner («12 cm», «3,5 kg», «15 %»), skrevet
 * slik brukerens språk skriver det. `exponent` gir flate og volum av en
 * lengdeenhet («m²», «m³»), som i `formatMeasurement`. Til tall som ikke er
 * SI-mål fra plantegningene — tallene som ble sagt på en befaring
 * (SIGN-1983). Desimalene som finnes vises, inntil tre; ingen legges til.
 */
export declare const formatUnitValue: (value: number | null | undefined, unit: string, locale: string, options?: {
  exponent?: "" | "\u00B2" | "\u00B3"
  maximumFractionDigits?: number
}) => string
/** Enheten alene («cm», «kg», «m²»), slik brukerens språk skriver den. */
export declare const unitSymbol: (unit: string, locale: string, exponent?: "" | "\u00B2" | "\u00B3") => string
/**
 * Et rent tall slik brukerens språk skriver det, uten enhet. `grouping: false`
 * gir tallet slik det står i et felt brukeren skriver i.
 */
export declare const formatPlainNumber: (value: number | null | undefined, locale: string, options?: {
  maximumFractionDigits?: number
  grouping?: boolean
}) => string


/* ---------- Texts (floorPlanNames.ts, floorPlan3dTexts.ts, floorPlanEditorTexts.ts, textFiles.ts) ---------- */

/**
 * What the things in a plan are called (SIGN-2041): furniture, openings and
 * room types, in every language the package has — ONE source for every app
 * that draws or edits rooms. The drawing reads the names aloud, and the apps
 * use them wherever they name an element («Door in Kitchen»).
 *
 * The texts are in three sets with a file per language each
 * (`texts/names`, `texts/view3d`, `texts/editor`), so a page that only shows
 * a drawing does not carry the editor's texts.
 */
export interface FloorPlanNames {
  /** An object of a category the code does not know. */
  furniture: string
  /** The ceiling, where a room's label says its colour (`showCeilingColor`, SIGN-2048). */
  ceiling: string
  /** What is read aloud when a drawing is zoomed by the keyboard or the host's buttons (SIGN-2075): `{percent}` is the level, written as the language writes a percentage. */
  zoom: string
  objects: Record<FloorPlanObjectCategory, string>
  openingKinds: Record<FloorPlanOpeningKind, string>
  roomKinds: Record<FloorPlanRoomCategory, string>
  /** Per object category: the forms it comes in (`floorPlanFurniture.json`). */
  objectVariants: Record<string, Record<string, string>>
}
/** The names in the user's language (`no`, `sv`, `pt-BR`), with the source language as the reserve. */
export declare const floorPlanNames: (locale?: string | null) => FloorPlanNames

/**
 * The view of a drawing that fills its box (SIGN-2075): how the plan's
 * numbers become pixels in the box the drawing is given, and how that changes
 * when the person zooms and pans. A view is `pixel = point × scale + (x, y)`.
 * The FITTED view shows the whole plan, with air around it, in the middle of
 * the box; the zoom level of any other view is its scale over the fitted
 * one's. View state only: never stored, never part of the plan.
 */
export interface FloorPlanView {
  /** Pixels per metre. */
  scale: number
  /** Where the plan's origin (0, 0) is in the box, in pixels. */
  x: number
  y: number
}
/** The box the drawing fills, in pixels. */
export interface FloorPlanViewBox {
  width: number
  height: number
}
/** The plan's outer edge, in the plan's numbers (`floorPlanBounds`). */
export interface FloorPlanViewBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}
/** What a host needs to draw its zoom controls: the level, and what can be done from here. */
export interface FloorPlanZoomState {
  /** 1 is the whole plan fitted to the box; 2 is twice that. */
  zoom: number
  /** The view is the fitted one: «Fit» has nothing to do. */
  fitted: boolean
  canZoomIn: boolean
  canZoomOut: boolean
}
/** The fitted view is 1; the plan is never drawn smaller than that. */
export declare const FLOOR_PLAN_ZOOM_MIN = 1
export declare const FLOOR_PLAN_ZOOM_MAX = 8
/** One press on + or −: two presses double or halve, and six from fitted reach the limit. */
export declare const FLOOR_PLAN_ZOOM_STEP: number
/** The view that shows the whole plan in the middle of the box, with `padding` pixels of air on every side. */
export declare const fitFloorPlanView: (bounds: FloorPlanViewBounds, box: FloorPlanViewBox, padding: number) => FloorPlanView
/** A point of the plan as a pixel in the box. */
export declare const floorPlanViewToPixels: (view: FloorPlanView, point: FloorPlanPoint) => FloorPlanPoint
/** A pixel in the box as a point of the plan. */
export declare const floorPlanViewToPlan: (view: FloorPlanView, pixel: FloorPlanPoint) => FloorPlanPoint
/** How many times the fitted view a view is. */
export declare const floorPlanZoomLevel: (view: FloorPlanView, fitted: FloorPlanView) => number
/** Is the view the fitted one? */
export declare const isFittedFloorPlanView: (view: FloorPlanView, fitted: FloorPlanView) => boolean
/**
 * A view kept inside what the drawing allows: never smaller than fitted,
 * never more than `FLOOR_PLAN_ZOOM_MAX` times it, and never moved so far that
 * the plan is lost. At zoom 1 the answer is the fitted view itself.
 */
export declare const clampFloorPlanView: (view: FloorPlanView, bounds: FloorPlanViewBounds, box: FloorPlanViewBox, padding: number) => FloorPlanView
/** The view zoomed by `factor` about a pixel in the box: the point of the plan under that pixel stays under it, unless the limits move the view. */
export declare const zoomFloorPlanView: (view: FloorPlanView, factor: number, about: FloorPlanPoint, bounds: FloorPlanViewBounds, box: FloorPlanViewBox, padding: number) => FloorPlanView
/** The view moved so many pixels, inside the limits. */
export declare const panFloorPlanView: (view: FloorPlanView, dx: number, dy: number, bounds: FloorPlanViewBounds, box: FloorPlanViewBox, padding: number) => FloorPlanView
/** The zoom factor of one wheel event. Away from the person zooms in; a pinch on a trackpad (Ctrl held) counts for more per pixel. */
export declare const floorPlanWheelZoom: (event: { deltaY: number; deltaMode?: number; ctrlKey?: boolean }) => number
/** What a press in a drawing that can be zoomed becomes. */
export type FloorPlanPressAction = 'pan' | 'place' | 'element' | 'pan-or-select' | 'none'
/**
 * Who gets a press (SIGN-2075): the middle button, or Space held, always
 * moves the view; while a room is split or something is drawn in a layer, a
 * press places; a press on something that can be dragged selects it and drags
 * it; any other press moves the view when it is dragged, and selects what is
 * under it when it is let go without a drag (with a mouse on a fitted view the
 * press selects at once, exactly as without zoom).
 */
export declare const floorPlanPressAction: (press: {
  zoomable: boolean
  interactive: boolean | 'pick'
  button: number
  spaceHeld: boolean
  placing: boolean
  draggable: boolean
  fitted: boolean
  touch: boolean
}) => FloorPlanPressAction

/** The texts of the 3D view (`FloorPlan3dView`, SIGN-1981) — one file per language in `texts/view3d`. */
export interface FloorPlan3dTexts {
  reset: string
  hint: string
  keyboardHint: string
  /** With `interactive` (SIGN-2079): what the pointer does when the view is a place to work. */
  workHint: string
  loading: string
  loadError: string
  unavailable: string
  retry: string
}
/** The texts in the user's language, with the source language as the reserve. */
export declare const floorPlan3dTexts: (locale?: string | null) => FloorPlan3dTexts

/**
 * The texts of the room editor (SIGN-1980): the toolbar and the fields for
 * what is selected — one file per language in `texts/editor`. A text with a
 * placeholder (`{room}`, `{number}`) is filled with `fillFloorPlanText`.
 * Lengths are formatted with `formatLength` on the user's locale before they
 * are put in — a text never holds a unit.
 */
export interface FloorPlanEditorTexts {
  /** `{step}`: how far one press on an arrow key moves the selection. */
  keyboardHint: string
  toolbar: string
  undo: string
  redo: string
  add: string
  onSelectedWall: string
  selectWallFirst: string
  selectRoomFirst: string
  removeAllFurniture: string
  removeRoomFurniture: string
  deleteRoom: string
  lastRoom: string
  noColor: string
  customColor: string
  delete: string
  cancel: string
  inspector: {
    title: string
    pick: string
    nothing: string
    nothingBody: string
    wall: string
    corner: string
    /** `{room}`, `{number}`, `{length}`. */
    wallItem: string
    /** `{room}`, `{number}`. */
    cornerItem: string
    /** `{room}`, `{part}`. */
    partItem: string
    cornerHint: string
    name: string
    kind: string
    noKind: string
    ceilingHeight: string
    floorColor: string
    wallColor: string
    ceilingColor: string
    wallOwnColor: string
    length: string
    width: string
    depth: string
    height: string
    sill: string
    distance: string
    turn: string
    variant: string
    noVariant: string
    elevation: string
    face: string
    faceHint: string
    wallTooShort: string
    /** The new wall length was turned down: the room would lie on top of the room next to it. */
    lengthOverlap: string
    /** The new wall length was turned down: the room's own shape does not allow it. */
    lengthShape: string
    slopedTop: string
    slopedHint: string
    /** `{end}`: the wall's end, A or B. */
    heightAt: string
    /** `{number}`. */
    bend: string
    distanceFromA: string
    addBend: string
    /** `{number}`. */
    removeBend: string
    /** `{range}`: the lowest and highest ceiling height, formatted. */
    slopedCeiling: string
  }
  door: {
    hinges: string
    left: string
    right: string
    opens: string
    inward: string
    outward: string
    /** `{room}`. */
    seenFrom: string
  }
  split: {
    action: string
    first: string
    second: string
    from: string
    to: string
    confirm: string
    refused: string
    /** `{number}`: the name a new room gets. */
    newRoomName: string
    /** `{number}`. */
    cornerSpot: string
    /** `{from}`, `{to}`, `{length}`. */
    edgeSpot: string
    /** `{number}`: the corner the distance along the wall is measured from. */
    distance: string
  }
  merge: {
    action: string
  }
  /** A room whose walls enclose several rooms is divided into them (SIGN-2263). */
  divide: {
    action: string
    hint: string
  }
  /** The names of the ready-made tones (`FLOOR_PLAN_TONES`), by key. */
  tones: Record<string, string>
}
/** The texts in the user's language, with the source language as the reserve. */
export declare const floorPlanEditorTexts: (locale?: string | null) => FloorPlanEditorTexts
/**
 * The name a new room gets when a room is split (SIGN-1982): «Room» and the
 * number the room becomes in the plan, in the user's language. The name is a
 * suggestion — it is changed in the field afterwards. When several rooms are
 * made at once (a room divided into the rooms its walls enclose, SIGN-2263),
 * `index` is which of them the name is for, counted from 1.
 */
export declare const newFloorPlanRoomName: (plan: FloorPlanDocument | null, locale?: string | null, index?: number) => string

/** Puts the values into the placeholders of a text (`{room}`). A placeholder without a value is left as it is. */
export declare const fillFloorPlanText: (template: string, values: Record<string, string | number>) => string


/* ---------- The editor (useFloorPlanEditor.ts) ---------- */

/**
 * Redigeringen av én plantegning (SIGN-1980): planen slik den står nå, det
 * som er valgt, og angre/gjør om. Selve endringene er redigeringsreglene i
 * `support/floorPlanEditing` — her holdes de sammen med historikken, så hver
 * endring er ett steg som kan angres.
 *
 * Målene på et rom som er endret regnes på nytt av geometrien med en gang
 * (`roomMeasurements`), bare for visning: serveren regner dem ved lagring, og
 * svaret derfra er fasiten.
 *
 * `P` is the app's own plan type (SIGN-2041): the editor only reads and
 * changes `rooms`, and every other field the app has on its plan (id, name,
 * timestamps) follows along untouched.
 */
export interface FloorPlanEditor<P extends FloorPlanDocument = FloorPlanDocument> {
  /** Planen slik den står nå; null til en plan er lastet. */
  plan: ComputedRef<P | null>
  selection: Ref<FloorPlanSelection | null>
  /** Rommet det valgte hører til. */
  selectedRoom: ComputedRef<FloorPlanRoom | null>
  canUndo: ComputedRef<boolean>
  canRedo: ComputedRef<boolean>
  /** Er planen en annen enn den som sist ble lagret eller lastet? */
  dirty: ComputedRef<boolean>
  /** Starter på nytt fra `plan` (lastet, lagret eller hentet på nytt): historikken tømmes. */
  load: (plan: P) => void
  select: (selection: FloorPlanSelection | null) => void
  /** Én endring av planen. Endringer med samme `coalesceKey` rett etter hverandre blir ett steg. */
  apply: (edit: (plan: P) => P, coalesceKey?: string) => void
  /** Én endring av ett rom. */
  editRoom: (roomId: string, edit: (room: FloorPlanRoom) => FloorPlanRoom, coalesceKey?: string) => void
  undo: () => void
  redo: () => void
  /** Et hjørne, et inventar eller en åpning dras til `to`. */
  drag: (payload: {
    selection: FloorPlanSelection
    to: FloorPlanPoint
    /** A point dragged on a wall in the 3D view (SIGN-2079): how high up the wall. */
    height?: number | null
  }) => void
  /** Piltastene: det valgte hjørnet eller inventaret flyttes så mange meter. */
  nudge: (payload: {
    selection: FloorPlanSelection
    dx: number
    dy: number
  }) => void
  /** Fjerner den valgte åpningen eller det valgte inventaret; rommet det sto i blir valgt. */
  remove: (selection: FloorPlanSelection) => void
  /** Ny dør, nytt vindu eller ny åpning midt på veggen; den nye blir valgt. Uten plass på veggen skjer ingenting. */
  addOpening: (roomId: string, wallId: string, kind: FloorPlanOpeningKind) => void
  /** Nytt inventar midt i rommet; det nye blir valgt. */
  addObject: (roomId: string, category: FloorPlanObjectCategory) => void
  /** Delingen som pågår (SIGN-1982): rommet som deles, og stedet skillelinja starter når det er valgt. */
  split: Ref<FloorPlanSplit | null>
  /** Starter delingen av et rom: de to neste stedene som velges, er skillelinjas ender. */
  startSplit: (roomId: string) => void
  cancelSplit: () => void
  /**
   * Et sted for skillelinja er valgt. Det første legges på rommets omriss og
   * huskes (`started`); det andre deler rommet (`split`) — eller ikke, når
   * linja ikke går gjennom rommet (`refused`, og delingen står klar for et
   * nytt forsøk fra samme start). `name` er navnet det nye rommet får.
   */
  pickSplitPoint: (point: FloorPlanPoint, name: string, reach?: number) => 'started' | 'bend' | 'split' | 'refused' | 'idle'
  /** Tar bort det siste punktet i skillelinja som tegnes: et knekkpunkt, eller starten. */
  undoSplitPoint: () => void
  /** Deler rommet med en skillelinje mellom to steder på omrisset, rett eller med knekkpunktene `via`; det nye rommet blir valgt. Usann når rommet ikke kunne deles slik. */
  splitRoom: (roomId: string, from: FloorPlanPoint, to: FloorPlanPoint, name: string, via?: readonly FloorPlanPoint[]) => boolean
  /** Slår rommet sammen med et rom det møter langs en kant; rommet som består blir valgt. Usann når de ikke møtes. */
  mergeRooms: (roomId: string, otherRoomId: string) => boolean
  /**
   * Divides the room into the rooms its walls enclose (SIGN-2263) — one step in the history. `name` gives each new
   * room its name (`index` counts the new rooms from 1). The room that keeps the id is selected. False when the walls
   * do not enclose several rooms.
   */
  divideRoom: (roomId: string, name: (index: number) => string) => boolean
  /** The trades' layers (SIGN-2034): the layer the person draws in. Null until one is picked. */
  activeLayer: Ref<string | null>
  /** The layers that are not shown. The app keeps them between visits. */
  hiddenLayers: Ref<string[]>
  /** Shows a hidden layer, hides a shown one. The layer that is drawn in is always shown. */
  toggleLayer: (layer: string) => void
  /** What is being drawn in a layer; null when the drawing selects as usual. */
  tool: Ref<FloorPlanLayerTool | null>
  /** Starts drawing: every place pressed in the drawing is now a place of this element. The layer becomes the one drawn in, and is shown. */
  startTool: (tool: Omit<FloorPlanLayerTool, 'path'>) => void
  /**
   * A place is pressed while a tool is on. A point is put there at once (and the tool stays on, for the next one). A
   * run and a zone get one more place. A zone on a wall is put on the wall nearest the place (within `reach`).
   */
  placeAt: (point: FloorPlanPoint, reach?: number) => void
  /**
   * Puts a point of a layer in a room (SIGN-2079) — what a drop from the palette does. Without a mount the plan's own
   * rule decides: near a wall it sits on the wall, at the type's usual height. With `mount` and `height` it sits
   * exactly there (a drop on a wall in the 3D view). False when nothing was added.
   */
  addPointAt: (roomId: string, element: {
    layer: string
    type: string | null
    label?: string | null
  }, seat: {
    position: FloorPlanPoint
    mount?: FloorPlanLayerMount | null
    height?: number | null
  }) => boolean
  /** The same for a place in the plan: the room is the one the place is in. */
  dropPoint: (element: {
    layer: string
    type: string | null
    label?: string | null
  }, point: FloorPlanPoint) => boolean
  /** The run or the zone that is drawn is done; it is selected and the tool stays on. False when it has too few places. */
  finishTool: () => boolean
  /** Takes the last place of what is drawn away. */
  undoToolPlace: () => void
  /** Stops drawing. */
  stopTool: () => void
  /** A zone on the whole floor or the whole ceiling of a room; it is selected. */
  addZoneOnWholeSurface: (roomId: string, element: { layer: string; type: string | null; label?: string | null }, surface: 'floor' | 'ceiling') => void
  /** Changes the selected point, run or zone. */
  updateLayerElement: (selection: FloorPlanSelection, change: LayerElementChange) => void
}
/** An element of a layer that is being drawn. */
export interface FloorPlanLayerTool {
  kind: FloorPlanLayerKind
  layer: string
  /** A key from the catalogue of the kind; null = only the label. */
  type: string | null
  label?: string | null
  /** A zone: the surface it is on. `wall`: one press on a wall puts it there. */
  surface?: 'floor' | 'ceiling' | 'wall'
  /** The places set so far — of a run, or of a zone on a floor or a ceiling. */
  path: FloorPlanPoint[]
}
export interface FloorPlanSplit {
  roomId: string
  from: FloorPlanPoint | null
  /** Knekkpunktene som er satt etter starten, i rekkefølge. */
  via: FloorPlanPoint[]
}
export interface FloorPlanEditorOptions<P extends FloorPlanDocument> {
  /**
   * What is saved, as a text: two plans with the same text are the same plan,
   * and `dirty` is false. The default is the rooms as they are saved (without
   * measurements). An app that saves more than the rooms — the plan's name —
   * gives its own, so a change of that also counts.
   */
  signature?: (plan: P) => string
}
export declare const useFloorPlanEditor: <P extends FloorPlanDocument = FloorPlanDocument>(options?: FloorPlanEditorOptions<P>) => FloorPlanEditor<P>


/* ---------- The 3D view (floorPlan3d.ts, floorPlan3dRenderer.ts, floorPlan3dRuntime.ts, webgl.ts) ---------- */

/**
 * 3D-visningen av en plantegning (SIGN-1981), som rene tall. Visningen
 * BYGGES AV PLANENS EGNE DATA, så den alltid stemmer med det som er
 * redigert — USDZ-modellen fra skanningen er et frosset bilde av skanningen.
 * Her regnes bare geometrien: punkter, trekanter og farger. Den som tegner
 * (three.js i `floorPlan3dRenderer`) gjør tallene om til flater, og testene
 * leser tallene uten WebGL.
 *
 * Reglene er kontraktens (kapittel 2), de samme som i Sign-appen. Planens x
 * er 3D-ens x, planens y er 3D-ens z, og høyden er y — alt i meter:
 *
 * - Gulvet er rommets omriss som en flate i y = 0, i gulvfargen.
 * - En vegg er en stående skive fra start til slutt, 0,1 m tykk, fra y = 0
 *   til veggens høyde (uten høyde: medianen av rommets vegghøyder, ellers
 *   2,4 m), i veggens egen farge eller rommets veggfarge. En vegg to rom
 *   deler er hvert roms halvdel av skiven, så hver side får sitt roms farge.
 * - En åpning er et hull gjennom veggen den står på (samme regel som i
 *   redigeringen), fra brystningen til brystning + høyde, klemt til veggen.
 *   Et vindu får en tynn, gjennomskinnelig rute; dør og åpning står åpne.
 * - Inventar er typens form (SIGN-1987) — satt sammen av bokser og
 *   sylindre i `floorPlanFurniture`, strukket til inventarets bredde, dybde
 *   og høyde — dreid om loddlinjen, så høy som oppgitt (eller typens vanlige
 *   høyde), og stående på gulvet eller så høyt over det som inventaret sier
 *   (`elevation`: en servant på veggen). En type uten form er en boks.
 * - Taket tegnes ikke (man ser ned i rommene, som i et dukkehus). Takfargen
 *   vises som et smalt bånd langs toppen av rommets vegger.
 *
 * Skråtak (SIGN-1982): en vegg med skrå overkant (`profile`) tegnes med
 * toppen langs overkanten, og takbåndet følger den. I et rom med skråtak
 * tegnes også selve takflaten — den veggene bærer (`floorPlanCeiling`) — som
 * en gjennomskinnelig hinne i takfargen, så formen på taket synes uten at
 * rommet skjules. En dør som sier hvor den er hengslet og hvilken vei den
 * slår, får et dørblad som står åpent, slik buen i plantegningen viser.
 */
export type Vec3 = [number, number, number]
/** En farge som tre tall mellom 0 og 1 (sRGB). */
export type Rgb = [number, number, number]
/** `ghost` (SIGN-2014): a wall or an object a sketch has removed, drawn translucent where it stood. */
export type FloorPlan3dMeshKind = 'floor' | 'wall' | 'pane' | 'object' | 'ceiling' | 'roof' | 'door' | 'ghost' | 'layer'
export interface FloorPlan3dMesh {
  kind: FloorPlan3dMeshKind
  roomId: string
  /** Veggen, åpningen eller inventaret flaten hører til; null for gulv, takbånd og takflate. */
  id: string | null
  /** x, y, z for hvert punkt, etter hverandre. */
  positions: number[]
  /** Tre og tre punktnumre: én trekant hver, med forsiden ut (mot klokka sett utenfra). */
  indices: number[]
  color: Rgb
  /** 1 er tett; vindusruta er gjennomskinnelig. */
  opacity: number
}
export interface FloorPlan3dBounds {
  min: Vec3
  max: Vec3
}
export interface FloorPlan3dScene {
  meshes: FloorPlan3dMesh[]
  /** Rammen rundt alt som tegnes; null for en plan uten noe å tegne. */
  bounds: FloorPlan3dBounds | null
}
/** Tonene som gjelder der personen ikke har valgt farge, som `#rrggbb`. Den som tegner henter dem fra temaet. */
export interface FloorPlan3dTones {
  floor: string
  wall: string
  object: string
  pane: string
  /** Inventarets lyse deler (porselen, madrass, puter) og mørke (skjerm, glass, sokkel); uten dem blandes de av `object`. */
  objectSoft?: string
  objectStrong?: string
  /** What a sketch has added is tinted with this, and what it has removed is a ghost in this (SIGN-2014). */
  added?: string
  removed?: string
}
/**
 * What a sketch has changed, for the 3D view (SIGN-2014): the keys
 * (`wall:<id>`, `opening:<id>`, `object:<id>`) of what is new, and the base
 * rooms holding only the walls and objects that are gone.
 */
export interface FloorPlan3dMarks {
  added: ReadonlySet<string>
  removed: readonly FloorPlanRoom[]
}
/** The tones of the marks for the one who has no theme to read them from (tests). */
export declare const DEFAULT_3D_MARK_TONES: {
  readonly added: "#4f8a3c"
  readonly removed: "#b4392b"
}
/** How much of the «new» tone a new element takes, and how dense a ghost is. */
export declare const ADDED_TINT = 0.6
export declare const GHOST_OPACITY = 0.3
/** Nøytrale toner for den som ikke har et tema å hente fra (tester, prøvebilder). */
export declare const DEFAULT_3D_TONES: FloorPlan3dTones
/**
 * The tones and the background of the snapshot «Make picture» sends
 * (SIGN-2014): always light, whatever theme the person has, and never with
 * the marks of what a sketch has changed. The picture is made from what the
 * snapshot shows — a dark room would be drawn dark, and the ghost of a wall
 * that is gone would be drawn as a wall. The same rule as in the Sign app.
 */
export declare const ILLUSTRATION_3D_TONES: FloorPlan3dTones
export declare const ILLUSTRATION_3D_BACKGROUND = "#ffffff"
/**
 * The scene of that snapshot (SIGN-2077): the rooms in the light tones,
 * without marks and layers, and without the translucent roof surface a room
 * with a sloped ceiling has in the view — seen from above it dulls every
 * colour under it. The slope is still there in the walls' own tops.
 */
export declare const buildIllustration3d: (plan: FloorPlanDocument) => FloorPlan3dScene
/**
 * A small box of walls inside a room (SIGN-2077) — a boxed-in chimney, a
 * shaft: walls of one room that close a ring no larger than this (m²), with
 * no opening in any of them. It is drawn solid, with a lid.
 */
export declare const WALL_BOX_MAX_AREA = 0.6
export declare const WALL_THICKNESS = 0.1
/** Høyden på en vegg uten høyde, når ingen av rommets vegger har en. */
export declare const DEFAULT_WALL_HEIGHT = 2.4
export declare const PANE_THICKNESS = 0.02
export declare const PANE_OPACITY = 0.35
/** Takbåndet: så høyt, og så langt ut fra veggen. */
export declare const CEILING_BAND_HEIGHT = 0.06
/** Takflaten under skråtak er en hinne man ser gjennom. */
export declare const ROOF_OPACITY = 0.28
/** Dørbladet: så tykt. */
export declare const DOOR_LEAF_THICKNESS = 0.04
/** Brystningen og høyden en åpning får når den ikke har egne mål. */
export declare const OPENING_3D_DEFAULTS: Record<FloorPlanOpeningKind, {
  sill: number
  height: number
}>
/** Høyden inventar får når den ikke er oppgitt. */
export declare const OBJECT_DEFAULT_HEIGHTS: Record<FloorPlanObjectCategory, number>
/** Inventar av en type koden ikke kjenner tegnes som en lav, nøytral boks — typen gjettes ikke. */
export declare const UNKNOWN_OBJECT_HEIGHT = 0.8
/** `#rrggbb` som tre tall mellom 0 og 1; null for alt annet. */
export declare const hexToRgb: (color: string | null | undefined) => Rgb | null
/** To farger blandet: `share` av `over` oppå `base`. */
export declare const mixHex: (base: string, over: string, share: number) => string
/**
 * Deler en mangekant i trekanter (ørekutting): tre og tre punktnumre i
 * omrisset. Tåler omriss tegnet begge veier og rom med innhukk (L-form).
 * Færre enn tre punkter, eller et omriss uten flate, gir ingen trekanter.
 */
export declare const triangulatePolygon: (outline: readonly FloorPlanPoint[]) => number[]
/** Høyden veggene uten egen høyde får: medianen av rommets positive vegghøyder, ellers 2,4 m. */
export declare const fallbackWallHeight: (room: Pick<FloorPlanRoom, "walls">) => number
export declare const wallHeight: (room: Pick<FloorPlanRoom, "walls">, wall: Pick<FloorPlanWall, "height">) => number
export interface WallHole {
  openingId: string
  /** Vindu får rute; alt annet står åpent. */
  pane: boolean
  /** Langs veggen fra veggens start, i meter. */
  from: number
  to: number
  /** Fra gulvet, i meter. */
  bottom: number
  top: number
}
/**
 * Hullene i en vegg: åpningene som står på den (nærmeste vegg til åpningens
 * midtpunkt innenfor 0,15 m — samme regel som i redigeringen), fra
 * brystningen til brystning + høyde, klemt til veggen. Uten egne mål gjelder
 * typens: dør og åpning fra gulvet og 2,0 m opp, vindu fra 0,9 m og 1,2 m
 * opp. En type koden ikke kjenner er et hull som en åpning, uten rute. Et
 * hull uten utstrekning etter klemmingen finnes ikke.
 *
 * En vegg to rom deler er to skiver på samme sted, og åpningen hører bare
 * til det ene rommet. `neighbours` er de andre rommene i planen: en åpning
 * der som står på en vegg som ligger oppå denne (midtpunktet innenfor
 * 0,15 m av denne veggen, og langs den) skjærer hull i denne også — ellers
 * ville døra mellom to rom vært åpen fra den ene siden og murt igjen fra den
 * andre. Ruta i et vindu tegnes bare av rommet som eier vinduet.
 */
export declare const wallHoles: (room: Pick<FloorPlanRoom, "walls" | "openings">, wall: FloorPlanWall, neighbours?: readonly Pick<FloorPlanRoom, "walls" | "openings">[]) => WallHole[]
/** The small boxes of walls in a room (SIGN-2077): each one's corners in order, and the walls that make it. */
export declare const wallBoxes: (room: Pick<FloorPlanRoom, "walls" | "openings">) => { corners: FloorPlanPoint[]; walls: FloorPlanWall[] }[]
/** Høyden inventaret tegnes med: den oppgitte, ellers typens vanlige. */
export declare const objectHeight: (object: Pick<FloorPlanObject, "category" | "height">) => number
/** Hvor høyt over gulvet inventarets underside er: det oppgitte, ellers står det på gulvet. */
export declare const objectElevation: (object: Pick<FloorPlanObject, "elevation">) => number
/**
 * Hele planen som flater: gulv, vegger med hull, vindusruter, inventar og
 * takbånd for hvert rom. `tones` er tonene som gjelder der personen ikke har
 * valgt farge. `options.marks` shows what a sketch has changed (SIGN-2014).
 */
export declare const buildFloorPlan3d: (plan: FloorPlanDocument, tones?: FloorPlan3dTones, options?: {
  marks?: FloorPlan3dMarks | null
  /** The trades' layers (SIGN-2034): with this the markers of their points, runs and zones are in the scene, but for the hidden layers. */
  layers?: { hidden?: readonly string[] } | null
  /** `false` leaves out the translucent roof surface of a room with a sloped ceiling (SIGN-2077) — the snapshot a picture is made from has none. */
  roof?: boolean
}) => FloorPlan3dScene
export interface FloorPlan3dCamera {
  position: Vec3
  target: Vec3
  near: number
  far: number
}
/** Synsvinkelen loddrett, i grader. */
export declare const CAMERA_FOV = 40
/**
 * Utgangspunktet: kameraet ser ned på hele planen på skrå, forfra (planens
 * nedre kant nærmest) og litt fra siden, så langt unna at alt får plass i
 * bildet uansett om det er bredt eller høyt.
 */
export declare const fitCamera: (bounds: FloorPlan3dBounds, aspect: number, fov?: number) => FloorPlan3dCamera
/** A point in the plan's own numbers: metres, x to the right, y downwards, and `height` above the floor. */
export interface FloorPlanViewPoint {
  x: number
  y: number
  height: number
}
/**
 * Where the camera of the 3D view stands, in the PLAN's coordinates
 * (SIGN-2054) — what goes along with a snapshot: where the camera is, the
 * point it looks at, and its vertical field of view in degrees.
 */
export interface FloorPlanCameraView {
  position: FloorPlanViewPoint
  target: FloorPlanViewPoint
  fieldOfView: number
}
/**
 * A point of the scene as a point of the plan — the exact inverse of how the
 * scene is built: the plan's x is the scene's x, the plan's y is the scene's
 * z and the height is the scene's y, in metres, with nothing moved, scaled or
 * centred on the way.
 */
export declare const scenePointInPlan: (point: Readonly<Vec3>) => FloorPlanViewPoint
/** A point of the plan as a point of the scene. */
export declare const planPointInScene: (point: FloorPlanViewPoint) => Vec3
/** The camera of the scene in the plan's coordinates. */
export declare const cameraViewInPlan: (camera: Pick<FloorPlan3dCamera, 'position' | 'target'>, fieldOfView?: number) => FloorPlanCameraView

/**
 * Tegner 3D-visningen av en plantegning med three.js (SIGN-1981). Fila er
 * det ENESTE stedet appen bruker three, og den lastes først når noen åpner en
 * 3D-visning (`import()` i `FloorPlan3dView`), så biblioteket aldri er med i
 * det appen starter med.
 *
 * Geometrien kommer ferdig regnet fra `floorPlan3d` (rene tall); her blir
 * den flater, lys og kamera. Det tegnes bare når noe har endret seg — ingen
 * løkke som går hele tiden — og alt gis tilbake i `dispose`: flatene,
 * materialene, kontrollene og selve WebGL-konteksten.
 */
export interface FloorPlan3dRenderer {
  /** Bytter ut det som tegnes. Første gang stilles kameraet inn på planen; siden står det der personen har satt det. */
  setScene: (scene: FloorPlan3dScene, background: string) => void
  resize: (width: number, height: number) => void
  /** Snur visningen rundt planen: `azimuth` sidelengs og `polar` opp/ned, i radianer. */
  orbit: (azimuth: number, polar: number) => void
  /** Flytter kameraet nærmere (under 1) eller lenger unna (over 1). */
  zoom: (factor: number) => void
  /** Tilbake til utgangspunktet: hele planen, sett ovenfra på skrå. */
  reset: () => void
  /** A PNG of what the camera sees now (SIGN-2014) — the snapshot «Lag bilde» sends. Rejects when nothing can be drawn. */
  snapshot: () => Promise<Blob>
  /**
   * Where the camera stands now, in the plan's own coordinates (SIGN-2054): metres, x to the right, y downwards,
   * `height` above the floor. Read it in the same task as `snapshot()` is called, and the two describe the same frame.
   */
  camera: () => FloorPlanCameraView
  /** The surface under a place on the screen (SIGN-2079): the nearest one that can be seen there. `skip` leaves surfaces out. */
  pick: (clientX: number, clientY: number, skip?: (mesh: Pick<FloorPlan3dMesh, 'kind' | 'roomId' | 'id'>) => boolean) => FloorPlan3dHit | null
  /** Where the ray through a place on the screen meets the level `height` above the floor: plan x and y. */
  pointAtHeight: (clientX: number, clientY: number, height: number) => {
    x: number
    y: number
  } | null
  /** Lets the person turn and move the view with the pointer, or not — off while something in it is dragged. */
  setNavigation: (enabled: boolean) => void
  dispose: () => void
}

/**
 * Editing in the 3D view (SIGN-2079): what the person points at there, in the plan's own terms.
 * In the scene plan x is x, plan y is z, and height is y.
 */
export interface FloorPlan3dHit {
  kind: FloorPlan3dMeshKind
  roomId: string
  /** The wall, opening, object or layer element the surface belongs to; null for a floor. */
  id: string | null
  /** Where the ray met the surface: x, height, z. */
  point: readonly [number, number, number]
}
/** What a press on a surface selects: the element it belongs to, or the room for a floor. */
export declare const selectionOf3dHit: (plan: FloorPlanDocument, hit: FloorPlan3dHit) => FloorPlanSelection | null
/** Where a point sits. Without a mount the plan's own rule decides. */
export interface LayerPointSeat {
  roomId: string
  position: FloorPlanPoint
  mount: FloorPlanLayerMount | null
  height: number | null
}
/** Where a point of this type sits when it is put on the surface that was pointed at: on a wall at that height, otherwise at that place in the plan. */
export declare const pointSeatOf3dHit: (plan: FloorPlanDocument, hit: FloorPlan3dHit, type: string | null) => LayerPointSeat | null

/** What is carried when an element of a layer is dragged from the palette onto a drawing (SIGN-2079). */
export interface LayerDragElement {
  layer: string
  type: string | null
  label?: string | null
}
export declare const LAYER_DRAG_TYPE = "application/x-nordikode-layer-point"
export declare const writeLayerDrag: (transfer: DataTransfer | null, element: LayerDragElement) => void
/** Whether what is dragged over a drawing is an element of a layer. */
export declare const hasLayerDrag: (transfer: DataTransfer | null) => boolean
/** What was dropped, or null when it is not an element of a layer. */
export declare const readLayerDrag: (transfer: DataTransfer | null) => LayerDragElement | null

/**
 * What the 3D view needs from the browser (SIGN-2041): the answer to «can
 * this browser draw with WebGL?», and the renderer — three.js — which is
 * fetched the first time a 3D view is opened and is never part of what an
 * app starts with.
 *
 * The two are gathered in one object so an app's tests can replace them
 * (`vi.spyOn(floorPlan3dRuntime, 'loadRenderer')`): a test browser has no
 * WebGL, and the renderer is a chunk inside this package that a test cannot
 * reach by path. Nothing else should write to it.
 */
export declare const floorPlan3dRuntime: {
  isWebGlAvailable: () => boolean
  /** Fetches the renderer and, with it, three.js. */
  loadRenderer: () => Promise<(canvas: HTMLCanvasElement) => FloorPlan3dRenderer>
}

/**
 * Kan nettleseren tegne med WebGL? Spørres før 3D-visningen lastes
 * (SIGN-1981), så den som ikke kan vise den får beskjed uten å hente
 * tegnebiblioteket. Prøvekonteksten slippes med en gang: nettleseren har et
 * lite antall WebGL-kontekster per side.
 */
export declare const isWebGlAvailable: () => boolean


/* ---------- The plan as a picture or on paper (planImage.ts) ---------- */

/**
 * A plan as a picture (PNG) or on paper (SIGN-2048): «Download as picture»
 * and «Print» for a drawing, in every app that shows one. The picture is
 * drawn from the SAME drawing component the page shows (`FloorPlanDrawing`),
 * off screen and in the LIGHT scheme of the app's theme whatever the
 * person's own theme is — the file is a document, not a screen — and copied
 * into one standalone SVG of a fixed size with a heading and a small legend.
 * Every colour is written into the copy, so the picture needs no stylesheet.
 *
 * The app owns its theme and its words: it gives the product theme, the
 * heading and the legend's words in the person's UI language, and `locale`.
 */
/** The size of every plan picture, in pixels. Fixed, so the pictures of a project line up. */
export declare const PLAN_IMAGE_WIDTH = 1600
export declare const PLAN_IMAGE_HEIGHT = 1200
/** How many times their size on a screen the drawing's texts and lines are drawn in the picture, by default. */
export declare const PLAN_IMAGE_MAGNIFICATION = 2
export interface PlanImageLegendEntry {
  tone: SketchChangeTone
  /** The word for the mark («New», «Removed»), in the person's language. */
  label: string
  count: number
}
export interface PlanImageInput {
  rooms: readonly FloorPlanRoom[]
  /** What the sketch has changed, drawn on the plan. Without it nothing is marked (the «before»). */
  marks?: FloorPlanMarks | null
  /** The line above the drawing: the drawing's title and whether it is before or after. */
  heading: string
  /** The legend under the drawing; left out (or empty) for a plan without marks. */
  legend?: readonly PlanImageLegendEntry[]
  /** The person's UI language, as it is. */
  locale: string
  /** The app's product theme (`signTheme`, `sketchTheme`): the picture is drawn in its light scheme. */
  theme: NkProductTheme
  /** How many times their size on a screen the drawing's texts and lines are drawn. Default `PLAN_IMAGE_MAGNIFICATION`. */
  magnification?: number
  /** The trades' layers that are not shown (SIGN-2034): the picture shows what the person sees. */
  hiddenLayers?: readonly string[]
  /** Trade key → the trade's name in the person's language, for the legend of the layers the picture shows. */
  layerNames?: Readonly<Record<string, string>>
  /**
   * A map for a reader that should see the rooms and nothing else (SIGN-2054): the walls, the openings and the
   * objects from straight above, filling the picture — no heading, no legend, no room names and no measurements.
   * The plan's x goes to the right and its y downwards, as in the room document. `heading` is then only the
   * drawing's name and is not drawn. Off by default.
   */
  plain?: boolean
}
/**
 * The plan as one standalone SVG of `PLAN_IMAGE_WIDTH` × `PLAN_IMAGE_HEIGHT`:
 * a light surface, the heading, the drawing fitted into what is left, and
 * the legend. Empty rooms give a picture with the heading alone.
 */
export declare const renderPlanSvg: (input: PlanImageInput) => Promise<string>
/** What the picture is drawn with. The browser's own by default; a test gives its own. */
export interface RasterEnvironment {
  createImage: () => HTMLImageElement
  createCanvas: () => HTMLCanvasElement
}
/** The SVG as a PNG of `PLAN_IMAGE_WIDTH` × `PLAN_IMAGE_HEIGHT`. Fails when the browser cannot draw it. */
export declare const rasterizeSvg: (svg: string, environment?: RasterEnvironment) => Promise<Blob>
/** The plan as a PNG, drawn in the light scheme at the fixed size. */
export declare const renderPlanPng: (input: PlanImageInput, environment?: RasterEnvironment) => Promise<Blob>
/**
 * Standalone plan SVGs (`renderPlanSvg`) on paper: one per page, landscape,
 * printed from a frame of their own so nothing of the app around the drawing
 * reaches the paper. `title` is what the browser writes in the page's header
 * and suggests as the file name of a PDF. False when there is nothing to
 * print or the browser gives no frame to print from.
 */
export declare const printPlanSvgs: (svgs: readonly string[], title?: string) => boolean


/* ---------- The components ---------- */

/**
 * Tegner én plantegning (SIGN-794) som SVG av rommenes geometri. Planens
 * tall brukes som de er — meter, x mot høyre, y nedover — inne i én gruppe
 * som skaleres til plassen komponenten har; teksten står utenfor gruppa, så
 * skriften er like stor uansett hvor stor planen er.
 *
 * Gulvet er en rolig flate, veggene tykke streker, og åpningene er skåret ut
 * av veggen: en dør har blad og slagbue inn i rommet den hører til, et vindu
 * en tynn farget strek, en åpen passasje en stiplet. Hva noe er, leses fra
 * typefeltet (`kind`, `category`) — en type tegneren ikke kjenner, får et
 * nøytralt merke og gjettes ikke.
 *
 * Mål og navn skrives bare der det er plass på skjermen: en vegg som er
 * tegnet kortere enn ca. 46 px får ikke lengde, og et rom som er tegnet
 * mindre enn ca. 56 × 34 px får ikke navn og areal. En vegg som deles med et
 * annet rom får ikke lengde i tegningen av hele planen — tegn rommet alene
 * (en plan med bare det rommet) for å få alle veggene med mål. `compact`
 * tegner uten mål og navn (miniatyren i widgeten).
 *
 * Farger (SIGN-1980): har rommet en gulvfarge, fylles gulvet med den, og en
 * vegg tegnes i sin egen farge eller rommets veggfarge. Fargene er data
 * personen har valgt og kan være hva som helst; uten dem gjelder temaets
 * toner. Navnet i rommet, dørslagene og inventaret får blekket som leses
 * best på den valgte gulvfargen (inventaret som en svak tone av det), og en
 * farget vegg får en tynn kant i blekk, så en hvit vegg synes på et hvitt
 * kort.
 *
 * `interactive` gjør tegningen til arbeidsflaten i redigeringen: et trykk
 * velger det som ligger under (hjørne foran åpning foran inventar foran vegg
 * foran rom), hjørner, inventar og åpninger kan dras, og tastaturet flytter,
 * sletter og angrer. Tegningen endrer ingenting selv — den sier hva
 * personen gjorde (`select`, `drag`, `nudge`, `remove`, `undo`, `redo`), og
 * den som eier planen bruker redigeringsreglene. Uten `interactive` er
 * tegningen et bilde, som før.
 *
 * SIGN-1982: en dør tegnes med bladet ut fra enden den er hengslet i, på
 * siden den slår mot (en dør som ikke sier noe, tegnes som før). Den valgte
 * veggen får «A» ved starten og «B» ved slutten, så høydene i feltene kan
 * leses mot tegningen. Og med `split` er tegningen i delemodus: et trykk
 * velger et sted på omrisset til rommet som deles (`splitPick`), og
 * skillelinja vises fra det første stedet til der pekeren står.
 *
 * SIGN-1987: inventaret tegnes som det det er — et toalett som et toalett,
 * en seng som en seng — med symbolet typen (og utformingen) har i
 * `floorPlanFurniture`, strukket til inventarets bredde og dybde og dreid
 * som det står. Baksiden (sisternen, hodeenden) er kanten ved −y i
 * inventarets egen ramme. Er inventaret tegnet mindre enn ca. 18 px på den
 * korteste siden, tegnes bare omrisset — detaljene ville blitt en klatt — så
 * symbolet leses også i miniatyren. En type uten symbol er et rektangel, som
 * før. Treffflaten er hele inventarets rektangel, ikke streken.
 *
 * SIGN-2014: `marks` shows what a sketch has changed, on top of the plan. The
 * mark is a thin contour AROUND the element — never paint on it — so the
 * element keeps its own look: a wall that was painted blue is seen blue,
 * with the contour saying it was changed. New is a full line in the success
 * tone, moved a dashed one and changed a dotted one in the action colour,
 * and what was removed is drawn as a dashed ghost in the error tone where it
 * stood (a moved element gets a faint ghost where it came from). `attention` pulses the
 * elements a question asks the person to choose between, and `picked`
 * outlines the ones the person has pointed at. The colours are the theme's
 * roles, and never the only carrier of meaning: the one who shows the
 * drawing gives the legend and the text read aloud. Without `marks` the
 * drawing is exactly as before.
 *
 * `interactive="pick"` makes the drawing a place to point: a press says what
 * is under it (`select`) — an opening, an object, a wall or a room, never a
 * corner — and nothing can be dragged, moved or removed.
 *
 * SIGN-2048: a painted wall is SEEN. The wall line alone is too thin to carry
 * a colour, and where two rooms share a wall the neighbour's line lies on
 * top of it — so the colour is also drawn as a band along the wall's inner
 * face, on the floor of the room it belongs to, with a thin edge in ink so a
 * white wall shows on a light floor (and in dark mode). The band is cut at
 * doors and windows like the wall, lies under the furniture, and the contour
 * of a «changed» mark goes around it. A ceiling colour cannot be drawn in a
 * plan seen from above, and is not (SIGN-1981: it is seen in the 3D view) —
 * unless the one who shows the drawing asks for it with `showCeilingColor`:
 * then the room's label says it, with the word and a patch of the colour.
 *
 * The room's name and area stand in the middle of the room when nothing is
 * there. When furniture or a door's swing is, the label is moved to the
 * nearest place in the room where it covers none of it — and stays in the
 * middle when the room has no such place.
 *
 * `magnification` draws everything that has a fixed size on a screen —
 * texts, line widths, the air around the plan — that many times larger. A
 * picture that is larger than a screen (the file a sketch sends to the
 * project) asks for it, so the measurements can be read in the picture.
 *
 * SIGN-2075: `fill` makes the drawing fill the box it is given — it measures
 * its own width AND height and fits the plan into both; the host gives it a
 * box with a height, and `maxHeight` is not read. With `zoomable` as well the
 * person can zoom and move the view (wheel or pinch about the pointer; a drag
 * on what cannot be dragged, the middle button or Space held; + − 0 Home and
 * the arrows). `zoomIn()`, `zoomOut()`, `fit()` and `zoomState` are exposed
 * for the host's own buttons, and `zoom` is emitted when the view changes.
 * Without `fill` the drawing is exactly as before.
 */
type FloorPlanDrawingProps = {
  plan: FloorPlanDocument
  /** Navnet på tegningen for skjermlesere («Plantegning: 1. etasje»). */
  label: string
  /** The user's UI locale (`no`, `sv`, `pt-BR`): the measurements are written as that language writes them, and the furniture is named in it. */
  locale: string
  /** Uten mål og romnavn, med tynnere streker — for miniatyrer. */
  compact?: boolean
  /** Den største høyden tegningen får, i piksler. */
  maxHeight?: number
  /** Arbeidsflate i redigeringen: velg, dra og bruk tastaturet. `pick`: bare velg (SIGN-2014). */
  interactive?: boolean | 'pick'
  /** Det som er valgt (bare med `interactive`). */
  selection?: FloorPlanSelection | null
  /** Delemodus (bare med `interactive`): rommet som deles, og stedet skillelinja starter når det er valgt. */
  split?: {
    roomId: string
    from: FloorPlanPoint | null
    via?: readonly FloorPlanPoint[]
  } | null
  /** What a sketch has changed, drawn on top of the plan (SIGN-2014). Without it nothing is marked. */
  marks?: FloorPlanMarks | null
  /**
   * How many times its size on a screen everything with a fixed size is drawn (SIGN-2048): texts, line widths and
   * the air around the plan. 1 on a screen; a picture wider than a screen asks for more (2 for a picture 1600 px wide).
   */
  magnification?: number
  /**
   * Says a room's ceiling colour in its label (SIGN-2048): one more line, with the word and a patch of the colour.
   * Off by default — a plan seen from above shows no ceiling, and the colour is seen in the 3D view.
   */
  showCeilingColor?: boolean
  /** The trades' layers that are not shown (SIGN-2034): their points, runs and zones are neither drawn nor hit. */
  hiddenLayers?: readonly string[]
  /**
   * Drawing mode (only with `interactive`, SIGN-2034): an element of a layer is being drawn. Every press is a place
   * (`place`) instead of a selection; `path` is the places set so far.
   */
  tool?: { kind: 'point' | 'run' | 'zone'; layer: string; path: readonly FloorPlanPoint[] } | null
  /**
   * Draws the plan as a map without words (SIGN-2054): no measurements, no room names and no names on the furniture —
   * the walls, the openings and the objects alone, with the lines as they are. Off by default.
   */
  withoutTexts?: boolean
  /**
   * Fills the box it is given (SIGN-2075): the drawing measures its own width and height and fits the plan into
   * both. The host gives it a box with a height. `maxHeight` is not read. Off by default.
   */
  fill?: boolean
  /** With `fill`: the person can zoom and move the view (SIGN-2075). Off by default. */
  zoomable?: boolean
}
/**
 * The legend of the trades' layers in a drawing (SIGN-2034): one entry per
 * layer the plan uses — its colour and the trade's name (`names`: trade key
 * → name, from the app). With `toggle` each entry hides or shows its layer
 * (`update:hidden`). A plan without layers has no legend. `dense`
 * (SIGN-2075) is the tighter legend for where it lies over the drawing, on a
 * chip the page draws.
 */
type FloorPlanLayerLegendProps = {
  plan: FloorPlanDocument
  locale: string
  names?: Readonly<Record<string, string>>
  hidden?: readonly string[]
  toggle?: boolean
  /** Tighter, for a legend laid over the drawing (SIGN-2075). Off by default. */
  dense?: boolean
}
export declare const FloorPlanLayerLegend: import("vue").DefineComponent<FloorPlanLayerLegendProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  "update:hidden": (hidden: string[]) => any
}, string, import("vue").PublicProps, Readonly<FloorPlanLayerLegendProps> & Readonly<{
  "onUpdate:hidden"?: ((hidden: string[]) => any) | undefined
}>, {
  toggle: boolean
  dense: boolean
  hidden: readonly string[]
  names: Readonly<Record<string, string>>
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>

export declare const FloorPlanDrawing: import("vue").DefineComponent<FloorPlanDrawingProps, {
  /** One step in, about the middle of the box (only with `zoomable`). */
  zoomIn: () => void
  /** One step out. */
  zoomOut: () => void
  /** Back to the whole plan, fitted to the box. */
  fit: () => void
  /** Where the view stands; through a template ref it is the state itself, and reading it in a computed follows it. */
  zoomState: ComputedRef<FloorPlanZoomState>
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  select: (selection: FloorPlanSelection | null) => any
  drag: (payload: {
    selection: FloorPlanSelection
    to: FloorPlanPoint
  }) => any
  dragEnd: (selection: FloorPlanSelection) => any
  nudge: (payload: {
    selection: FloorPlanSelection
    dx: number
    dy: number
  }) => any
  remove: (selection: FloorPlanSelection) => any
  undo: () => any
  redo: () => any
  splitPick: (point: FloorPlanPoint, reach: number) => any
  splitUndo: () => any
  splitCancel: () => any
  place: (point: FloorPlanPoint, reach: number) => any
  toolDone: () => any
  toolUndo: () => any
  toolCancel: () => any
  dropElement: (element: LayerDragElement, point: FloorPlanPoint) => any
  zoom: (state: FloorPlanZoomState) => any
}, string, import("vue").PublicProps, Readonly<FloorPlanDrawingProps> & Readonly<{
  onSelect?: ((selection: FloorPlanSelection | null) => any) | undefined
  onDrag?: ((payload: {
    selection: FloorPlanSelection
    to: FloorPlanPoint
  }) => any) | undefined
  onDragEnd?: ((selection: FloorPlanSelection) => any) | undefined
  onNudge?: ((payload: {
    selection: FloorPlanSelection
    dx: number
    dy: number
  }) => any) | undefined
  onRemove?: ((selection: FloorPlanSelection) => any) | undefined
  onUndo?: (() => any) | undefined
  onRedo?: (() => any) | undefined
  onSplitPick?: ((point: FloorPlanPoint, reach: number) => any) | undefined
  onSplitUndo?: (() => any) | undefined
  onSplitCancel?: (() => any) | undefined
  onPlace?: ((point: FloorPlanPoint, reach: number) => any) | undefined
  onToolDone?: (() => any) | undefined
  onToolUndo?: (() => any) | undefined
  onToolCancel?: (() => any) | undefined
  onDropElement?: ((element: LayerDragElement, point: FloorPlanPoint) => any) | undefined
  onZoom?: ((state: FloorPlanZoomState) => any) | undefined
}>, {
  compact: boolean
  maxHeight: number
  interactive: boolean | "pick"
  selection: FloorPlanSelection | null
  split: {
    roomId: string
    from: FloorPlanPoint | null
    via?: readonly FloorPlanPoint[]
  } | null
  marks: FloorPlanMarks | null
  magnification: number
  showCeilingColor: boolean
  hiddenLayers: readonly string[]
  tool: { kind: 'point' | 'run' | 'zone'; layer: string; path: readonly FloorPlanPoint[] } | null
  withoutTexts: boolean
  fill: boolean
  zoomable: boolean
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>

/**
 * 3D-visningen av en plantegning (SIGN-1981): rommene sett ovenfra på skrå,
 * som et dukkehus uten tak, bygd av planens egne data — så den alltid
 * stemmer med det som er redigert. Dra for å snu, rull eller knip for å
 * zoome, høyreklikk-dra (eller to fingre) for å flytte; piltastene snur,
 * + og − zoomer, og Home eller 0 setter visningen tilbake.
 *
 * Geometrien regnes i `floorPlan3d` (rene tall). Tegningen gjøres av
 * three.js, som lastes først når en 3D-visning åpnes (`floorPlan3dRuntime`) —
 * biblioteket er aldri med i det appen starter med. Uten WebGL sier
 * visningen det, uten å hente biblioteket.
 *
 * Fargene er planens egne der personen har valgt; ellers tonene fra temaet,
 * lest på nytt når temaet byttes. Endres planen (en annen lagrer den),
 * bygges scenen på nytt, og kameraet står der personen har satt det.
 * Ingenting beveger seg av seg selv, så det er ingenting å dempe for
 * `prefers-reduced-motion`.
 *
 * SIGN-2014: `marks` shows what a sketch has changed — what is new is tinted
 * with the success tone, and the walls and objects that are gone stand as
 * translucent ghosts in the error tone. `snapshot()` gives a PNG of what the
 * camera sees now, WITHOUT the marks and always in light tones, whatever the
 * theme: the picture «Lag bilde» is made from shows the rooms as they will
 * be, not how they were changed. `snapshotWithCamera()` gives the same
 * picture and where the camera stood (SIGN-2054).
 *
 * SIGN-2075: `fill` makes the view fill the box it is given — the stage takes
 * the whole height, and the hint and «Reset» lie over its bottom edge. The
 * host can lay its own things over the stage in the `overlay` slot: they
 * stand above the hint. Without `fill` the view is as before.
 */
type FloorPlan3dViewProps = {
  plan: FloorPlanDocument
  /** Navnet for skjermlesere: hva som vises (planens navn og antall rom). */
  label: string
  /** The user's UI locale (`no`, `sv`, `pt-BR`): the language of the view's own texts. */
  locale: string
  /** What a sketch has changed (SIGN-2014). Without it nothing is marked. */
  marks?: FloorPlan3dMarks | null
  /** The trades' layers that are not shown (SIGN-2034). */
  hiddenLayers?: readonly string[]
  /** Fills the box it is given (SIGN-2075): the stage takes the whole height, with the hint and «Reset» laid over its bottom edge. Off by default. */
  fill?: boolean
  /** A place to work (SIGN-2079): select, drag, drop and delete. Off by default — then the view is only for looking. */
  interactive?: boolean
  /** What is selected (only with `interactive`): it is tinted. */
  selection?: FloorPlanSelection | null
  /** With `interactive`: the point that is being drawn in a layer — a press on a surface places one. */
  tool?: {
    kind: string
    layer: string
    type: string | null
    label?: string | null
    path?: readonly FloorPlanPoint[]
  } | null
}
type FloorPlan3dViewStatus = 'loading' | 'ready' | 'unavailable' | 'error'
export declare const FloorPlan3dView: import("vue").DefineComponent<FloorPlan3dViewProps, {
  snapshot: () => Promise<Blob | null>
  /** The same picture with where the camera stood when it was taken (SIGN-2054), in the plan's own coordinates. */
  snapshotWithCamera: () => Promise<{
    image: Blob
    camera: FloorPlanCameraView
  } | null>
  status: import("vue").Ref<FloorPlan3dViewStatus, FloorPlan3dViewStatus>
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  select: (selection: FloorPlanSelection | null) => any
  drag: (payload: {
    selection: FloorPlanSelection
    to: FloorPlanPoint
    height?: number
  }) => any
  dragEnd: (selection: FloorPlanSelection) => any
  remove: (selection: FloorPlanSelection) => any
  place: (element: LayerDragElement, seat: LayerPointSeat) => any
  toolPlace: (point: FloorPlanPoint) => any
  toolDone: () => any
  toolUndo: () => any
  toolCancel: () => any
}, string, import("vue").PublicProps, Readonly<FloorPlan3dViewProps> & Readonly<{
  onSelect?: ((selection: FloorPlanSelection | null) => any) | undefined
  onDrag?: ((payload: {
    selection: FloorPlanSelection
    to: FloorPlanPoint
    height?: number
  }) => any) | undefined
  onDragEnd?: ((selection: FloorPlanSelection) => any) | undefined
  onRemove?: ((selection: FloorPlanSelection) => any) | undefined
  onPlace?: ((element: LayerDragElement, seat: LayerPointSeat) => any) | undefined
  onToolPlace?: ((point: FloorPlanPoint) => any) | undefined
  onToolDone?: (() => any) | undefined
  onToolUndo?: (() => any) | undefined
  onToolCancel?: (() => any) | undefined
}>, {
  fill: boolean
  marks: FloorPlan3dMarks | null
  hiddenLayers: readonly string[]
  interactive: boolean
  selection: FloorPlanSelection | null
  tool: {
    kind: string
    layer: string
    type: string | null
    label?: string | null
    path?: readonly FloorPlanPoint[]
  } | null
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any> & {
  new (): {
    $slots: {
      /** Only with `fill`: what the host lays over the bottom of the stage, above the hint (a legend). */
      overlay?: () => unknown
    }
  }
}

export declare const FloorPlanEditorWorkspace: <P extends FloorPlanDocument>(props: NonNullable<Awaited<typeof setup>>["props"], ctx?: FloorPlanPrettify<Pick<NonNullable<Awaited<typeof setup>>, "attrs" | "emit" | "slots">>, exposed?: NonNullable<Awaited<typeof setup>>["expose"], setup?: Promise<{
  props: import("vue").PublicProps & FloorPlanPrettify<{
    editor: FloorPlanEditor<P>
    /** Navnet på tegningen for skjermlesere. */
    drawingLabel: string
    /** The user's UI locale (`no`, `sv`, `pt-BR`): the language of the texts, and how the measurements are written. */
    locale: string
    /**
     * The trades' layers the person can draw in (SIGN-2034): the company's own trades, with their names in the user's
     * language. Without them the editor has no layer panel — the editor of a floor plan from the site survey.
     */
    layers?: readonly FloorPlanLayerOption[]
    /** The rest of the platform's trades, offered behind «More trades». */
    moreLayers?: readonly FloorPlanLayerOption[]
  } & {
    onSplitRefused?: ((message: string) => any) | undefined
    onSave?: (() => any) | undefined
  }> & (typeof globalThis extends {
    __VLS_PROPS_FALLBACK: infer P_1
  } ? P_1 : {})
  expose: (exposed: {}) => void
  attrs: any
  slots: {}
  emit: ((evt: "splitRefused", message: string) => void) & ((evt: "save") => void)
}>) => import("vue").VNode & {
  __ctx?: NonNullable<Awaited<typeof setup>>
}

export interface FloorPlanEditorSurfaceOptions<P extends FloorPlanDocument = FloorPlanDocument> {
  /** The editor the page owns (`useFloorPlanEditor`). The same one for the life of the page. */
  editor: FloorPlanEditor<P>
  /** The user's UI locale (`no`, `sv`, `pt-BR`): the language of the texts, and how the measurements are written. */
  locale: MaybeRefOrGetter<string>
  /** The trades' layers the person can draw in (SIGN-2034). Without them the editor has no layers. */
  layers?: MaybeRefOrGetter<readonly FloorPlanLayerOption[] | undefined>
  /** The rest of the platform's trades, offered behind «More trades». */
  moreLayers?: MaybeRefOrGetter<readonly FloorPlanLayerOption[] | undefined>
  /** Whether the editor is the thing on the page right now. While it is not, the shortcuts rest. On by default. */
  active?: MaybeRefOrGetter<boolean>
  /** Cmd/Ctrl+S: the page that owns the plan saves. */
  onSave?: () => void
  /** The room could not be split there: the page shows `message` as an error, the way the app shows errors. */
  onSplitRefused?: (message: string) => void
}
/** What the line by the drawing says: what the next press does while a room is split or something is drawn, otherwise how the keyboard is used. */
export interface FloorPlanEditorHint {
  kind: 'split' | 'tool' | 'keyboard'
  text: string
}
/** What the parts of the room editor share (SIGN-2075). The page makes it once and hands it to the parts it places. */
export interface FloorPlanEditorSurface<P extends FloorPlanDocument = FloorPlanDocument> {
  editor: FloorPlanEditor<P>
  locale: ComputedRef<string>
  /** The layers, for every part that names one. Null: this editor has no layers, and no layer panel. */
  layerChoices: ComputedRef<FloorPlanLayerChoices | null>
  /** The line by the drawing. */
  hint: ComputedRef<FloorPlanEditorHint>
  /** A door, a window or an opening can be put on the selected wall: one is selected, and it is long enough. */
  canAddOpening: ComputedRef<boolean>
  /** The room new furniture is put in: the one the selection belongs to, or the only one. Null: select a room first. */
  furnitureRoomId: ComputedRef<string | null>
  /** The kinds of furniture, by name in the user's language. */
  objectChoices: ComputedRef<{ category: FloorPlanObjectCategory; name: string }[]>
  /** The plan has furniture to remove (columns and beams are part of the building, not furniture). */
  hasFurniture: ComputedRef<boolean>
  /** A new door, window or opening in the middle of the selected wall. */
  addOpening: (kind: FloorPlanOpeningKind) => void
  /** New furniture in the middle of `furnitureRoomId`. */
  addObject: (category: FloorPlanObjectCategory) => void
  removeAllFurniture: () => void
  /** A place in the drawing is chosen for the split line; says so (`onSplitRefused`) when the room could not be split there. */
  pickSplitPoint: (point: FloorPlanPoint, reach?: number) => void
  /** The room could not be split: tells the page, with the text in the user's language. */
  splitRefused: () => void
  /** Asks the page to save (`onSave`). */
  save: () => void
}
/**
 * The room editor without a layout (SIGN-2075). `useFloorPlanEditor` is the
 * editing itself; this is everything the visual parts share on top of it:
 * what the toolbar can add and where, the hint by the drawing, the split that
 * is refused, the layers the parts name, and the page's keyboard shortcuts
 * (Cmd/Ctrl+Z, Shift+Z or Y, and S). Call it in the `setup` of a component
 * that is an ancestor of the parts: it provides the layers to them and
 * follows the component's life. `FloorPlanEditorWorkspace` is the default
 * composition.
 */
export declare const useFloorPlanEditorSurface: <P extends FloorPlanDocument>(options: FloorPlanEditorSurfaceOptions<P>) => FloorPlanEditorSurface<P>

/**
 * The toolbar of the room editor (SIGN-2075): undo, redo, «Add» and «Remove
 * all furniture», as one row that wraps. The page places it.
 */
export declare const FloorPlanEditorToolbar: <P extends FloorPlanDocument>(props: NonNullable<Awaited<typeof setup>>["props"], ctx?: FloorPlanPrettify<Pick<NonNullable<Awaited<typeof setup>>, "attrs" | "emit" | "slots">>, exposed?: NonNullable<Awaited<typeof setup>>["expose"], setup?: Promise<{
  props: import("vue").PublicProps & FloorPlanPrettify<{
    /** What the parts of the editor share (`useFloorPlanEditorSurface`). */
    surface: FloorPlanEditorSurface<P>
  }> & (typeof globalThis extends {
    __VLS_PROPS_FALLBACK: infer P_1
  } ? P_1 : {})
  expose: (exposed: {}) => void
  attrs: any
  slots: {}
  emit: {}
}>) => import("vue").VNode & {
  __ctx?: NonNullable<Awaited<typeof setup>>
}

/**
 * The drawing of the room editor (SIGN-2075): the work surface, with the line
 * under it that says what the next press does. As the workspace shows it, it
 * is a card with the drawing at most `maxHeight` (640) high. With `fill` it
 * fills the box the page gives it — no card of its own — and with `zoomable`
 * the person can zoom and move the view (`zoomIn()`, `zoomOut()`, `fit()`,
 * `zoomState` and `zoom` are the drawing's own, handed on). `hideHint` leaves
 * the line out, for a page that shows `surface.hint` somewhere else.
 */
export declare const FloorPlanEditorCanvas: <P extends FloorPlanDocument>(props: NonNullable<Awaited<typeof setup>>["props"], ctx?: FloorPlanPrettify<Pick<NonNullable<Awaited<typeof setup>>, "attrs" | "emit" | "slots">>, exposed?: NonNullable<Awaited<typeof setup>>["expose"], setup?: Promise<{
  props: import("vue").PublicProps & FloorPlanPrettify<{
    /** What the parts of the editor share (`useFloorPlanEditorSurface`). */
    surface: FloorPlanEditorSurface<P>
    /** Navnet på tegningen for skjermlesere. */
    drawingLabel: string
    /** The most height the drawing gets, in pixels. Not read with `fill`. */
    maxHeight?: number
    /** Fills the box the page gives it (a flex or grid cell with a height). */
    fill?: boolean
    /** With `fill`: the person can zoom and move the view. */
    zoomable?: boolean
    /** Leaves out the line under the drawing; the page shows `surface.hint` itself. */
    hideHint?: boolean
  } & {
    onZoom?: ((state: FloorPlanZoomState) => any) | undefined
  }> & (typeof globalThis extends {
    __VLS_PROPS_FALLBACK: infer P_1
  } ? P_1 : {})
  expose: (exposed: import("vue").ShallowUnwrapRef<{
    zoomIn: () => void
    zoomOut: () => void
    fit: () => void
    zoomState: ComputedRef<FloorPlanZoomState>
  }>) => void
  attrs: any
  slots: {}
  emit: (evt: "zoom", state: FloorPlanZoomState) => void
}>) => import("vue").VNode & {
  __ctx?: NonNullable<Awaited<typeof setup>>
}

/**
 * The layer panel of the room editor (SIGN-2034, exported since SIGN-2075):
 * one row per trade — show or hide what it has drawn, and pick the layer to
 * draw in — and what can be drawn in the picked layer. `choices` is
 * `surface.layerChoices` when it is not null.
 */
export declare const FloorPlanLayerPanel: <P extends FloorPlanDocument>(props: NonNullable<Awaited<typeof setup>>["props"], ctx?: FloorPlanPrettify<Pick<NonNullable<Awaited<typeof setup>>, "attrs" | "emit" | "slots">>, exposed?: NonNullable<Awaited<typeof setup>>["expose"], setup?: Promise<{
  props: import("vue").PublicProps & FloorPlanPrettify<{
    editor: FloorPlanEditor<P>
    locale: string
    choices: FloorPlanLayerChoices
  }> & (typeof globalThis extends {
    __VLS_PROPS_FALLBACK: infer P_1
  } ? P_1 : {})
  expose: (exposed: {}) => void
  attrs: any
  slots: {}
  emit: {}
}>) => import("vue").VNode & {
  __ctx?: NonNullable<Awaited<typeof setup>>
}

export declare const FloorPlanInspector: <P extends FloorPlanDocument>(props: NonNullable<Awaited<typeof setup>>["props"], ctx?: FloorPlanPrettify<Pick<NonNullable<Awaited<typeof setup>>, "attrs" | "emit" | "slots">>, exposed?: NonNullable<Awaited<typeof setup>>["expose"], setup?: Promise<{
  props: import("vue").PublicProps & FloorPlanPrettify<{
    editor: FloorPlanEditor<P>
    /** The user's UI locale (`no`, `sv`, `pt-BR`): the language of the texts, and how the measurements are written and read. */
    locale: string
  } & {
    onSplitRefused?: (() => any) | undefined
  }> & (typeof globalThis extends {
    __VLS_PROPS_FALLBACK: infer P_1
  } ? P_1 : {})
  expose: (exposed: {}) => void
  attrs: any
  slots: {}
  emit: (evt: "splitRefused") => void
}>) => import("vue").VNode & {
  __ctx?: NonNullable<Awaited<typeof setup>>
}

/**
 * Fargevalget for et gulv eller en vegg (SIGN-1980): de ferdige tonene, en
 * fri farge og «Ingen farge». Fargen er data personen velger og lagres som
 * `#rrggbb` med små bokstaver; uten farge tegnes planen i appens egne toner.
 *
 * Tonene er knapper med navn (ikke bare farge): den valgte er merket med en
 * hake og `aria-pressed`. Den frie fargen velges i Vuetifys fargevelger; så
 * lenge den dras i, meldes hver farge som en fortsettelse (`continuous`), så
 * hele valget blir ett angresteg.
 */
type FloorPlanColorFieldProps = {
  modelValue: string | null
  label: string
  /** The user's UI locale (`no`, `sv`, `pt-BR`): the language of the tone names. */
  locale: string
}
export declare const FloorPlanColorField: import("vue").DefineComponent<FloorPlanColorFieldProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  change: (color: string | null, continuous: boolean) => any
}, string, import("vue").PublicProps, Readonly<FloorPlanColorFieldProps> & Readonly<{
  onChange?: ((color: string | null, continuous: boolean) => any) | undefined
}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>

/**
 * Et felt for et mål (SIGN-1980). Verdien er SI — meter, m² eller m³ — og
 * det er den som sendes ut; i feltet står tallet slik brukerens språk
 * skriver det, med enheten bak. Verdien meldes når feltet forlates eller
 * Enter trykkes, så et halvskrevet tall aldri blir en endring. Det som ikke
 * er et tall, settes tilbake til det som sto.
 */
type MeasurementFieldProps = {
  /** SI-verdien; null er «ikke målt». */
  modelValue: number | null
  label: string
  /** The user's UI locale (`no`, `sv`, `pt-BR`): the number is written and read the way that language writes it. */
  locale: string
  quantity?: MeasurementQuantity
  /** Et tomt felt betyr «ikke målt» (null) i stedet for å settes tilbake. */
  nullable?: boolean
  disabled?: boolean
  /** Why the value that was written was turned down (SIGN-2048): shown under the field, and read aloud. Null or empty: nothing. */
  error?: string | null
}
export declare const MeasurementField: import("vue").DefineComponent<MeasurementFieldProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
  "update:modelValue": (value: number | null) => any
}, string, import("vue").PublicProps, Readonly<MeasurementFieldProps> & Readonly<{
  "onUpdate:modelValue"?: ((value: number | null) => any) | undefined
}>, {
  disabled: boolean
  quantity: MeasurementQuantity
  nullable: boolean
  error: string | null
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>
