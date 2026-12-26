/** English prompt as sent -> the Chinese the person typed. */
export type Originals = Record<string, string>

/** One reply's translation, kept under its row's id. */
export type Reply = { text: string; isPending: boolean }

declare module 'claude-code' {
  interface PluginState {
    ccsubtitle: { originals: Originals; replies: StateFamily<Reply> }
  }
  interface PluginComponents {
    ccsubtitle: { translation: { text: string; data?: unknown } }
  }
}
