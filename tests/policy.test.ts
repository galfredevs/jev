import { expect, test } from 'claude-code/testing'
import {
  bareCommand,
  choose,
  classifierPrompt,
  contextNote,
  DEFAULT_SETTINGS,
  describe,
  describeTable,
  pendingDecisions,
  readAnswer,
  readSettings,
  readTag,
  subagentModel,
  TABLE,
  TASKS,
} from '../hooks/policy'
import type { Settings } from '../hooks/policy'

const ES: Settings = DEFAULT_SETTINGS
const EN: Settings = { ...DEFAULT_SETTINGS, language: 'en' }

test('defaults: Spanish, Fable to think, Opus to build', () => {
  expect(DEFAULT_SETTINGS).toEqual({ language: 'es', thinkingModel: 'fable', buildingModel: 'opus' })
})

test('readSettings takes the installed options and falls back to the default for unknown values', () => {
  expect(readSettings({ language: 'en', thinking_model: 'opus', building_model: 'sonnet' })).toEqual({
    language: 'en',
    thinkingModel: 'opus',
    buildingModel: 'sonnet',
  })
  expect(readSettings({ language: 'fr', thinking_model: 'gpt', building_model: 42 })).toEqual(DEFAULT_SETTINGS)
})

test('every task has three efforts, and only chat/explore keep the session model', () => {
  for (const task of TASKS) {
    expect(TABLE[task].effort.length).toBe(3)
    expect(choose({ task, level: 'medium', source: 'classifier' }, ES).model === null).toBe(
      task === 'chat' || task === 'explore',
    )
  }
})

test('plans and reviews go to the thinking model; code, bugs, UI and prose to the building model', () => {
  for (const task of ['plan', 'review'] as const) {
    expect(choose({ task, level: 'medium', source: 'classifier' }, ES).model).toBe('fable')
  }
  for (const task of ['implement', 'debug', 'ui', 'writing'] as const) {
    expect(choose({ task, level: 'medium', source: 'classifier' }, ES).model).toBe('opus')
  }
  const noFable: Settings = { ...ES, thinkingModel: 'opus', buildingModel: 'sonnet' }
  expect(choose({ task: 'plan', level: 'hard', source: 'classifier' }, noFable).model).toBe('opus')
  expect(choose({ task: 'implement', level: 'hard', source: 'classifier' }, noFable).model).toBe('sonnet')
})

test('max only for hard plans and hard bugs; nothing that touches code goes below high', () => {
  const hard = TASKS.filter(task => choose({ task, level: 'hard', source: 'classifier' }, ES).effort === 'max')
  expect(hard).toEqual(['plan', 'debug'])
  for (const task of ['plan', 'implement', 'debug', 'review', 'ui'] as const) {
    expect(TABLE[task].effort.includes('medium')).toBe(false)
    expect(TABLE[task].effort.includes('low')).toBe(false)
  }
})

test('effort climbs with difficulty and never drops', () => {
  const rank = ['low', 'medium', 'high', 'xhigh', 'max']
  for (const task of TASKS) {
    const [a, b, c] = TABLE[task].effort.map(e => rank.indexOf(e))
    expect(a! <= b! && b! <= c!).toBe(true)
  }
})

test('every task but chat has a method note in both languages', () => {
  for (const task of TASKS) {
    expect(TABLE[task].method.es === '').toBe(task === 'chat')
    expect(TABLE[task].method.en === '').toBe(task === 'chat')
  }
})

test('readAnswer takes "type level" in English or Spanish, with accents, capitals or extra words', () => {
  expect(readAnswer('implement medium')).toEqual({ task: 'implement', level: 'medium' })
  expect(readAnswer('Plan HARD')).toEqual({ task: 'plan', level: 'hard' })
  expect(readAnswer('Planear DIFÍCIL')).toEqual({ task: 'plan', level: 'hard' })
  expect(readAnswer('Type: debug. Difficulty: easy.')).toEqual({ task: 'debug', level: 'easy' })
})

