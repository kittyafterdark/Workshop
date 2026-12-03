import { UpdateNotices, UPDATE_NOTICE_CSS, UPDATE_NOTICE_ICON } from './update-notice-view.js'
import { bindFrontendUuid, uuid } from './uuid.js'
import type {
  AssemblyBreakdownEntryDTO,
  LlmMessageDTO,
  PromptBlockDTO,
  PromptVariableDefDTO,
  PromptVariableValuesDTO,
  PromptVariableValueDTO,
  SpindleFrontendContext,
  SpindleLoomBlockEditorHandle,
  SpindleLoomBlockEditorValue,
  SpindlePresetEditorDraft,
} from 'lumiverse-spindle-types'
import { isWorkshopBackendMessage, isWorkshopBackupResponse, type WorkshopBackupCommand, type WorkshopBackupResponse } from './shared.js'
import { PresetRestoreDraft, presetFingerprint } from './backup-core.js'
import { AutomaticBackups, DEFAULT_BACKUP_SETTINGS, isBackupSettings, type BackupSettings } from './backup-settings.js'
import {
  WorkshopPromptAnalysis,
  WorkshopVariableSandbox,
  WorkshopIssueReview,
  buildReviewIssues,
  buildVariableIndex,
  computePromptGroups,
  draftSlotsDiscardedBySelection,
  describePromptVariableValue,
  overlaySelectedDrafts,
  parsePromptVariableReferences,
  promptBlockSearchText,
  type VariableIndexEntry,
  type WorkshopEditorSlot,
  type WorkshopVariableIndex,
} from './workshop-core.js'

import { openFindReplace, FIND_REPLACE_CSS } from './find-replace.js'
import { openPromptManager, PROMPT_MANAGER_CSS } from './prompt-manager.js'
import { ReferenceView, REFERENCE_CSS } from './reference-view.js'
import { TokenView, TOKEN_CSS } from './token-view.js'
import { AgentWorkspace, AGENT_CSS, confirmAgentApply } from './agent-workspace.js'

const PREVIEW_DEBOUNCE_MS = 475
const CHAT_WATCH_MS = 1250
const MOBILE_BREAKPOINT = 900
const LEFT_MIN = 210
const LEFT_MAX = 480
const RIGHT_MIN = 250
const RIGHT_MAX = 560
const PREVIEW_HEIGHT_MIN = 120
const PREVIEW_WIDTH_MIN = 300
const PREVIEW_WIDTH_MAX = 760

