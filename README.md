# bilingual

A Claude Code mod for learning English while you work. Type in your own language and Claude receives English; read Claude's reply in English with a translation right below it.

用 Claude Code 的同时学英语：你输入中文，发送给 Claude 的是英文；Claude 用英文回复，下方附上中文翻译。

```
❯ Explain recursion in one sentence, in English.
  原文：用英文一句话解释递归
⏺ Recursion is when a function solves a problem by calling itself...
⏺ 递归是指一个函数通过调用自身来解决问题……
```

## Install / 安装

From a folder on your computer / 从本地文件夹安装：

```
claude plugin marketplace add /path/to/bilingual
claude plugin install bilingual@bilingual
```

From GitHub, once it is published there / 发布到 GitHub 后：

```
claude plugin install bilingual --marketplace <owner>/<repo>
```

Then start a new session. / 然后新开一个会话。

## Use / 使用

| Command | |
|---|---|
| `/translate` | Show what is on / 查看状态 |
| `/translate off` / `on` | Both directions / 全部关闭、打开 |
| `/translate off output` | Replies only / 只关回复翻译 |
| `/translate off input` | Your messages only / 只关输入翻译 |

Pick **Your language / 你的语言** in `/config`: Simplified Chinese (default), Traditional Chinese, Japanese, Korean or Russian. The other side is always English.

## Good to know / 注意

- Translations use your own Claude login and count toward its usage. Replies, and the first message of a session, use Haiku; your later messages use the session's model.
- A reply's translation takes several seconds. If one fails, your message is sent as you typed it.
- Slash commands and fenced code blocks are not translated, nor are Claude's short notes between tool calls.
- Off in `claude -p`, so scripts are unaffected.
- Needs a Claude Code version that supports mods, with `claude` on your PATH. Built and tested on 2.1.358, macOS; not tested on Windows.

## Add a language / 添加语言

Add a line to `LANGUAGES` in `hooks/translate.ts` and the same name to `options` in `.claude-plugin/plugin.json`, then run `claude plugin validate .` and `claude plugin test .`. A language written in Latin letters also needs its own way of being told from English.

## License

MIT
