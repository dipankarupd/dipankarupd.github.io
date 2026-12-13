/**
 * Checks content/ and static/pdfs/ before every build, so that a broken entry never goes live.
 * Errors fail the build. Warnings do not.
 */
import {
	existsSync,
	openSync,
	readFileSync,
	readdirSync,
	readSync,
	closeSync,
	statSync
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { z } from 'zod';
import { describeIssues, MAX_PDF_BYTES, postsFileSchema, siteSchema } from '../src/lib/schema.ts';

export interface Report {
	errors: string[];
	warnings: string[];
	count: number;
}

export function validateContent(root: string): Report {
	const report: Report = { errors: [], warnings: [], count: 0 };

	const site = load(path.join(root, 'content/site.json'), siteSchema, report);
	if (site && !existsSync(path.join(root, 'static', site.photo))) {
		report.errors.push(`content/site.json: photo ${site.photo} does not exist in static/img/`);
	}

	const posts = load(path.join(root, 'content/posts.json'), postsFileSchema, report);
	if (!posts) return report;
	report.count = posts.items.length;

	const referenced = new Set<string>();
	posts.items.forEach((item, index) => {
		referenced.add(path.basename(item.pdf));
		const problem = checkPdf(path.join(root, 'static', item.pdf));
		if (problem) {
			report.errors.push(
				`content/posts.json: item ${index + 1} "${item.slug}": pdf ${item.pdf} ${problem}`
			);
		}
	});

	const folder = path.join(root, 'static/pdfs');
	for (const file of existsSync(folder) ? readdirSync(folder) : []) {
		if (file.endsWith('.pdf') && !referenced.has(file)) {
			report.warnings.push(`static/pdfs/${file} is not used by any post`);
		}
	}
	return report;
}

function load<T>(file: string, schema: z.ZodType<T>, report: Report): T | undefined {
	const name = path.join('content', path.basename(file));
	let json: unknown;
	try {
		json = JSON.parse(readFileSync(file, 'utf8'));
	} catch (error) {
		report.errors.push(`${name}: ${error instanceof Error ? error.message : error}`);
		return;
	}
	const result = schema.safeParse(json);
	if (result.success) return result.data;
	report.errors.push(...describeIssues(result.error, json).map((line) => `${name}: ${line}`));
}

function checkPdf(file: string): string | undefined {
	if (!existsSync(file)) return 'does not exist in static/pdfs/';
	if (statSync(file).size > MAX_PDF_BYTES) return 'is larger than 20 MB';
	const start = Buffer.alloc(5);
	const handle = openSync(file, 'r');
	readSync(handle, start);
	closeSync(handle);
	if (start.toString('latin1') !== '%PDF-') return 'is not a PDF file';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const { errors, warnings, count } = validateContent(process.env.SITE_ROOT ?? '.');
	for (const warning of warnings) console.warn(`warning  ${warning}`);
	for (const error of errors) console.error(`error    ${error}`);
	if (errors.length > 0) {
		console.error(`\nContent check failed with ${errors.length} error(s). Nothing was built.`);
		process.exit(1);
	}
	console.log(`Content check passed (${count} items).`);
}
