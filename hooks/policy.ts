/**
 * Jev's policy, kept apart from the hooks so it can be tested without an engine.
 *
 * The goal is the best result per task, not the cheapest one: each task type
 * goes to the model that does it best, at the effort that pays off for it, with
 * a short note on the method the turn should follow.
 */

export const TASKS = ['chat', 'explore', 'plan', 'implement', 'debug', 'review', 'ui', 'writing'] as const
export type Task = (typeof TASKS)[number]

export const LEVELS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVELS)[number]

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export const LANGUAGES = ['es', 'en'] as const
export type Language = (typeof LANGUAGES)[number]

// Aliases, not full ids: the engine resolves them for whatever provider the
// session runs on (Anthropic, Bedrock, Vertex).
export const CLASSIFIER_MODEL = 'haiku'
export const EXPLORER_MODEL = 'sonnet'
export const THINKING_MODELS = ['fable', 'opus', 'sonnet'] as const
export const BUILDING_MODELS = ['opus', 'sonnet', 'fable'] as const

/** What the person picks when installing; the manifest's userConfig declares the same fields. */
export interface Settings {
  language: Language
  /** Plans and reviews. */
  thinkingModel: string
  /** Code, bugs, UI and prose. */
  buildingModel: string
}

function pick<T extends string>(value: unknown, allowed: readonly T[]): T {
  return allowed.includes(value as T) ? (value as T) : allowed[0]!
}

export function readSettings(options: Readonly<Record<string, unknown>>): Settings {
  return {
    language: pick(options.language, LANGUAGES),
    thinkingModel: pick(options.thinking_model, THINKING_MODELS),
    buildingModel: pick(options.building_model, BUILDING_MODELS),
  }
}

export const DEFAULT_SETTINGS: Settings = readSettings({})

/** session keeps the session's model: a quick answer gains nothing from a switch. */
type Role = 'session' | 'thinking' | 'building'

export interface Route {
  role: Role
  /** Effort per level: easy, medium, hard. */
  effort: readonly [Effort, Effort, Effort]
  /** What the turn reads beside the prompt, per language; empty adds nothing. */
  method: Record<Language, string>
}

// Fable thinks best (plans, reviews); Opus builds best (code, UI, debugging).
// max is kept for the hardest plans and bugs, where a wrong first step costs the most.
export const TABLE: Record<Task, Route> = {
  chat: { role: 'session', effort: ['medium', 'medium', 'high'], method: { es: '', en: '' } },
  explore: {
    role: 'session',
    effort: ['medium', 'medium', 'high'],
    method: {
      es: 'Si hay que barrer muchos archivos, delegá la búsqueda en el subagente jev:explorador y quedate con su conclusión.',
      en: 'If many files need sweeping, hand the search to the jev:explorador subagent and keep its conclusion.',
    },
  },
  plan: {
    role: 'thinking',
    effort: ['high', 'xhigh', 'max'],
    method: {
      es: 'Planificación: leé el código que toca antes de proponer, repetí el problema en dos frases, compará dos o tres caminos con su costo y recomendá uno. Un plan de varias etapas se escribe con el skill superpowers:writing-plans, si está instalado, y lo revisa el subagente jev:revisor.',
      en: 'Planning: read the code it touches before proposing, restate the problem in two sentences, compare two or three approaches with their cost and recommend one. A multi-stage plan is written with the superpowers:writing-plans skill, if installed, and the jev:revisor subagent reviews it.',
    },
  },
  implement: {
    role: 'building',
    effort: ['high', 'high', 'xhigh'],
    method: {
      es: 'Implementación: definí primero qué comando o interacción prueba que anda, cambiá solo lo necesario y no cierres sin verlo pasar (skill verificar, si está instalado). Antes de terminar: typecheck, lint y tests sobre el diff.',
      en: 'Implementation: first define which command or interaction proves it works, change only what is needed, and do not finish without seeing it pass (the verificar skill, if installed). Before finishing: typecheck, lint and tests on the diff.',
    },
  },
  debug: {
    role: 'building',
    effort: ['high', 'xhigh', 'max'],
    method: {
      es: 'Bug: reproducilo antes de tocar código y buscá la causa raíz (skill superpowers:systematic-debugging, si está instalado). El arreglo trae un test que fallaba antes y pasa después.',
      en: 'Bug: reproduce it before touching code and find the root cause (the superpowers:systematic-debugging skill, if installed). The fix comes with a test that failed before and passes after.',
    },
  },
  review: {
    role: 'thinking',
    effort: ['high', 'high', 'xhigh'],
    method: {
      es: 'Revisión: cada hallazgo con archivo y línea, la falla concreta y cómo reproducirla, ordenados por gravedad. Un cambio grande o de riesgo pasa además por el subagente jev:revisor en contexto limpio (o el skill revision-cruzada, si está instalado).',
      en: 'Review: every finding with file and line, the concrete failure and how to reproduce it, ordered by severity. A large or risky change also goes through the jev:revisor subagent in a clean context (or the revision-cruzada skill, if installed).',
    },
  },
  ui: {
    role: 'building',
    effort: ['high', 'high', 'xhigh'],
    method: {
      es: 'UI: partí del sistema de diseño que ya existe (si no hay uno, el skill frontend-design, si está instalado), sacá lo genérico (skill sin-slop, si está instalado) y mirala en el navegador a desktop y 390 px antes de darla por hecha.',
      en: 'UI: start from the design system that already exists (if there is none, the frontend-design skill, if installed), strip the generic look (the sin-slop skill, if installed) and look at it in the browser at desktop and 390 px before calling it done.',
    },
  },
  writing: {
    role: 'building',
    effort: ['medium', 'high', 'high'],
    method: {
      es: 'Texto: decí el punto, sin relleno ni frases hechas (skill sin-slop, si está instalado). Al reescribir no pierdas ningún dato, número ni nombre.',
      en: 'Writing: make the point, with no filler or stock phrases (the sin-slop skill, if installed). When rewriting, lose no fact, number or name.',
    },
  },
}