const WORKSHOP_CSS = String.raw`
.workshop-toolbar-root {
  display: flex;
  align-items: center;
  width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 6px 14px;
  border-bottom: 1px solid var(--lumiverse-border, rgba(255,255,255,.08));
  flex: 0 0 auto;
}
.workshop-launcher {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-width: 0;
  gap: 7px;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid var(--lumiverse-border-neutral, var(--lumiverse-border));
  border-radius: 8px;
  background: var(--lumiverse-fill-subtle, rgba(255,255,255,.04));
  color: var(--lumiverse-text);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color var(--lumiverse-transition-fast, 120ms ease), background var(--lumiverse-transition-fast, 120ms ease);
}
.workshop-launcher:hover {
  border-color: var(--lumiverse-primary, currentColor);
  background: var(--lumiverse-primary-010, rgba(255,255,255,.07));
}
.workshop-launcher svg { width: 14px; height: 14px; }

.workshop-shell,
.workshop-shell * { box-sizing: border-box; }
.workshop-shell {
  --wk-left: 268px;
  --wk-right: 336px;
  --wk-preview-height: 300px;
  --wk-preview-width: 430px;
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template-rows: 40px minmax(0, 1fr);
  overflow: hidden;
  color: var(--lumiverse-text, #eee);
  background: var(--lumiverse-bg-deep, #101014);
  font: inherit;
}
.workshop-header {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  padding: 0 10px;
  border-bottom: 1px solid var(--lumiverse-border, rgba(255,255,255,.1));
  background: var(--lumiverse-bg-dark, #141419);
}
.workshop-header-left,
.workshop-header-actions { min-width: 0; display: flex; align-items: center; gap: 7px; }
.workshop-header-actions { justify-content: flex-end; }
.workshop-shell.has-unsynced .workshop-header { grid-template-columns: auto minmax(0, 1fr) auto; }
.workshop-shell:not(.has-unsynced) [data-action="apply-drafts"], .workshop-shell:not(.has-unsynced) [data-action="discard-drafts"] { display: none; }
.workshop-shell.has-draft-error { grid-template-rows: 40px auto minmax(0, 1fr); }
.workshop-draft-error { padding: 8px 12px; color: var(--lumiverse-warning, #e8b04c); font-size: 11px; }
.workshop-header-brand { font-size: 12px; font-weight: 800; white-space: nowrap; }
.workshop-preset-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: center;
  color: var(--lumiverse-text-muted, #9ca0aa);
  font-size: 11px;
}
.workshop-header-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--lumiverse-text-muted, #9ca0aa);
  font-size: 11px;
  white-space: nowrap;
}
.workshop-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--lumiverse-text-dim, #777); }
.workshop-dot.is-draft { background: var(--lumiverse-warning, #e8b04c); }
.workshop-icon-button,
.workshop-text-button,
.workshop-segment button,
.workshop-row,
.workshop-variable-card,
.workshop-link-button,
.workshop-diagnostic-row,
.workshop-breakdown-row { font: inherit; }
.workshop-icon-button,
.workshop-text-button,
.workshop-mini-button {
  border: 1px solid var(--lumiverse-border-neutral, var(--lumiverse-border));
  background: var(--lumiverse-fill-subtle, rgba(255,255,255,.04));
  color: var(--lumiverse-text);
  border-radius: 8px;
  cursor: pointer;
}
.workshop-icon-button { width: 34px; height: 34px; display: inline-grid; place-items: center; padding: 0; flex: 0 0 auto; }
.workshop-icon-button svg { width: 16px; height: 16px; }
.workshop-text-button { min-height: 30px; padding: 0 9px; font-size: 11px; }
.workshop-mini-button { width: 24px; height: 24px; display: inline-grid; place-items: center; padding: 0; }
.workshop-mini-button svg { width: 13px; height: 13px; }
.workshop-icon-button:hover,
.workshop-text-button:hover,
.workshop-mini-button:hover,
.workshop-link-button:hover { border-color: var(--lumiverse-primary, currentColor); }

.workshop-body {
  min-height: 0;
  min-width: 0;
  display: grid;
  grid-template-columns: var(--wk-left) 5px minmax(0, 1fr) 5px var(--wk-right);
}
.workshop-shell.left-collapsed { --wk-left: 38px; }
.workshop-shell.right-collapsed { --wk-right: 38px; }
.workshop-rail {
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--lumiverse-bg-dark, #141419);
}
.workshop-rail.left { grid-column: 1; border-right: 1px solid var(--lumiverse-border, rgba(255,255,255,.1)); }
.workshop-rail.right { grid-column: 5; border-left: 1px solid var(--lumiverse-border, rgba(255,255,255,.1)); }
.workshop-rail-header {
  min-height: 42px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 7px 5px 11px;
}
.workshop-rail-title { font-size: 11px; font-weight: 800; letter-spacing: .08em; color: var(--lumiverse-text-muted); }
.workshop-count { margin-left: auto; font-size: 10px; color: var(--lumiverse-text-dim); }
.workshop-rail-collapse { margin-left: 2px; }
.left-collapsed .workshop-rail.left .workshop-rail-title,
.left-collapsed .workshop-rail.left .workshop-count,
.left-collapsed .workshop-rail.left .workshop-search-wrap,
.left-collapsed .workshop-rail.left .workshop-scroll,
.left-collapsed .workshop-rail.left .workshop-rail-note,
.right-collapsed .workshop-rail.right .workshop-rail-title,
.right-collapsed .workshop-rail.right .workshop-count,
.right-collapsed .workshop-rail.right .workshop-search-wrap,
.right-collapsed .workshop-rail.right .workshop-scroll,
.right-collapsed .workshop-rail.right .workshop-variable-workspace,
.right-collapsed .workshop-rail.right .workshop-rail-note { display: none; }
.left-collapsed .workshop-rail.left .workshop-rail-header,
.right-collapsed .workshop-rail.right .workshop-rail-header { justify-content: center; padding: 7px 2px; }
.left-collapsed .workshop-rail-collapse,
.right-collapsed .workshop-rail-collapse { margin: 0; }
.workshop-resizer { position: relative; z-index: 4; cursor: col-resize; touch-action: none; }
.workshop-resizer.left { grid-column: 2; }
.workshop-resizer.right { grid-column: 4; }
.workshop-resizer::after { content: ''; position: absolute; inset: 0 2px; background: transparent; }
.workshop-resizer:hover::after,
.workshop-resizer.is-dragging::after { background: var(--lumiverse-primary-025, rgba(255,255,255,.18)); }
.left-collapsed .workshop-resizer.left,
.right-collapsed .workshop-resizer.right { cursor: default; }

.workshop-shell.tokens-mode { --wk-active-preview-height:var(--wk-token-preview-height,min(60vh,560px)); }
.workshop-center {
  grid-column: 3;
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) 5px var(--wk-active-preview-height,var(--wk-preview-height));
  background: var(--lumiverse-bg-deep, #101014);
}
.workshop-editor-region { grid-column: 1; grid-row: 1; min-width: 0; min-height: 0; overflow: hidden; padding: 12px 16px 16px; }
${FIND_REPLACE_CSS}
${PROMPT_MANAGER_CSS}
.workshop-editor-region { display: flex; flex-direction: column; }
.workshop-preset-tools { flex: none; display: flex; gap: 8px; padding-bottom: 10px; }
.workshop-preset-tools[hidden] { display: none; }
.workshop-editor-stage { width: 100%; height: 100%; min-width: 0; min-height: 0; flex: 1; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.workshop-editor-stage.dual { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.workshop-editor-slot { min-width: 0; min-height: 0; height: 100%; overflow: hidden; }
.workshop-editor-slot.primary:not(.dual-slot) { width: min(100%, 1500px); margin: 0 auto; }
.workshop-editor-slot > [data-role$="editor-mount"] { width: 100%; height: 100%; min-height: 0; }
.workshop-editor-empty { min-height: 320px; height: 100%; display: grid; place-items: center; text-align: center; color: var(--lumiverse-text-muted, #999); }
.workshop-empty-card { max-width: 420px; padding: 26px; border: 1px dashed var(--lumiverse-border-neutral, var(--lumiverse-border)); border-radius: 14px; background: var(--lumiverse-fill-subtle, rgba(255,255,255,.025)); }
.workshop-empty-card strong { display: block; color: var(--lumiverse-text); margin-bottom: 7px; }
.workshop-native-layout { height: 100% !important; min-height: 0 !important; }
.workshop-native-scroll { min-height: 0 !important; }
.workshop-native-form { width: 100% !important; max-width: none !important; margin-inline: 0 !important; }
.workshop-primary-textarea { min-height: clamp(360px, 48vh, 720px) !important; resize: vertical !important; }
.workshop-native-form.workshop-variable-sidecar { display: grid !important; grid-template-columns: minmax(0, 1fr) minmax(320px, 420px); grid-auto-rows: max-content; column-gap: 22px; align-items: start; }
.workshop-native-form.workshop-variable-sidecar > .workshop-native-main-field { grid-column: 1; }
.workshop-native-form.workshop-variable-sidecar > .workshop-native-variable-root { grid-column: 2; min-width: 0; min-height: 0; align-self: start; position: sticky; top: 0; max-height: var(--wk-native-pane-height, calc(100dvh - 220px)); overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; scrollbar-gutter: stable; padding-right: 4px; }

.workshop-preview-resizer { grid-column: 1; grid-row: 2; position: relative; z-index: 5; cursor: row-resize; touch-action: none; }
.workshop-preview-resizer::after { content: ''; position: absolute; inset: 2px 0; background: transparent; }
.workshop-preview-resizer:hover::after,
.workshop-preview-resizer.is-dragging::after { background: var(--lumiverse-primary-025, rgba(255,255,255,.18)); }
.workshop-preview { grid-column: 1; grid-row: 3; min-width: 0; min-height: 0; display: grid; grid-template-rows: auto minmax(0, 1fr); border-top: 1px solid var(--lumiverse-border, rgba(255,255,255,.1)); background: var(--lumiverse-bg-dark, #141419); }
.workshop-shell.preview-split:not(.preview-collapsed) .workshop-center { grid-template-columns: minmax(0, 1fr) 5px var(--wk-preview-width); grid-template-rows: minmax(0, 1fr); }
.workshop-shell.preview-split:not(.preview-collapsed) .workshop-editor-region { grid-column: 1; grid-row: 1; }
.workshop-shell.preview-split:not(.preview-collapsed) .workshop-preview-resizer { grid-column: 2; grid-row: 1; cursor: col-resize; }
.workshop-shell.preview-split:not(.preview-collapsed) .workshop-preview-resizer::after { inset: 0 2px; }
.workshop-shell.preview-split:not(.preview-collapsed) .workshop-preview { grid-column: 3; grid-row: 1; border-top: 0; border-left: 1px solid var(--lumiverse-border, rgba(255,255,255,.1)); }
.workshop-shell.preview-split:not(.preview-collapsed) .workshop-preview-status { display: none; }
.workshop-shell.preview-collapsed .workshop-center { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) 0 38px; }
.workshop-shell.preview-collapsed .workshop-editor-region { grid-column: 1; grid-row: 1; }
.workshop-shell.preview-collapsed .workshop-preview-resizer { display: none; }
.workshop-shell.preview-collapsed .workshop-preview { grid-column: 1; grid-row: 3; border-left: 0; border-top: 1px solid var(--lumiverse-border, rgba(255,255,255,.1)); }
.workshop-preview-toolbar { min-width: 0; min-height:38px; display: flex; flex-wrap:wrap; align-items: center; gap: 7px; padding: 4px 8px; border-bottom: 1px solid var(--lumiverse-border, rgba(255,255,255,.08)); }
.workshop-preview-search { flex: 1 1 150px; min-width: 86px; max-width: 220px; height: 26px; padding: 0 8px; border: 1px solid var(--lumiverse-border-neutral, var(--lumiverse-border)); border-radius: 7px; outline: none; background: var(--lumiverse-input-bg, var(--lumiverse-bg-deep)); color: var(--lumiverse-text); font: inherit; font-size: 10px; }
.workshop-preview-search:focus { border-color: var(--lumiverse-primary, currentColor); }
.workshop-preview-label { font-size: 11px; font-weight: 750; letter-spacing: .08em; color: var(--lumiverse-text-muted); }
.workshop-preview-status { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--lumiverse-text-dim); }
.workshop-preview-toolbar .spacer { flex: 1; }
.workshop-segment { display: inline-flex; padding: 2px; border: 1px solid var(--lumiverse-border-neutral, var(--lumiverse-border)); border-radius: 7px; background: var(--lumiverse-bg-deep, #101014); }
.workshop-segment button { border: 0; border-radius: 5px; padding: 4px 8px; background: transparent; color: var(--lumiverse-text-muted); cursor: pointer; font-size: 10px; }
.workshop-segment button.active { color: var(--lumiverse-primary-text, var(--lumiverse-text)); background: var(--lumiverse-primary-015, rgba(255,255,255,.09)); }
.workshop-preview-content { overflow: auto; padding: 12px; }
.preview-collapsed .workshop-preview-content { display: none; }
.preview-collapsed .workshop-preview-search,
.preview-collapsed .workshop-preview-status,
.preview-collapsed .workshop-preview-toolbar [data-action="preview-entries-collapse"] { display: none; }
.workshop-shell.preview-split:not(.preview-collapsed) .workshop-preview-label { display: none; }
.workshop-shell.preview-split:not(.preview-collapsed) .workshop-preview-search { min-width: 70px; max-width: none; }
.workshop-preview-state { height: 100%; min-height: 92px; display: grid; place-items: center; text-align: center; color: var(--lumiverse-text-muted); font-size: 12px; padding: 18px; }
.workshop-message,
.workshop-breakdown-row { border: 1px solid var(--lumiverse-border, rgba(255,255,255,.09)); border-radius: 9px; background: var(--lumiverse-bg-deep, #101014); margin-bottom: 9px; overflow: hidden; }
.workshop-message-head,
.workshop-breakdown-head { display: flex; align-items: center; gap: 7px; padding: 7px 9px; border-bottom: 1px solid var(--lumiverse-border, rgba(255,255,255,.07)); color: var(--lumiverse-text-muted); font-size: 10px; text-transform: uppercase; letter-spacing: .05em; }
.workshop-message pre,
.workshop-breakdown-row pre { margin: 0; padding: 10px; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--lumiverse-text); font: 11px/1.55 var(--lumiverse-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace); }
.workshop-preview.entries-collapsed .workshop-message pre,
.workshop-preview.entries-collapsed .workshop-breakdown-row pre { display: none; }
.workshop-breakdown-row { width: 100%; text-align: left; color: inherit; cursor: default; }
.workshop-breakdown-row.has-block { cursor: pointer; }
.workshop-breakdown-row.has-block:hover { border-color: var(--lumiverse-primary, currentColor); }

.workshop-search-wrap { padding: 0 10px 10px; }
.workshop-search { width: 100%; height: 32px; padding: 0 10px; border: 1px solid var(--lumiverse-border-neutral, var(--lumiverse-border)); border-radius: 8px; outline: none; background: var(--lumiverse-input-bg, var(--lumiverse-bg-deep)); color: var(--lumiverse-text); font: inherit; font-size: 11px; }
.workshop-search:focus { border-color: var(--lumiverse-primary, currentColor); }
.workshop-scroll { min-height: 0; overflow: auto; padding: 2px 7px 14px; }
.workshop-row-wrap { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 3px; align-items: center; }
.workshop-row-wrap.category-wrap { grid-template-columns: auto minmax(0, 1fr); }
.workshop-category-toggle { width: 24px; height: 28px; display: inline-grid; place-items: center; align-self: center; border: 0; border-radius: 6px; background: transparent; color: var(--lumiverse-text-muted); cursor: pointer; }
.workshop-category-toggle:hover { color: var(--lumiverse-text); background: var(--lumiverse-fill-subtle, rgba(255,255,255,.04)); }
.workshop-row { width: 100%; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 7px 8px; margin: 1px 0; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--lumiverse-text); text-align: left; cursor: pointer; }
.workshop-row:hover { background: var(--lumiverse-fill-subtle, rgba(255,255,255,.04)); }
.workshop-row.selected { border-color: var(--lumiverse-primary-050, var(--lumiverse-primary)); background: var(--lumiverse-primary-010, rgba(255,255,255,.05)); }
.workshop-row.secondary-selected { border-color: var(--lumiverse-warning, #e8b04c); background: var(--lumiverse-warning-015, rgba(255,180,0,.05)); }
.workshop-row.variable-owner { box-shadow: inset 2px 0 var(--lumiverse-primary, currentColor); }
.workshop-row.variable-reference:not(.variable-owner) { box-shadow: inset 2px 0 var(--lumiverse-warning, #e8b04c); }
.workshop-row.category { margin-top: 8px; color: var(--lumiverse-text-muted); font-size: 10px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
.workshop-row.child { padding-left: 17px; }
.workshop-row-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.workshop-row-meta { display: flex; gap: 4px; align-items: center; }
.workshop-pill { min-width: 20px; padding: 1px 5px; border: 1px solid var(--lumiverse-border-neutral, var(--lumiverse-border)); border-radius: 999px; color: var(--lumiverse-text-dim); font-size: 9px; text-align: center; }
.workshop-pill.define { color: var(--lumiverse-primary-text, var(--lumiverse-text)); }
.workshop-row-actions { display: inline-flex; gap: 3px; }
.workshop-category-chevron { width: 13px; height: 13px; flex: 0 0 auto; display: inline-grid; place-items: center; overflow: hidden; vertical-align: middle; transition: transform 120ms ease; }
.workshop-category-chevron svg { width: 13px; height: 13px; display: block; max-width: 13px; max-height: 13px; }
.workshop-category-chevron.collapsed { transform: rotate(-90deg); }
.workshop-rail-note { padding: 8px 10px; font-size: 10px; color: var(--lumiverse-text-dim); border-top: 1px solid var(--lumiverse-border); }
.workshop-rail-tools { display: inline-flex; gap: 3px; align-items: center; }
.left-collapsed .workshop-rail-tools { display: none; }

.workshop-variable-workspace { min-height: 0; display: grid; grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 6px; padding: 0 7px 8px; overflow: hidden; }
.workshop-variable-workspace.has-selection { grid-template-rows: repeat(3, minmax(0, 1fr)); }
.workshop-variable-workspace.has-expanded-pane { grid-template-rows: minmax(0, 1fr); }
.workshop-variable-workspace.has-expanded-pane .workshop-variable-pane:not(.expanded) { display: none; }
.workshop-variable-pane { min-height: 0; display: grid; grid-template-rows: 31px minmax(0, 1fr); border: 1px solid var(--lumiverse-border, rgba(255,255,255,.08)); border-radius: 9px; overflow: hidden; background: var(--lumiverse-bg-deep, #101014); }
.workshop-variable-pane-header { min-width: 0; display: flex; align-items: center; gap: 7px; padding: 0 8px; border-bottom: 1px solid var(--lumiverse-border, rgba(255,255,255,.07)); color: var(--lumiverse-text-muted); }
.workshop-variable-pane-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
.workshop-variable-pane-count { margin-left: auto; font-size: 9px; color: var(--lumiverse-text-dim); }
.workshop-variable-pane-toggle { border: 0; background: transparent; color: var(--lumiverse-text-muted); cursor: pointer; font: inherit; font-size: 9px; padding: 3px 2px; }
.workshop-variable-pane-toggle:hover { color: var(--lumiverse-text); }
.workshop-variable-pane-body { min-height: 0; overflow: auto; padding: 5px; scrollbar-gutter: stable; }
.workshop-variable-card { width: 100%; display: block; padding: 9px 10px; margin: 4px 0; border: 1px solid var(--lumiverse-border, rgba(255,255,255,.07)); border-radius: 8px; background: var(--lumiverse-fill-subtle, rgba(255,255,255,.018)); color: inherit; text-align: left; cursor: pointer; }
.workshop-variable-card:hover { border-color: var(--lumiverse-border-strong, rgba(255,255,255,.15)); background: var(--lumiverse-fill-subtle, rgba(255,255,255,.04)); }
.workshop-variable-card.selected { border-color: var(--lumiverse-primary-050, var(--lumiverse-primary)); background: var(--lumiverse-primary-010, rgba(255,255,255,.05)); }
.workshop-variable-card-head { min-width: 0; display: flex; align-items: baseline; gap: 6px; }
.workshop-variable-label { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 700; line-height: 1.35; }
.workshop-variable-refcount { flex: 0 0 auto; color: var(--lumiverse-text-dim); font-size: 9px; }
.workshop-variable-macro { display: block; margin-top: 4px; color: var(--lumiverse-primary-text, var(--lumiverse-text-muted)); font: 9.5px/1.4 var(--lumiverse-font-mono, ui-monospace, monospace); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.workshop-variable-owner { display: block; margin-top: 5px; color: var(--lumiverse-text-muted); font-size: 9px; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.workshop-section-label { margin: 13px 8px 5px; color: var(--lumiverse-text-dim); font-size: 9px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
.right-collapsed .workshop-rail.right [data-action="reset-mocks"] { display: none; }
.workshop-mock-note { margin: 3px 5px 9px; }
.workshop-mock-group { margin: 5px 0 9px; border: 1px solid var(--lumiverse-border, #333); border-radius: 7px; overflow: hidden; }
.workshop-mock-group > summary { display: flex; align-items: center; gap: 8px; padding: 10px 8px; cursor: pointer; font-size: 11px; font-weight: 700; }
.workshop-mock-group > summary::before { content: '›'; flex: 0 0 auto; }
.workshop-mock-group[open] > summary::before { content: '⌄'; }
.workshop-mock-group > summary > span:first-of-type { min-width: 0; flex: 1; overflow-wrap: anywhere; }
.workshop-mock-row { display: grid; grid-template-columns: minmax(0, 1fr) 28px; align-items: center; gap: 8px; padding: 8px; border-top: 1px solid var(--lumiverse-border, #333); }
.workshop-mock-title { grid-area: 1 / 1; min-height: 28px; padding: 0; border: 0; background: none; color: var(--lumiverse-text); font: inherit; font-size: 11px; text-align: left; line-height: 1.4; overflow-wrap: anywhere; cursor: pointer; }
.workshop-mock-row .workshop-sandbox { grid-area: 2 / 1 / 3 / -1; margin: 0; grid-template-columns: minmax(0, 1fr); align-items: center; }
.workshop-mock-row .workshop-sandbox:has(input[type="range"]) { grid-template-columns: minmax(0, 1fr) 4ch; }
.workshop-mock-row .workshop-sandbox:has(input[role="switch"]) { grid-template-columns: 38px minmax(0, 1fr); }
.workshop-mock-row .workshop-sandbox > input, .workshop-mock-row .workshop-sandbox > textarea, .workshop-mock-row .workshop-sandbox > select { grid-area: 1 / 1; }
.workshop-mock-row > .workshop-text-button { grid-area: 1 / 2; width: 28px; height: 28px; min-height: 28px; padding: 0; }
.workshop-mock-row > .workshop-text-button:disabled { visibility: hidden; }
.workshop-mock-current { grid-area: 1 / 2; font-size: 10px; color: var(--lumiverse-text-muted); font-variant-numeric: tabular-nums; }
.workshop-sandbox { display: grid; gap: 7px; margin: 12px 0 7px; font-size: 11px; }
.workshop-sandbox input:not([type="checkbox"]), .workshop-sandbox textarea, .workshop-sandbox select { box-sizing: border-box; width: 100%; min-width: 0; padding: 6px; color: var(--lumiverse-text); background: var(--lumiverse-bg-deep, #101014); border: 1px solid var(--lumiverse-border); border-radius: 5px; font: inherit; }
.workshop-sandbox input[role="switch"] { appearance: none; box-sizing: border-box; justify-self: start; width: 38px; height: 22px; margin: 0; padding: 2px; border: 1px solid var(--lumiverse-border, #555); border-radius: 999px; background: var(--lumiverse-bg-deep, #101014); cursor: pointer; transition: background .15s; }
.workshop-sandbox input[role="switch"]::before { content: ""; display: block; width: 16px; height: 16px; border-radius: 50%; background: var(--lumiverse-text-muted, #aaa); transition: transform .15s; }
.workshop-sandbox input[role="switch"]:checked { background: var(--lumiverse-primary, #aa88ef); }
.workshop-sandbox input[role="switch"]:checked::before { transform: translateX(16px); background: var(--lumiverse-text, #fff); }
.workshop-sandbox input[role="switch"]:focus-visible { outline: 2px solid var(--lumiverse-primary, #aa88ef); outline-offset: 3px; }
.workshop-sandbox select[multiple] { min-height: 80px; }
.workshop-variable-detail { margin: 3px 2px 10px; padding: 10px; border: 1px solid var(--lumiverse-border, rgba(255,255,255,.09)); border-radius: 10px; background: var(--lumiverse-bg-deep, #101014); }
.workshop-detail-heading { font-size: 12px; font-weight: 750; margin-bottom: 4px; }
.workshop-detail-macro-row { display: flex; gap: 5px; align-items: center; }
.workshop-code { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--lumiverse-primary-text, var(--lumiverse-text)); font: 10px var(--lumiverse-font-mono, ui-monospace, monospace); }
.workshop-copy { margin-left: auto; padding: 3px 6px; border: 1px solid var(--lumiverse-border); border-radius: 6px; background: transparent; color: var(--lumiverse-text-muted); cursor: pointer; font-size: 9px; }
.workshop-detail-grid { display: grid; grid-template-columns: 76px minmax(0,1fr); gap: 5px 8px; margin-top: 10px; font-size: 10px; }
.workshop-detail-key { color: var(--lumiverse-text-dim); }
.workshop-detail-value { min-width: 0; overflow-wrap: anywhere; color: var(--lumiverse-text); white-space: pre-line; }
.workshop-description { margin-top: 9px; color: var(--lumiverse-text-muted); font-size: 10px; line-height: 1.45; }
.workshop-link-button { display: block; width: 100%; margin-top: 4px; padding: 5px 7px; border: 1px solid var(--lumiverse-border, rgba(255,255,255,.08)); border-radius: 6px; background: transparent; color: var(--lumiverse-text); text-align: left; cursor: pointer; font-size: 9px; }
.workshop-review, .workshop-review * { box-sizing: border-box; }
.workshop-review { display: flex; flex-direction: column; height: 100%; min-height: 0; color: var(--lumiverse-text, #eee); background: var(--lumiverse-bg, #141419); }
.workshop-review svg { width: 17px; height: 17px; flex: 0 0 auto; }
.workshop-review-header { display: flex; align-items: center; gap: 12px; padding: 12px 18px; border-bottom: 1px solid var(--lumiverse-border, #333); }
.workshop-review-brand { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; }
.workshop-review-brand > svg { width: 22px; height: 22px; color: var(--lumiverse-primary, #aa88ef); }
.workshop-review-brand h2 { margin: 0; font-size: 15px; }
.workshop-review-caption, .workshop-review-eyebrow { font-size: 10px; color: var(--lumiverse-text-muted, #aaa); }
.workshop-review-caption { display: block; margin-top: 3px; }
.workshop-review-progress { padding: 6px 10px; border: 1px solid var(--lumiverse-border, #333); border-radius: 999px; font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.workshop-review-issue { margin: 14px 18px; padding: 14px 16px; border: 1px solid var(--lumiverse-border, #333); border-left: 3px solid var(--lumiverse-warning, #e8b04c); border-radius: 10px; background: linear-gradient(var(--lumiverse-warning-015, rgba(232,176,76,.06)), var(--lumiverse-warning-015, rgba(232,176,76,.06))), var(--lumiverse-bg, #141419); font-size: 12px; line-height: 1.5; }
.workshop-review-issue.is-resolved { border-left-color: var(--lumiverse-primary, #aa88ef); }
.workshop-review-issue-head { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 8px; }
.workshop-review-eyebrow { display: inline-flex; align-items: center; gap: 6px; font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.workshop-review-state { margin-left: auto; padding: 3px 8px; border-radius: 6px; background: var(--lumiverse-warning-015, rgba(232,176,76,.12)); color: var(--lumiverse-warning, #e8b04c); font-size: 11px; font-weight: 650; }
.workshop-review-issue.is-resolved .workshop-review-state { color: var(--lumiverse-primary, #aa88ef); background: var(--lumiverse-primary-010, rgba(170,136,239,.12)); }
.workshop-review-state:empty { display: none; }
.workshop-review-issue h3 { margin: 0; font-size: 14px; overflow-wrap: anywhere; }
.workshop-review-prompt { display: flex; align-items: center; gap: 6px; margin-top: 8px; color: var(--lumiverse-text-muted, #aaa); overflow-wrap: anywhere; }
.workshop-review-issue p { margin: 8px 0 0; }
.workshop-review-editor { flex: 1; min-height: 0; overflow: auto; border-top: 1px solid var(--lumiverse-border, #333); }
.workshop-review-editor > * { height: 100%; min-height: 0; }
.workshop-review-footer { display: grid; grid-template-columns: 1fr auto; gap: 12px 24px; padding: 14px 18px; border-top: 1px solid var(--lumiverse-border, #333); background: linear-gradient(rgba(128,128,160,.08), rgba(128,128,160,.08)), var(--lumiverse-bg, #141419); box-shadow: 0 -6px 24px rgba(0,0,0,.12); }
.workshop-review-controls { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.workshop-review-drafts { border-left: 1px solid var(--lumiverse-border, #333); padding-left: 24px; }
.workshop-review-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 38px; padding: 8px 12px; border: 1px solid var(--lumiverse-border, #333); border-radius: 8px; background: var(--lumiverse-fill-subtle, rgba(128,128,160,.06)); color: var(--lumiverse-text, #eee); font: inherit; font-size: 12px; cursor: pointer; }
.workshop-review-button:hover:not(:disabled) { border-color: var(--lumiverse-primary, #aa88ef); background: var(--lumiverse-primary-010, rgba(170,136,239,.1)); }
.workshop-review-button:focus-visible { outline: 2px solid var(--lumiverse-primary, #aa88ef); outline-offset: 3px; }
.workshop-review-button:disabled { opacity: .4; cursor: default; }
.workshop-review-button.primary { background: var(--lumiverse-primary, #aa88ef); color: var(--lumiverse-primary-text, #101014); border-color: transparent; font-weight: 700; }
.workshop-review-button.primary:hover:not(:disabled) { background: var(--lumiverse-primary, #aa88ef); filter: brightness(1.08); }
.workshop-review-notice { grid-column: 1 / -1; font-size: 11px; color: var(--lumiverse-text-muted, #aaa); line-height: 1.4; }
.workshop-review-error { color: var(--lumiverse-warning, #e8b04c); }
@media (max-width: 600px) {
  .workshop-review-header { padding: 10px 12px; gap: 8px; }
  .workshop-review-caption { display: none; }
  .workshop-review-issue { margin: 10px 12px; padding: 10px 12px; }
  .workshop-review-footer { padding: 10px 12px; grid-template-columns: 1fr; gap: 10px; }
  .workshop-review-drafts { padding-left: 0; padding-top: 10px; border-left: 0; border-top: 1px solid var(--lumiverse-border, #333); }
  .workshop-review-button { min-height: 36px; padding: 7px 10px; }
}
.workshop-backup-list { flex: 1; min-height: 0; overflow: auto; padding: 0 18px 18px; }
.workshop-backup-row { display: flex; align-items: center; gap: 16px; padding: 16px; margin-bottom: 10px; border: 1px solid var(--lumiverse-border, #333); border-radius: 10px; }
.workshop-icon-button[data-backup-error] {position:relative;color:var(--lumiverse-warning,#e8b04c)}
.workshop-icon-button[data-backup-error]:after {content:"!";position:absolute;right:1px;top:0;font-size:11px;font-weight:750}
.workshop-backup-settings {padding:16px;margin:0 0 16px;border:1px solid var(--lumiverse-border);border-radius:12px;background:var(--lumiverse-bg);display:grid;grid-template-columns:1fr 1fr;gap:14px}
.workshop-backup-settings[hidden] {display:none}
.workshop-backup-settings h3,.workshop-backup-settings p,.workshop-backup-settings .workshop-review-controls,.workshop-backup-switch {grid-column:1 / -1;margin:0}
.workshop-backup-settings label {display:flex;flex-direction:column;gap:7px;font-size:12px}
.workshop-backup-settings p {font-size:11px;line-height:1.5;color:var(--lumiverse-text-muted)}
.workshop-backup-settings input[type=number] {width:100%;min-width:0;padding:10px;border:1px solid var(--lumiverse-border);border-radius:8px;background:var(--lumiverse-bg);color:var(--lumiverse-text)}
.workshop-backup-settings .workshop-backup-switch {flex-direction:row;align-items:center;gap:10px}
.workshop-backup-switch input {appearance:none;flex:0 0 auto;width:36px;height:22px;border:1px solid var(--lumiverse-border);border-radius:20px;background:var(--lumiverse-bg);position:relative;cursor:pointer}
.workshop-backup-switch input:before {content:'';position:absolute;width:16px;height:16px;left:2px;top:2px;border-radius:50%;background:var(--lumiverse-text-muted)}
.workshop-backup-switch input:checked {background:var(--lumiverse-primary,#aa88ef)}
.workshop-backup-switch input:checked:before {left:16px;background:var(--lumiverse-primary-text,#111)}
.workshop-backup-settings input:focus-visible {outline:2px solid var(--lumiverse-primary,#aa88ef);outline-offset:3px}
.workshop-backup-row > div { flex: 1; min-width: 0; }
.workshop-backup-row h3 { margin: 0; font-size: 14px; }
.workshop-backup-row p { font-size: 12px; color: var(--lumiverse-text-muted, #aaa); line-height: 1.5; }
.workshop-backup-row code { display: block; font-size: 10px; overflow-wrap: anywhere; color: var(--lumiverse-text-muted, #aaa); }
@media (max-width: 600px) { .workshop-backup-list { padding: 0 12px 12px; } .workshop-backup-row { flex-direction: column; align-items: stretch; padding: 12px; } }
.workshop-diagnostics { min-height: 0; }
.workshop-diagnostic-row { width: 100%; padding: 6px 7px; margin: 3px 0; border: 1px solid var(--lumiverse-warning-020, var(--lumiverse-border)); border-radius: 7px; background: var(--lumiverse-warning-015, rgba(255,180,0,.06)); color: var(--lumiverse-text); text-align: left; font-size: 9px; }
.workshop-diagnostic-title { display: block; font-weight: 700; }
.workshop-diagnostic-copy { display: block; margin-top: 2px; color: var(--lumiverse-text-muted); }
.workshop-mobile-only { display: none; }

@media (max-width: 1180px) {
  .workshop-native-form.workshop-variable-sidecar { display: block !important; }
  .workshop-native-form.workshop-variable-sidecar > .workshop-native-variable-root { position: static; max-height: none; overflow: visible; scrollbar-gutter: auto; padding-right: 0; }
}

@media (max-width: ${MOBILE_BREAKPOINT}px) {
  .workshop-mobile-only { display: inline-grid; }
  .workshop-header-status { display: none; }
  .workshop-preset-name { max-width: 48vw; }
  .workshop-variable-workspace,
  .workshop-variable-workspace.has-selection { grid-template-rows: repeat(2, minmax(180px, auto)); overflow: auto; }
  .workshop-variable-workspace.has-selection { grid-template-rows: repeat(3, minmax(180px, auto)); }
  .workshop-body,
  .workshop-shell.left-collapsed .workshop-body,
  .workshop-shell.right-collapsed .workshop-body { display: block; position: relative; }
  .workshop-center,
  .workshop-shell.preview-split:not(.preview-collapsed) .workshop-center { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr; grid-template-rows: minmax(0, 1fr) 5px minmax(165px, var(--wk-active-preview-height,30vh)); }
  .workshop-shell.preview-collapsed .workshop-center { grid-template-columns: 1fr; grid-template-rows: minmax(0, 1fr) 0 38px; }
  .workshop-editor-region,
  .workshop-shell.preview-split:not(.preview-collapsed) .workshop-editor-region { grid-column: 1; grid-row: 1; padding: 8px; }
  .workshop-preview-resizer,
  .workshop-shell.preview-split:not(.preview-collapsed) .workshop-preview-resizer { grid-column: 1; grid-row: 2; cursor: row-resize; }
  .workshop-preview,
  .workshop-shell.preview-split:not(.preview-collapsed) .workshop-preview { grid-column: 1; grid-row: 3; border-left: 0; border-top: 1px solid var(--lumiverse-border); }
  .workshop-editor-stage.dual { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) minmax(0, 1fr); }
  .workshop-primary-textarea { min-height: 300px !important; }
  .workshop-rail { background: linear-gradient(var(--lumiverse-bg-dark, #141419), var(--lumiverse-bg-dark, #141419)), var(--lumiverse-bg, #141419); position: absolute; top: 0; bottom: 0; z-index: 20; width: min(86vw, 360px) !important; visibility: visible !important; box-shadow: var(--lumiverse-shadow-lg, 0 12px 40px rgba(0,0,0,.35)); transition: transform 160ms ease; }
  .workshop-rail.left { left: 0; transform: translateX(-102%); }
  .workshop-rail.right { right: 0; transform: translateX(102%); }
  .workshop-shell.mobile-left-open .workshop-rail.left { transform: translateX(0); }
  .workshop-shell.mobile-right-open .workshop-rail.right { transform: translateX(0); }
  .workshop-resizer { display: none !important; }
  .left-collapsed .workshop-rail.left .workshop-rail-title,
  .left-collapsed .workshop-rail.left .workshop-count,
  .left-collapsed .workshop-rail.left .workshop-search-wrap,
  .left-collapsed .workshop-rail.left .workshop-scroll,
  .left-collapsed .workshop-rail.left .workshop-rail-note,
  .right-collapsed .workshop-rail.right [data-action="reset-mocks"],
  .right-collapsed .workshop-rail.right .workshop-rail-title,
  .right-collapsed .workshop-rail.right .workshop-count,
  .right-collapsed .workshop-rail.right .workshop-search-wrap,
  .right-collapsed .workshop-rail.right .workshop-scroll,
  .right-collapsed .workshop-rail.right .workshop-rail-note { display: initial; }
  .right-collapsed .workshop-rail.right .workshop-variable-workspace { display: grid; }
  .left-collapsed .workshop-rail-tools { display: inline-flex; }
  .workshop-rail-collapse { display: none; }
}
`
const ICONS = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>',
  workshop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h16"/><path d="M6 20V8l6-4 6 4v12"/><path d="M9 20v-6h6v6"/><path d="M8 10h.01M16 10h.01"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.34 5.66"/><path d="M20 4v7h-7"/></svg>',
  split: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M13 4v16"/></svg>',
  bottom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 13h18"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  columns: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/></svg>',
  backups: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h18v14H3Z M2 3h20v4H2Z M9 11h6"/></svg>',
  review: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="15" height="17" rx="2"/><path d="M9 4V2h7v2M8 10l1 1 2-2M14 10h3M8 16l1 1 2-2M14 16h3"/></svg>',
  warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 10 18H2Z"/><path d="M12 9v4M12 17h.01"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h11a7 7 0 0 1 0 14M3 10l5-5M3 10l5 5" transform="translate(0 -3)"/></svg>',
  chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
}

