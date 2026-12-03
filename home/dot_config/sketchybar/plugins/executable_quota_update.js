#!/usr/bin/env node
'use strict';
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { readIcons } = require('./workspace_apps.js');

// Keep upstream fetching and bars; adapt both providers to the same layout.
const root = path.join(process.env.XDG_DATA_HOME || path.join(process.env.HOME, '.local/share'), 'showy-quota');
const providers = [
  { id: 'codex', app: 'ChatGPT', env: 'SHOWY_QUOTA_CHATGPT_ICON', click: 'open -b com.openai.codex' },
  { id: 'claude', app: 'Claude', env: 'SHOWY_QUOTA_CLAUDE_ICON', click: 'open https://claude.ai/settings/usage' },
];
const query = name => JSON.parse(execFileSync('sketchybar', ['--query', name], { encoding: 'utf8', timeout: 3000 }));
const format = window => {
  if (!window || !Number.isInteger(window.remainingPercent)) return null;
  const minutes = window.minutesUntilReset;
  if (!Number.isInteger(minutes) || minutes < 0) return `${window.remainingPercent}%`;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes % 1440 / 60);
  const rest = minutes % 60;
  const duration = [days && `${days}d`, hours && `${hours}h`, `${rest}min`].filter(Boolean).join(' ');
  return `${window.remainingPercent}%, ${duration}`;
};
const metrics = () => {
  try {
    const state = JSON.parse(execFileSync(path.join(root, 'bin/showy-quota-state'),
      ['--json', '--no-fetch'], { encoding: 'utf8', timeout: 3000 }));
    return new Map((state.providerMetrics || []).map(metric => [metric.provider, metric.windows]));
  } catch { return new Map(); }
};
const labelIndex = process.argv.indexOf('--primary-label');
if (labelIndex !== -1) {
  process.stdout.write(format(metrics().get(process.argv[labelIndex + 1] || 'codex')?.primary) || '');
  process.exit(0);
}