test('readAnswer defaults the level to medium and returns null without a known type', () => {
  expect(readAnswer('ui')).toEqual({ task: 'ui', level: 'medium' })
  expect(readAnswer('no idea')).toBe(null)
  expect(readAnswer('')).toBe(null)
})

test('a tag at the start picks the task by hand, in either language, and ! marks it hard', () => {
  expect(readTag('[plan] armá el roadmap')).toEqual({ task: 'plan', hard: false })
  expect(readTag('  [bug!] el login tira 500')).toEqual({ task: 'debug', hard: true })
  expect(readTag('[UI] la home')).toEqual({ task: 'ui', hard: false })
  expect(readTag('[texto] el mail')).toEqual({ task: 'writing', hard: false })
  expect(readTag('[writing] the email')).toEqual({ task: 'writing', hard: false })
  expect(readTag('[chat] quick one')).toEqual({ task: 'chat', hard: false })
})

test('a tag elsewhere or an unknown one is ignored', () => {
  expect(readTag('arreglá esto [bug]')).toBe(null)
  expect(readTag('[foo] algo')).toBe(null)
  expect(readTag('[link](http://x)')).toBe(null)
})

test('bareCommand: a slash command alone yes, with arguments no', () => {
  expect(bareCommand('/review')).toBe(true)
  expect(bareCommand('/code-review high')).toBe(false)
  expect(bareCommand('arreglá /api')).toBe(false)
})

test('the classifier prompt carries the previous task only when there is one', () => {
  expect(classifierPrompt('dale', 'plan')).toContain("Previous turn's task: plan.")
  expect(classifierPrompt('dale', null).includes('Previous')).toBe(false)
})

test('pending: one prompt waiting is routed, two at once route neither, and take empties the slot', () => {
  const p = pendingDecisions()
  const d = { task: 'ui', level: 'medium', source: 'classifier' } as const
  p.put(d)
  expect(p.take()).toEqual(d)
  expect(p.take()).toBe(null)
  p.put(d)
  p.put(d)
  expect(p.take()).toBe(null)
})

test('a general subagent gets Sonnet to explore, the thinking model to plan or review, the building one to build', () => {
  expect(subagentModel('explore', ES)).toBe('sonnet')
  expect(subagentModel('review', ES)).toBe('fable')
  expect(subagentModel('implement', ES)).toBe('opus')
  expect(subagentModel('chat', ES)).toBe(null)
  expect(subagentModel('plan', { ...ES, thinkingModel: 'opus' })).toBe('opus')
})

test('status line and context note name the task, model and effort in the chosen language', () => {
  const d = { task: 'plan', level: 'hard', source: 'tag' } as const
  expect(describe(d, choose(d, ES), 'es')).toBe('jev · planear/difícil (a mano) → fable · max')
  expect(describe(d, choose(d, EN), 'en')).toBe('jev · plan/hard (by hand) → fable · max')
  expect(contextNote(d, choose(d, ES), 'es')).toContain('[jev] Este turno es «planear» (difícil): corre en fable con esfuerzo max.')
  expect(contextNote(d, choose(d, EN), 'en')).toContain('[jev] This turn is «plan» (hard): it runs on fable at max effort.')
  const q = { task: 'chat', level: 'easy', source: 'classifier' } as const
  expect(describe(q, choose(q, ES), 'es')).toBe('jev · charla/fácil → sesión · medium')
  expect(contextNote(q, choose(q, EN), 'en')).toBe("[jev] This turn is «chat» (easy): it runs on the session's model at medium effort.")
})

test('/jev table lists every task with the models the settings pick', () => {
  const table = describeTable({ ...EN, thinkingModel: 'opus' }).split('\n')
  expect(table.length).toBe(TASKS.length + 1)
  expect(table[0]).toContain('effort (easy / medium / hard)')
  expect(table.find(row => row.startsWith('plan '))).toBe('plan         opus    high / xhigh / max')
  expect(describeTable(ES)).toContain('planear      fable   high / xhigh / max')
})
