import type { CSSProperties } from 'react';
import { DARK_INK, onWhite, parseHex, type Rgb } from '@/utils/color';

/** The shell's colour until a team picks its own. */
export const DEFAULT_TEAM_COLOR = '#003E7E';

const css = (rgb: Rgb): string => `rgb(${rgb.map(Math.round).join(' ')})`;

/**
 * The team's colour as the shell's custom properties. A manager may pick any
 * colour, a pale or a yellow one included, so what is written on it and what is
 * written in it are worked out rather than assumed to be readable.
 *
 * - `--team`: the colour itself, for surfaces
 * - `--team-ink`: text and icons on it
 * - `--team-text`: the colour used as text on white, darkened until it reads
 * - `--team-mark`: the colour as a mark on white; here the same as the text
 * - `--team-soft`: a tint for quiet surfaces
 * - `--team-pressed`, `--team-hover`: the open and the pointed-at place in the side menu
 */
export function teamTheme(color: string | null | undefined): CSSProperties {
	const rgb = parseHex(color || DEFAULT_TEAM_COLOR) ?? parseHex(DEFAULT_TEAM_COLOR)!;
	let text = rgb;
	while (onWhite(text) < 5) text = text.map((c) => c * 0.9) as Rgb;
	return {
		'--team': css(rgb),
		'--team-ink': onWhite(rgb) < 3.2 ? DARK_INK : '#ffffff',
		'--team-text': css(text),
		'--team-mark': css(text),
		'--team-soft': css(rgb.map((c) => 255 - (255 - c) * 0.1) as Rgb),
		'--team-pressed': 'rgb(0 0 0 / 0.2)',
		'--team-hover': 'rgb(0 0 0 / 0.1)',
	} as CSSProperties;
}