function button(className: string, label: string, html: string): HTMLButtonElement {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = className
  el.setAttribute('aria-label', label)
  el.title = label
  el.innerHTML = html
  return el
}

function cloneBlocks(blocks: readonly PromptBlockDTO[]): PromptBlockDTO[] {
  return blocks.map((block) => ({
    ...block,
    injectionTrigger: [...block.injectionTrigger],
    characterTagTrigger: block.characterTagTrigger ? [...block.characterTagTrigger] : undefined,
    variables: block.variables?.map((variable) => {
      if (variable.type === 'select' || variable.type === 'multiselect') {
        return { ...variable, options: variable.options.map((option) => ({ ...option })) }
      }
      return { ...variable }
    }),
  }))
}

function clonePromptVariableValues(values: Readonly<PromptVariableValuesDTO>): PromptVariableValuesDTO {
  return Object.fromEntries(Object.entries(values).map(([blockId, blockValues]) => [
    blockId,
    Object.fromEntries(Object.entries(blockValues).map(([name, value]) => [
      name,
      Array.isArray(value) ? [...value] : value,
    ])),
  ]))
}

function editorValueFromHost(ctx: SpindleFrontendContext): SpindleLoomBlockEditorValue | null {
  const full = ctx.ui.presetEditor.getState()
  const scoped = ctx.ui.presetEditor.extension.getState()
  if (!full.open || !full.preset || !full.presetId || scoped.presetId !== full.presetId) return null
  return {
    blocks: cloneBlocks(scoped.blocks),
    promptVariableValues: clonePromptVariableValues(scoped.promptVariableValues),
  }
}

function formatDefinitionType(definition: PromptVariableDefDTO): string {
  if (definition.type === 'multiselect') return 'Multi-select'
  if (definition.type === 'textarea') return 'Long text'
  return definition.type.charAt(0).toUpperCase() + definition.type.slice(1)
}

function formatDefault(definition: PromptVariableDefDTO): string {
  if (definition.type === 'select') {
    return definition.options.find((option) => option.id === definition.defaultValue)?.label ?? definition.defaultValue
  }
  if (definition.type === 'multiselect') {
    return definition.defaultValue
      .map((id) => definition.options.find((option) => option.id === id)?.label ?? id)
      .join(', ') || 'None selected'
  }
  if (definition.type === 'switch') return definition.defaultValue === 1 ? 'On' : 'Off'
  return String(definition.defaultValue ?? '') || 'Empty'
}

function messageContentText(message: LlmMessageDTO): string {
  if (typeof message.content === 'string') return message.content
  return message.content.map((part) => {
    if (part.type === 'text') return part.text
    if (part.type === 'image') return `[image: ${part.mime_type}]`
    if (part.type === 'audio') return `[audio: ${part.mime_type}]`
    if (part.type === 'tool_use') {
      let payload = ''
      try { payload = JSON.stringify(part.input, null, 2) } catch { payload = '[unserializable input]' }
      return `[tool call: ${part.name}]${payload ? `\n${payload}` : ''}`
    }
    return `[tool result${part.is_error ? ' · error' : ''}]\n${part.content}`
  }).join('\n\n')
}

function uniqueRequestId(sequence: number): string {
  return `workshop-${Date.now().toString(36)}-${sequence.toString(36)}`
}

interface WorkshopSession {
  destroy(force?: boolean): Promise<void>
  focus(): void
}

function installFullscreenModalChrome(root: HTMLElement): () => void {
  const body = root.parentElement
  const container = body?.parentElement
  const backdrop = container?.parentElement
  const hostHeader = body?.previousElementSibling
  if (!(body instanceof HTMLElement) || !(container instanceof HTMLElement) || !(backdrop instanceof HTMLElement)) return () => {}

  const targets = [body, container, backdrop, hostHeader].filter((entry): entry is HTMLElement => entry instanceof HTMLElement)
  const snapshots = targets.map((element) => ({ element, style: element.getAttribute('style') }))

  const rules: Array<[HTMLElement, Record<string, string>]> = []
  rules.push([backdrop, {
    alignItems: 'stretch',
    justifyContent: 'stretch',
    top: 'var(--app-interactive-safe-top, 0px)',
    bottom: 'auto',
    height: 'var(--app-interactive-viewport-height, calc(100dvh - var(--app-interactive-safe-top, 0px)))',
    padding: '0',
  }])
  rules.push([container, { width: '100%', maxWidth: 'none', height: '100%', maxHeight: 'none', borderRadius: '0', border: '0' }])
  rules.push([body, { padding: '0', overflow: 'hidden', minHeight: '0', height: '100%' }])
  if (hostHeader instanceof HTMLElement) rules.push([hostHeader, { display: 'none' }])

  // Normalize CSS values once (e.g. 0 becomes 0px) so our style observer cannot loop.
  const owned = rules.map(([element, styles]) => {
    const normalized = document.createElement('div').style
    Object.assign(normalized, styles)
    return { element, properties: Array.from(normalized).map(name => [name, normalized.getPropertyValue(name)] as const) }
  })
  const enforce = () => {
    for (const { element, properties } of owned) for (const [name, value] of properties) {
      if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value)
    }
  }
  enforce()
  // Spindle refreshes inline modal geometry on resize, scale and keyboard viewport changes.
  const geometryObserver = new MutationObserver(enforce)
  for (const { element } of owned) geometryObserver.observe(element, { attributes: true, attributeFilter: ['style'] })

  return () => {
    geometryObserver.disconnect()
    for (const snapshot of snapshots) {
      if (snapshot.style === null) snapshot.element.removeAttribute('style')
      else snapshot.element.setAttribute('style', snapshot.style)
    }
  }
}

