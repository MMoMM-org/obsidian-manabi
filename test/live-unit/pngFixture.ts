/** Small PNGs for the live harness's unit tests: an 8-bit RGB(A) encoder with every row filter (test side of test/live/png.ts). */

import { deflateSync } from "node:zlib";

export type Pixel = [number, number, number, number?];

const paeth = (a: number, b: number, c: number): number => {
	const p = a + b - c;
	const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
	return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** Filters one row as the PNG spec defines (encoder side). */
function filterRow(filter: number, row: Buffer, prev: Buffer, bpp: number): Buffer {
	const out = Buffer.alloc(row.length);
	for (let x = 0; x < row.length; x++) {
		const a = x >= bpp ? (row[x - bpp] ?? 0) : 0;
		const b = prev[x] ?? 0;
		const c = x >= bpp ? (prev[x - bpp] ?? 0) : 0;
		const predictor = [0, a, b, (a + b) >> 1, paeth(a, b, c)][filter] ?? 0;
		out[x] = ((row[x] ?? 0) - predictor) & 255;
	}
	return out;
}

function chunk(type: string, data: Buffer): Buffer {
	const head = Buffer.alloc(8);
	head.writeUInt32BE(data.length, 0);
	head.write(type, 4, "ascii");
	return Buffer.concat([head, data, Buffer.alloc(4)]); // CRC unchecked by the decoder
}

/** A small 8-bit RGB(A) PNG; row y uses filter `filters[y % filters.length]`; the data is split over two IDAT chunks. */
export function encodePng(rows: Pixel[][], { alpha = false, filters = [0] }: { alpha?: boolean; filters?: number[] } = {}): Buffer {
	const bpp = alpha ? 4 : 3;
	const width = rows[0]?.length ?? 0;
	let prev = Buffer.alloc(width * bpp);
	const raw = rows.map((pixels, y) => {
		const row = Buffer.from(pixels.flatMap(([r, g, b, a = 255]) => (alpha ? [r, g, b, a] : [r, g, b])));
		const filter = filters[y % filters.length] ?? 0;
		const line = Buffer.concat([Buffer.from([filter]), filterRow(filter, row, prev, bpp)]);
		prev = row;
		return line;
	});
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(rows.length, 4);
	ihdr[8] = 8;
	ihdr[9] = alpha ? 6 : 2;
	const zipped = deflateSync(Buffer.concat(raw));
	const half = Math.floor(zipped.length / 2);
	return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zipped.subarray(0, half)), chunk("IDAT", zipped.subarray(half)), chunk("IEND", Buffer.alloc(0))]);
}

export const gradient = (w: number, h: number): Pixel[][] => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x): Pixel => [(x * 37 + y * 11) & 255, (x * 5 + y * 71) & 255, (x * y * 13) & 255, (x + y * 3) & 255]));
export const solid = (w: number, h: number, v: number): Pixel[][] => Array.from({ length: h }, () => Array.from({ length: w }, (): Pixel => [v, v, v]));


/** An RGB PNG of `width` × `height` whose IDAT holds exactly `raw` (filter bytes included), for malformed data. */
export function rawPng(width: number, height: number, raw: Buffer): Buffer {
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8;
	ihdr[9] = 2;
	return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
