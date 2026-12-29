/** The languages the widget can show; its texts are the `embed` section of the app's locale file. */
export const EMBED_LANGS = ['cs', 'en', 'sk', 'de'] as const;
export type EmbedLang = (typeof EMBED_LANGS)[number];

/** The widget language for a tag from an address or the app; Czech for one it does not speak. */
export const embedLangOf = (tag: string | null): EmbedLang =>
	EMBED_LANGS.find((lang) => lang === tag?.split('-')[0]) ?? 'cs';
