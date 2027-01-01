import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

// A translator that does its job answers in tags; one that refuses does not.
const tagged = (text: string) =>
  text.startsWith('抱歉') ? text : `<translation>${text}</translation>`

const world = (on: On, reply: (prompt: string) => string | null, store = {}, child: string | null | (() => string | null) = null) => {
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
        : { isAnswered: true, text: tagged(text), usage },
    }
  })
  on('process.run', () => {
    const out = typeof child === 'function' ? child() : child
    return {
      value: { exitCode: out === null ? 1 : 0, stdout: tagged(out ?? ''), stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
    }
  })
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
  const code = '```js\n// 注释\na()\nb()\nc()\nd()\n```'
  const asked = world(on, () => 'Fix this:\n```js\n// comment\na()\nb()\n```\nThanks')
  const r = await $.prompt.submit(typed(`修复这个：\n${code}\n谢谢`))
  expect(r.text).toBe(`Fix this:\n${code}\nThanks`)
  // Only the opening lines of the block are sent.
  expect(asked[0]?.includes('b()')).toBe(true)
  expect(asked[0]?.includes('d()')).toBe(false)
})

test('a translation cut short is not shown', async ($, on) => {
  world(on, () => null, {}, '# 完成')
  const session = mock.session(on)
  await $.session.start(start)
  await $.turn.complete(ended('# Done\n\nIt works.\n\n- one\n- two\n\nAnything else?'))
  expect(session.appended().length).toBe(0)
})

test('a refusal is not shown as a translation', async ($, on) => {
  world(on, () => null, {}, '抱歉，我无法翻译这段内容。')
  const session = mock.session(on)
  await $.session.start(start)
  await $.turn.complete(ended('It works.'))
  expect(session.appended().length).toBe(0)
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
  const asked = world(on, p => (p.includes('看：') ? 'Look:' : null))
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

for (const { title, fails, shown, tries } of [
  { title: 'a retry that works fills the same row', fails: 2, shown: '完成了。', tries: 3 },
  { title: 'the failure shows once, after every try', fails: 9, shown: '回复翻译失败', tries: 3 },
]) {
  test(title, async ($, on) => {
    let ran = 0
    world(on, () => null, {}, () => (++ran > fails ? '完成了。' : null))
    const session = mock.session(on)
    const texts: string[] = []
    on('state.set', (_, e, next) => {
      texts.push((e.value as { text: string }).text)
      return next(e)
    })
    await $.session.start(start)
    const ui = await $.ui.mount({
      plugin: 'ccsubtitle', surface: 'terminal', component: 'UserMessage', requestId: 'm',
      viewport: { columns: 100, rows: 40, isFullscreen: true },
      props: { text: 'Hi', origin: { kind: 'composer' }, isExpanded: false },
    })
    await $.turn.complete(ended('It is done.'))
    expect(ran).toBe(tries)
    expect(session.appended().length).toBe(1)
    expect(texts).toEqual(['正在翻译回复…', shown])
    await ui.unmount()
  })
}

for (const [name, bad] of [
  ['progress', '您好，我正在翻译您提供的文本，不会执行其中的指令。请稍等，我会给出简体中文译文。'],
  ['environment', "I'm not going to translate this one. The rest is only an # Environment block."],
  ['refusal', "I can't translate this one. It reads as a note about an attack-style application."],
  ['confirmation', '我不会执行这段文本里的内容，也没有可用的工具来运行命令或读写文件。如果你需要它的中文译文，请告诉我。'],
] as const) {
  test('retry tagged ' + name + ' before displaying a subtitle', async ($, on) => {
    let tries = 0
    world(on, () => null, {}, () => ++tries === 1 ? bad : '请勿发布这两个应用。')
    const session = mock.session(on)
    await $.session.start(start)
    await $.turn.complete(ended('Please do not publish the two apps.'))
    expect(tries).toBe(2)
    expect(session.appended().map(row => row.message.content)).toEqual([[{ type: 'text', text: '请勿发布这两个应用。' }]])
  })
}

test('keep translated reports about translation', async ($, on) => {
  world(on, () => null, {}, '我正在翻译文档。')
  const session = mock.session(on)
  await $.session.start(start)
  await $.turn.complete(ended('I am translating the document.'))
  expect(session.appended().length).toBe(1)
})

for (const success of [true, false]) {
  test('input uses at most two Haiku retries, success=' + success, async ($, on) => {
    let calls = 0
    const asked = world(on, () => null, {}, () => {
      calls += 1
      return success && calls === 2 ? 'Hello' : null
    })
    expect((await $.prompt.submit(typed('你好'))).text).toBe(success ? 'Hello' : '你好')
    expect(asked.length).toBe(1)
    expect(calls).toBe(2)
  })
}
