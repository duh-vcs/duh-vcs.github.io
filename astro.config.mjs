// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';

// The pages come from the duh repository (scripts/sync-docs.mjs), except the
// home page, src/content/docs/index.mdx.
export default defineConfig({
	site: 'https://duh-vcs.github.io',
	integrations: [
		starlight({
			title: 'DUH',
			description: "Version control for files that aren't text.",
			logo: { src: './src/assets/logo.svg' },
			favicon: '/favicon.svg',
			customCss: ['@fontsource-variable/space-grotesk', './src/styles/theme.css'],
			components: { Hero: './src/components/Hero.astro', SkipLink: './src/components/SkipLink.astro' },
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/duh-vcs/duh' }],
			// Each synced page carries its own edit link, to the file in the duh repo.
			lastUpdated: false,
			// Code without the terminal-window frame round it.
			expressiveCode: { defaultProps: { frame: 'none' } },
			// Every link between pages, and every #heading it names, must exist.
			plugins: [starlightLinksValidator()],
			sidebar: [
				{
					label: 'Learning DUH',
					items: [
						{ label: 'Overview and install', slug: 'overview' },
						{ label: 'The documentation', slug: 'documentation' },
						{ label: 'How DUH works', slug: 'concepts' },
						{ label: 'Getting started', slug: 'getting-started' },
						{ label: 'DUH for git users', slug: 'for-git-users' },
					],
				},
				{
					label: 'Guides',
					items: [
						{ label: 'Getting old work back', slug: 'guides/old-versions' },
						{ label: 'Drafts', slug: 'guides/drafts' },
						{ label: 'Sharing and backups', slug: 'guides/sharing' },
						{ label: 'Working together', slug: 'guides/working-together' },
						{ label: 'Keeping files out', slug: 'guides/ignoring-files' },
						{ label: 'Big files and settings', slug: 'guides/settings' },
					],
				},
				{
					label: 'Reference',
					items: [
						{ label: 'Commands', slug: 'reference/commands' },
						{ label: 'DUH Studio', slug: 'reference/studio' },
						{ label: 'Questions and problems', slug: 'faq' },
					],
				},
				{
					label: 'Working on DUH',
					collapsed: true,
					items: [
						{ label: 'Contributing', slug: 'contributing' },
						{ label: 'How DUH stores things', slug: 'format' },
						{ label: "DUH Studio's design", slug: 'studio/design' },
					],
				},
			],
		}),
	],
});
