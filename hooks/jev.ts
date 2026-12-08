/**
 * jev — picks the model, the effort and the method of each turn by task type.
 *
 *   prompt.submit  classifies the prompt (one Haiku call: type + difficulty, or a
 *                  `[tag]` typed by hand) and adds the method note to what the
 *                  model reads beside it
 *   turn.step      applies that turn's model and effort to every step of it
 *   agent.spawn    picks the model of a general subagent nobody named one for,
 *                  and gives jev:revisor the thinking model from the settings
 *   /jev <request> shows what it would choose, without running a turn
 *
 * Everything fails open: a classifier that errors or answers nothing leaves the
 * turn exactly as the engine built it. The prompt never leaves the session's
 * own API client.
 */
import type { EngineInterface, Register } from 'claude-code'
import {
  bareCommand,
  CLASSIFIER_MODEL,
  CLASSIFIER_SYSTEM,
  choose,
  classifierPrompt,
  contextNote,
  describe,
  describeTable,
  pendingDecisions,
  readAnswer,
  readSettings,
  readTag,
  subagentModel,
} from './policy'
import type { Choice, Decision, Task } from './policy'

// A general subagent is the only kind whose model is ours to pick: a named
// type (Explore, another plugin's agent) pins its own.
const GENERAL_AGENTS = new Set(['general-purpose', 'claude'])
const REVIEWER = 'jev:revisor'

const COMMAND = {
  es: {
    description: 'Qué modelo, esfuerzo y método elegiría jev para un pedido (no corre un turno)',
    argumentHint: '[pedido]',
    last: 'Último turno',
    noType: 'jev: el clasificador no devolvió un tipo; ese turno quedaría sin tocar.',
  },
  en: {
    description: 'Which model, effort and method jev would pick for a request (runs no turn)',
    argumentHint: '[request]',
    last: 'Last turn',
    noType: 'jev: the classifier named no type; that turn would be left as it is.',
  },
} as const

/** One Haiku call for type and difficulty; a `[tag]` overrides the type, and the call still gives the level. */
async function classify($: EngineInterface, text: string, prev: Task | null): Promise<Decision | null> {
  const tag = readTag(text)
  const reply = await $.model.complete({
    model: CLASSIFIER_MODEL,
    system: CLASSIFIER_SYSTEM,
    prompt: classifierPrompt(text, prev),
    maxTokens: 12,
    timeoutMs: 4000,
  })
  const read = reply.isAnswered ? readAnswer(reply.text) : null
  if (tag) return { task: tag.task, level: tag.hard ? 'hard' : (read?.level ?? 'medium'), source: 'tag' }
  if (!read) {
    $.ui.log(`[jev] the classifier named no type (${reply.isAnswered ? reply.text : reply.reason}); turn left as it is`)
    return null
  }
  return { ...read, source: 'classifier' }
}

export const register: Register = (on, options) => {
  const settings = readSettings(options)
  const words = COMMAND[settings.language]
  const pending = pendingDecisions()
  let previous: Task | null = null
  let last: { decision: Decision; choice: Choice } | null = null
  let appliedTurnId: string | undefined
  let applied: { model?: string; effort?: Choice['effort'] } | null = null

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'jev', description: words.description, argumentHint: words.argumentHint })
    return next(e)
  })

  on('command.run', { command: 'jev' }, async ($, e) => {
    const text = e.args.trim()
    if (!text) {
      const now = last ? `${words.last}: ${describe(last.decision, last.choice, settings.language)}\n\n` : ''
      return { text: `${now}${describeTable(settings)}`, isTextDisplayOnly: true }
    }
    const decision = await classify($, text, previous)
    if (!decision) return { text: words.noType, isTextDisplayOnly: true }
    const choice = choose(decision, settings)
    return {
      text: `${describe(decision, choice, settings.language)}\n${contextNote(decision, choice, settings.language)}`,
      isTextDisplayOnly: true,
    }
  })

  on('prompt.submit', async ($, e, next) => {
    if (bareCommand(e.text) || e.command) {
      pending.put(null)
      return next(e)
    }
    let decision: Decision | null = null
    try {
      decision = await classify($, e.text, previous)
    } catch (error) {
      $.ui.log(`[jev] the classifier failed: ${String(error)}; turn left as it is`)
    }
    pending.put(decision)
    if (!decision) return next(e)

    const choice = choose(decision, settings)
    previous = decision.task
    last = { decision, choice }
    $.ui.log(`[jev] ${describe(decision, choice, settings.language)}`)
    return next({ ...e, context: [...(e.context ?? []), contextNote(decision, choice, settings.language)] })
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId) return yield* next(e)
    // An effort or model rewrite lasts one step, so the whole turn gets the same one.
    if (e.index > 0 && e.turnId === appliedTurnId) {
      return yield* next(applied ? { ...e, ...applied } : e)
    }
    const decision = pending.take()
    appliedTurnId = e.turnId
    applied = null
    if (!decision) return yield* next(e)

    const choice = choose(decision, settings)
    applied = choice.model ? { model: choice.model, effort: choice.effort } : { effort: choice.effort }
    $.ui.status(describe(decision, choice, settings.language))
    return yield* next({ ...e, ...applied })
  })

  on('agent.spawn', async ($, e, next) => {
    if (e.fork || e.resume || e.model) return next(e)
    if (e.subagentType === REVIEWER) return next({ ...e, model: settings.thinkingModel })
    if (!GENERAL_AGENTS.has(e.subagentType)) return next(e)
    let decision: Decision | null = null
    try {
      decision = await classify($, e.prompt, null)
    } catch (error) {
      $.ui.log(`[jev] the classifier failed on a subagent: ${String(error)}`)
    }
    const model = decision && subagentModel(decision.task, settings)
    if (!model) return next(e)
    $.ui.log(`[jev] subagent ${e.subagentType} (${decision!.task}) → ${model}`)
    return next({ ...e, model })
  })
}
