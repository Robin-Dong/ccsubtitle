# ccsubtitle

**给 Claude Code 加上字幕，写代码的同时学英语。** · [English](README.md)

`ccsubtitle` 是一个 [Claude Code](https://claude.com/claude-code) mod。你用中文输入，Claude 收到的是英文；Claude 用英文回复，译文就显示在下方。

```
❯ What color is the sky, in one word?
  原文：用一个词回答：天空是什么颜色

⏺ Blue
⏺ 蓝色
```

你能看到自己的想法用英语怎么说，也可以先试着读英文，再往下看译文。

## 功能

- **双向翻译**：你的消息以英文发出，下面附上原文；回复的译文显示在原处。
- **完整排版**：译文里的标题、列表、表格和代码，与 Claude 自己的回复样式一致。
- **不用等待**：回复还在翻译时就可以发下一条，每段译文都会留在对应的回复下面。
- **不动代码**：围栏代码块会原样保留。
- **恢复会话后仍在**：译文和原文会随会话一起恢复。
- **不需要 API key**：直接使用你现有的 Claude 登录。

## 安装

从 GitHub 安装：

```
claude plugin install ccsubtitle --marketplace Robin-Dong/ccsubtitle
```

从本地文件夹安装（mod 直接从该文件夹运行，请不要删除或移动它）：

```
claude plugin install ccsubtitle --marketplace /path/to/this/folder
```

然后新开一个会话。

**环境要求**：支持 mod 的 Claude Code，并且 `claude` 在 PATH 中。目前在 macOS 的 2.1.358 版本上开发和测试，尚未在 Linux 和 Windows 上测试。

## 使用

照常输入即可。用下面的命令开关翻译：

| 命令 | 作用 |
|---|---|
| `/translate` | 查看当前状态 |
| `/translate off` | 关闭双向翻译 |
| `/translate on` | 打开双向翻译 |
| `/translate off output` | 不翻译回复，适合练习阅读 |
| `/translate off input` | 按你输入的原文发送 |

开关状态会在不同会话之间保留。

### 选择你的语言

运行 `/plugin configure ccsubtitle@ccsubtitle`，设置 **Your language / 你的语言**；也可以在安装时指定：

```
claude plugin install ccsubtitle --marketplace Robin-Dong/ccsubtitle --config language=Japanese
```

目前支持简体中文（默认）、繁体中文、日语、韩语和俄语。学习的语言固定为英语。

## 用量与隐私

翻译由 Claude 通过你自己的登录完成，会计入你的套餐用量。

| 翻译内容 | 模型 | 通常等待时间 |
|---|---|---|
| 回复 | Haiku | 约 7 秒，长回复更久 |
| 会话的第一条消息 | Haiku | 约 6 秒 |
| 之后的消息 | 会话当前使用的模型 | 1–2 秒 |

ccsubtitle 没有自己的服务器，也不会把你的文字发给其他服务。译文和原文保存在你电脑上的会话文件里，不会作为对话内容发送给 Claude。

## 已知限制

- 不翻译斜杠命令，也不翻译 Claude 在工具调用之间的简短说明。
- 你的消息翻译失败时，会按原文发送；回复最多尝试翻译三次，全部失败后才会显示失败。
- Haiku 每次只看到一条回复，依赖上文的词可能翻译得不够准确。
- 回复还在翻译时关闭会话，这段译文会丢失。
- 在非全屏模式下（例如 tmux 中的默认情况），较晚完成的译文会出现在底部，而不是对应的回复下面。
- 在 `claude -p` 下不启用，不影响脚本。

## 开发

| 文件 | 用途 |
|---|---|
| `hooks/register.tsx` | 事件处理、显示和 `/translate` 命令 |
| `hooks/translate.ts` | 语言列表、语言检测、代码保护和翻译指令 |
| `tests/ccsubtitle.test.ts` | 测试 |

```
claude plugin validate .
claude plugin test .
claude --plugin-dir .
```

**添加语言**：在 `hooks/translate.ts` 的 `LANGUAGES` 中加一行，并在 `.claude-plugin/plugin.json` 的 `options` 中加入相同的名称。ccsubtitle 靠文字种类区分英语，所以西班牙语等使用拉丁字母的语言还需要新的检测方法。

## 许可证

[MIT](LICENSE)
