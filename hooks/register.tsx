import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { instructions, isEnglish, isNative, isSubtitle, nativeOf, restore, shorten, unwrap, wrap } from './translate'
import type { Native } from './translate'

const originals = atom({ plugin: 'ccsubtitle', key: 'originals' } as const, {})

const replies = { plugin: 'ccsubtitle', key: 'replies' } as const

type Side = 'input' | 'output'

const isOn = async ($: EngineInterface, side: Side) =>
  (await $.store.get(side)) !== false

/**
 * Asks after the conversation's last request: quick, cached, and aware of the
 * context. `undefined` when there is no such request yet, or it failed.
 */
const askInSession = async ($: EngineInterface, text: string, to: string, native: Native) => {
  try {
    const r = await $.model.complete({
      from: {},
      prompt: `${instructions(to, native)}
Use the earlier conversation only to resolve what words refer to. Call no tools.\n\n${wrap(text, to)}`,
      timeoutMs: 20000,
    })
    if (r.isAnswered) return r.text
    return r.reason === 'aborted' ? null : undefined
  } catch {
    return undefined
  }
}

/**
 * A one-off `claude -p` on Haiku: slower to start, but its cost does not grow
 * with the conversation. For replies, and a session's first prompt.
 */
const askInChild = async ($: EngineInterface, text: string, to: string, native: Native) => {
  try {
    const r = await $.process.run(
      [
        'claude', '-p', '--model', 'haiku', '--effort', 'low', '--system-prompt', instructions(to, native),
        '--tools', '', '--strict-mcp-config', '--no-session-persistence',
        // No CLAUDE.md or other plugins: the translator took them for the text.
        '--safe-mode',
      ],
      {
        cwd: '/tmp',
        env: { CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' },
        stdin: wrap(text, to),
        timeoutMs: to === 'English' ? 20000 : 60000,
      },
    )
    return r.exitCode === 0 ? r.stdout : null
  } catch {
    return null
  }
}

const translate = async ($: EngineInterface, text: string, to: string, native: Native) => {
  const source = shorten(text)
  // Replies stay on Haiku: they never fall back to the session's model.
  let reply = to === 'English' ? await askInSession($, source, to, native) : undefined
  if (reply === undefined) reply = await askInChild($, source, to, native)
  const translation = reply ? unwrap(reply) : null
  return translation === null ? null : restore(translation, text)
}

/** A reply gets three tries; only when all have failed is it given up. */
const translateReply = async ($: EngineInterface, text: string, native: Native) => {
  for (let tries = 0; tries < 3; tries += 1) {
    const reply = await translate($, text, native.name, native)
    if (reply !== null && isSubtitle(reply, text, native)) return reply
  }
  return null
}

const label = async ($: EngineInterface, side: Side) =>
  (await isOn($, side)) ? 'on' : 'off'

export const register: Register = (on, options) => {
  const native = nativeOf(options.language)
  // Off under `claude -p`: scripts, and this mod's own child, stay untouched.
  let isInteractive = false
  // Only fullscreen can redraw a row that has scrolled away.
  let isFullscreen = false

  on('session.start', async ($, e, next) => {
    isInteractive = e.isInteractive
    await $.command.register({
      name: 'translate',
      description: `双语翻译开关 / Translation switch (${native.name} ⇄ English)`,
      argumentHint: '[on|off] [input|output]',
    })
    return next(e)
  })

  on('command.run', { command: 'translate' }, async ($, e) => {
    const [action, side, ...rest] = e.args.trim().split(/\s+/)
    const isValid =
      !action ||
      ((action === 'on' || action === 'off') &&
        (!side || side === 'input' || side === 'output') &&
        rest.length === 0)
    if (!isValid) {
      return { text: native.ui.usage, isTextDisplayOnly: true }
    }
    if (action) {
      const sides: Side[] = side ? [side as Side] : ['input', 'output']
      for (const one of sides) await $.store.set(one, action === 'on')
    }
    return {
      text: `${native.name} → English: ${await label($, 'input')}\nEnglish → ${native.name}: ${await label($, 'output')}`,
      isTextDisplayOnly: true,
    }
  })

  on('prompt.submit', async ($, e, next) => {
    const isTyped = e.origin.kind === 'composer' || e.origin.kind === 'bridge'
    if (!isTyped || e.command || e.isMeta || !isNative(e.text, native) || !(await isOn($, 'input'))) {
      return next(e)
    }
    $.ui.status(native.ui.sending)
    const text = await translate($, e.text, 'English', native)
    $.ui.status(undefined)
    if (text === null) {
      $.ui.toast(native.ui.sendFailed)
      return next(e)
    }
    await update(
      $,
      originals,
      all => Object.fromEntries([...Object.entries(all), [text.trim(), e.text]].slice(-100)),
      { lasts: 'transcript' },
    )
    return next({ ...e, text })
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    isFullscreen = e.viewport?.isFullscreen === true
    const source = (await read($, originals))[e.props.text.trim()]
    if (source === undefined) return next(e)
    return next({ ...e, props: { ...e.props, text: `${e.props.text}\n\n${native.ui.original}${source}` } })
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (!isInteractive || e.agentId || e.reason !== 'answer' || !isEnglish(e.answer, native) || !(await isOn($, 'output'))) {
      return done
    }
    if (isFullscreen) {
      // Take the place under this reply now, so that a message sent meanwhile
      // lands below it, and fill it in when the translation arrives.
      const row = await $.session.append({
        message: {
          type: 'system',
          content: [{ type: 'text', text: native.ui.reading }],
          name: 'ccsubtitle.translation',
          data: { isPlace: true },
        },
      })
      if (row.uuid === undefined) return done
      const id = `row:${row.uuid}`
      await $.state.set({ ...replies, id }, { text: native.ui.reading, isPending: true })
      const text = await translateReply($, e.answer, native)
      const reply =
        text === null
          ? { text: native.ui.readFailed, isPending: true }
          : { text, isPending: false }
      try {
        await $.state.set({ ...replies, id }, reply, { lasts: 'transcript' })
      } catch {
        // Past what a conversation may keep: show it for this session alone.
        await $.state.set({ ...replies, id }, reply)
      }
      return done
    }

    $.ui.status(native.ui.reading)
    const text = await translateReply($, e.answer, native)
    $.ui.status(undefined)
    if (text === null) {
      $.ui.toast(native.ui.readFailed)
      return done
    }
    // A notice: drawn below as Markdown, kept on resume, never read by the model.
    await $.session.append({
      message: {
        type: 'system',
        content: [{ type: 'text', text }],
        name: 'ccsubtitle.translation',
      },
    })
    return done
  })

  on('ui.render', { plugin: 'ccsubtitle', component: 'translation' }, async ($, e) => {
    const { Box, Markdown, Text } = $.ui.resolve(e)
    const { value } = await $.state.get({ ...replies, id: e.requestId })
    // A place never filled (the session closed first) draws nothing.
    if (e.props.data !== undefined && value === undefined) return <Box />
    const text = value?.text ?? e.props.text
    return (
      <Box flexDirection="row">
        <Box width={2} flexShrink={0}>
          <Text dimColor>⏺</Text>
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          {value?.isPending ? <Text dimColor>{text}</Text> : <Markdown text={text} />}
        </Box>
      </Box>
    )
  })
}
