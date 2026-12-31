#!/bin/sh
# Run from any working directory. Only the temporary working tree is written.
set -eu
here=$(CDPATH='' cd "$(dirname "$0")" && pwd)
root=$(CDPATH='' cd "$here/../.." && pwd)
esbuild="$root/node_modules/.bin/esbuild"
if [ ! -x "$esbuild" ]; then
  printf '%s\n' '缺少构建工具，请先在项目根目录安装原有依赖。' >&2
  exit 1
fi
work=$(mktemp -d "${TMPDIR:-/tmp}/mochi-standalone-check.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
trap 'exit 1' INT TERM
mkdir "$work/source" "$work/runtime"
cp -R "$root/src" "$root/shared" "$work/source/"
cp "$root/tsconfig.json" "$work/source/"
cd "$work/source"
# Keep the input decoder and the replay loop verbatim, without the Vitest assertion.
sed -e "/^import { expect } from 'vitest'/d" -e '/^export function expectGateOpens/,$d' \
  src/maps/__tests__/courseReplay.ts > src/maps/__tests__/runtimeProof.ts
cat > check.ts <<'TYPESCRIPT'
import { COURSE_CATALOG } from './src/maps/OfficialCourses';
import { COURSE_I18N } from './src/i18n/courseTranslations';
import { replay } from './src/maps/__tests__/runtimeProof';
import a from './src/maps/__tests__/switchbackInputs.json';
import b from './src/maps/__tests__/switchbackSprintInputs.json';
import c from './src/maps/__tests__/skywayInputs.json';
import d from './src/maps/__tests__/skywaySprintInputs.json';
import { OFFICIAL_COURSE_RULES } from './shared/courseRules';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const baseline = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const boards = JSON.parse(readFileSync(process.argv[3], 'utf8'));
const full: Record<string,string> = { ...a, ...c };
const fast: Record<string,string> = { ...b, ...d };
const rows = [];
const maps = COURSE_CATALOG.filter(meta => meta.order > 0);
assert.equal(maps.length, boards.entries.length);
assert.equal(new Set(boards.entries.map(m => m.internalName)).size, maps.length);
for (const meta of maps) {
  const track = meta.build(true);
  const proposal = boards.entries.find(m => m.stage === meta.order);
  assert.equal(track.id, meta.id);
  assert.equal(proposal.courseId, meta.id);
  assert.equal(proposal.internalName, 'mr_tt_v1_' + meta.id);
  assert.equal(track.allowGrenades, meta.allowGrenades, meta.code);
  assert.equal(proposal.grenades, meta.allowGrenades);
  assert.deepEqual(track.medals, OFFICIAL_COURSE_RULES[meta.id].medals);
  assert.equal(track.terrain.visualCanvas, null);
  assert.equal(track.checkpoints.length, proposal.checkpoints);
  assert.deepEqual(Object.fromEntries(Object.entries(COURSE_I18N).map(
    ([locale, list]) => [locale, list[meta.id].name]
  )), proposal.labels);
  assert.equal(proposal.hasDualRouteFixture, Boolean(full[meta.code] && fast[meta.code]));
  if (!proposal.hasDualRouteFixture) continue;
  for (const [mode, seq] of [['all', full[meta.code]], ['sprint', fast[meta.code]]]) {
    const result = replay(track, seq);
    rows.push([meta.order, mode, result.ticks, result.world.collectedStarsCount,
      [...result.reached].join(','), seq.length]);
  }
}
assert.deepEqual(rows, baseline.routeExperiment.routes);
console.log('赛道与榜单草案完全匹配，共 ' + maps.length + ' 关。');
console.log('输入复跑与基线一致，共 ' + rows.length + ' 条。');
TYPESCRIPT
"$esbuild" check.ts --bundle --platform=node --outfile="$work/runtime/check.cjs"
cd "$work/runtime"
node check.cjs "$here/checks.json" "$here/boards.json"