export interface Decision {
  task: Task
  level: Level
  /** Where the task came from: a tag the person typed, or the classifier. */
  source: 'tag' | 'classifier'
}

export interface Choice {
  /** null keeps the session's model. */
  model: string | null
  effort: Effort
  method: string
}

function modelFor(role: Role, settings: Settings): string | null {
  if (role === 'thinking') return settings.thinkingModel
  if (role === 'building') return settings.buildingModel
  return null
}

export function choose(decision: Decision, settings: Settings): Choice {
  const route = TABLE[decision.task]
  return {
    model: modelFor(route.role, settings),
    effort: route.effort[LEVELS.indexOf(decision.level)]!,
    method: route.method[settings.language],
  }
}

// Every word jev reads as a task, in a tag or in the classifier's reply: the
// ids, their Spanish names and the short tags.
const TASK_WORDS: Record<string, Task> = {
  chat: 'chat',
  charla: 'chat',
  explore: 'explore',
  explorar: 'explore',
  plan: 'plan',
  planear: 'plan',
  implement: 'implement',
  implementar: 'implement',
  impl: 'implement',
  debug: 'debug',
  depurar: 'debug',
  bug: 'debug',
  review: 'review',
  revisar: 'review',
  ui: 'ui',
  writing: 'writing',
  texto: 'writing',
}

const LEVEL_WORDS: Record<string, Level> = {
  easy: 'easy',
  facil: 'easy',
  medium: 'medium',
  media: 'medium',
  hard: 'hard',
  dificil: 'hard',
}

/**
 * `[plan]`, `[bug]`, `[ui]`… at the start of a prompt picks the task by hand;
 * `[plan!]` also marks it hard. The tag wins over the classifier.
 */
export function readTag(text: string): { task: Task; hard: boolean } | null {
  const m = /^\s*\[([a-z]+)(!)?\]/i.exec(text)
  const task = m ? TASK_WORDS[m[1]!.toLowerCase()] : undefined
  return task ? { task, hard: m![2] === '!' } : null
}

/** A slash command alone names a skill or command, not a task to read. */
export function bareCommand(text: string): boolean {
  return /^\/[^\s/]+$/.test(text.trim())
}

export const CLASSIFIER_SYSTEM = `You classify requests a person makes to a coding agent. The request may be in any language. Answer with ONLY two words, the type and the difficulty, in lowercase. Example: "implement medium".

Types:
- chat: a short question, a greeting, a quick opinion, a confirmation, or anything answered without touching code.
- explore: find where something is, understand how some code or a repository works, list or read without changing anything.
- plan: design, decide on architecture, make a plan or a strategy, compare options, research before building.
- implement: write or change code, add a feature, refactor, configure, migrate, commit what was done.
- debug: something fails, throws an error, misbehaves or a test does not pass, and the cause has to be found.
- review: review a diff, a pull request, a plan or someone else's code looking for problems.
- ui: visual design or interface: screens, components, styles, layout, animations, landing pages.
- writing: write or rewrite prose: messages, proposals, docs, copy, posts, emails.

Difficulty:
- easy: one step, little context, no risk.
- medium: several steps or files, bounded decisions.
- hard: many pieces, ambiguity, high risk (production, money, security, data) or a problem that already resisted attempts.

If the request is only an approval or a go-ahead ("ok", "dale", "go ahead"), answer with the type that continues it: approving a plan is implement.`

