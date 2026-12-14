// Copies DUH's documentation from a checkout of the duh repository into
// src/content/docs, so the docs have one home: the duh repo, next to the
// code they describe. Nothing this writes is committed.
//
//   node scripts/sync-docs.mjs [path to duh]     (default: $DUH_DIR, else ../duh)
//
// On the way it turns GitHub-flavoured markdown into what Starlight wants:
// the first "# Heading" becomes the page's title, links between .md files
// become links between pages, links (and HTML images) to other files in
// the repo go to GitHub, and GitHub's "> [!NOTE]" boxes become Starlight's
// asides.

import fs from 'node:fs';
import path from 'node:path';

const REPO = 'https://github.com/duh-vcs/duh';
const RAW = 'https://raw.githubusercontent.com/duh-vcs/duh/main';
const root = path.resolve(process.argv[2] ?? process.env.DUH_DIR ?? '../duh');
const out = path.resolve('src/content/docs');

if (!fs.existsSync(path.join(root, 'docs/README.md'))) {
	console.error(`sync-docs: no DUH checkout at ${root}. Pass its path, or set DUH_DIR.`);
	process.exit(1);
}

// Which page each markdown file in the repo becomes, by its path in the repo.
// Every .md under docs/ keeps its path, lowercased; these few move.
const moved = {
	'README.md': { file: 'overview.md', title: 'Overview' },
	'CONTRIBUTING.md': { file: 'contributing.md' },
	'docs/README.md': { file: 'documentation.md' },
};

function pageFile(repoPath) {
	if (moved[repoPath]) return moved[repoPath].file;
	if (repoPath.startsWith('docs/') && repoPath.endsWith('.md')) return repoPath.slice('docs/'.length).toLowerCase();
	return null;
}

function route(file) {
	return '/' + file.replace(/\.md$/, '') + '/';
}

function walk(dir) {
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const p = path.join(dir, e.name);
		return e.isDirectory() ? walk(p) : [p];
	});
}

const sources = [
	'README.md',
	'CONTRIBUTING.md',
	...walk(path.join(root, 'docs')).map((p) => path.relative(root, p).split(path.sep).join('/')),
];

// Start from nothing, but keep the pages written by hand here (index.mdx).
for (const p of walk(out)) {
	if (!p.endsWith('index.mdx')) fs.rmSync(p);
}

const asides = { NOTE: 'note', TIP: 'tip', IMPORTANT: 'caution', WARNING: 'caution', CAUTION: 'danger' };

function rewriteLink(target, fromRepoPath, fromFile) {
	if (/^([a-z]+:|#|\/)/i.test(target)) return target;
	const [file, anchor] = target.split('#');
	let repoPath = path.posix.normalize(path.posix.join(path.posix.dirname(fromRepoPath), file));
	if (repoPath.endsWith('/')) repoPath += 'README.md';
	if (fs.existsSync(path.join(root, repoPath)) && fs.statSync(path.join(root, repoPath)).isDirectory()) {
		repoPath += '/README.md';
	}
	const page = pageFile(repoPath);
	if (page) return route(page) + (anchor ? '#' + anchor : '');
	if (repoPath.startsWith('docs/') && fs.existsSync(path.join(root, repoPath))) {
		// An image or other file copied beside the pages: relative, so Astro
		// finds and optimises it.
		const rel = path.posix.relative(path.posix.dirname(fromFile), repoPath.slice('docs/'.length));
		return rel.startsWith('.') ? rel : './' + rel;
	}
	return `${REPO}/blob/main/${repoPath}` + (anchor ? '#' + anchor : '');
}

function convert(text, repoPath, file, title) {
	const lines = text.split('\n');
	const body = [];
	let inCode = false;
	let aside = null;
	let foundTitle = null;

	for (const line of lines) {
		if (/^(```|~~~)/.test(line)) inCode = !inCode;
		if (inCode || /^(```|~~~)/.test(line)) {
			body.push(line);
			continue;
		}
		if (!foundTitle && /^# /.test(line)) {
			foundTitle = line.slice(2).trim();
			continue;
		}
		const alert = line.match(/^> \[!(\w+)\]\s*$/);
		if (alert && asides[alert[1]]) {
			aside = asides[alert[1]];
			body.push(`:::${aside}`);
			continue;
		}
		let l = line;
		if (aside) {
			if (l.startsWith('>')) {
				l = l.replace(/^> ?/, '');
			} else {
				body.push(':::');
				aside = null;
			}
		}
		// <placeholders> in headings would be read as HTML tags and vanish.
		if (/^#{2,6} /.test(l)) l = l.replace(/(?<!\\)<([^>]*)>/g, '\\<$1\\>');
		l = l.replace(/\]\(([^)\s]+)\)/g, (_, t) => `](${rewriteLink(t, repoPath, file)})`);
		// <img src="…"> in HTML: a path in the repo becomes the file on GitHub
		// (Astro only handles images in markdown's own syntax).
		l = l.replace(/(<img\b[^>]*?\bsrc=")(?![a-z]+:|\/|#)([^"]+)"/gi, (_, before, src) => {
			const at = path.posix.normalize(path.posix.join(path.posix.dirname(repoPath), src));
			return `${before}${RAW}/${at}"`;
		});
		body.push(l);
	}
	if (aside) body.push(':::');

	const first = body.join('\n').trim().split(/\n\s*\n/).find((p) => /^[A-Za-z*]/.test(p)) ?? '';
	const description = first
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/[*_`]/g, '')
		.replace(/\s+/g, ' ')
		.trim();

	const front = [
		'---',
		`title: ${JSON.stringify(title ?? foundTitle ?? path.basename(repoPath, '.md'))}`,
		description && `description: ${JSON.stringify(description.length > 200 ? description.slice(0, 197) + '…' : description)}`,
		`editUrl: ${JSON.stringify(`${REPO}/edit/main/${repoPath}`)}`,
		'---',
		'',
	].filter((x) => x !== '' && x !== undefined && x !== false);

	return front.join('\n') + '\n\n' + body.join('\n').trimStart();
}

let pages = 0;
for (const repoPath of sources) {
	const file = pageFile(repoPath);
	const dest = path.join(out, file ?? repoPath.slice('docs/'.length));
	fs.mkdirSync(path.dirname(dest), { recursive: true });
	if (file) {
		const text = fs.readFileSync(path.join(root, repoPath), 'utf8');
		fs.writeFileSync(dest, convert(text, repoPath, file, moved[repoPath]?.title));
		pages++;
	} else {
		fs.copyFileSync(path.join(root, repoPath), dest);
	}
}
console.log(`sync-docs: ${pages} pages from ${root}`);
