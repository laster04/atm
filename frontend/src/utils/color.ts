export type Rgb = [number, number, number];

/** What is written on a colour too light for white. */
export const DARK_INK = '#0F172A';

export const parseHex = (hex: string): Rgb | null => {
	const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
	return match ? [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)] : null;
};

const luminance = (rgb: Rgb): number => {
	const [r, g, b] = rgb.map((channel) => {
		const c = channel / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Contrast of a colour against white, from 1 to 21. */
export const onWhite = (rgb: Rgb): number => 1.05 / (luminance(rgb) + 0.05);

/** White on most colours, dark on a pale or a yellow one. */
export const inkOn = (hex: string): string => {
	const rgb = parseHex(hex);
	return rgb && onWhite(rgb) < 3.2 ? DARK_INK : '#ffffff';
};
