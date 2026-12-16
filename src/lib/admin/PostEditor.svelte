<script lang="ts">
	import { untrack } from 'svelte';
	import PostRow from '#lib/components/PostRow.svelte';
	import { MAX_GIST, type Post } from '#lib/schema.ts';
	import { addPost, editPost, fieldErrors, type Change } from './changes.ts';
	import Field from './Field.svelte';
	import type { PdfDetails } from './inspect-pdf.ts';
	import PdfPicker from './PdfPicker.svelte';
	import { parseTags, pdfPath, slugify, today } from './text.ts';

	let {
		post,
		takenSlugs = [],
		onsave,
		oncancel
	}: {
		/** The post to edit. Leave out to write a new one. */
		post?: Post;
		takenSlugs?: string[];
		onsave: (change: Change, slug: string) => void;
		oncancel?: () => void;
	} = $props();

	// The form starts from the post and is then independent of it.
	const original = untrack(() => post);

	let pdf = $state.raw<PdfDetails>();
	let title = $state(original?.title ?? '');
	let customSlug = $state(original?.slug);
	let date = $state(original?.date ?? today());
	let gist = $state(original?.gist ?? '');
	let paperUrl = $state(original?.paperUrl ?? '');
	let tags = $state(original?.tags?.join(', ') ?? '');
	let attempted = $state(false);
	let suggested = { title: '', gist: '' };

	const slug = $derived(customSlug ?? slugify(title));
	const fields = $derived({
		title: title.trim(),
		date,
		gist: gist.trim(),
		paperUrl: paperUrl.trim() || null,
		tags: parseTags(tags)
	});
	const preview = $derived({
		slug,
		...fields,
		title: fields.title || 'Title',
		gist: fields.gist || 'Gist',
		pdf: pdf ? pdfPath(slug, pdf.sha256) : (original?.pdf ?? '')
	});

	const errors = $derived.by(() => {
		const found = fieldErrors({
			slug,
			...fields,
			// Checked separately, or by the change itself.
			updated: null,
			pdf: '/pdfs/x.pdf',
			pdfBytes: 1,
			pages: 1
		});
		if (!original && takenSlugs.includes(slug)) found.slug = 'is already in use';
		if (!original && !pdf) found.pdf = 'Choose a PDF first.';
		return found;
	});
	/** Before the first attempt to publish, only problems that cannot be unfinished typing. */
	const shown = $derived.by((): Record<string, string> => {
		if (attempted) return errors;
		const early: Record<string, string> = {};
		if (slug && errors.slug) early.slug = errors.slug;
		if (fields.gist.length > MAX_GIST && errors.gist) early.gist = errors.gist;
		return early;
	});

	function pick(details: PdfDetails | undefined) {
		pdf = details;
		if (!details || original) return;
		// Suggestions never replace something the owner has typed.
		if (!title || title === suggested.title) title = details.title;
		if (!gist || gist === suggested.gist) gist = details.gist;
		suggested = { title: details.title, gist: details.gist };
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		attempted = true;
		if (Object.keys(errors).length > 0) return;
		if (original) {
			onsave(editPost(slug, fields, pdf && { pdf, on: today() }), slug);
		} else if (pdf) {
			onsave(addPost(slug, fields, pdf), slug);
		}
	}
</script>

<form onsubmit={submit} novalidate autocomplete="off">
	<div>
		<PdfPicker label={original ? 'Replace PDF (optional)' : 'PDF *'} onpick={pick} />
		{#if shown.pdf}<p class="field-error">{shown.pdf}</p>{/if}
	</div>
	<Field label="Title *" error={shown.title}>
		<input bind:value={title} />
	</Field>
	{#if !original}
		<Field label="Slug *" hint="The address of the post: /posts/{slug}" error={shown.slug}>
			<input bind:value={() => slug, (value) => (customSlug = value || undefined)} />
		</Field>
	{/if}
	<Field label="Date *" error={shown.date}>
		<input type="date" bind:value={date} />
	</Field>
	<Field label="Gist *" hint="{fields.gist.length}/{MAX_GIST}" error={shown.gist}>
		<textarea rows="4" bind:value={gist}></textarea>
	</Field>
	<Field label="Paper URL" hint="Only if the work is published" error={shown.paperUrl}>
		<input type="url" placeholder="https://" bind:value={paperUrl} />
	</Field>
	<Field label="Tags" hint="Up to 5, separated by commas" error={shown.tags}>
		<input bind:value={tags} />
	</Field>

	<div>
		<p class="hint">Preview</p>
		<!-- inert: the links do not lead anywhere yet -->
		<div class="preview" inert><PostRow post={preview} /></div>
	</div>

	<div class="buttons">
		<button class="primary">{original ? 'Save' : 'Publish'}</button>
		{#if oncancel}<button type="button" onclick={oncancel}>Cancel</button>{/if}
	</div>
</form>
