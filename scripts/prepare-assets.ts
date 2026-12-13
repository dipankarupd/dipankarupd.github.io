/**
 * Generates static files that are derived from other files, before every build:
 *
 * - static/img/generated/: the profile photo, cropped and sized for the header.
 * - static/pdfjs/: data files that pdf.js fetches only when a PDF needs them (fonts that were
 *   not embedded, character maps, image decoders).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';
import { siteSchema } from '../src/lib/schema.ts';

const root = process.env.SITE_ROOT ?? '.';
const staticDir = path.join(root, 'static');

const site = siteSchema.parse(
	JSON.parse(readFileSync(path.join(root, 'content/site.json'), 'utf8'))
);
const images = path.join(staticDir, 'img/generated');
mkdirSync(images, { recursive: true });
const photo = sharp(path.join(staticDir, site.photo)).rotate().resize(224, 224, { fit: 'cover' });
await photo.clone().webp({ quality: 82 }).toFile(path.join(images, 'profile-224.webp'));
await photo
	.clone()
	.jpeg({ quality: 82, mozjpeg: true })
	.toFile(path.join(images, 'profile-224.jpg'));

const pdfjs = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
const { version } = JSON.parse(readFileSync(path.join(pdfjs, 'package.json'), 'utf8'));
// The version is in the path so that these files can be cached forever.
const target = path.join(staticDir, 'pdfjs', version);
if (!existsSync(target)) {
	rmSync(path.join(staticDir, 'pdfjs'), { recursive: true, force: true });
	for (const folder of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
		cpSync(path.join(pdfjs, folder), path.join(target, folder), { recursive: true });
	}
}
