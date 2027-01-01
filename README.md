# ccsubtitle

**Subtitles for Claude Code: learn English while you code.** · [简体中文](README.zh-CN.md)

`ccsubtitle` is a mod for [Claude Code](https://claude.com/claude-code). You type in your own language and Claude receives English. Claude answers in English, and a translation appears right underneath.

```
❯ What color is the sky, in one word?
  原文：用一个词回答：天空是什么颜色

⏺ Blue
⏺ 蓝色
```

You see how your own thoughts are said in English, and you can try each reply in English before you look down.

## Features

- **Both directions.** Your messages go out in English, with what you typed shown below them. Replies are translated in place.
- **Real formatting.** Headings, lists, tables and code in a translation look the way they do in Claude's own replies.
- **No waiting.** Send your next message while a reply is still being translated; each translation stays under its own reply.
- **Code is left alone.** Fenced code blocks come through exactly as they were.
- **Survives a resume.** Translations and originals come back with the session.
- **No API key.** It uses the Claude login you already have.

## Install

From GitHub:

```
claude plugin install ccsubtitle --marketplace Robin-Dong/ccsubtitle
```

From a folder on your computer (keep the folder, since the mod runs from it):

```
claude plugin install ccsubtitle --marketplace /path/to/this/folder
```

Then start a new session.

**You need** a version of Claude Code that supports mods, with `claude` on your PATH. ccsubtitle was built and tested on 2.1.358 on macOS. It has not been tested on Linux or Windows.

## Use

Type as usual. To switch translation on or off:

| Command | What it does |
|---|---|
| `/translate` | Shows what is on |
| `/translate off` | Turns both directions off |
| `/translate on` | Turns both directions on |
| `/translate off output` | Stops translating replies, for reading practice |
| `/translate off input` | Sends your messages as you typed them |

Your choice is remembered between sessions.

### Choose your language

Run `/plugin configure ccsubtitle@ccsubtitle` and set **Your language**, or choose it when you install:

```
claude plugin install ccsubtitle --marketplace Robin-Dong/ccsubtitle --config language=Japanese
```

Simplified Chinese (default), Traditional Chinese, Japanese, Korean and Russian are included. The language you learn is always English.

## Usage and privacy

Translations are made by Claude through your own login, and they count toward your plan's usage.

| What is translated | Model | Typical wait |
|---|---|---|
| Replies | Haiku | About 7 seconds, more for long replies |
| The first message of a session | Haiku | About 6 seconds |
| Your later messages | The session's model | 1–2 seconds |

ccsubtitle has no server and sends your text to no other service. Translations and originals are saved in the session file on your computer. Claude is not sent them as part of the conversation.

## Limits

- Slash commands, and Claude's short notes between tool calls, are not translated.
- Both directions get up to three attempts. Each input attempt times out after 60 seconds. If all fail, your original message is sent.
- Haiku sees one reply at a time, so it can misread a word that depends on earlier context.
- Close a session while a reply is being translated and that translation is lost.
- Outside fullscreen mode (in tmux by default), a late translation appears at the bottom instead of under its reply.
- It is off under `claude -p`, so scripts are not affected.

## Development

| File | Purpose |
|---|---|
| `hooks/register.tsx` | Events, display and the `/translate` command |
| `hooks/translate.ts` | Languages, detection, code protection and the translator's instructions |
| `tests/ccsubtitle.test.ts` | Tests |

```
claude plugin validate .
claude plugin test .
claude --plugin-dir .
```

**To add a language,** add a line to `LANGUAGES` in `hooks/translate.ts`, and the same name to `options` in `.claude-plugin/plugin.json`. Languages are told from English by their script, so one written in Latin letters, such as Spanish, also needs a new way to be detected.

## License

[MIT](LICENSE)