const style = query('clock').geometry;
if (!process.argv.includes('--layout-only')) {
  // Apply primary labels in the upstream SketchyBar call to avoid flashing.
  const env = { ...process.env, SHOWY_QUOTA_LABEL_SCRIPT: __filename,
    SHOWY_QUOTA_CENTER_PADDING_LEFT: String(style.padding_left),
    SHOWY_QUOTA_CENTER_PADDING_RIGHT: String(style.padding_right) };
  try {
    const font = process.env.SKETCHYBAR_APP_FONT || path.join(process.env.HOME, 'Library/Fonts/sketchybar-app-font.ttf');
    const icons = readIcons(fs.readFileSync(font));
    for (const provider of providers) {
      const icon = icons.find(([, , names]) => names?.includes(provider.app));
      if (icon) env[provider.env] = String.fromCodePoint(icon[1]);
    }
  } catch { /* Keep the upstream provider glyph if the app font is unavailable. */ }
  env.BASH_ENV = path.join(__dirname, '../helpers/quota_sketchybar_env.sh');
  delete env.SHOWY_QUOTA_PROVIDER_REGISTRY_LOADED;
  execFileSync(path.join(root, 'adapters/sketchybar/plugins/showy_quota.sh'),
    { timeout: 50000, stdio: 'ignore', env });
}
const windows = metrics();
const items = query('bar').items;
const group = [];
const args = [];
const pills = [];
let visibleProviders = 0;
const gapPadding = style.padding_left;
const pillBg = style.background;
if (items.includes('showy_quota_bracket')) args.push('--set', 'showy_quota_bracket', 'background.drawing=off');
for (const provider of providers) {
  const prefix = `showy_quota.${provider.id}.`;
  const pill = `showy_quota_${provider.id}_pill`;
  const spacer = `showy_quota_${provider.id}_gap`;
  if (!items.includes(prefix + 'icon')) {
    for (const name of [pill, spacer]) {
      if (items.includes(name)) { args.push('--remove', name); items.splice(items.indexOf(name), 1); }
    }
    continue;
  }
  const detail = prefix + 'detail';
  if (!items.includes(detail)) {
    execFileSync('sketchybar', ['--add', 'item', detail, 'center'], { timeout: 3000 });
    items.push(detail);
  }
  const providerItems = items.filter(name => name.startsWith(prefix));
  args.push(...providerItems.flatMap(name => ['--set', name, 'position=center', 'background.border_width=0', `click_script=${provider.click}`]));
  // Brackets include the member padding; reserve a separate transparent outer gap.
  if (!items.includes(spacer)) {
    execFileSync('sketchybar', ['--add', 'item', spacer, 'center'], { timeout: 3000 });
    items.push(spacer);
  }
  args.push('--set', spacer, 'drawing=on', 'icon.drawing=off', 'label.drawing=off',
    'background.drawing=off', 'padding_left=0', 'padding_right=0',
    `width=${visibleProviders ? style.padding_right + gapPadding : gapPadding}`);
  visibleProviders++;
  group.push(spacer, prefix + 'icon',
    ...['primary', 'secondary', 'tertiary', 'quaternary',
      'primary_marker', 'secondary_marker', 'tertiary_marker', 'quaternary_marker',
      'slot', 'detail', 'label'].map(part => prefix + part).filter(name => items.includes(name)));
  const primary = format(windows.get(provider.id)?.primary);
  const secondary = format(windows.get(provider.id)?.secondary);
  args.push('--set', prefix + 'icon', 'align=left', `padding_left=${gapPadding}`);
  args.push('--set', prefix + 'label', `padding_right=${style.padding_right}`);
  args.push('--set', prefix + 'slot', `drawing=${query(prefix + 'primary').geometry.drawing}`);
  args.push('--set', detail, 'drawing=off', 'icon.drawing=off', 'background.drawing=off',
    'label.font=SF Pro:Regular:10.0', 'label.align=left', 'label.width=104',
    'label.padding_left=0', 'label.padding_right=0', 'width=0', 'padding_left=0', 'padding_right=0', 'y_offset=-5');
  if (primary) args.push('--set', prefix + 'label', `label=${primary}`, 'label.font=SF Pro:Regular:10.0',
    'label.width=104', 'label.padding_left=0', 'label.padding_right=0', 'padding_left=0', `padding_right=${style.padding_right}`, 'y_offset=5');
  if (secondary) args.push('--set', detail, 'drawing=on', `label=${secondary}`);
  const members = [prefix + 'icon', prefix + 'label'];
  if (!items.includes(pill) || JSON.stringify(query(pill).bracket) !== JSON.stringify(members)) {
    if (items.includes(pill)) execFileSync('sketchybar', ['--remove', pill], { timeout: 3000 });
    execFileSync('sketchybar', ['--add', 'bracket', pill, ...members], { timeout: 3000 });
    if (!items.includes(pill)) items.push(pill);
  }
  args.push('--set', pill, 'padding_left=0', 'padding_right=0', 'background.drawing=on',
    `background.color=${pillBg.color}`, `background.border_color=${pillBg.border_color}`,
    `background.border_width=${pillBg.border_width}`, `background.height=${pillBg.height}`,
    `background.corner_radius=${pillBg.corner_radius}`);
  pills.push(pill);
}
const tail = 'showy_quota_tail_gap';
if (visibleProviders) {
  if (!items.includes(tail)) {
    execFileSync('sketchybar', ['--add', 'item', tail, 'center'], { timeout: 3000 });
    items.push(tail);
  }
  args.push('--set', tail, 'drawing=on', 'icon.drawing=off', 'label.drawing=off',
    'background.drawing=off', 'padding_left=0', 'padding_right=0', `width=${style.padding_right}`);
  group.push(tail);
} else if (items.includes(tail)) {
  args.push('--remove', tail); items.splice(items.indexOf(tail), 1);
}
for (const name of ['showy_quota.degraded', 'showy_quota.stale']) {
  if (items.includes(name)) {
    group.push(name);
    args.push('--set', name, 'position=center', 'background.border_width=0', 'click_script=open -b com.openai.codex');
  }
}
const other = items.filter(name => !group.includes(name) && !pills.includes(name) && name !== 'showy_quota_bracket');
const order = [...other, ...group, ...pills];
if (items.includes('showy_quota_bracket')) order.push('showy_quota_bracket');
if (items.some((name, i) => name !== order[i])) args.push('--reorder', ...order);
if (args.length) execFileSync('sketchybar', args, { timeout: 3000 });
