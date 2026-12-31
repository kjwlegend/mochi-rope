// Compare the two checked-out games, including edits and newly added files.
// --committed compares refs alone. --browser also tests both built clients on loopback.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const paths = [
  'src', 'shared', 'public', 'index.html', 'tsconfig.json',
  'AGENTS.md', 'tools/check-platform-parity.mjs', 'tools/check-platform-pair.mjs',
  ':(exclude)src/platform/online.ts',
  ':(exclude)src/platform/web', ':(exclude)src/platform/steam',
];
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
const split = result => result.split('\0').filter(Boolean);

function checkout(branch) {
  const trees = git(root, 'worktree', 'list', '--porcelain', '-z').split('\0\0');
  const entry = trees.map(split).find(lines => lines.includes('branch refs/heads/' + branch));
  const dir = entry?.find(line => line.startsWith('worktree '))?.slice('worktree '.length);
  if (!dir || !existsSync(join(dir, '.git'))) {
    throw new Error('找不到 ' + branch + ' 工作区。如仅检查本地分支提交，请加 --committed。');
  }
  return dir;
}

function read(dir, name) {
  const file = join(dir, name);
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return null;
  if (stat.isSymbolicLink()) return { mode: 'link', data: Buffer.from(readlinkSync(file)) };
  return { mode: stat.mode & 0o111, data: readFileSync(file) };
}

function compareWorktrees() {
  const web = checkout('main');
  const steam = checkout('steam');
  const files = new Set([web, steam].flatMap(dir =>
    split(git(dir, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...paths))
  ));
  const changes = [];
  for (const file of [...files].sort()) {
    const a = read(web, file);
    const b = read(steam, file);
    if (!a && !b) continue;
    if (!a || !b || a.mode !== b.mode || !a.data.equals(b.data)) {
      changes.push((!a ? '仅 Steam 有' : !b ? '仅 Web 有' : '两端有差异') + '  ' + file);
    }
  }
  return changes;
}

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && !['--committed', '--browser'].includes(args[0]))) {
  throw new Error('用法  node tools/check-platform-parity.mjs [--committed|--browser]');
}
const committed = args.includes('--committed');
const differences = committed
  ? split(git(root, 'diff', '--no-ext-diff', '--name-only', '-z', 'refs/heads/main', 'refs/heads/steam', '--', ...paths))
  : compareWorktrees();
if (differences.length) {
  console.error('公共文件存在差异，请检查两端是否都包含同一修复。');
  console.error(differences.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Web 和 Steam 公共文件一致（' + (committed ? '分支提交' : '工作区，含未提交文件') + '）。');
  if (args.includes('--browser')) {
    const { checkPair } = await import('./check-platform-pair.mjs');
    await checkPair(checkout('main'), checkout('steam'));
  }
}
