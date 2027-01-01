import { useTranslation } from 'react-i18next';
import type { Result } from '@/utils/form';

const TONE: Record<Result, string> = {
	W: 'bg-success-soft text-success-strong',
	D: 'bg-muted text-subtle-foreground',
	L: 'bg-destructive-soft text-destructive-strong',
};

/** A team's last results as letters, the newest on the right. */
export default function FormMarks({ results, className = '' }: { results: Result[]; className?: string }) {
	const { t } = useTranslation();
	if (results.length === 0) return null;
	return (
		<span className={`flex gap-1 ${className}`}>
			{results.map((result, index) => (
				<span key={index} className={`flex size-[18px] items-center justify-center rounded text-[10px] font-extrabold ${TONE[result]}`}>
					{t(`public.match.result.${result}`).charAt(0)}
				</span>
			))}
		</span>
	);
}
