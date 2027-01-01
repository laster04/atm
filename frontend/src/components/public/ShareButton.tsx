import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Share2 } from 'lucide-react';

/** For a navy or team-coloured band: the phone's own share sheet where there is one, else the link on the clipboard. */
export default function ShareButton({ title }: { title: string }) {
	const { t } = useTranslation();
	const [copied, setCopied] = useState(false);

	const share = async () => {
		const url = window.location.href;
		try {
			if (navigator.share) {
				await navigator.share({ title, url });
				return;
			}
			await navigator.clipboard.writeText(url);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch {
			// The share sheet was closed; nothing to do.
		}
	};

	return (
		<button
			type="button"
			onClick={share}
			className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 text-sm font-semibold text-white hover:bg-white/15 sm:px-3.5"
		>
			{copied ? <Check className="size-4" aria-hidden /> : <Share2 className="size-4" aria-hidden />}
			<span className="sr-only sm:not-sr-only" aria-live="polite">{copied ? t('gameDetail.copied') : t('gameDetail.share')}</span>
		</button>
	);
}
