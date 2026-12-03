/** Curated announcement identity. Change revision only when users should see it again. */
export const UPDATE_NOTICE = {
  revision: '2026-12-workshop-02-tokens',
  version: '0.2.0',
  enabled: true,
  title: 'More room to compare. More freedom to edit.',
  introduction: "Here's what we've been working on since your last visit.",
  sections: [
    { icon: 'activity', title: 'See what your prompts cost', description: 'Open Preview → Tokens to see category totals split into header and children, then focus a category for individual prompt graphs. Change mock variables to recalculate usage, and pin a configuration to compare token differences. Counts use your host tokenizer, with an optional model override.' },
    { icon: 'compare', title: 'Preset differences at a glance', description: 'Load a saved preset in the read-only Reference pane and compare it with your current draft. Wrapped additions and deletions, metadata changes, and compact previous/next navigation make review easier.' },
    { icon: 'agent', title: 'Let the agent finish the job', description: 'Workshop no longer cuts runs short with tool-call, round, or overall time limits. Stop remains available whenever you need it. Your connection and host limits still apply.' },
    { icon: 'activity', title: 'Follow the work as it happens', description: 'An open Thinking box shows text returned by the connection, with streaming when supported. Elapsed time and reported token totals keep each run visible; missing usage is clearly marked.' },
    { icon: 'layout', title: 'A workspace that fits your flow', description: 'Agent mode starts with Preview collapsed. Resize navigation, the editor and assistant, or the expanded Preview with drag handles. Leave and Apply dialogs now open in the center.' },
    { icon: 'layout', title: 'Fullscreen that stays put', description: 'Workshop keeps its fullscreen bounds when the window, keyboard viewport or interface scale changes, while respecting the host’s safe areas.' },
    { icon: 'activity', title: 'Lighter editing on mobile', description: 'Typing no longer rebuilds closed drawers or repeatedly copies the whole preset in agent mode. Prompt analysis is reused, and the context inspector prepares its text only when opened.' },
  ],
} as const

export const UPDATE_NOTICE_PATH = 'preferences/update-notice.json'
export interface UpdateNoticeResult {
  type: 'workshop:update-notice-result'
  requestId: string
  lastSeenUpdateNotice?: string
  error?: string
}
