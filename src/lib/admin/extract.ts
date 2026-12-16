/** Guesses a title and a gist from the text of a PDF's first page. The owner edits both. */
import { MAX_GIST, MAX_TITLE } from '../schema.ts';
import { plainLetters, trimAtSentence, trimAtWord } from './text.ts';

/** The parts of a pdf.js text item used here. */
export interface TextItem {
	str: string;
	/** [a, b, c, d, x, y]. y counts up from the bottom of the page. */
	transform: number[];
	width: number;
	height: number;
}

interface Line {
	text: string;
	y: number;
	size: number;
}

/** Joins text items that share a baseline. Items arrive in reading order. */
export function toLines(items: readonly TextItem[]): Line[] {
	const lines: (Line & { end: number })[] = [];
	for (const item of items) {
		if (!item.str) continue;
		const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] = item.transform;
		// Sideways text is not part of the page's content, e.g. arXiv's stamp in the margin.
		if (Math.abs(b) > Math.abs(a)) continue;
		const size = Math.hypot(c, d);
		const line = lines.at(-1);
		// Subscripts and superscripts sit a little off the baseline but belong to the same line.
		const sameLine = line && Math.abs(line.y - y) < Math.max(line.size, size) * 0.6;
		if (sameLine && x >= line.end - line.size * 2) {
			const gap = x - line.end > size * 0.15 && !/\s$/.test(line.text) && !/^\s/.test(item.str);
			line.text += (gap ? ' ' : '') + item.str;
			if (item.str.trim() && size > line.size) {
				line.size = size;
				line.y = y;
			}
			line.end = x + item.width;
		} else if (item.str.trim()) {
			lines.push({ text: item.str, y, size, end: x + item.width });
		}
	}
	return lines.map(({ text, y, size }) => ({
		text: plainLetters(text).replace(/\s+/g, ' ').trim(),
		y,
		size
	}));
}

/** Groups lines into paragraphs: a new one starts at a larger gap or a different text size. */
function toParagraphs(lines: readonly Line[]): string[] {
	const paragraphs: string[] = [];
	lines.forEach((line, index) => {
		const previous = lines[index - 1];
		const beforeThat = lines[index - 2];
		const gap = previous ? previous.y - line.y : Infinity;
		const usualGap =
			previous && beforeThat && beforeThat.y > previous.y
				? Math.min(beforeThat.y - previous.y, previous.size * 1.8)
				: (previous?.size ?? 0) * 1.8;
		const continues =
			previous &&
			gap > 0 &&
			gap <= usualGap * 1.25 + 0.5 &&
			Math.abs(previous.size - line.size) < line.size * 0.15;
		if (continues) paragraphs.push(join(paragraphs.pop()!, line.text));
		else paragraphs.push(line.text);
	});
	return paragraphs;
}

/** Undoes end-of-line hyphenation: "crypto-" + "graphy" → "cryptography". */
function join(text: string, next: string): string {
	return /\p{Ll}-$/u.test(text) && /^\p{Ll}/u.test(next)
		? text.slice(0, -1) + next
		: `${text} ${next}`;
}

export function suggestTitle(metadataTitle: unknown, items: readonly TextItem[]): string {
	const fromMetadata = typeof metadataTitle === 'string' ? plainLetters(metadataTitle).trim() : '';
	if (fromMetadata && !/^untitled$/i.test(fromMetadata)) {
		return trimAtWord(fromMetadata, MAX_TITLE);
	}
	const lines = toLines(items);
	const largest = Math.max(0, ...lines.map((line) => line.size));
	const start = lines.findIndex((line) => line.size > largest * 0.98);
	if (start === -1) return '';
	const title = [];
	for (const line of lines.slice(start)) {
		if (line.size <= largest * 0.98) break;
		title.push(line.text);
	}
	return trimAtWord(title.join(' '), MAX_TITLE);
}

const ABSTRACT = /^abstract\b[\s.:—–-]*/i;
const AFTER_ABSTRACT = /^(key\s?words\b|index terms\b|ccs concepts\b|(1|i)?\.?\s*introduction\b)/i;

export function suggestGist(items: readonly TextItem[]): string {
	const lines = toLines(items);
	const heading = lines.findIndex(
		(line) => ABSTRACT.test(line.text) && !/^abstract\s+[a-z]/.test(line.text)
	);
	if (heading !== -1) {
		// "Abstract" is either on its own line or runs straight into the text.
		const first = lines[heading]!;
		const rest = first.text.replace(ABSTRACT, '');
		const following = lines.slice(heading + 1);
		const end = following.findIndex((line) => AFTER_ABSTRACT.test(line.text));
		const body = end === -1 ? following : following.slice(0, end);
		const abstract = toParagraphs(rest ? [{ ...first, text: rest }, ...body] : body)[0];
		if (abstract) return trimAtSentence(abstract, MAX_GIST);
	}
	const paragraph = toParagraphs(lines).find((text) => text.length > 100);
	return paragraph ? trimAtSentence(paragraph, MAX_GIST) : '';
}
