/** Recreates the PDF fixtures: `npx tsx tests/fixtures/generate.ts` */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { PageSizes, PDFDocument, StandardFonts, type PDFPage, type PDFFont } from 'pdf-lib';

const folder = import.meta.dirname;

async function make(
	name: string,
	pages: number,
	draw: (page: PDFPage, font: PDFFont, number: number) => void,
	title?: string
) {
	const pdf = await PDFDocument.create();
	const fixed = new Date('2026-01-01T00:00:00Z');
	pdf.setCreationDate(fixed);
	pdf.setModificationDate(fixed);
	if (title) pdf.setTitle(title);
	const font = await pdf.embedFont(StandardFonts.Helvetica);
	for (let number = 1; number <= pages; number++) draw(pdf.addPage(PageSizes.A4), font, number);
	writeFileSync(path.join(folder, name), await pdf.save());
}

function numbered(page: PDFPage, font: PDFFont, number: number) {
	page.drawText(`Page ${number} heading`, { x: 72, y: 740, size: 24, font });
	for (let line = 1; line <= 30; line++) {
		const text = `This is line ${line} of page ${number} in the test document.`;
		page.drawText(text, { x: 72, y: 720 - line * 20, size: 12, font });
	}
}

await make('one-page.pdf', 1, numbered);
await make('five-pages.pdf', 5, numbered);
await make('hundred-pages.pdf', 100, numbered);

const article = [
	{ text: 'A Fixture With', size: 20, y: 740 },
	{ text: 'an Abstract', size: 20, y: 716 },
	{ text: 'Some Author', size: 12, y: 690 },
	{ text: 'Abstract', size: 12, y: 650 },
	{
		text: 'We study a test document whose only purpose is to have an abstract. The crypto-',
		size: 11,
		y: 630
	},
	{ text: 'graphy in it is imaginary.', size: 11, y: 616 },
	{ text: '1 Introduction', size: 14, y: 580 },
	{
		text: 'This paragraph belongs to the introduction and must not become part of the gist.',
		size: 11,
		y: 560
	}
];
await make('abstract.pdf', 1, (page, font) => {
	for (const { text, size, y } of article) page.drawText(text, { x: 72, y, size, font });
});

await make('xss-title.pdf', 1, numbered, '<img src=x onerror=alert(1)>');

writeFileSync(
	path.join(folder, 'not-a-pdf.pdf'),
	'This is a text file with the wrong extension.\n'
);
