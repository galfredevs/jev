import type { AgentSpawnInput, On, PromptSubmitInput, TurnStepInput } from 'claude-code'
import { expect, test } from 'claude-code/testing'

const USAGE = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

type Seen = { model: string; effort?: unknown }[]

// Each test stands for the engine with hooks on `on`; nothing sits beneath the mod.
function engine(on: On, reply: string, seen: Seen) {
  on('ui.log', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('model.complete', () => ({ value: { isAnswered: true, text: reply, usage: USAGE } }))
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
  on('turn.step', async function* (_, e) {
    seen.push({ model: e.model, effort: e.effort })
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  on('agent.spawn', (_, e) => ({ model: e.model ?? 'parent' }))
}

async function run(stream: AsyncIterable<unknown>) {
  for await (const _ of stream) {
    // drain: the step only runs while its stream is read
  }
}

const step = (turnId: string, index: number): TurnStepInput => ({
  turnId,
  index,
  model: 'claude-opus-5-5',
  effort: 'medium',
  messageCount: 1,
})

const prompt = (text: string): PromptSubmitInput => ({ text, wait: false, origin: { kind: 'composer' } })

const subagent = (prompt: string, subagentType: string, model?: string): AgentSpawnInput => ({
  tool_use_id: 'toolu_1',
  prompt,
  description: 'task',
  subagentType,
  provider: { plugin: 'engine', tier: 'core' },
  model,
  parentModel: 'claude-opus-5-5',
  background: false,
  fork: false,
})

test('a hard plan runs every step of its turn on Fable at max, and the Spanish method note reaches the model', async ($, on) => {
  const seen: Seen = []
  engine(on, 'plan hard', seen)

  const submitted = await $.prompt.submit(prompt('diseñá la arquitectura del sistema de cobros'))
  await run($.turn.step(step('t1', 0)))
  await run($.turn.step(step('t1', 1)))

  expect(seen).toEqual([
    { model: 'fable', effort: 'max' },
    { model: 'fable', effort: 'max' },
  ])
  expect(JSON.stringify(submitted)).toContain('Este turno es «planear» (difícil)')
  expect(JSON.stringify(submitted)).toContain('superpowers:writing-plans')
})

test('with language en the method note is in English', { options: { language: 'en' } }, async ($, on) => {
  const seen: Seen = []
  engine(on, 'implement medium', seen)

  const submitted = await $.prompt.submit(prompt('add an endpoint to export customers as csv'))

  expect(JSON.stringify(submitted)).toContain('This turn is «implement» (medium): it runs on opus at high effort.')
})

test('a thinking model picked at install replaces Fable for plans', { options: { thinking_model: 'opus' } }, async ($, on) => {
  const seen: Seen = []
  engine(on, 'plan hard', seen)

  await $.prompt.submit(prompt('armá el plan de la migración'))
  await run($.turn.step(step('t1', 0)))

  expect(seen).toEqual([{ model: 'opus', effort: 'max' }])
})

test('a turn with no new prompt is left exactly as the engine built it', async ($, on) => {
  const seen: Seen = []
  engine(on, 'implement medium', seen)

  await $.prompt.submit(prompt('sumá el endpoint de exportar'))
  await run($.turn.step(step('t1', 0)))
  await run($.turn.step(step('t2', 0)))

  expect(seen[0]).toEqual({ model: 'opus', effort: 'high' })
  expect(seen[1]).toEqual({ model: 'claude-opus-5-5', effort: 'medium' })
})

test('a chat turn keeps the session model and only sets the effort', async ($, on) => {
  const seen: Seen = []
  engine(on, 'chat easy', seen)

  await $.prompt.submit(prompt('gracias!'))
  await run($.turn.step(step('t1', 0)))

  expect(seen).toEqual([{ model: 'claude-opus-5-5', effort: 'medium' }])
})

test('a classifier reply with no known type leaves the turn alone', async ($, on) => {
  const seen: Seen = []
  engine(on, 'no idea', seen)

  await $.prompt.submit(prompt('hola'))
  await run($.turn.step(step('t1', 0)))

  expect(seen).toEqual([{ model: 'claude-opus-5-5', effort: 'medium' }])
})

test('a [bug!] tag wins over the classifier and goes to Opus at max', async ($, on) => {
  const seen: Seen = []
  engine(on, 'chat easy', seen)

  await $.prompt.submit(prompt('[bug!] el cobro se duplica al recargar'))
  await run($.turn.step(step('t1', 0)))

  expect(seen).toEqual([{ model: 'opus', effort: 'max' }])
})

test('a general subagent nobody picked a model for is routed by its task', async ($, on) => {
  engine(on, 'explore easy', [])

  const spawned = await $.agent.spawn(subagent('find where the invoice total is computed', 'general-purpose'))

  expect(spawned.model).toBe('sonnet')
})

test('jev:revisor runs on the thinking model picked at install', { options: { thinking_model: 'opus' } }, async ($, on) => {
  engine(on, 'review medium', [])

  const spawned = await $.agent.spawn(subagent('review the plan in docs/plan.md', 'jev:revisor'))

  expect(spawned.model).toBe('opus')
})

test('a subagent whose caller named a model, or of another type, is left alone', async ($, on) => {
  engine(on, 'plan hard', [])

  const named = await $.agent.spawn(subagent('plan it', 'general-purpose', 'haiku'))
  const other = await $.agent.spawn(subagent('plan it', 'Explore'))

  expect(named.model).toBe('haiku')
  expect(other.model).toBe('parent')
})