function createWorkshopSession(ctx: SpindleFrontendContext, onClosed: () => void, notices: UpdateNotices): WorkshopSession | null {
  const initialState = ctx.ui.presetEditor.getState()
  const initialValue = editorValueFromHost(ctx)
  if (!initialState.open || !initialState.presetId || !initialState.preset || !initialValue) return null

  const sessionPresetId = initialState.presetId
  const modal = ctx.ui.showModal({
    title: 'Workshop',
    width: window.innerWidth,
    maxHeight: window.innerHeight,
    persistent: true,
  })
  const root = modal.root
  const restoreHostModalChrome = installFullscreenModalChrome(root)
  root.className = 'workshop-shell'
  root.tabIndex = -1
  root.innerHTML = `
    <header class="workshop-header">
      <div class="workshop-header-left">
        <button class="workshop-icon-button workshop-mobile-only" type="button" data-action="mobile-left" aria-label="Open prompts">${ICONS.right}</button>
        <span class="workshop-header-brand">Workshop</span>
        <button class="workshop-text-button" type="button" data-action="agent" aria-pressed="false">Agent</button>
      </div>
      <span class="workshop-preset-name"></span>
      <div class="workshop-header-actions">
        <div class="workshop-header-status"><span class="workshop-dot"></span><span class="workshop-status-copy">Synced</span></div>
        <button class="workshop-text-button" type="button" data-action="apply-drafts" disabled>Apply</button>
        <button class="workshop-mini-button" type="button" data-action="discard-drafts" aria-label="Discard drafts" title="Discard all local prompt drafts" disabled>↶</button>
        <button class="workshop-icon-button" type="button" data-action="backups" aria-label="Preset backups" title="Preset backups">${ICONS.backups}</button>
        <button class="workshop-icon-button workshop-mobile-only" type="button" data-action="mobile-right" aria-label="Open variables">${ICONS.left}</button>
        <button class="workshop-icon-button" type="button" data-action="whats-new" aria-label="What's new" title="What's new">${UPDATE_NOTICE_ICON}</button>
        <button class="workshop-icon-button" type="button" data-action="close" aria-label="Close Workshop">${ICONS.close}</button>
      </div>
    </header>
    <span class="workshop-agent-sr-only" data-role="automatic-backup-notice" role="status"></span>
    <div class="workshop-draft-error" data-role="draft-notice" role="alert" hidden></div>
    <div class="workshop-body">
      <aside class="workshop-rail left">
        <div class="workshop-rail-header">
          <span class="workshop-rail-title">PROMPTS</span>
          <span class="workshop-count" data-role="prompt-count"></span>
          <span class="workshop-rail-tools">
            <button class="workshop-mini-button" type="button" data-action="manage-prompts" aria-label="Manage prompts" title="Manage prompts">${ICONS.plus}</button>
            <button class="workshop-mini-button" type="button" data-action="toggle-categories" aria-label="Collapse all categories" title="Collapse all categories">${ICONS.right}</button>
          </span>
          <button class="workshop-mini-button workshop-rail-collapse" type="button" data-action="left" aria-label="Collapse prompts">${ICONS.left}</button>
        </div>
        <div class="workshop-search-wrap"><input class="workshop-search" data-role="prompt-search" type="search" placeholder="Search prompts…" aria-label="Search prompts"></div>
        <div class="workshop-scroll" data-role="prompt-list"></div>
        <div class="workshop-rail-note" data-role="prompt-note"></div>
      </aside>
      <div class="workshop-resizer left" data-resize="left" aria-hidden="true"></div>
      <main class="workshop-center">
        <section class="workshop-editor-region">
          <div class="workshop-preset-tools" role="group" aria-label="Preset tools"><button type="button" class="workshop-text-button" data-action="find-replace">Find and replace</button></div>
          <div class="workshop-editor-stage" data-role="editor-stage">
            <div class="workshop-editor-slot primary" data-role="primary-editor-slot">
              <div data-role="editor-mount"></div>
              <div class="workshop-editor-empty" data-role="editor-empty">
                <div class="workshop-empty-card"><strong>Select a prompt</strong><span>Choose a block from the prompt rail, or jump here from a variable dependency.</span></div>
              </div>
            </div>
            <div class="workshop-editor-slot secondary" data-role="secondary-editor-slot" hidden>
              <div data-role="secondary-editor-mount"></div>
            </div>
          </div>
        </section>
        <div class="workshop-preview-resizer" data-resize="preview" aria-hidden="true"></div>
        <section class="workshop-preview">
          <div class="workshop-preview-toolbar">
            <span class="workshop-preview-label">PREVIEW</span>
            <div class="workshop-segment" data-role="preview-tabs">
              <button type="button" data-preview-tab="resolved" aria-pressed="false">Resolved</button>
              <button type="button" data-preview-tab="stack" class="active" aria-pressed="true">Stack</button>
              <button type="button" data-preview-tab="tokens" aria-pressed="false">Tokens</button>
              <button type="button" data-preview-tab="reference" aria-pressed="false">Reference</button>
            </div>
            <input class="workshop-preview-search" data-role="preview-search" type="search" placeholder="Search dry run…" aria-label="Search dry run">
            <span class="workshop-preview-status" data-role="preview-status"></span>
            <span class="spacer"></span>
            <button class="workshop-text-button" type="button" data-action="preview-entries-collapse">Collapse</button>
            <button class="workshop-icon-button" type="button" data-action="refresh" aria-label="Refresh preview">${ICONS.refresh}</button>
            <button class="workshop-icon-button" type="button" data-action="preview-layout" aria-label="Move preview to the side">${ICONS.split}</button>
            <button class="workshop-text-button" type="button" data-action="preview-collapse">Hide</button>
          </div>
          <div class="workshop-preview-content" data-role="preview-content"></div>
        </section>
      </main>
      <div class="workshop-resizer right" data-resize="right" aria-hidden="true"></div>
      <aside class="workshop-rail right">
        <div class="workshop-rail-header">
          <button class="workshop-mini-button workshop-rail-collapse" type="button" data-action="right" aria-label="Collapse variables">${ICONS.right}</button>
          <span class="workshop-rail-title">VARIABLES</span>
          <span class="workshop-count" data-role="variable-count"></span>
          <button class="workshop-text-button" type="button" data-action="reset-mocks" disabled>Reset mocks</button>
        </div>
        <div class="workshop-search-wrap"><input class="workshop-search" data-role="variable-search" type="search" placeholder="Search variables…" aria-label="Search variables"></div>
        <div class="workshop-variable-workspace" data-role="variable-list"></div>
      </aside>
    </div>
  `

  const presetName = root.querySelector<HTMLElement>('.workshop-preset-name')!
  const statusDot = root.querySelector<HTMLElement>('.workshop-dot')!
  const statusCopy = root.querySelector<HTMLElement>('.workshop-status-copy')!
  const promptCount = root.querySelector<HTMLElement>('[data-role="prompt-count"]')!
  const promptSearch = root.querySelector<HTMLInputElement>('[data-role="prompt-search"]')!
  const promptList = root.querySelector<HTMLElement>('[data-role="prompt-list"]')!
  const promptNote = root.querySelector<HTMLElement>('[data-role="prompt-note"]')!
  const variableCount = root.querySelector<HTMLElement>('[data-role="variable-count"]')!
  const variableSearch = root.querySelector<HTMLInputElement>('[data-role="variable-search"]')!
  const variableList = root.querySelector<HTMLElement>('[data-role="variable-list"]')!
  const editorStage = root.querySelector<HTMLElement>('[data-role="editor-stage"]')!
  const primarySlot = root.querySelector<HTMLElement>('[data-role="primary-editor-slot"]')!
  const secondarySlot = root.querySelector<HTMLElement>('[data-role="secondary-editor-slot"]')!
  const editorMount = root.querySelector<HTMLElement>('[data-role="editor-mount"]')!
  const secondaryEditorMount = root.querySelector<HTMLElement>('[data-role="secondary-editor-mount"]')!
  const editorEmpty = root.querySelector<HTMLElement>('[data-role="editor-empty"]')!
  const previewStatus = root.querySelector<HTMLElement>('[data-role="preview-status"]')!
  const previewContent = root.querySelector<HTMLElement>('[data-role="preview-content"]')!
  const previewSearch = root.querySelector<HTMLInputElement>('[data-role="preview-search"]')!
  const previewElement = root.querySelector<HTMLElement>('.workshop-preview')!
  const previewLayoutButton = root.querySelector<HTMLButtonElement>('[data-action="preview-layout"]')!
  const previewEntriesCollapseButton = root.querySelector<HTMLButtonElement>('[data-action="preview-entries-collapse"]')!
  const previewCollapseButton = root.querySelector<HTMLButtonElement>('[data-action="preview-collapse"]')!
  const leftRailButton = root.querySelector<HTMLButtonElement>('[data-action="left"]')!
  const rightRailButton = root.querySelector<HTMLButtonElement>('[data-action="right"]')!
  const previewResizer = root.querySelector<HTMLElement>('[data-resize="preview"]')!

  let structureDraftsPending = false
  let closePromptManager: (() => void) | null = null
  let findReplacePending = false
  let closeFindReplace: (() => void) | null = null
  const issueReview = new WorkshopIssueReview()
  let pendingRestore: PresetRestoreDraft | null = null
  let agentWorkspace: AgentWorkspace | null = null
  let agentDraftsPending = false
  let agentBaseline: string | null = null
  let agentHostChanged = false
  let closeBackups: (() => void) | null = null
  let closeIssueReview: (() => void) | null = null
  let activeReviewSurface: HTMLElement | null = null
  const promptAnalysis = new WorkshopPromptAnalysis()
  const variableSandbox = new WorkshopVariableSandbox()
  let destroyed = false
  let canonicalValue = initialValue
  let primaryEditorBase = initialValue.blocks
  let secondaryEditorBase = initialValue.blocks
  let applyingDrafts = false
  let primaryDraftValue: SpindleLoomBlockEditorValue | null = null
  let secondaryDraftValue: SpindleLoomBlockEditorValue | null = null
  let selectedBlockId: string | null = null
  let secondaryBlockId: string | null = null
  let selectedVariableName: string | null = null
  let promptQuery = ''
  let variableQuery = ''
  let sandboxFormMode = true
  const openVariableGroups = new Set<string>()
  let previewTab: 'resolved' | 'stack' | 'reference' | 'tokens' = 'stack'
  let previewQuery = ''
  let previewEntriesCollapsed = false
  let previewCollapsed = false
  let previewSplit = false
  let expandedVariablePane: 'detail' | 'all' | 'diagnostics' | null = null
  let previewTimer: ReturnType<typeof setTimeout> | null = null
  let previewSequence = 0
  let activePreviewRequestId: string | null = null
  let previewResult: { messages: LlmMessageDTO[]; breakdown: AssemblyBreakdownEntryDTO[] } | null = null
  let previewError: string | null = null
  let previewLoading = false
  let lastChatId = ctx.getActiveChat().chatId
  let latestPresetName = initialState.preset.name
  let derivedValue = overlaySelectedDrafts(canonicalValue, [
    { selectedBlockId, value: primaryDraftValue },
    { selectedBlockId: secondaryBlockId, value: secondaryDraftValue },
  ])
  let derivedIndex = buildVariableIndex(derivedValue.blocks, derivedValue.promptVariableValues)
  const collapsedCategories = new Set<string>()
  const variablePaneScroll = new Map<string, number>()
  const cleanups: Array<() => void> = [restoreHostModalChrome]
  const referenceView = new ReferenceView(ctx, sessionPresetId, () => effectiveValue().blocks)
  const tokenView = new TokenView(ctx, () => { if (!destroyed && previewTab === 'tokens') renderPreview() }, id => { void requestSelectedBlock(id) })
  let previewBlocks = structuredClone(initialValue.blocks)
  cleanups.push(() => tokenView.destroy())
  previewElement.append(referenceView.element)
  cleanups.push(() => referenceView.destroy())
  let editor!: SpindleLoomBlockEditorHandle
  let secondaryEditor!: SpindleLoomBlockEditorHandle

  let derivedIndexDirty = false
  let presentationTimer: ReturnType<typeof setTimeout> | null = null
  function recomputeDerived(): void {
    derivedValue = overlaySelectedDrafts(localValue(), [
      { selectedBlockId, value: primaryDraftValue },
      { selectedBlockId: secondaryBlockId, value: secondaryDraftValue },
    ])
    derivedIndexDirty = true
    promptAnalysis.prune(derivedValue.blocks)
    refreshMockControls()
  }

  function refreshMockControls(): void {
    const resetMocks = root.querySelector<HTMLButtonElement>('[data-action="reset-mocks"]')!
    resetMocks.disabled = variableSandbox.size === 0
    resetMocks.textContent = variableSandbox.size ? `Reset mocks (${variableSandbox.size})` : 'Reset mocks'
  }

  function localValue(): SpindleLoomBlockEditorValue {
    return { blocks: issueReview.overlay(baseBlocks()), promptVariableValues: canonicalValue.promptVariableValues }
  }

  function baseBlocks(): PromptBlockDTO[] { return pendingRestore?.preset.blocks ?? canonicalValue.blocks }

  function effectiveValue(): SpindleLoomBlockEditorValue {
    return derivedValue
  }

  function variableIndex(): WorkshopVariableIndex {
    if (derivedIndexDirty) {
      derivedIndex = buildVariableIndex(derivedValue.blocks, derivedValue.promptVariableValues, promptAnalysis)
      variableSandbox.overlay(derivedValue.blocks, derivedValue.promptVariableValues, promptAnalysis)
      derivedIndexDirty = false
    }
    refreshMockControls()
    return derivedIndex
  }

  function blockById(blockId: string | null): PromptBlockDTO | null {
    if (!blockId) return null
    return effectiveValue().blocks.find((block) => block.id === blockId) ?? null
  }

  function selectedBlock(): PromptBlockDTO | null {
    return blockById(selectedBlockId)
  }

  function secondaryBlock(): PromptBlockDTO | null {
    return blockById(secondaryBlockId)
  }

  function setDraftStatus(): void {
    const draftCount = Number(Boolean(pendingRestore)) + new Set([...issueReview.blockIds, ...(primaryDraftValue && selectedBlockId ? [selectedBlockId] : []), ...(secondaryDraftValue && secondaryBlockId ? [secondaryBlockId] : [])]).size
    root.classList.toggle('has-unsynced', draftCount > 0)
    const apply = root.querySelector<HTMLButtonElement>('[data-action="apply-drafts"]')!
    apply.textContent = agentDraftsPending ? 'Apply drafts' : structureDraftsPending ? 'Apply changes' : pendingRestore ? 'Apply restore' : `Apply (${draftCount})`
    apply.disabled = draftCount === 0 || applyingDrafts
    root.querySelector<HTMLButtonElement>('[data-action="discard-drafts"]')!.disabled = draftCount === 0 || applyingDrafts
    statusDot.classList.toggle('is-draft', draftCount > 0)
    statusCopy.textContent = agentDraftsPending ? 'Unsynced agent drafts' : structureDraftsPending ? 'Unsynced prompt list' : pendingRestore ? 'Unsynced preset restore' : draftCount === 0
      ? 'Synced'
      : draftCount === 1
        ? '1 unsynced prompt'
        : `${draftCount} unsynced prompts`
  }

  function closeMobileRails(): void {
    root.classList.remove('mobile-left-open', 'mobile-right-open')
  }

  type ScrollSnapshot = { element: HTMLElement; top: number; left: number }

  function captureHostScroll(): ScrollSnapshot[] {
    const snapshots: ScrollSnapshot[] = []
    let cursor: HTMLElement | null = root.parentElement
    while (cursor) {
      if (cursor.scrollHeight > cursor.clientHeight || cursor.scrollWidth > cursor.clientWidth || cursor.scrollTop || cursor.scrollLeft) {
        snapshots.push({ element: cursor, top: cursor.scrollTop, left: cursor.scrollLeft })
      }
      cursor = cursor.parentElement
    }
    return snapshots
  }

  function restoreScroll(snapshots: ScrollSnapshot[]): void {
    for (const snapshot of snapshots) {
      if (!snapshot.element.isConnected) continue
      const maxTop = Math.max(0, snapshot.element.scrollHeight - snapshot.element.clientHeight)
      const maxLeft = Math.max(0, snapshot.element.scrollWidth - snapshot.element.clientWidth)
      snapshot.element.scrollTop = Math.min(snapshot.top, maxTop)
      snapshot.element.scrollLeft = Math.min(snapshot.left, maxLeft)
    }
  }

  function preserveHostScrollThroughSelection(work: () => void): void {
    const snapshots = captureHostScroll()
    work()
    restoreScroll(snapshots)
    requestAnimationFrame(() => {
      if (destroyed) return
      restoreScroll(snapshots)
      requestAnimationFrame(() => {
        if (!destroyed) restoreScroll(snapshots)
      })
    })
  }

  function retainEditorDrafts(slots: readonly WorkshopEditorSlot[]): boolean {
    for (const slot of new Set(slots)) {
      const value = slot === 'primary' ? primaryDraftValue : secondaryDraftValue
      const id = slot === 'primary' ? selectedBlockId : secondaryBlockId
      const base = slot === 'primary' ? primaryEditorBase : secondaryEditorBase
      if (value && id && !issueReview.stage(base, value.blocks, id)) {
        reportWriteFailure(id, 'ambiguous local draft')
        return false
      }
      if (slot === 'primary') primaryDraftValue = null
      else secondaryDraftValue = null
    }
    return true
  }

  function applySelectedBlock(blockId: string | null): void {
    if (blockId === selectedBlockId) return
    preserveHostScrollThroughSelection(() => {
      if (blockId && blockId === secondaryBlockId) {
        secondaryBlockId = null
        secondaryDraftValue = null
        secondaryEditor.update({ selectedBlockId: null })
      }
      primaryDraftValue = null
      selectedBlockId = blockId
      primaryEditorBase = baseBlocks()
      recomputeDerived()
      editor.update({ value: localValue(), selectedBlockId: blockId })
      renderEditorVisibility()
      renderPrompts()
      renderVariables()
      setDraftStatus()
      scheduleNativeDecoration()
      schedulePreview()
      closeMobileRails()
    })
  }

  async function requestSelectedBlock(blockId: string | null): Promise<void> {
    if (agentWorkspace) { agentWorkspace.selectBlock(blockId); return }
    if (blockId !== null && !baseBlocks().some((block) => block.id === blockId)) return
    if (blockId === selectedBlockId) return
    const discarded = draftSlotsDiscardedBySelection({
      primaryBlockId: selectedBlockId,
      secondaryBlockId,
      primaryDirty: primaryDraftValue !== null,
      secondaryDirty: secondaryDraftValue !== null,
    }, 'primary', blockId)
    if (!retainEditorDrafts(discarded)) return
    applySelectedBlock(blockId)
  }

  function applySecondaryBlock(blockId: string | null): void {
    if (blockId === secondaryBlockId) return
    preserveHostScrollThroughSelection(() => {
      secondaryDraftValue = null
      secondaryBlockId = blockId
      secondaryEditorBase = baseBlocks()
      recomputeDerived()
      secondaryEditor.update({ value: localValue(), selectedBlockId: blockId })
      renderEditorVisibility()
      renderPrompts()
      renderVariables()
      setDraftStatus()
      scheduleNativeDecoration()
      schedulePreview()
      closeMobileRails()
    })
  }

  async function requestSecondaryBlock(blockId: string | null): Promise<void> {
    if (blockId !== null) {
      const block = baseBlocks().find((entry) => entry.id === blockId)
      if (!block || block.marker === 'category' || blockId === selectedBlockId) return
    }
    if (blockId === secondaryBlockId) return
    const discarded = draftSlotsDiscardedBySelection({
      primaryBlockId: selectedBlockId,
      secondaryBlockId,
      primaryDirty: primaryDraftValue !== null,
      secondaryDirty: secondaryDraftValue !== null,
    }, 'secondary', blockId)
    if (!retainEditorDrafts(discarded)) return
    applySecondaryBlock(blockId)
  }

  function renderEditorVisibility(): void {
    root.querySelector<HTMLElement>('.workshop-preset-tools')!.hidden = Boolean(selectedBlockId || secondaryBlockId || agentWorkspace)
    const dual = Boolean(selectedBlockId && secondaryBlockId)
    editorStage.classList.toggle('dual', dual)
    primarySlot.classList.toggle('dual-slot', dual)
    secondarySlot.hidden = !secondaryBlockId
    editorMount.style.display = selectedBlockId ? '' : 'none'
    editorEmpty.style.display = selectedBlockId ? 'none' : ''
  }

  function refreshRailButtons(): void {
    const leftCollapsed = root.classList.contains('left-collapsed')
    const rightCollapsed = root.classList.contains('right-collapsed')
    leftRailButton.innerHTML = leftCollapsed ? ICONS.right : ICONS.left
    leftRailButton.title = leftCollapsed ? 'Expand prompts' : 'Collapse prompts'
    leftRailButton.setAttribute('aria-label', leftRailButton.title)
    rightRailButton.innerHTML = rightCollapsed ? ICONS.left : ICONS.right
    rightRailButton.title = rightCollapsed ? 'Expand variables' : 'Collapse variables'
    rightRailButton.setAttribute('aria-label', rightRailButton.title)
  }

  function renderPrompts(): void {
    if (agentWorkspace ? promptList.closest<HTMLElement>('.workshop-rail')!.hidden
      : window.innerWidth <= MOBILE_BREAKPOINT ? !root.classList.contains('mobile-left-open') : root.classList.contains('left-collapsed')) return
    root.querySelector<HTMLButtonElement>('[data-action="manage-prompts"]')!.disabled = applyingDrafts || Boolean(agentWorkspace)
    root.querySelector<HTMLElement>('.workshop-preset-tools')!.hidden = Boolean(selectedBlockId || secondaryBlockId || agentWorkspace)
    const activeBlockId = agentWorkspace?.selectedBlockId ?? selectedBlockId
    const previousScrollTop = promptList.scrollTop
    const previousScrollLeft = promptList.scrollLeft
    const value = effectiveValue()
    const index = variableIndex()
    const query = promptQuery.trim().toLowerCase()
    const selectedVariable = selectedVariableName ? index.byName.get(selectedVariableName) : undefined
    const owners = new Set(selectedVariable?.definitions.map((definition) => definition.blockId) ?? [])
    const refs = new Set(selectedVariable?.references.map((reference) => reference.blockId) ?? [])
    promptList.replaceChildren()

    let visible = 0
    const blockMatches = (block: PromptBlockDTO) => !query || promptBlockSearchText(block).includes(query)

    const makeMeta = (block: PromptBlockDTO): HTMLElement => {
      const stats = promptAnalysis.stats(block)
      const meta = document.createElement('span')
      meta.className = 'workshop-row-meta'
      if (stats.definitions > 0) {
        const pill = document.createElement('span')
        pill.className = 'workshop-pill define'
        pill.textContent = `D${stats.definitions}`
        pill.title = `${stats.definitions} variable definition${stats.definitions === 1 ? '' : 's'}`
        meta.append(pill)
      }
      if (stats.references > 0) {
        const pill = document.createElement('span')
        pill.className = 'workshop-pill'
        pill.textContent = `V${stats.references}`
        pill.title = `${stats.references} referenced variable${stats.references === 1 ? '' : 's'}`
        meta.append(pill)
      }
      return meta
    }

    const appendPromptRow = (block: PromptBlockDTO, child: boolean) => {
      visible += 1
      const wrap = document.createElement('div')
      wrap.className = 'workshop-row-wrap'

      const row = document.createElement('button')
      row.type = 'button'
      row.className = `workshop-row${child ? ' child' : ''}`
      if (block.id === activeBlockId) { row.classList.add('selected'); row.setAttribute('aria-current', 'true') }
      if (!agentWorkspace && block.id === secondaryBlockId) row.classList.add('secondary-selected')
      if (owners.has(block.id)) row.classList.add('variable-owner')
      if (refs.has(block.id)) row.classList.add('variable-reference')
      row.dataset.blockId = block.id

      const name = document.createElement('span')
      name.className = 'workshop-row-name'
      name.textContent = block.name || '(Untitled block)'
      row.append(name, makeMeta(block))
      row.addEventListener('click', () => { void requestSelectedBlock(block.id) })
      wrap.append(row)

      if (!agentWorkspace && selectedBlockId && block.id !== selectedBlockId) {
        const split = button(
          'workshop-mini-button',
          block.id === secondaryBlockId ? 'Close second prompt' : `Open ${block.name || 'prompt'} beside current prompt`,
          block.id === secondaryBlockId ? ICONS.close : ICONS.columns,
        )
        split.addEventListener('click', () => { void requestSecondaryBlock(block.id === secondaryBlockId ? null : block.id) })
        wrap.append(split)
      }
      promptList.append(wrap)
    }

    for (const group of computePromptGroups(value.blocks)) {
      const category = group.categoryBlock
      const matchingChildren = query ? group.children.filter(blockMatches) : group.children
      const categoryMatches = category ? blockMatches(category) : false
      if (query && !categoryMatches && matchingChildren.length === 0) continue

      if (category) {
        visible += 1
        const wrap = document.createElement('div')
        wrap.className = 'workshop-row-wrap category-wrap'
        const collapsed = collapsedCategories.has(category.id) && !query

        const toggle = button(
          'workshop-category-toggle',
          `${collapsed ? 'Expand' : 'Collapse'} ${category.name || 'category'}`,
          `<span class="workshop-category-chevron${collapsed ? ' collapsed' : ''}">${ICONS.chevronDown}</span>`,
        )
        toggle.setAttribute('aria-expanded', String(!collapsed))
        toggle.dataset.categoryId = category.id
        toggle.addEventListener('click', () => {
          if (collapsedCategories.has(category.id)) collapsedCategories.delete(category.id)
          else collapsedCategories.add(category.id)
          renderPrompts()
          Array.from(promptList.querySelectorAll<HTMLButtonElement>('.workshop-category-toggle')).find(button => button.dataset.categoryId === category.id)?.focus({ preventScroll: true })
        })
        wrap.append(toggle)

        const row = document.createElement('button')
        row.type = 'button'
        row.className = 'workshop-row category'
        if (category.id === activeBlockId) { row.classList.add('selected'); row.setAttribute('aria-current', 'true') }
        if (owners.has(category.id)) row.classList.add('variable-owner')
        if (refs.has(category.id)) row.classList.add('variable-reference')

        const name = document.createElement('span')
        name.className = 'workshop-row-name'
        name.textContent = category.name || '(Untitled category)'
        row.append(name, makeMeta(category))
        row.addEventListener('click', () => { void requestSelectedBlock(category.id) })
        wrap.append(row)
        promptList.append(wrap)

        if (!collapsed) {
          for (const child of (query ? matchingChildren : group.children)) appendPromptRow(child, true)
        }
        continue
      }

      for (const child of (query ? matchingChildren : group.children)) appendPromptRow(child, false)
    }

    const categoryIds = computePromptGroups(value.blocks)
      .map((group) => group.categoryBlock?.id ?? null)
      .filter((id): id is string => Boolean(id))
    const allCategoriesCollapsed = categoryIds.length > 0 && categoryIds.every((id) => collapsedCategories.has(id))
    const categoryBulkButton = root.querySelector<HTMLButtonElement>('[data-action="toggle-categories"]')!
    categoryBulkButton.setAttribute('aria-label', allCategoriesCollapsed ? 'Expand all categories' : 'Collapse all categories')
    categoryBulkButton.title = allCategoriesCollapsed ? 'Expand all categories' : 'Collapse all categories'
    categoryBulkButton.innerHTML = allCategoriesCollapsed ? ICONS.chevronDown : ICONS.right

    promptCount.textContent = `${visible}/${value.blocks.length}`
    promptNote.textContent = selectedVariable
      ? 'Variable map: owner blocks use the primary marker; reference blocks use the warning marker.'
      : `${index.definitionCount} definitions · ${index.referenceCount} references`
    promptList.scrollTop = Math.min(previousScrollTop, Math.max(0, promptList.scrollHeight - promptList.clientHeight))
    promptList.scrollLeft = Math.min(previousScrollLeft, Math.max(0, promptList.scrollWidth - promptList.clientWidth))
  }

  function refreshSandbox(): void {
    const activeVariable = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.mockVariable : undefined
    recomputeDerived()
    renderVariables()
    if (activeVariable) {
      const replacement = [...root.querySelectorAll<HTMLElement>('[data-mock-variable]')]
        .find((element) => element.dataset.mockVariable === activeVariable)
      replacement?.focus({ preventScroll: true })
    }
    schedulePreview()
  }

  root.querySelector('[data-action="reset-mocks"]')!.addEventListener('click', () => {
    variableSandbox.reset()
    refreshSandbox()
  })

  function appendSandboxControl(detail: HTMLElement, entry: VariableIndexEntry, compact = false): void {
    const label = document.createElement(compact ? 'div' : 'label')
    label.className = 'workshop-sandbox'
    const title = document.createElement('span')
    title.textContent = 'Mock value · preview only'
    if (!compact) label.append(title)
    const primary = entry.definitions[0]
    const definition = primary.definition
    if (entry.duplicateDefinition || variableIndex().duplicateBlockIds.includes(primary.blockId)) {
      const warning = document.createElement('div')
      warning.textContent = 'Resolve duplicate definitions or block IDs to mock this variable.'
      label.append(warning)
      detail.append(label)
      return
    }
    const values = variableSandbox.overlay(effectiveValue().blocks, effectiveValue().promptVariableValues)
    const value = values[primary.blockId]?.[entry.name] ?? primary.storedValue
    let control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    let read: () => PromptVariableValueDTO
    if (definition.type === 'select' || definition.type === 'multiselect') {
      const select = document.createElement('select')
      select.multiple = definition.type === 'multiselect'
      for (const option of definition.options) {
        const item = document.createElement('option')
        item.value = option.id
        item.textContent = option.label
        item.selected = Array.isArray(value) ? value.includes(option.id) : value === option.id
        select.append(item)
      }
      control = select
      read = () => select.multiple ? [...select.selectedOptions].map((option) => option.value) : select.value
    } else if (definition.type === 'textarea') {
      const textarea = document.createElement('textarea')
      textarea.rows = definition.rows ?? 3
      textarea.value = String(value)
      control = textarea
      read = () => textarea.value
    } else {
      const input = document.createElement('input')
      input.type = definition.type === 'switch' ? 'checkbox'
        : definition.type === 'slider' ? 'range' : definition.type === 'number' ? 'number' : 'text'
      if (definition.type === 'switch') input.setAttribute('role', 'switch')
      input.checked = value === 1 || value === '1'
      if (definition.type === 'number' || definition.type === 'slider') {
        if (definition.min !== undefined) input.min = String(definition.min)
        if (definition.max !== undefined) input.max = String(definition.max)
        input.step = String(definition.step ?? (definition.type === 'slider' ? 1 : 'any'))
      }
      input.value = String(value)
      control = input
      read = () => input.type === 'checkbox' ? Number(input.checked)
        : input.type === 'number' || input.type === 'range' ? input.valueAsNumber : input.value
    }
    control.dataset.mockVariable = entry.name
    control.setAttribute('aria-label', `Mock ${definition.label || entry.name}`)
    control.addEventListener('change', () => {
      if (!control.checkValidity()) { control.reportValidity(); return }
      if (variableSandbox.set(entry, read())) refreshSandbox()
    })
    label.append(control)
    detail.append(label)
    const described = describePromptVariableValue(definition, value)
    const resolved = document.createElement('div')
    resolved.className = 'workshop-description'
    resolved.textContent = `Preview resolves: ${described.resolved || 'Empty'}`
    const reset = document.createElement('button')
    reset.type = 'button'
    reset.className = 'workshop-text-button'
    reset.textContent = compact ? '↶' : 'Reset mock'
    reset.setAttribute('aria-label', compact ? `Reset mock ${definition.label || entry.name}` : 'Reset mock')
    reset.title = 'Reset mock'
    reset.disabled = !variableSandbox.has(entry.name)
    reset.addEventListener('click', () => { variableSandbox.reset(entry.name); refreshSandbox() })
    if (compact) {
      detail.append(reset)
      if (definition.type === 'switch' || definition.type === 'slider') {
        const valueLabel = document.createElement('span')
        valueLabel.className = 'workshop-mock-current'
        valueLabel.textContent = described.display
        label.append(valueLabel)
      }
    } else detail.append(resolved, reset)
  }

  function appendDefinitionDetail(container: HTMLElement, entry: VariableIndexEntry): void {
    const primary = entry.definitions[0]
    if (!primary) return
    const detail = document.createElement('div')
    detail.className = 'workshop-variable-detail'

    const heading = document.createElement('div')
    heading.className = 'workshop-detail-heading'
    heading.textContent = primary.definition.label || entry.name
    detail.append(heading)

    const macroRow = document.createElement('div')
    macroRow.className = 'workshop-detail-macro-row'
    const macro = document.createElement('span')
    macro.className = 'workshop-code'
    macro.textContent = entry.macro
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.className = 'workshop-copy'
    copy.textContent = 'Copy'
    copy.addEventListener('click', (event) => {
      event.stopPropagation()
      void copyText(entry.macro).then(() => {
        copy.textContent = 'Copied'
        setTimeout(() => { if (!destroyed) copy.textContent = 'Copy' }, 900)
      })
    })
    macroRow.append(macro, copy)
    detail.append(macroRow)

    const grid = document.createElement('div')
    grid.className = 'workshop-detail-grid'
    const pairs: Array<[string, string]> = [
      ['Type', formatDefinitionType(primary.definition)],
      ['Default', formatDefault(primary.definition)],
      ['Current', primary.displayValue],
      ['Resolves', primary.resolvedValue || 'Empty'],
    ]
    if (primary.definition.type === 'select' || primary.definition.type === 'multiselect') {
      pairs.push(['Options', primary.definition.options
        .map((option) => option.label === option.value ? option.label : `${option.label} → ${option.value}`)
        .join('\n') || 'None'])
    } else if (primary.definition.type === 'number' || primary.definition.type === 'slider') {
      const range = [
        primary.definition.min !== undefined ? `min ${primary.definition.min}` : null,
        primary.definition.max !== undefined ? `max ${primary.definition.max}` : null,
        primary.definition.step !== undefined ? `step ${primary.definition.step}` : null,
      ].filter(Boolean).join(' · ')
      if (range) pairs.push(['Range', range])
    }
    for (const [key, value] of pairs) {
      const k = document.createElement('div')
      k.className = 'workshop-detail-key'
      k.textContent = key
      const v = document.createElement('div')
      v.className = 'workshop-detail-value'
      v.textContent = value
      grid.append(k, v)
    }
    detail.append(grid)
    if (!sandboxFormMode) appendSandboxControl(detail, entry)
    else {
      const values = variableSandbox.overlay(effectiveValue().blocks, effectiveValue().promptVariableValues)
      const mockValue = values[primary.blockId]?.[entry.name] ?? primary.storedValue
      const summary = document.createElement('div')
      summary.className = 'workshop-description'
      summary.textContent = `Preview value: ${describePromptVariableValue(primary.definition, mockValue).display}`
      detail.append(summary)
    }

    if (primary.definition.description) {
      const description = document.createElement('div')
      description.className = 'workshop-description'
      description.textContent = primary.definition.description
      detail.append(description)
    }

    const ownerLabel = document.createElement('div')
    ownerLabel.className = 'workshop-section-label'
    ownerLabel.textContent = entry.definitions.length > 1 ? 'DEFINED BY' : 'DEFINED IN'
    detail.append(ownerLabel)
    for (const definition of entry.definitions) {
      const jump = document.createElement('button')
      jump.type = 'button'
      jump.className = 'workshop-link-button'
      jump.textContent = definition.blockName
      jump.addEventListener('click', () => { void requestSelectedBlock(definition.blockId) })
      detail.append(jump)
    }

    const refsLabel = document.createElement('div')
    refsLabel.className = 'workshop-section-label'
    refsLabel.textContent = `REFERENCED BY · ${entry.references.reduce((sum, ref) => sum + ref.count, 0)}×`
    detail.append(refsLabel)
    if (entry.references.length === 0) {
      const none = document.createElement('div')
      none.className = 'workshop-description'
      none.textContent = 'No prompt content currently references this variable.'
      detail.append(none)
    } else {
      for (const reference of entry.references) {
        const jump = document.createElement('button')
        jump.type = 'button'
        jump.className = 'workshop-link-button'
        jump.textContent = `${reference.blockName} · ${reference.count}×`
        jump.title = reference.macros.join('\n')
        jump.addEventListener('click', () => { void requestSelectedBlock(reference.blockId) })
        detail.append(jump)
      }
    }

    container.append(detail)
  }

  function scheduleDraftPresentation(): void {
    if (presentationTimer !== null) return
    presentationTimer = setTimeout(() => {
      presentationTimer = null
      if (destroyed) return
      renderPrompts(); renderVariables()
      agentWorkspace?.refresh()
      if (!referenceView.element.hidden) referenceView.refreshComparison()
    }, 100)
  }

  function refreshLocalDrafts(): void {
    if (destroyed || !root.isConnected) return
    if (!retainEditorDrafts(['primary', 'secondary'])) return
    recomputeDerived()
    presetName.textContent = pendingRestore?.preset.name ?? latestPresetName
    editor.update({ value: localValue(), selectedBlockId })
    secondaryEditor.update({ value: localValue(), selectedBlockId: secondaryBlockId })
    renderPrompts()
    renderVariables()
    setDraftStatus()
    schedulePreview()
    scheduleNativeDecoration()
    agentWorkspace?.refresh()
    referenceView.refreshComparison()
  }

  function discardLocalDrafts(): void {
    structureDraftsPending = false
    findReplacePending = false
    issueReview.clear()
    pendingRestore = null
    agentDraftsPending = false
    primaryDraftValue = null
    secondaryDraftValue = null
    if (!baseBlocks().some(block => block.id === selectedBlockId)) selectedBlockId = null
    if (!baseBlocks().some(block => block.id === secondaryBlockId)) secondaryBlockId = null
    editor.destroy()
    secondaryEditor.destroy()
    primaryEditorBase = baseBlocks()
    secondaryEditorBase = baseBlocks()
    editor = mountEditorLane('primary')
    secondaryEditor = mountEditorLane('secondary')
    root.querySelector<HTMLElement>('[data-role="draft-notice"]')!.hidden = true
    root.classList.remove('has-draft-error')
    renderEditorVisibility()
    refreshLocalDrafts()
  }

  async function applyLocalDrafts(): Promise<string | null> {
    if (applyingDrafts) return 'A batch is already being applied.'
    if (agentWorkspace?.busy) return 'Stop the agent or wait for it to finish before Apply.'
    if (agentWorkspace || agentDraftsPending) {
      const confirmed = await confirmAgentApply(activeReviewSurface ?? root)
      if (!confirmed || destroyed) return 'Apply cancelled. Drafts remain local.'
      if (applyingDrafts || agentWorkspace?.busy) return 'The workspace changed during confirmation. Try Apply again.'
    }
    if (!retainEditorDrafts(['primary', 'secondary'])) return 'A prompt draft has an ambiguous identity.'
    if (issueReview.size === 0 && !pendingRestore) { refreshLocalDrafts(); return null }
    const host = ctx.ui.presetEditor.getState()
    if (!host.open || !host.preset || host.presetId !== sessionPresetId) return 'The active preset changed. Reopen Workshop.'
    let applied = false
    let conflict: string | null = null
    applyingDrafts = true
    root.inert = true
    root.setAttribute('aria-busy', 'true')
    if (activeReviewSurface) { activeReviewSurface.inert = true; activeReviewSurface.setAttribute('aria-busy', 'true') }
    setDraftStatus()
    statusCopy.textContent = 'Creating pre-Apply backup…'
    const reviewNotice = activeReviewSurface?.querySelector<HTMLElement>('[data-review="notice"]')
    if (reviewNotice) reviewNotice.textContent = 'Creating pre-Apply backup…'
    try {
      // Persist the exact pre-write snapshot before allowing the host mutation.
      await requestBackup({ type: 'workshop:backup-create', preset: host.preset, kind: findReplacePending ? 'before-find-replace' : 'before-apply' })
      if (destroyed) return 'Workshop closed before Apply.'
      ctx.ui.presetEditor.updatePreset((latest: SpindlePresetEditorDraft) => {
        if (presetFingerprint(latest) !== presetFingerprint(host.preset!)) { conflict = 'preset'; return latest }
        const restored = pendingRestore ? pendingRestore.apply(latest) : latest
        if (!restored) { conflict = 'preset restore'; return latest }
        const result = issueReview.apply(restored.blocks)
        if (!result.ok) { conflict = result.conflict; return latest }
        applied = true
        return { ...restored, blocks: result.blocks }
      })
      if (!applied) return `Prompt ${conflict} changed or disappeared outside Workshop. Your local drafts are retained. Discard drafts to restart from the latest preset.`
      issueReview.clear()
      structureDraftsPending = false
      findReplacePending = false
      pendingRestore = null
      agentDraftsPending = false
      agentBaseline = agentWorkspace ? presetFingerprint(ctx.ui.presetEditor.getState().preset!) : null
      agentHostChanged = false
      await ctx.ui.presetEditor.flush()
      return null
    } catch (error) {
      return applied ? 'Applied to the preset draft, but persistence failed. Retry saving the preset.' : `${error instanceof Error ? error.message : 'Could not create a backup or apply the draft batch.'} Local edits are retained.`
    } finally {
      applyingDrafts = false
      root.inert = false
      root.removeAttribute('aria-busy')
      if (activeReviewSurface) { activeReviewSurface.inert = false; activeReviewSurface.removeAttribute('aria-busy') }
      refreshLocalDrafts()
    }
  }

  root.querySelector<HTMLButtonElement>('[data-action="apply-drafts"]')!.addEventListener('click', async () => {
    const error = await applyLocalDrafts()
    if (destroyed) return
    const notice = root.querySelector<HTMLElement>('[data-role="draft-notice"]')!
    notice.textContent = error ?? ''
    notice.hidden = !error
    root.classList.toggle('has-draft-error', Boolean(error))
    if (error) root.querySelector<HTMLButtonElement>('[data-action="apply-drafts"]')!.focus()
    else root.focus({ preventScroll: true })
  })
  root.querySelector<HTMLButtonElement>('[data-action="discard-drafts"]')!.addEventListener('click', async () => {
    const result = await ctx.ui.showConfirm({ title: 'Discard local drafts?', message: 'Discard all unsynced prompt edits and return to the current preset?', variant: 'warning', confirmLabel: 'Discard drafts' })
    if (!result.confirmed || destroyed || applyingDrafts) return
    discardLocalDrafts()
  })

  const backupRequests = new Map<string, { resolve: (response: WorkshopBackupResponse) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>()
  cleanups.push(ctx.onBackendMessage((payload) => {
    if (!isWorkshopBackupResponse(payload)) return
    const pending = backupRequests.get(payload.requestId)
    if (!pending) return
    clearTimeout(pending.timer)
    backupRequests.delete(payload.requestId)
    if (payload.error) pending.reject(new Error(payload.error))
    else pending.resolve(payload)
  }))
  cleanups.push(() => {
    for (const pending of backupRequests.values()) { clearTimeout(pending.timer); pending.reject(new Error('Workshop closed.')) }
    backupRequests.clear()
  })
  function requestBackup(request: WorkshopBackupCommand): Promise<WorkshopBackupResponse> {
    const requestId = uniqueRequestId(++previewSequence)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { backupRequests.delete(requestId); reject(new Error('Backup storage timed out.')) }, 30000)
      backupRequests.set(requestId, { resolve, reject, timer })
      try { ctx.sendToBackend({ ...request, requestId }) }
      catch { clearTimeout(timer); backupRequests.delete(requestId); reject(new Error('Could not reach backup storage.')) }
    })
  }
  let backupSettings: BackupSettings = { ...DEFAULT_BACKUP_SETTINGS }
  let backupSettingsRevision = 0
  let automaticBackupError = ''
  let refreshBackupPanel: (() => void) | null = null
  const automaticBackups = new AutomaticBackups(async () => {
    if (destroyed || applyingDrafts) return
    await requestBackup({ type: 'workshop:backup-create', preset: currentBackupSnapshot(), kind: 'automatic' })
    setAutomaticBackupError(''); refreshBackupPanel?.()
  }, error => {
    setAutomaticBackupError(error instanceof Error ? error.message : 'Automatic backup failed.')
    statusCopy.textContent = 'Automatic backup failed. Open Preset backups for details.'
    refreshBackupPanel?.()
  })
  cleanups.push(() => automaticBackups.destroy())
  function setAutomaticBackupError(error: string): void {
    automaticBackupError = error
    if (!error) setDraftStatus()
    const launcher = root.querySelector<HTMLButtonElement>('[data-action="backups"]')!
    launcher.toggleAttribute('data-backup-error', !!error)
    launcher.title = error ? 'Automatic backup failed. Open Preset backups for details.' : 'Preset backups'
    root.querySelector('[data-role="automatic-backup-notice"]')!.textContent = error ? 'Automatic backup failed. Open Preset backups for details.' : ''
  }
  function configureBackups(settings: BackupSettings): void {
    const changed = backupSettings.automatic !== settings.automatic || backupSettings.intervalMinutes !== settings.intervalMinutes
    backupSettings = { ...settings }; if (changed) automaticBackups.configure(settings)
  }
  const agentButton = root.querySelector<HTMLButtonElement>('[data-action="agent"]')!
  const previewHome = previewElement.parentElement!
  const previewNext = previewElement.nextSibling
  async function leaveAgent(): Promise<void> {
    const workspace = agentWorkspace
    if (!workspace) return
    const choice = await workspace.confirmLeave()
    if (!choice || destroyed || agentWorkspace !== workspace) { if (!destroyed) agentButton.focus(); return }
    agentWorkspace = null
    workspace.cancel()
    previewHome.insertBefore(previewElement, previewNext)
    previewHome.insertBefore(previewResizer, previewElement)
    workspace.destroy()
    root.classList.remove('agent-mode')
    root.classList.toggle('preview-split', previewSplit)
    refreshRailButtons(); renderPrompts(); renderVariables()
    agentButton.textContent = 'Agent'
    agentButton.setAttribute('aria-pressed', 'false')
    if (choice === 'discard') discardLocalDrafts()
    else refreshLocalDrafts()
    agentButton.focus({ preventScroll: true })
  }
  agentButton.addEventListener('click', () => {
    if (applyingDrafts || destroyed) return
    if (agentWorkspace) { void leaveAgent(); return }
    if (closeIssueReview || closeBackups || !retainEditorDrafts(['primary', 'secondary'])) return
    closeMobileRails()
    const host = ctx.ui.presetEditor.getState().preset
    if (!host) return
    const existing = issueReview.apply(pendingRestore?.preset.blocks ?? host.blocks)
    if (!existing.ok || (pendingRestore && !pendingRestore.matches(host))) {
      const notice = root.querySelector<HTMLElement>('[data-role="draft-notice"]')!
      notice.textContent = 'Existing local drafts conflict with the host preset. Resolve or discard them before entering agent mode.'
      notice.hidden = false; root.classList.add('has-draft-error'); return
    }
    agentBaseline = presetFingerprint(host)
    agentHostChanged = false
    const workspace = new AgentWorkspace(ctx, {
      snapshot: currentBackupSnapshot,
      blocks: () => localValue().blocks,
      editContent: (id, content) => {
        if (destroyed || applyingDrafts) throw Error('Workshop is unavailable for edits.')
        if (agentHostChanged) throw Error('The host preset changed during agent mode. Changes were not staged; leave and reopen agent mode.')
        const block = localValue().blocks.find(block => block.id === id)
        if (!block || block.isLocked || !issueReview.stage(baseBlocks(), [{ ...block, content }], id)) throw Error('This prompt cannot be edited.')
        agentDraftsPending = issueReview.size > 0 || pendingRestore !== null
        recomputeDerived(); setDraftStatus(); scheduleDraftPresentation(); schedulePreview()
      },
      navigation: root.querySelector<HTMLElement>('.workshop-rail.left')!,
      initialBlockId: selectedBlockId,
      onSelection: (id, reveal) => {
        if (reveal && id) {
          promptQuery = ''; promptSearch.value = ''
          const category = computePromptGroups(effectiveValue().blocks).find(group => group.children.some(block => block.id === id))?.categoryBlock
          if (category) collapsedCategories.delete(category.id)
        }
        renderPrompts()
        if (reveal && id) {
          const row = Array.from(promptList.querySelectorAll<HTMLElement>('[data-block-id]')).find(row => row.dataset.blockId === id)
          if (row && row.offsetParent !== null) {
            const bounds = row.getBoundingClientRect(), viewport = promptList.getBoundingClientRect()
            if (bounds.top < viewport.top) promptList.scrollTop -= viewport.top - bounds.top
            else if (bounds.bottom > viewport.bottom) promptList.scrollTop += bounds.bottom - viewport.bottom
          }
        }
      },
      context: () => ({ values: structuredClone(canonicalValue.promptVariableValues), mocks: variableSandbox.overlay(effectiveValue().blocks, canonicalValue.promptVariableValues), preview: structuredClone(previewResult), changes: [...issueReview.blockIds, ...(pendingRestore ? ['Whole preset draft'] : [])] }),
      stage: (preset, baseline) => {
        if (destroyed || applyingDrafts) throw Error('Workshop is unavailable for edits.')
        const latest = ctx.ui.presetEditor.getState().preset
        if (!latest || latest.id !== sessionPresetId || (agentBaseline !== null && presetFingerprint(latest) !== agentBaseline)) throw Error('The host preset changed during agent mode. Changes were not staged; leave and reopen agent mode.')
        if (presetFingerprint(currentBackupSnapshot()) !== baseline) throw Error('Local drafts changed during the run. Generated edits were not staged; run again against the current draft.')
        if (preset.id !== latest.id) throw Error('Agent result targets another preset.')
        if (!issueReview.apply(pendingRestore?.preset.blocks ?? latest.blocks).ok) throw Error('Existing prompt drafts conflict with the host; generated changes were not staged.')
        // Preserve the original host conflict baseline when editing an existing restore.
        if (pendingRestore && !pendingRestore.matches(latest)) throw Error('An earlier preset draft conflicts with the host. Discard or resolve it first.')
        pendingRestore = new PresetRestoreDraft(latest, preset)
        issueReview.clear()
        primaryDraftValue = null; secondaryDraftValue = null
        agentDraftsPending = true
        if (!baseBlocks().some(block => block.id === selectedBlockId)) selectedBlockId = null
        if (!baseBlocks().some(block => block.id === secondaryBlockId)) secondaryBlockId = null
        primaryEditorBase = baseBlocks(); secondaryEditorBase = baseBlocks()
        renderEditorVisibility()
        refreshLocalDrafts()
      },
    })
    agentWorkspace = workspace
    root.classList.add('agent-mode')
    root.classList.remove('preview-split')
    root.append(workspace.element)
    workspace.element.append(previewResizer, previewElement)
    if (!previewCollapsed) previewCollapseButton.click()
    agentButton.textContent = 'Leave agent'
    agentButton.setAttribute('aria-pressed', 'true')
    renderPrompts()
    workspace.element.querySelector<HTMLButtonElement>('[data-agent="prompts"]')?.focus()
  })

  function currentBackupSnapshot(): SpindlePresetEditorDraft {
    if (!retainEditorDrafts(['primary', 'secondary'])) throw new Error('Save or discard the ambiguous prompt draft first.')
    const host = ctx.ui.presetEditor.getState()
    if (!host.preset || host.presetId !== sessionPresetId) throw new Error('The active preset changed.')
    return { ...structuredClone(pendingRestore?.preset ?? host.preset), blocks: structuredClone(localValue().blocks) }
  }
  function openBackups(): void {
    if (destroyed || closeBackups || closeIssueReview || applyingDrafts) return
    const panel = ctx.ui.showModal({ title: 'Preset backups', width: window.innerWidth, maxHeight: window.innerHeight, persistent: true })
    const surface = panel.root
    const restoreChrome = installFullscreenModalChrome(surface)
    surface.className = 'workshop-review workshop-backups'
    const settingsId = `backup-settings-${uuid()}`
    surface.innerHTML = `<header class="workshop-review-header"><div class="workshop-review-brand">${ICONS.backups}<div><h2>Preset backups</h2><span class="workshop-review-caption"></span></div></div><button type="button" class="workshop-review-button" data-backup="close">${ICONS.close}<span>Close</span></button></header><section class="workshop-review-issue" aria-label="Backup retention"><h3>One week of recovery</h3><p>Snapshots before Apply, manual snapshots, and optional timed backups of local work. Restore stays local until Apply.</p><p>Includes prompt blocks, variable definitions and preset settings. Lumi keeps live variable selections; preview mocks are excluded.</p><p>Stored in Workshop’s transient storage under storage/&lt;preset-name&gt;/backups/. Filenames use UTC date and time. Backups expire after seven days, including across restarts. A count limit can remove older backups sooner.</p><p data-backup="timing"></p></section><div class="workshop-backup-list"><form class="workshop-backup-settings" id="${settingsId}" aria-label="Backup settings" hidden><h3>Backup settings</h3><label class="workshop-backup-switch"><input type="checkbox" role="switch" data-backup="automatic">Automatic timed backups</label><label>Interval in minutes<input type="number" data-backup="interval" min="1" max="1440" step="1" required></label><label>Maximum backups to keep<input type="number" data-backup="keep" min="0" max="10000" step="1" required></label><p>Per preset. Timed backups run while Workshop is open, include unsynced edits, and skip unchanged snapshots. Closing Workshop stops the timer. Use 0 for no count limit. Saving a smaller limit removes the oldest backups now, including manual and pre-Apply snapshots, across this preset’s previous names. Seven-day expiry still applies.</p><div class="workshop-review-controls"><button type="submit" class="workshop-review-button primary" data-backup="save-settings">Save settings</button><button type="button" class="workshop-review-button" data-backup="cancel-settings">Cancel settings</button></div></form><div data-backup="list" aria-label="Available backups"></div></div><footer class="workshop-review-footer"><div class="workshop-review-controls"><button type="button" class="workshop-review-button primary" data-backup="create">${ICONS.backups}<span>Create backup</span></button><button type="button" class="workshop-review-button" data-backup="refresh">${ICONS.refresh}<span>Refresh</span></button><button type="button" class="workshop-review-button" data-backup="settings" aria-controls="${settingsId}" aria-expanded="false">Settings</button></div><span class="workshop-review-notice" data-backup="notice" role="status"></span></footer>`
    surface.querySelector('.workshop-review-caption')!.textContent = latestPresetName
    const list = surface.querySelector<HTMLElement>('[data-backup="list"]')!
    const notice = surface.querySelector<HTMLElement>('[data-backup="notice"]')!
    const settingsForm = surface.querySelector<HTMLFormElement>('.workshop-backup-settings')!
    const settingsButton = surface.querySelector<HTMLButtonElement>('[data-backup="settings"]')!
    const field = (name: string) => settingsForm.querySelector<HTMLInputElement>(`[data-backup="${name}"]`)!
    const paintSettings = () => {
      field('automatic').checked = backupSettings.automatic
      field('interval').value = String(backupSettings.intervalMinutes)
      field('keep').value = String(backupSettings.keep)
    }
    const timing = () => { surface.querySelector('[data-backup="timing"]')!.textContent = `${backupSettings.automatic ? `Timed backups every ${backupSettings.intervalMinutes} minutes while Workshop is open.` : 'Timed backups are off.'} ${backupSettings.keep ? `Keep newest ${backupSettings.keep} backups.` : 'No count limit.'}${automaticBackupError ? ` Last automatic backup failed: ${automaticBackupError}` : ''}` }
    let settingsFocusPending = false
    const showSettings = (show: boolean) => {
      if (show) paintSettings()
      settingsForm.hidden = !show; settingsButton.setAttribute('aria-expanded', String(show))
      if (show) field('automatic').focus(); else if (busy) settingsFocusPending = true; else settingsButton.focus()
    }
    let closed = false
    let busy = false
    const setBusy = (next: boolean) => {
      busy = next
      for (const button of surface.querySelectorAll<HTMLButtonElement>('button')) if (button.dataset.backup !== 'close') button.disabled = next
      for (const input of settingsForm.querySelectorAll('input')) input.disabled = next
      notice.textContent = next ? 'Working with backup storage…' : ''
      if (!next && settingsFocusPending) { settingsFocusPending = false; settingsButton.focus() }
    }
    const run = async (action: () => Promise<void>) => {
      if (closed || busy) return
      setBusy(true)
      let message = ''
      try { await action() } catch (error) { message = error instanceof Error ? error.message : 'Backup operation failed.' }
      finally { if (!closed) { setBusy(false); notice.textContent = message || 'Ready. Restoring stages changes locally; Apply syncs them.' } }
    }
    const load = async () => {
      const response = await requestBackup({ type: 'workshop:backup-list', presetId: sessionPresetId })
      timing()
      if (closed) return
      list.replaceChildren()
      if (!response.backups?.length) { const empty = document.createElement('p'); empty.textContent = 'No backups yet. Create one now, or Apply a draft batch to save its previous state automatically.'; list.append(empty) }
      for (const backup of response.backups ?? []) {
        const row = document.createElement('article')
        row.className = 'workshop-backup-row'
        const info = document.createElement('div')
        const title = document.createElement('h3')
        title.textContent = new Date(backup.createdAt).toLocaleString()
        const copy = document.createElement('p')
        copy.textContent = `${backup.kind === 'manual' ? 'Manual · local work' : backup.kind === 'automatic' ? 'Timed · local work' : backup.kind === 'before-find-replace' ? 'Before Find and Replace' : 'Before Apply'} · ${backup.blockCount} prompts · expires ${new Date(backup.expiresAt).toLocaleString()}`
        const path = document.createElement('code')
        path.textContent = backup.path
        info.append(title, copy, path)
        const restore = document.createElement('button')
        restore.type = 'button'
        restore.className = 'workshop-review-button'
        restore.innerHTML = `${ICONS.undo}<span>Restore locally</span>`
        restore.setAttribute('aria-label', `Restore locally, backup from ${title.textContent}, ${backup.path.split('/').pop()}`)
        restore.disabled = busy
        restore.addEventListener('click', () => { void run(async () => {
          const response = await requestBackup({ type: 'workshop:backup-read', presetId: sessionPresetId, path: backup.path })
          if (closed || !response.backup) throw new Error('Backup is unavailable.')
          const host = ctx.ui.presetEditor.getState().preset
          if (!host || host.id !== sessionPresetId) throw new Error('The active preset changed.')
          // Protect the current local work before replacing the staged batch.
          await requestBackup({ type: 'workshop:backup-create', preset: currentBackupSnapshot(), kind: 'manual' })
          if (closed) return
          const latest = ctx.ui.presetEditor.getState().preset
          if (!latest || presetFingerprint(latest) !== presetFingerprint(host)) throw new Error('The preset changed while loading. Refresh and try again.')
          issueReview.clear()
          primaryDraftValue = null
          secondaryDraftValue = null
          structureDraftsPending = false
          pendingRestore = new PresetRestoreDraft(latest, response.backup.preset)
          if (!baseBlocks().some(block => block.id === selectedBlockId)) selectedBlockId = null
          if (!baseBlocks().some(block => block.id === secondaryBlockId)) secondaryBlockId = null
          editor.destroy(); secondaryEditor.destroy()
          primaryEditorBase = baseBlocks(); secondaryEditorBase = baseBlocks()
          editor = mountEditorLane('primary'); secondaryEditor = mountEditorLane('secondary')
          recomputeDerived(); renderEditorVisibility(); refreshLocalDrafts()
          finish()
        }) })
        row.append(info, restore); list.append(row)
      }
    }
    const finish = () => {
      if (closed) return
      closed = true; closeBackups = null; refreshBackupPanel = null
      restoreChrome(); unsubscribe(); panel.dismiss()
      if (!destroyed) root.querySelector<HTMLButtonElement>('[data-action="backups"]')!.focus()
    }
    const unsubscribe = panel.onDismiss(finish)
    closeBackups = finish
    surface.querySelector<HTMLButtonElement>('[data-backup="close"]')!.addEventListener('click', finish)
    surface.querySelector<HTMLButtonElement>('[data-backup="refresh"]')!.addEventListener('click', () => { void run(load) })
    surface.querySelector<HTMLButtonElement>('[data-backup="create"]')!.addEventListener('click', () => { void run(async () => {
      await requestBackup({ type: 'workshop:backup-create', preset: currentBackupSnapshot(), kind: 'manual' }); await load(); refreshLocalDrafts()
    }) })
    settingsButton.addEventListener('click', () => showSettings(settingsForm.hidden))
    surface.querySelector<HTMLButtonElement>('[data-backup="cancel-settings"]')!.addEventListener('click', () => showSettings(false))
    settingsForm.addEventListener('submit', event => {
      event.preventDefault()
      const settings: BackupSettings = { automatic: field('automatic').checked, intervalMinutes: Number(field('interval').value), keep: Number(field('keep').value) }
      if (!isBackupSettings(settings)) { notice.textContent = 'Use an interval of 1–1440 minutes and a count of 0–10000.'; return }
      void run(async () => {
        ++backupSettingsRevision
        const response = await requestBackup({ type: 'workshop:backup-settings', presetId: sessionPresetId, settings })
        if (destroyed) return
        if (!response.settings) throw Error('Backup settings were not saved.')
        configureBackups(response.settings); setAutomaticBackupError('')
        if (closed) return
        await load(); showSettings(false)
      })
    })
    refreshBackupPanel = () => { void run(load) }
    surface.querySelector<HTMLButtonElement>('[data-backup="close"]')!.focus()
    void run(async () => {
      const revision = backupSettingsRevision
      const response = await requestBackup({ type: 'workshop:backup-settings', presetId: sessionPresetId })
      if (!closed && !destroyed && revision === backupSettingsRevision && response.settings) configureBackups(response.settings)
      await load()
    })
  }
  root.querySelector<HTMLButtonElement>('[data-action="backups"]')!.addEventListener('click', openBackups)
  root.querySelector<HTMLButtonElement>('[data-action="manage-prompts"]')!.addEventListener('click', () => {
    if (closePromptManager || destroyed || applyingDrafts || agentWorkspace || closeIssueReview || closeBackups) return
    const notice = root.querySelector<HTMLElement>('[data-role="draft-notice"]')!
    try {
      const initial = currentBackupSnapshot()
      const host = ctx.ui.presetEditor.getState().preset!
      if ((pendingRestore && !pendingRestore.matches(host)) || !issueReview.apply(baseBlocks()).ok) throw Error('Local drafts conflict with the host preset. Resolve or discard them before managing prompts.')
      const hostBaseline = presetFingerprint(host), localBaseline = presetFingerprint(initial)
      closePromptManager = openPromptManager(root, initial.blocks, (blocks, createdId) => {
        try {
          if (destroyed || applyingDrafts || agentWorkspace) return 'Workshop is busy. Try again after the current action finishes.'
          const latest = ctx.ui.presetEditor.getState().preset
          if (!latest || presetFingerprint(latest) !== hostBaseline || presetFingerprint(currentBackupSnapshot()) !== localBaseline) return 'The preset or local drafts changed while this dialog was open. Cancel and reopen Manage prompts; your existing Workshop edits are retained.'
          if ((pendingRestore && !pendingRestore.matches(latest)) || !issueReview.apply(baseBlocks()).ok) return 'Local drafts conflict with the host preset. Cancel and resolve them first.'
          pendingRestore = new PresetRestoreDraft(latest, { ...initial, blocks })
          structureDraftsPending = true
          issueReview.clear()
          primaryDraftValue = null; secondaryDraftValue = null
          if (createdId) { selectedBlockId = createdId; promptQuery = ''; promptSearch.value = '' }
          if (!blocks.some(block => block.id === selectedBlockId)) selectedBlockId = null
          if (!blocks.some(block => block.id === secondaryBlockId) || selectedBlockId === secondaryBlockId) secondaryBlockId = null
          if (selectedBlockId) for (const group of computePromptGroups(blocks)) {
            if (group.children.some(block => block.id === selectedBlockId) && group.categoryBlock) collapsedCategories.delete(group.categoryBlock.id)
          }
          editor.destroy(); secondaryEditor.destroy()
          primaryEditorBase = baseBlocks(); secondaryEditorBase = baseBlocks()
          editor = mountEditorLane('primary'); secondaryEditor = mountEditorLane('secondary')
          recomputeDerived(); renderEditorVisibility(); refreshLocalDrafts()
          return null
        } catch (error) { return error instanceof Error ? error.message : 'Could not retain prompt list changes.' }
      }, () => { closePromptManager = null })
      setDraftStatus()
    } catch (error) {
      notice.textContent = error instanceof Error ? error.message : 'Could not open Manage prompts.'
      notice.hidden = false; root.classList.add('has-draft-error')
    }
  })
  cleanups.push(() => closePromptManager?.())
  root.querySelector<HTMLButtonElement>('[data-action="find-replace"]')!.addEventListener('click', () => {
    if (closeFindReplace || destroyed || applyingDrafts || agentWorkspace) return
    closeFindReplace = openFindReplace(root, () => localValue().blocks, (changes) => {
      if (destroyed || applyingDrafts) return 'Workshop is busy. Try again after Apply finishes.'
      const current = localValue().blocks
      if (changes.some(change => {
        const matches = current.filter(block => block.id === change.before.id)
        return matches.length !== 1 || JSON.stringify(matches[0]) !== JSON.stringify(change.before)
          || baseBlocks().filter(block => block.id === change.before.id).length !== 1
      })) return 'A matching prompt changed. Refresh the preview before replacing.'
      for (const change of changes) issueReview.stage(baseBlocks(), [change.after], change.before.id)
      findReplacePending = true
      refreshLocalDrafts()
      return null
    }, () => { closeFindReplace = null })
  })
  cleanups.push(() => closeFindReplace?.())

  function openIssueReview(): void {
    if (destroyed || closeIssueReview) return
    // The review owns an independent editor and only writes on its final Apply.
    const reviewModal = ctx.ui.showModal({ title: 'Review issues', width: window.innerWidth, maxHeight: window.innerHeight, persistent: true })
    const returnFocus = root.querySelector<HTMLElement>('[data-action="review-issues"]')
    const surface = reviewModal.root
    activeReviewSurface = surface
    const restoreChrome = installFullscreenModalChrome(surface)
    surface.className = 'workshop-review'
    surface.innerHTML = `<header class="workshop-review-header"><div class="workshop-review-brand">${ICONS.review}<div><h2>Review issues</h2><span class="workshop-review-caption">Preset diagnostics</span></div></div><span class="workshop-review-progress" data-review="position"></span><button type="button" class="workshop-review-button" data-review="close">${ICONS.close}<span>Close</span></button></header>
      <section class="workshop-review-issue" aria-label="Current issue"><div class="workshop-review-issue-head"><span class="workshop-review-eyebrow">${ICONS.warning}Current issue</span><span class="workshop-review-state" data-review="state" role="status"></span></div><h3 data-review="title"></h3><div class="workshop-review-prompt">${ICONS.pencil}<span data-review="prompt"></span></div><p data-review="message"></p></section>
      <section class="workshop-review-editor" data-review="editor" aria-label="Prompt editor"></section>
      <footer class="workshop-review-footer"><nav aria-label="Issue navigation"><span class="workshop-review-eyebrow">Review queue</span><div class="workshop-review-controls"><button class="workshop-review-button" type="button" data-review="previous">${ICONS.left}<span>Previous</span></button><button class="workshop-review-button" type="button" data-review="next"><span>Next</span>${ICONS.right}</button><button class="workshop-review-button" type="button" data-review="recheck">${ICONS.refresh}<span>Recheck</span></button></div></nav><div class="workshop-review-drafts" role="group" aria-label="Local drafts"><span class="workshop-review-eyebrow" data-review="drafts">No unsynced drafts</span><div class="workshop-review-controls"><button class="workshop-review-button" type="button" data-review="discard">${ICONS.undo}<span>Discard drafts</span></button><button class="workshop-review-button primary" type="button" data-review="apply">${ICONS.check}<span>Apply</span></button></div></div><span class="workshop-review-notice" data-review="notice">Save keeps edits local. Apply syncs your draft batch.</span></footer>`
    const el = (name: string) => surface.querySelector<HTMLElement>(`[data-review="${name}"]`)!
    const button = (name: string) => el(name) as HTMLButtonElement
    retainEditorDrafts(['primary', 'secondary'])
    let queue = buildReviewIssues(localValue().blocks, canonicalValue.promptVariableValues)
    let position = 0
    let transient: SpindleLoomBlockEditorValue | null = null
    let editorBase = baseBlocks()
    let error = ''
    let closed = false
    let applying = false
    let reviewEditor: SpindleLoomBlockEditorHandle | null = null
    const current = () => queue[position]
    const value = (): SpindleLoomBlockEditorValue => localValue()
    const editable = () => Boolean(current()?.editable && baseBlocks().filter((block) => block.id === current().blockId).length === 1)
    const retain = () => {
      if (transient && current() && !issueReview.stage(editorBase, transient.blocks, current().blockId)) error = 'This prompt no longer has a unique identity. Its edit could not be retained.'
      transient = null
    }
    const render = () => {
      const issue = current()
      const blocks = transient?.blocks ?? localValue().blocks
      const activeIssues = buildReviewIssues(blocks, canonicalValue.promptVariableValues)
      el('position').textContent = issue ? `${position + 1} / ${queue.length}` : '0 issues'
      el('title').textContent = issue?.title ?? 'No remaining issues'
      el('prompt').textContent = issue ? (blocks.find((block) => block.id === issue.blockId)?.name ?? issue.blockId) : ''
      el('message').textContent = issue?.message ?? 'Recheck to refresh the review queue, or Apply your local fixes.'
      el('state').textContent = issue ? (!editable() ? 'Editing unavailable: missing or ambiguous prompt identity.' : activeIssues.some((next) => next.key === issue.key) ? 'Still present' : 'Resolved locally') : ''
      el('drafts').textContent = structureDraftsPending ? 'Unsynced prompt list' : pendingRestore ? 'Unsynced preset restore' : issueReview.size ? `${issueReview.size} unsynced prompt${issueReview.size === 1 ? '' : 's'}` : 'No unsynced drafts'
      el('notice').textContent = error || 'Save keeps edits local. Apply syncs your draft batch.'
      if (error) el('notice').setAttribute('role', 'alert')
      else el('notice').removeAttribute('role')
      surface.querySelector('.workshop-review-issue')!.classList.toggle('is-resolved', Boolean(issue && !activeIssues.some((next) => next.key === issue.key)))
      el('notice').classList.toggle('workshop-review-error', Boolean(error))
      button('previous').disabled = position === 0
      button('next').disabled = position >= queue.length - 1
      button('apply').disabled = applying || (issueReview.size === 0 && !transient && !pendingRestore) || primaryDraftValue !== null || secondaryDraftValue !== null
      for (const action of ['previous', 'next', 'recheck', 'discard', 'close']) if (applying) button(action).disabled = true
      button('discard').disabled = issueReview.size === 0 && !transient && !pendingRestore
      if (primaryDraftValue || secondaryDraftValue) el('notice').textContent = 'Save or discard the open Workshop prompt drafts before applying review fixes.'
    }
    const load = () => {
      editorBase = baseBlocks()
      reviewEditor?.update({ value: value(), selectedBlockId: editable() ? current().blockId : null, readOnly: !editable() })
      el('editor').hidden = !editable()
      requestAnimationFrame(() => { if (!closed) decorateNativeMount(el('editor'), false) })
      render()
    }
    reviewEditor = ctx.components.mountLoomBlockEditor(el('editor'), {
      value: value(), selectedBlockId: editable() ? current().blockId : null, compact: false, readOnly: !editable(),
      onDraftChange: (next) => { if (closed) return; transient = next; render() },
      onChange: (next) => {
        if (closed || !current()) return
        if (!issueReview.stage(editorBase, next.blocks, current().blockId)) error = 'Could not retain an ambiguous prompt edit.'
        transient = null
        setDraftStatus()
        render()
      },
      onSelectedBlockChange: () => { if (!closed) load() },
    })
    const finish = () => {
      if (closed) return
      retain()
      closed = true
      closeIssueReview = null
      activeReviewSurface = null
      reviewEditor?.destroy()
      restoreChrome()
      unsubscribe()
      reviewModal.dismiss()
      if (!destroyed) {
        refreshLocalDrafts()
        const launcher = root.querySelector<HTMLElement>('[data-action="review-issues"]')
        if (launcher && !(launcher as HTMLButtonElement).disabled) launcher.focus()
        else if (returnFocus?.isConnected) returnFocus.focus()
        else root.focus()
      }
    }
    const unsubscribe = reviewModal.onDismiss(finish)
    closeIssueReview = finish
    button('close').addEventListener('click', finish)
    for (const [name, delta] of [['previous', -1], ['next', 1]] as const) button(name).addEventListener('click', () => {
      retain()
      position = Math.max(0, Math.min(queue.length - 1, position + delta))
      load()
      setDraftStatus()
    })
    button('recheck').addEventListener('click', () => {
      retain()
      queue = buildReviewIssues(localValue().blocks, canonicalValue.promptVariableValues)
      position = 0
      load()
      setDraftStatus()
    })
    button('discard').addEventListener('click', () => {
      transient = null
      discardLocalDrafts()
      error = ''
      queue = buildReviewIssues(canonicalValue.blocks, canonicalValue.promptVariableValues)
      position = 0
      // A fresh mount discards the native editor's currently held draft too.
      finish()
      openIssueReview()
    })
    button('apply').addEventListener('click', async () => {
      if (applying) return
      retain()
      applying = true
      render()
      error = await applyLocalDrafts() ?? ''
      applying = false
      if (closed || destroyed) return
      button('close').disabled = false
      button('recheck').disabled = false
      if (error) { render(); button('apply').focus(); return }
      queue = buildReviewIssues(canonicalValue.blocks, canonicalValue.promptVariableValues)
      position = 0
      load()
      setDraftStatus()
      renderVariables()
      button('recheck').focus()
    })
    load()
    button('close').focus()
  }

  function diagnosticCount(index: WorkshopVariableIndex): number {
    return index.missing.length
      + index.variables.filter((variable) => variable.duplicateDefinition || variable.unused).length
      + index.duplicateBlockIds.length
  }

  function renderDiagnostics(container: HTMLElement, index: WorkshopVariableIndex): void {
    const diagnostics = document.createElement('div')
    diagnostics.className = 'workshop-diagnostics'
    let count = 0

    for (const missing of index.missing) {
      count += 1
      const row = document.createElement('button')
      row.type = 'button'
      row.className = 'workshop-diagnostic-row'
      const title = document.createElement('span')
      title.className = 'workshop-diagnostic-title'
      title.textContent = `Unknown ${missing.macro}`
      const copy = document.createElement('span')
      copy.className = 'workshop-diagnostic-copy'
      copy.textContent = `Referenced by ${missing.references.map((ref) => ref.blockName).join(', ') || 'unknown block'}`
      row.append(title, copy)
      row.addEventListener('click', () => {
        const first = missing.references[0]
        if (first) void requestSelectedBlock(first.blockId)
      })
      diagnostics.append(row)
    }

    for (const entry of index.variables.filter((variable) => variable.duplicateDefinition || variable.unused)) {
      count += 1
      const row = document.createElement('button')
      row.type = 'button'
      row.className = 'workshop-diagnostic-row'
      const title = document.createElement('span')
      title.className = 'workshop-diagnostic-title'
      title.textContent = entry.duplicateDefinition ? `Duplicate ${entry.macro}` : `Unused ${entry.macro}`
      const copy = document.createElement('span')
      copy.className = 'workshop-diagnostic-copy'
      copy.textContent = entry.duplicateDefinition
        ? `Defined by ${entry.definitions.map((definition) => definition.blockName).join(', ')}`
        : `Defined in ${entry.definitions[0]?.blockName ?? 'unknown block'}`
      row.append(title, copy)
      row.addEventListener('click', () => {
        selectedVariableName = entry.name
        expandedVariablePane = 'detail'
        renderVariables()
        renderPrompts()
      })
      diagnostics.append(row)
    }

    for (const duplicateId of index.duplicateBlockIds) {
      count += 1
      const row = document.createElement('div')
      row.className = 'workshop-diagnostic-row'
      const title = document.createElement('span')
      title.className = 'workshop-diagnostic-title'
      title.textContent = `Duplicate block id: ${duplicateId}`
      const copy = document.createElement('span')
      copy.className = 'workshop-diagnostic-copy'
      copy.textContent = 'Workshop will refuse an ambiguous targeted write.'
      row.append(title, copy)
      diagnostics.append(row)
    }

    if (count === 0) {
      const clean = document.createElement('div')
      clean.className = 'workshop-description'
      clean.textContent = 'No obvious variable topology problems.'
      diagnostics.append(clean)
    }
    container.append(diagnostics)
  }

  function renderVariables(): void {
    if (agentWorkspace || (window.innerWidth <= MOBILE_BREAKPOINT ? !root.classList.contains('mobile-right-open') : root.classList.contains('right-collapsed'))) return
    for (const body of variableList.querySelectorAll<HTMLElement>('[data-variable-pane-body]')) {
      variablePaneScroll.set(body.dataset.variablePaneBody ?? '', body.scrollTop)
    }

    const index = variableIndex()
    const query = variableQuery.trim().toLowerCase()
    variableList.replaceChildren()
    variableCount.textContent = `${index.variables.length}`

    if (selectedVariableName && !index.byName.has(selectedVariableName)) selectedVariableName = null
    const selectedEntry = selectedVariableName ? index.byName.get(selectedVariableName) : undefined
    if (!selectedEntry && expandedVariablePane === 'detail') expandedVariablePane = null

    variableList.classList.toggle('has-selection', Boolean(selectedEntry))
    variableList.classList.toggle('has-expanded-pane', Boolean(expandedVariablePane))

    const makePane = (
      id: 'detail' | 'all' | 'diagnostics',
      title: string,
      count: number | string,
    ): { pane: HTMLElement; body: HTMLElement } => {
      const pane = document.createElement('section')
      pane.className = `workshop-variable-pane${expandedVariablePane === id ? ' expanded' : ''}`
      pane.dataset.variablePane = id
      const header = document.createElement('div')
      header.className = 'workshop-variable-pane-header'
      const heading = document.createElement('span')
      heading.className = 'workshop-variable-pane-title'
      heading.textContent = title
      const badge = document.createElement('span')
      badge.className = 'workshop-variable-pane-count'
      badge.textContent = String(count)
      const toggle = document.createElement('button')
      toggle.type = 'button'
      toggle.className = 'workshop-variable-pane-toggle'
      toggle.textContent = expandedVariablePane === id ? 'Show sections' : 'Show more'
      toggle.addEventListener('click', () => {
        expandedVariablePane = expandedVariablePane === id ? null : id
        renderVariables()
      })
      header.append(heading, badge)
      if (id === 'all') {
        const mode = document.createElement('button')
        mode.type = 'button'
        mode.className = 'workshop-variable-pane-toggle'
        mode.textContent = sandboxFormMode ? 'Variable map' : 'Mock values'
        mode.addEventListener('click', () => { sandboxFormMode = !sandboxFormMode; renderVariables() })
        header.append(mode)
      }
      if (id === 'diagnostics') {
        const review = document.createElement('button')
        review.type = 'button'
        review.dataset.action = 'review-issues'
        review.className = 'workshop-variable-pane-toggle'
        review.textContent = issueReview.size ? `Review issues (${issueReview.size} edits)` : 'Review issues'
        review.disabled = count === 0 && issueReview.size === 0
        review.addEventListener('click', openIssueReview)
        header.append(review)
      }
      header.append(toggle)
      const body = document.createElement('div')
      body.className = 'workshop-variable-pane-body'
      body.dataset.variablePaneBody = id
      pane.append(header, body)
      variableList.append(pane)
      return { pane, body }
    }

    if (selectedEntry) {
      const detailPane = makePane('detail', selectedEntry.definitions[0]?.definition.label || selectedEntry.name, 'Selected')
      appendDefinitionDetail(detailPane.body, selectedEntry)
    }

    const current = selectedBlock()
    const currentNames = current
      ? new Set([
          ...(current.variables ?? []).map((variable) => variable.name),
          ...parsePromptVariableReferences(current.content ?? '').map((reference) => reference.name),
        ])
      : new Set<string>()

    const visibleEntries = index.variables.filter((entry) => {
      const primary = entry.definitions[0]
      const haystack = [
        entry.name,
        entry.macro,
        primary?.definition.label ?? '',
        primary?.definition.description ?? '',
        ...entry.definitions.map((definition) => definition.blockName),
        ...entry.references.map((reference) => reference.blockName),
      ].join('\n').toLowerCase()
      return !query || haystack.includes(query)
    })

    const allPane = makePane('all', 'All variables', visibleEntries.length)
    if (sandboxFormMode) {
      const note = document.createElement('div')
      note.className = 'workshop-description workshop-mock-note'
      note.textContent = 'Mock values · preview only'
      allPane.body.append(note)
      const groups = new Map<string, VariableIndexEntry[]>()
      const visibleNames = new Set(visibleEntries.map((entry) => entry.name))
      for (const block of effectiveValue().blocks) {
        for (const definition of block.variables ?? []) {
          const entry = index.byName.get(definition.name)
          if (!entry || !visibleNames.has(entry.name) || entry.definitions[0]?.blockId !== block.id) continue
          const entries = groups.get(block.id) ?? []
          if (!entries.some((item) => item.name === entry.name)) entries.push(entry)
          groups.set(block.id, entries)
        }
      }
      for (const [blockId, entries] of groups) {
        const section = document.createElement('details')
        section.className = 'workshop-mock-group'
        section.dataset.variableGroup = blockId
        section.open = Boolean(query) || openVariableGroups.has(blockId)
        const summary = document.createElement('summary')
        const title = document.createElement('span')
        title.textContent = entries[0].definitions[0].blockName
        const count = document.createElement('span')
        count.className = 'workshop-variable-refcount'
        count.textContent = `${entries.length} variable${entries.length === 1 ? '' : 's'}`
        summary.append(title, count)
        section.append(summary)
        summary.addEventListener('click', () => {
          if (query) return
          // Capture the user's next state before native toggle is dispatched asynchronously.
          if (section.open) openVariableGroups.delete(blockId)
          else openVariableGroups.add(blockId)
        })
        for (const entry of entries) {
          const row = document.createElement('div')
          row.className = 'workshop-mock-row'
          row.dataset.variableName = entry.name
          const label = document.createElement('button')
          label.type = 'button'
          label.className = 'workshop-mock-title'
          label.textContent = `${entry.definitions[0].definition.label || entry.name}${variableSandbox.has(entry.name) ? ' · Mock' : ''}`
          label.setAttribute('aria-label', `Inspect ${entry.definitions[0].definition.label || entry.name}`)
          label.title = 'View definition and dependencies'
          label.addEventListener('click', () => {
            selectedVariableName = selectedVariableName === entry.name ? null : entry.name
            expandedVariablePane = null
            renderVariables()
            renderPrompts()
          })
          row.append(label)
          appendSandboxControl(row, entry, true)
          section.append(row)
        }
        allPane.body.append(section)
      }
      if (groups.size === 0) {
        const empty = document.createElement('div')
        empty.className = 'workshop-description'
        empty.textContent = query ? 'No variables match this search.' : 'No variables are defined in this preset.'
        allPane.body.append(empty)
      }
    } else {

      const appendCards = (title: string, entries: VariableIndexEntry[]) => {
        if (entries.length === 0) return
        if (title) {
          const section = document.createElement('div')
          section.className = 'workshop-section-label'
          section.textContent = title
          allPane.body.append(section)
        }
        for (const entry of entries) {
          const primary = entry.definitions[0]
          const refCount = entry.references.reduce((sum, ref) => sum + ref.count, 0)
          const card = document.createElement('button')
          card.type = 'button'
          card.className = 'workshop-variable-card'
          if (entry.name === selectedVariableName) card.classList.add('selected')

          const head = document.createElement('span')
          head.className = 'workshop-variable-card-head'
          const label = document.createElement('span')
          label.className = 'workshop-variable-label'
          label.textContent = `${primary?.definition.label || entry.name}${variableSandbox.has(entry.name) ? ' · Mock' : ''}`
          const refs = document.createElement('span')
          refs.className = 'workshop-variable-refcount'
          refs.textContent = `${refCount} ref${refCount === 1 ? '' : 's'}`
          head.append(label, refs)

          const macro = document.createElement('span')
          macro.className = 'workshop-variable-macro'
          macro.textContent = entry.macro
          const owner = document.createElement('span')
          owner.className = 'workshop-variable-owner'
          owner.textContent = primary
            ? entry.definitions.length > 1
              ? `Defined in ${entry.definitions.length} prompts`
              : `Defined in ${primary.blockName}`
            : 'Missing definition'
          card.append(head, macro, owner)
          card.addEventListener('click', () => {
            selectedVariableName = selectedVariableName === entry.name ? null : entry.name
            expandedVariablePane = null
            renderVariables()
            renderPrompts()
          })
          allPane.body.append(card)
        }
      }

      const contextual = visibleEntries.filter((entry) => currentNames.has(entry.name))
      const contextualNames = new Set(contextual.map((entry) => entry.name))
      appendCards(current ? 'This prompt' : '', contextual)
      appendCards(current ? 'Everything else' : '', visibleEntries.filter((entry) => !contextualNames.has(entry.name)))
    }

    const diagnosticsPane = makePane('diagnostics', 'Diagnostics', diagnosticCount(index))
    renderDiagnostics(diagnosticsPane.body, index)

    for (const body of variableList.querySelectorAll<HTMLElement>('[data-variable-pane-body]')) {
      const saved = variablePaneScroll.get(body.dataset.variablePaneBody ?? '') ?? 0
      body.scrollTop = Math.min(saved, Math.max(0, body.scrollHeight - body.clientHeight))
    }
  }

  function renderPreview(): void {
    root.classList.toggle('tokens-mode', previewTab === 'tokens')
    const reference = previewTab === 'reference'
    root.classList.toggle('reference-mode', reference)
    referenceView.element.hidden = !reference || previewCollapsed
    previewContent.hidden = reference
    previewSearch.hidden = reference
    previewEntriesCollapseButton.hidden = reference || previewTab === 'tokens'
    root.querySelector<HTMLButtonElement>('[data-action="refresh"]')!.setAttribute('aria-label', reference ? 'Refresh reference preset' : 'Refresh preview')
    if (reference) {
      if (!previewCollapsed) referenceView.activate()
      previewStatus.textContent = 'Read-only reference'
      return
    }
    previewContent.replaceChildren()
    previewElement.classList.toggle('entries-collapsed', previewEntriesCollapsed)
    if (previewCollapsed) return
    const chatId = ctx.getActiveChat().chatId
    if (!chatId) {
      const state = document.createElement('div')
      state.className = 'workshop-preview-state'
      state.textContent = 'Open a chat to resolve runtime macros and assemble the effective prompt.'
      previewContent.append(state)
      previewStatus.textContent = 'No active chat'
      return
    }
    if (previewLoading && !previewResult) {
      const state = document.createElement('div')
      state.className = 'workshop-preview-state'
      state.textContent = 'Assembling preview…'
      previewContent.append(state)
      return
    }
    if (previewError) {
      const state = document.createElement('div')
      state.className = 'workshop-preview-state'
      state.textContent = previewError
      previewContent.append(state)
      return
    }
    if (!previewResult) {
      const state = document.createElement('div')
      state.className = 'workshop-preview-state'
      state.textContent = 'Preview will appear here.'
      previewContent.append(state)
      return
    }

    const query = previewQuery.trim().toLowerCase()
    if (previewTab === 'tokens') { previewStatus.textContent = 'Token usage · mock preview'; tokenView.render(previewContent, query); return }
    if (previewTab === 'resolved') {
      const visible = previewResult.messages
        .map((message, index) => ({ message, index, content: messageContentText(message) }))
        .filter(({ message, content }) => !query || [message.role, message.name ?? '', content].join('\n').toLowerCase().includes(query))
      previewStatus.textContent = query
        ? `${visible.length}/${previewResult.messages.length} messages`
        : `${previewResult.messages.length} messages`
      for (const { message, index, content } of visible) {
        const card = document.createElement('article')
        card.className = 'workshop-message'
        const head = document.createElement('div')
        head.className = 'workshop-message-head'
        head.textContent = `${index + 1} · ${message.role}${message.name ? ` · ${message.name}` : ''}`
        const pre = document.createElement('pre')
        pre.textContent = content
        card.append(head, pre)
        previewContent.append(card)
      }
      if (visible.length === 0) {
        const state = document.createElement('div')
        state.className = 'workshop-preview-state'
        state.textContent = 'No dry-run messages match this search.'
        previewContent.append(state)
      }
    } else {
      const visible = previewResult.breakdown
        .map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => !query || [entry.type, entry.name ?? '', entry.role ?? '', entry.content ?? ''].join('\n').toLowerCase().includes(query))
      previewStatus.textContent = query
        ? `${visible.length}/${previewResult.breakdown.length} stack entries`
        : `${previewResult.breakdown.length} stack entries`
      for (const { entry, index } of visible) {
        const row = document.createElement('button')
        row.type = 'button'
        row.className = `workshop-breakdown-row${entry.blockId ? ' has-block' : ''}`
        const head = document.createElement('div')
        head.className = 'workshop-breakdown-head'
        const metadata = [
          `${index + 1}`,
          entry.type,
          entry.name,
          entry.role,
          entry.messageCount !== undefined ? `${entry.messageCount} msg` : undefined,
          entry.preCountedTokens !== undefined ? `${entry.preCountedTokens}t` : undefined,
        ].filter(Boolean).join(' · ')
        head.textContent = metadata
        row.append(head)
        if (entry.content) {
          const pre = document.createElement('pre')
          pre.textContent = entry.content
          row.append(pre)
        }
        if (entry.blockId) row.addEventListener('click', () => { void requestSelectedBlock(entry.blockId!) })
        previewContent.append(row)
      }
      if (visible.length === 0) {
        const state = document.createElement('div')
        state.className = 'workshop-preview-state'
        state.textContent = 'No dry-run stack entries match this search.'
        previewContent.append(state)
      }
    }
  }

  function schedulePreview(immediate = false): void {
    if (destroyed || previewCollapsed || previewTab === 'reference') return
    tokenView.invalidate()
    if (activePreviewRequestId) ctx.sendToBackend({ type: 'workshop:cancel-preview', requestId: activePreviewRequestId })
    activePreviewRequestId = null
    if (previewTab === 'tokens') renderPreview()
    if (previewTimer) clearTimeout(previewTimer)
    const run = () => {
      previewTimer = null
      if (destroyed || previewCollapsed || previewTab === 'reference') return
      const chatId = ctx.getActiveChat().chatId
      lastChatId = chatId
      if (!chatId) {
        activePreviewRequestId = null
        previewResult = null
        previewError = null
        previewLoading = false
        renderPreview()
        return
      }
      const value = effectiveValue()
      previewBlocks = structuredClone(value.blocks)
      const requestId = uniqueRequestId(++previewSequence)
      activePreviewRequestId = requestId
      previewLoading = true
      previewError = null
      previewStatus.textContent = 'Assembling…'
      renderPreview()
      ctx.sendToBackend({
        type: 'workshop:assemble',
        requestId,
        chatId,
        blocks: value.blocks,
        promptVariables: variableSandbox.overlay(value.blocks, value.promptVariableValues, promptAnalysis),
      })
    }
    previewTimer = setTimeout(run, immediate ? 0 : PREVIEW_DEBOUNCE_MS)
  }

  function decorateNativeMount(mount: HTMLElement, sidecar: boolean): void {
    const layout = mount.firstElementChild
    if (!(layout instanceof HTMLElement)) return
    layout.classList.add('workshop-native-layout')

    const textarea = mount.querySelector('textarea')
    if (textarea instanceof HTMLTextAreaElement) textarea.classList.add('workshop-primary-textarea')

    let scroll: HTMLElement | null = null
    if (textarea) {
      let cursor = textarea.parentElement
      while (cursor && cursor !== layout) {
        if (cursor.parentElement === layout) {
          scroll = cursor
          break
        }
        cursor = cursor.parentElement
      }
    }
    if (!scroll) {
      const children = [...layout.children].filter((child): child is HTMLElement => child instanceof HTMLElement)
      scroll = children.find((child) => child.querySelector('textarea')) ?? null
    }
    if (!scroll) return
    scroll.classList.add('workshop-native-scroll')

    const form = scroll.firstElementChild
    if (!(form instanceof HTMLElement)) return
    form.classList.add('workshop-native-form')
    form.classList.remove('workshop-variable-sidecar')
    form.style.removeProperty('--wk-native-pane-height')
    for (const child of [...form.children]) {
      if (!(child instanceof HTMLElement)) continue
      child.classList.remove('workshop-native-main-field', 'workshop-native-variable-root')
      child.style.removeProperty('grid-row')
    }

    if (!sidecar) return
    const variableRoot = form.lastElementChild
    if (!(variableRoot instanceof HTMLElement)) return
    const mainFields = [...form.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child !== variableRoot)
    const formStyle = getComputedStyle(form)
    const paddingTop = Number.parseFloat(formStyle.paddingTop) || 0
    const paddingBottom = Number.parseFloat(formStyle.paddingBottom) || 0
    const nativeViewportHeight = Math.min(scroll.clientHeight, mount.clientHeight || scroll.clientHeight)
    const availablePaneHeight = Math.floor(nativeViewportHeight - paddingTop - paddingBottom)
    if (availablePaneHeight > 0) form.style.setProperty('--wk-native-pane-height', `${availablePaneHeight}px`)
    form.classList.add('workshop-variable-sidecar')
    variableRoot.style.gridRow = `1 / span ${Math.max(1, mainFields.length)}`
    for (const child of [...form.children]) {
      if (!(child instanceof HTMLElement)) continue
      child.classList.add(child === variableRoot ? 'workshop-native-variable-root' : 'workshop-native-main-field')
    }
  }

  let decorationFrame: number | null = null
  function scheduleNativeDecoration(): void {
    if (destroyed || decorationFrame !== null) return
    decorationFrame = requestAnimationFrame(() => {
      decorationFrame = null
      const primary = selectedBlock()
      const useSidecar = Boolean(
        primary
        && !secondaryBlockId
        && primarySlot.clientWidth >= 980
        && (primary.variables?.length ?? 0) > 0,
      )
      decorateNativeMount(editorMount, useSidecar)
      decorateNativeMount(secondaryEditorMount, false)
    })
  }

  const primaryObserver = new MutationObserver(scheduleNativeDecoration)
  const secondaryObserver = new MutationObserver(scheduleNativeDecoration)
  primaryObserver.observe(editorMount, { childList: true, subtree: true })
  secondaryObserver.observe(secondaryEditorMount, { childList: true, subtree: true })
  const editorResizeObserver = new ResizeObserver(scheduleNativeDecoration)
  editorResizeObserver.observe(primarySlot)
  editorResizeObserver.observe(secondarySlot)
  cleanups.push(
    () => primaryObserver.disconnect(),
    () => secondaryObserver.disconnect(),
    () => editorResizeObserver.disconnect(),
  )

  const onViewportResize = () => {
    renderPrompts(); renderVariables()
    scheduleNativeDecoration()
  }
  window.addEventListener('resize', onViewportResize)
  cleanups.push(() => window.removeEventListener('resize', onViewportResize))

  function reportWriteFailure(targetId: string, failure: string | null): void {
    if (!failure) return
    console.error(`[Workshop] Refused ambiguous Loom block write for ${targetId}: ${failure}`)
    previewError = `Workshop refused an ambiguous write (${failure}). Reopen the preset before editing further.`
    renderPreview()
  }

  function commitEditorValue(targetId: string | null, value: SpindleLoomBlockEditorValue, lane: 'primary' | 'secondary'): void {
    if (!targetId) {
      console.warn(`[Workshop] Ignored ${lane} native Loom commit without a selected block.`)
      return
    }
    const base = lane === 'primary' ? primaryEditorBase : secondaryEditorBase
    if (!issueReview.stage(base, value.blocks, targetId)) { reportWriteFailure(targetId, 'ambiguous local draft'); return }
    if (lane === 'primary') primaryDraftValue = null
    else secondaryDraftValue = null
    recomputeDerived()
    setDraftStatus()
    renderPrompts()
    renderVariables()
    schedulePreview()
  }

  function syncCanonicalFromHost(): boolean {
    const state = ctx.ui.presetEditor.getState()
    if (!state.open || !state.preset || state.presetId !== sessionPresetId) return false
    const next = editorValueFromHost(ctx)
    if (!next) return false
    retainEditorDrafts(['primary', 'secondary'])
    if (agentWorkspace && agentBaseline !== null && presetFingerprint(state.preset) !== agentBaseline) agentHostChanged = true
    canonicalValue = next
    latestPresetName = state.preset.name
    presetName.textContent = pendingRestore?.preset.name ?? latestPresetName

    if (selectedBlockId && !baseBlocks().some((block) => block.id === selectedBlockId)) {
      selectedBlockId = null
      primaryDraftValue = null
    }
    if (secondaryBlockId && !baseBlocks().some((block) => block.id === secondaryBlockId)) {
      secondaryBlockId = null
      secondaryDraftValue = null
    }
    if (secondaryBlockId && secondaryBlockId === selectedBlockId) {
      secondaryBlockId = null
      secondaryDraftValue = null
    }

    recomputeDerived()
    primaryEditorBase = baseBlocks()
    secondaryEditorBase = baseBlocks()
    editor.update({ value: localValue(), selectedBlockId })
    secondaryEditor.update({ value: localValue(), selectedBlockId: secondaryBlockId })
    renderEditorVisibility()
    renderPrompts()
    renderVariables()
    setDraftStatus()
    scheduleNativeDecoration()
    schedulePreview()
    agentWorkspace?.refresh()
    referenceView.refreshComparison()
    return true
  }

  const editorGenerations = { primary: 0, secondary: 0 }
  function mountEditorLane(lane: WorkshopEditorSlot): SpindleLoomBlockEditorHandle {
    const generation = ++editorGenerations[lane]
    const alive = () => !destroyed && editorGenerations[lane] === generation
    return ctx.components.mountLoomBlockEditor(lane === 'primary' ? editorMount : secondaryEditorMount, {
      value: localValue(),
      selectedBlockId: lane === 'primary' ? selectedBlockId : secondaryBlockId,
      onSelectedBlockChange: (blockId) => {
        if (!alive()) return
        if (lane === 'primary') void requestSelectedBlock(blockId)
        else void requestSecondaryBlock(blockId === selectedBlockId ? null : blockId)
      },
      onDraftChange: (value) => {
        if (!alive()) return
        if (lane === 'primary') primaryDraftValue = value
        else secondaryDraftValue = value
        recomputeDerived()
        setDraftStatus()
        scheduleDraftPresentation()
        schedulePreview()
      },
      onChange: (value) => {
        if (!alive()) return
        commitEditorValue(lane === 'primary' ? selectedBlockId : secondaryBlockId, value, lane)
      },
      compact: false,
      readOnly: false,
    })
  }
  editor = mountEditorLane('primary')
  secondaryEditor = mountEditorLane('secondary')

  async function copyText(text: string): Promise<void> {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }

  async function closeWorkshop(force = false): Promise<void> {
    if (destroyed) return
    if (!force && agentWorkspace) { await leaveAgent(); return }
    if (agentWorkspace) { agentWorkspace.destroy(); agentWorkspace = null }
    closePromptManager?.()
    closeIssueReview?.()
    closeBackups?.()
    const dirtyBlocks = [
      primaryDraftValue ? selectedBlock() : null,
      secondaryDraftValue ? secondaryBlock() : null,
    ].filter((block): block is PromptBlockDTO => block !== null)
    if (!force && (dirtyBlocks.length > 0 || issueReview.size > 0 || pendingRestore !== null)) {
      const names = dirtyBlocks.map((block) => block.name || block.id).join(', ')
      const result = await ctx.ui.showConfirm({
        title: dirtyBlocks.length > 1 ? 'Discard prompt drafts?' : 'Discard prompt draft?',
        message: `${names || (structureDraftsPending ? 'Prompt list' : pendingRestore ? 'Preset restore' : 'Issue review')} has unapplied edits${issueReview.size ? `, including ${issueReview.size} locally saved prompts` : ''}. Close Workshop and discard them?`,
        variant: 'warning',
        confirmLabel: 'Discard and close',
      })
      if (!result.confirmed) return
    }
    destroyed = true
    if (previewTimer) clearTimeout(previewTimer)
    if (presentationTimer !== null) clearTimeout(presentationTimer)
    if (decorationFrame !== null) cancelAnimationFrame(decorationFrame)
    if (activePreviewRequestId) {
      ctx.sendToBackend({ type: 'workshop:cancel-preview', requestId: activePreviewRequestId })
    }
    for (const cleanup of cleanups.splice(0)) cleanup()
    editor.destroy()
    secondaryEditor.destroy()
    if (!force) {
      try { await ctx.ui.presetEditor.flush() } catch (error) { console.warn('[Workshop] Preset flush failed while closing:', error) }
    }
    modal.dismiss()
    onClosed()
  }

  const modalDismissUnsubscribe = modal.onDismiss(() => {
    if (!destroyed) void closeWorkshop(true)
  })
  cleanups.push(modalDismissUnsubscribe)

  const presetUnsubscribe = ctx.ui.presetEditor.onChange((state) => {
    if (destroyed) return
    if (!state.open || !state.preset || state.presetId !== sessionPresetId) {
      void closeWorkshop(true)
      return
    }
    syncCanonicalFromHost()
  })
  cleanups.push(presetUnsubscribe)

  const backendUnsubscribe = ctx.onBackendMessage((payload) => {
    if (destroyed || !isWorkshopBackendMessage(payload)) return
    if (payload.requestId !== activePreviewRequestId) return
    previewLoading = false
    if (payload.type === 'workshop:assembly-error') {
      previewResult = null
      previewError = payload.error
      previewStatus.textContent = 'Preview failed'
    } else {
      previewResult = payload.result
      previewError = null
      if (previewTab === 'tokens') void tokenView.update(previewBlocks, payload.result)
      previewStatus.textContent = `${payload.result.messages.length} messages · ${payload.result.breakdown.length} stack entries`
    }
    renderPreview()
  })
  cleanups.push(backendUnsubscribe)

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      if (root.querySelector('dialog[open]') || activeReviewSurface?.querySelector('dialog[open]') || document.querySelector('.workshop-update-dialog[open]')) return
      if (agentWorkspace?.closeNavigation()) return
      if (root.classList.contains('mobile-left-open') || root.classList.contains('mobile-right-open')) {
        closeMobileRails()
        return
      }
      void closeWorkshop()
    }
  }
  window.addEventListener('keydown', onKeyDown)
  cleanups.push(() => window.removeEventListener('keydown', onKeyDown))

  const chatWatch = setInterval(() => {
    if (destroyed) return
    const current = ctx.getActiveChat().chatId
    if (current !== lastChatId) {
      lastChatId = current
      previewResult = null
      previewError = null
      schedulePreview(true)
    }
  }, CHAT_WATCH_MS)
  cleanups.push(() => clearInterval(chatWatch))

  promptSearch.addEventListener('input', () => {
    promptQuery = promptSearch.value
    renderPrompts()
  })
  variableSearch.addEventListener('input', () => {
    variableQuery = variableSearch.value
    renderVariables()
  })
  previewSearch.addEventListener('input', () => {
    previewQuery = previewSearch.value
    renderPreview()
  })

  root.querySelector<HTMLButtonElement>('[data-action="toggle-categories"]')!.addEventListener('click', () => {
    const groups = computePromptGroups(effectiveValue().blocks)
    const categoryIds = groups
      .map((group) => group.categoryBlock?.id ?? null)
      .filter((id): id is string => Boolean(id))
    const allCategoriesCollapsed = categoryIds.length > 0 && categoryIds.every((id) => collapsedCategories.has(id))
    if (allCategoriesCollapsed) {
      collapsedCategories.clear()
    } else {
      collapsedCategories.clear()
      for (const id of categoryIds) collapsedCategories.add(id)
    }
    renderPrompts()
  })

  root.querySelectorAll<HTMLButtonElement>('[data-preview-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      previewTab = tab.dataset.previewTab === 'reference' ? 'reference' : tab.dataset.previewTab === 'tokens' ? 'tokens' : tab.dataset.previewTab === 'stack' ? 'stack' : 'resolved'
      root.querySelectorAll('[data-preview-tab]').forEach((other) => { other.classList.toggle('active', other === tab); other.setAttribute('aria-pressed', String(other === tab)) })
      if (previewTab === 'reference') {
        if (previewTimer) clearTimeout(previewTimer)
        previewTimer = null
        if (activePreviewRequestId) ctx.sendToBackend({ type: 'workshop:cancel-preview', requestId: activePreviewRequestId })
        activePreviewRequestId = null; previewLoading = false
      } else schedulePreview(true)
      renderPreview()
    })
  })

  root.querySelector<HTMLButtonElement>('[data-action="close"]')!.addEventListener('click', () => { void closeWorkshop() })
  leftRailButton.addEventListener('click', () => {
    if (agentWorkspace) { agentWorkspace.toggleNavigation(); return }
    root.classList.toggle('left-collapsed')
    renderPrompts()
    refreshRailButtons()
    scheduleNativeDecoration()
  })
  rightRailButton.addEventListener('click', () => {
    root.classList.toggle('right-collapsed')
    renderVariables()
    refreshRailButtons()
    scheduleNativeDecoration()
  })
  root.querySelector<HTMLButtonElement>('[data-action="mobile-left"]')!.addEventListener('click', () => {
    root.classList.toggle('mobile-left-open')
    root.classList.remove('mobile-right-open')
    renderPrompts()
  })
  root.querySelector<HTMLButtonElement>('[data-action="mobile-right"]')!.addEventListener('click', () => {
    root.classList.toggle('mobile-right-open')
    root.classList.remove('mobile-left-open')
    renderVariables()
  })
  root.querySelector<HTMLButtonElement>('[data-action="refresh"]')!.addEventListener('click', () => { if (previewTab === 'reference') void referenceView.refresh(); else schedulePreview(true) })
  previewLayoutButton.addEventListener('click', () => {
    previewSplit = !previewSplit
    root.classList.toggle('preview-split', previewSplit)
    previewLayoutButton.innerHTML = previewSplit ? ICONS.bottom : ICONS.split
    previewLayoutButton.title = previewSplit ? 'Move preview to the bottom' : 'Move preview to the side'
    previewLayoutButton.setAttribute('aria-label', previewLayoutButton.title)
    scheduleNativeDecoration()
  })
  previewEntriesCollapseButton.addEventListener('click', () => {
    previewEntriesCollapsed = !previewEntriesCollapsed
    previewEntriesCollapseButton.textContent = previewEntriesCollapsed ? 'Expand' : 'Collapse'
    renderPreview()
  })
  previewCollapseButton.addEventListener('click', () => {
    previewCollapsed = !previewCollapsed
    root.classList.toggle('preview-collapsed', previewCollapsed)
    previewCollapseButton.textContent = previewCollapsed ? 'Show' : 'Hide'
    if (previewCollapsed) {
      if (previewTimer) {
        clearTimeout(previewTimer)
        previewTimer = null
      }
      if (activePreviewRequestId) {
        ctx.sendToBackend({ type: 'workshop:cancel-preview', requestId: activePreviewRequestId })
        activePreviewRequestId = null
      }
      previewLoading = false
      renderPreview()
    } else {
      renderPreview()
      schedulePreview(true)
    }
  })

  function installResizer(side: 'left' | 'right'): void {
    const handle = root.querySelector<HTMLElement>(`[data-resize="${side}"]`)!
    const onPointerDown = (event: PointerEvent) => {
      if (window.innerWidth <= MOBILE_BREAKPOINT) return
      event.preventDefault()
      handle.setPointerCapture(event.pointerId)
      handle.classList.add('is-dragging')
      const startX = event.clientX
      const style = getComputedStyle(root)
      const startSize = Number.parseFloat(style.getPropertyValue(side === 'left' ? '--wk-left' : '--wk-right')) || (side === 'left' ? 268 : 336)
      const onMove = (move: PointerEvent) => {
        const delta = side === 'left' ? move.clientX - startX : startX - move.clientX
        const min = side === 'left' ? LEFT_MIN : RIGHT_MIN
        const max = side === 'left' ? LEFT_MAX : RIGHT_MAX
        const size = Math.max(min, Math.min(max, startSize + delta))
        root.style.setProperty(side === 'left' ? '--wk-left' : '--wk-right', `${Math.round(size)}px`)
      }
      const onUp = () => {
        handle.classList.remove('is-dragging')
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
    }
    handle.addEventListener('pointerdown', onPointerDown)
    cleanups.push(() => handle.removeEventListener('pointerdown', onPointerDown))
  }
  installResizer('left')
  installResizer('right')

  const onPreviewPointerDown = (event: PointerEvent) => {
    if (previewCollapsed) return
    event.preventDefault()
    previewResizer.setPointerCapture(event.pointerId)
    previewResizer.classList.add('is-dragging')
    const style = getComputedStyle(root)
    const sideMode = !agentWorkspace && previewSplit && window.innerWidth > MOBILE_BREAKPOINT
    const start = sideMode
      ? Number.parseFloat(style.getPropertyValue('--wk-preview-width')) || 430
      : previewElement.getBoundingClientRect().height
    const startPoint = sideMode ? event.clientX : event.clientY

    const onMove = (move: PointerEvent) => {
      if (sideMode) {
        const delta = startPoint - move.clientX
        const max = Math.min(PREVIEW_WIDTH_MAX, Math.max(PREVIEW_WIDTH_MIN, root.clientWidth - 360))
        const size = Math.max(PREVIEW_WIDTH_MIN, Math.min(max, start + delta))
        root.style.setProperty('--wk-preview-width', `${Math.round(size)}px`)
      } else {
        const delta = startPoint - move.clientY
        const max = Math.max(PREVIEW_HEIGHT_MIN, root.clientHeight - 210)
        const size = Math.max(PREVIEW_HEIGHT_MIN, Math.min(max, start + delta))
        root.style.setProperty(previewTab === 'tokens' ? '--wk-token-preview-height' : '--wk-preview-height', `${Math.round(size)}px`)
      }
      scheduleNativeDecoration()
    }
    const onUp = () => {
      previewResizer.classList.remove('is-dragging')
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }
  previewResizer.addEventListener('pointerdown', onPreviewPointerDown)
  cleanups.push(() => previewResizer.removeEventListener('pointerdown', onPreviewPointerDown))

  const initialBackupSettingsRevision = backupSettingsRevision
  void requestBackup({ type: 'workshop:backup-settings', presetId: sessionPresetId }).then(response => {
    if (!destroyed && initialBackupSettingsRevision === backupSettingsRevision && response.settings) configureBackups(response.settings)
  }).catch(() => { if (!destroyed) setAutomaticBackupError('Could not load automatic backup settings. Open Preset backups and retry.') })
  presetName.textContent = latestPresetName
  renderEditorVisibility()
  renderPrompts()
  renderVariables()
  setDraftStatus()
  refreshRailButtons()
  scheduleNativeDecoration()
  schedulePreview(true)
  cleanups.push(notices.enter(root))

  return {
    destroy: closeWorkshop,
    focus() {
      root.focus({ preventScroll: true })
    },
  }
}

export function setup(ctx: SpindleFrontendContext): () => void {
  const unbindUuid = bindFrontendUuid(ctx)
  try {
    const teardown = setupWorkshop(ctx)
    return () => {
      unbindUuid()
      teardown()
    }
  } catch (error) {
    unbindUuid()
    throw error
  }
}

function setupWorkshop(ctx: SpindleFrontendContext): () => void {
  const notices = new UpdateNotices(ctx)
  const removeStyle = ctx.dom.addStyle(WORKSHOP_CSS + AGENT_CSS + REFERENCE_CSS + TOKEN_CSS + UPDATE_NOTICE_CSS)

  // Use the canonical host mount point rather than the registered toolbar-item
  // React bridge. The mount service owns a persistent MutationObserver and
  // reattaches this same root whenever Loom swaps list/edit branches, so the
  // launcher cannot lose an initial deferred-paint registration race.
  const toolbarRoot = ctx.ui.mount('preset_editor_toolbar')
  const launcher = button('workshop-launcher', 'Open Workshop', `${ICONS.workshop}<span>Workshop</span>`)
  toolbarRoot.classList.add('workshop-toolbar-root')
  toolbarRoot.replaceChildren(launcher)

  let session: WorkshopSession | null = null
  let opening = false

  const open = () => {
    if (opening) return
    if (session) {
      session.focus()
      return
    }
    opening = true
    try {
      session = createWorkshopSession(ctx, () => { session = null }, notices)
      if (!session) console.warn('[Workshop] Cannot open without an active Loom preset draft.')
    } finally {
      opening = false
    }
  }
  launcher.addEventListener('click', open)

  const unsubscribe = ctx.ui.presetEditor.onChange((state) => {
    if (session && (!state.open || !state.presetId || !state.preset)) {
      void session.destroy(true).finally(() => { session = null })
    }
  })

  return () => {
    notices.destroy()
    launcher.removeEventListener('click', open)
    unsubscribe()
    toolbarRoot.replaceChildren()
    toolbarRoot.classList.remove('workshop-toolbar-root')
    removeStyle()
    const active = session
    session = null
    if (active) void active.destroy(true)
  }
}