/** The one user message the classifier reads: the prompt, plus the previous turn's task as context. */
export function classifierPrompt(text: string, previous: Task | null): string {
  const before = previous ? `Previous turn's task: ${previous}.\n\n` : ''
  return `${before}Request:\n<<<\n${text.slice(0, 6000)}\n>>>`
}

/** Reads "type level" out of the classifier's reply; null when it named no known type. */
export function readAnswer(reply: string): { task: Task; level: Level } | null {
  const words = reply
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .match(/[a-z]+/g)
  if (!words) return null
  const task = words.map(w => TASK_WORDS[w]).find(t => t !== undefined)
  if (!task) return null
  const level = words.map(w => LEVEL_WORDS[w]).find(l => l !== undefined) ?? 'medium'
  return { task, level }
}

/**
 * Holds a prompt's decision until the turn that reads it starts. When more
 * than one prompt is waiting, which one a turn reads is unknowable, so `take`
 * gives none rather than routing a turn on another prompt's decision.
 */
export function pendingDecisions(): { put(d: Decision | null): void; take(): Decision | null } {
  let held: Decision | null = null
  let waiting = 0
  return {
    put(d) {
      waiting += 1
      held = waiting === 1 ? d : null
    },
    take() {
      const d = waiting === 1 ? held : null
      held = null
      waiting = 0
      return d
    },
  }
}

/** The model a general subagent gets when its caller named none. */
export function subagentModel(task: Task, settings: Settings): string | null {
  if (task === 'explore') return EXPLORER_MODEL
  if (task === 'chat') return null
  return modelFor(TABLE[task].role, settings)
}

const LABELS: Record<Language, { tasks: Record<Task, string>; levels: Record<Level, string> }> = {
  es: {
    tasks: {
      chat: 'charla',
      explore: 'explorar',
      plan: 'planear',
      implement: 'implementar',
      debug: 'depurar',
      review: 'revisar',
      ui: 'ui',
      writing: 'texto',
    },
    levels: { easy: 'fácil', medium: 'media', hard: 'difícil' },
  },
  en: {
    tasks: {
      chat: 'chat',
      explore: 'explore',
      plan: 'plan',
      implement: 'implement',
      debug: 'debug',
      review: 'review',
      ui: 'ui',
      writing: 'writing',
    },
    levels: { easy: 'easy', medium: 'medium', hard: 'hard' },
  },
}

const TEXT = {
  es: {
    byHand: ' (a mano)',
    session: 'sesión',
    sessionModel: 'el modelo de la sesión',
    note: (task: string, level: string, model: string, effort: Effort) =>
      `[jev] Este turno es «${task}» (${level}): corre en ${model} con esfuerzo ${effort}.`,
    tableHeader: 'tarea        modelo  esfuerzo (fácil / media / difícil)',
  },
  en: {
    byHand: ' (by hand)',
    session: 'session',
    sessionModel: "the session's model",
    note: (task: string, level: string, model: string, effort: Effort) =>
      `[jev] This turn is «${task}» (${level}): it runs on ${model} at ${effort} effort.`,
    tableHeader: 'task         model   effort (easy / medium / hard)',
  },
} as const

/** `jev · planear/difícil → fable · max`; the session's model reads as `sesión`. */
export function describe(decision: Decision, choice: Choice, language: Language): string {
  const { tasks, levels } = LABELS[language]
  const text = TEXT[language]
  const tag = decision.source === 'tag' ? text.byHand : ''
  return `jev · ${tasks[decision.task]}/${levels[decision.level]}${tag} → ${choice.model ?? text.session} · ${choice.effort}`
}

/** The line the turn reads beside the prompt. */
export function contextNote(decision: Decision, choice: Choice, language: Language): string {
  const { tasks, levels } = LABELS[language]
  const text = TEXT[language]
  const head = text.note(tasks[decision.task], levels[decision.level], choice.model ?? text.sessionModel, choice.effort)
  return choice.method ? `${head} ${choice.method}` : head
}

/** The table as `/jev` prints it, with the models these settings pick. */
export function describeTable(settings: Settings): string {
  const { tasks } = LABELS[settings.language]
  const text = TEXT[settings.language]
  const rows = TASKS.map(task => {
    const r = TABLE[task]
    const model = modelFor(r.role, settings) ?? text.session
    return `${tasks[task].padEnd(12)} ${model.padEnd(7)} ${r.effort.join(' / ')}`
  })
  return [text.tableHeader, ...rows].join('\n')
}
