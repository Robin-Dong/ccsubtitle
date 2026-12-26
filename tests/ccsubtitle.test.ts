import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

const world = (on: On, reply: (prompt: string) => string | null, store = {}, child: string | null = null) => {
  const asked: string[] = []
  mock.store(on, store)
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('model.complete', (_, e) => {
    asked.push(e.prompt)
    const text = reply(e.prompt)
    return {
      value: text === null
        ? { isAnswered: false, reason: 'api-error', status: 429, error: 'rate_limit', usage }
        : { isAnswered: true, text, usage },
    }
  })
  on('process.run', () => ({
    value: { exitCode: child === null ? 1 : 0, stdout: child ?? '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  on('command.register', () => ({ value: { command: 'translate' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  return asked
}
const start = { cwd: '/', surface: 'terminal', isInteractive: true } as const
const typed = (text: string) => ({ text, wait: false, origin: { kind: 'composer' } }) as const
const ended = (answer: string) =>
  ({ answer, durationMs: 1, isAborted: false, turnId: 't', reason: 'answer' }) as const

test('Chinese goes out in English with code untouched', async ($, on) => {
  const asked = world(on, () => 'Fix this:\n⟦CODE1⟧')
  const r = await $.prompt.submit(typed('修复这个：\n```js\n// 注释\n```'))
  expect(r.text).toBe('Fix this:\n```js\n// 注释\n```')
  expect(asked[0]?.includes('注释')).toBe(false)
})

test('the row shows the original beside the English', async ($, on) => {
  world(on, () => 'Hello')
  let drawn = ''
  on('ui.render', { component: 'UserMessage' }, (_, e, next) => {
    drawn = e.props.text
    return next(e)
  })
  await $.prompt.submit(typed('你好'))
  const ui = await $.ui.mount({
    plugin: 'ccsubtitle', surface: 'terminal', component: 'UserMessage', requestId: 'm',
    props: { text: 'Hello', origin: { kind: 'composer' }, isExpanded: false },
  })
  expect(drawn).toBe('Hello\n\n原文：你好')
  await ui.unmount()
})

test('failure, English input and lost code send what was typed', async ($, on) => {
  const asked = world(on, p => (p.includes('看：') ? 'lost it' : null))
  expect((await $.prompt.submit(typed('你好'))).text).toBe('你好')
  const code = '看：\n```\nx\n```'
  expect((await $.prompt.submit(typed(code))).text).toBe(code)
  expect((await $.prompt.submit(typed('hello'))).text).toBe('hello')
  expect(asked.length).toBe(2)
})

test('an English answer gets Chinese; a Chinese one does not', async ($, on) => {
  const asked = world(on, () => 'session model', {}, '**完成**了。\n\n- 一\n')
  const session = mock.session(on)
  await $.session.start(start)
  expect((await $.turn.complete(ended('It is done.'))).text).toBe('It is done.')
  const [row] = session.appended()
  expect(row?.message.type).toBe('system')
  expect(row?.message.content).toEqual([{ type: 'text', text: '**完成**了。\n\n- 一' }])
  expect((await $.turn.complete(ended('已经完成，用了 Bash 工具。'))).text).toBe('已经完成，用了 Bash 工具。')
  // Haiku's child alone: the session's model is never asked.
  expect(asked.length).toBe(0)
  expect(session.appended().length).toBe(1)
})

test('switched off, nothing is translated', async ($, on) => {
  const asked = world(on, () => 'x', { input: false, output: false })
  await $.session.start(start)
  await $.prompt.submit(typed('你好'))
  await $.turn.complete(ended('It is done.'))
  expect(asked.length).toBe(0)
})

test('with no request to follow, the child translates', async ($, on) => {
  world(on, () => null, {}, 'Hello\n')
  expect((await $.prompt.submit(typed('你好'))).text).toBe('Hello')
})

test('a headless answer is left alone', async ($, on) => {
  const asked = world(on, () => 'x')
  await $.session.start({ ...start, isInteractive: false })
  expect((await $.turn.complete(ended('It is done.'))).text).toBe('It is done.')
  expect(asked.length).toBe(0)
})

test('another language is used both ways', { options: { language: 'Japanese' } }, async ($, on) => {
  const asked = world(on, () => 'Hello', {}, 'できました。')
  const session = mock.session(on)
  await $.session.start(start)
  expect((await $.prompt.submit(typed('こんにちは'))).text).toBe('Hello')
  expect(asked[0]?.includes('Example, into Japanese')).toBe(true)
  await $.turn.complete(ended('It is done.'))
  expect(session.appended()[0]?.message.content).toEqual([{ type: 'text', text: 'できました。' }])
})

test('in fullscreen the place is taken before the translation arrives', async ($, on) => {
  world(on, () => null, {}, '完成了。')
  const session = mock.session(on)
  const written: unknown[] = []
  on('state.set', (_, e, next) => {
    written.push([e.id, e.value])
    return next(e)
  })
  await $.session.start(start)
  const ui = await $.ui.mount({
    plugin: 'ccsubtitle', surface: 'terminal', component: 'UserMessage', requestId: 'm',
    viewport: { columns: 100, rows: 40, isFullscreen: true },
    props: { text: 'Hi', origin: { kind: 'composer' }, isExpanded: false },
  })
  await $.turn.complete(ended('It is done.'))
  const [row] = session.appended()
  expect(row?.message.content).toEqual([{ type: 'text', text: '正在翻译回复…' }])
  expect(written).toEqual([
    [`row:${row?.uuid}`, { text: '正在翻译回复…', isPending: true }],
    [`row:${row?.uuid}`, { text: '完成了。', isPending: false }],
  ])
  await ui.unmount()
})
