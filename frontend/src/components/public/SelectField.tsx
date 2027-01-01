import { ChevronDown } from 'lucide-react';

interface SelectFieldProps {
	label: string;
	/** What stands for no choice, e.g. "All leagues"; left out when one has to be picked. */
	all?: string;
	options: { value: string; label: string }[];
	value: string;
	onChange: (value: string) => void;
	className?: string;
}

/** A filter with its name inside the box, above what is chosen. */
export default function SelectField({ label, all, options, value, onChange, className = 'sm:w-64' }: SelectFieldProps) {
	return (
		<label className={`relative flex h-14 min-w-0 rounded-xl border border-border bg-card shadow-sm ${className}`}>
			<span className="pointer-events-none absolute left-4 top-2 text-xs text-subtle-foreground">{label}</span>
			<select
				value={value}
				onChange={(event) => onChange(event.target.value)}
				className="size-full min-w-0 cursor-pointer appearance-none truncate rounded-xl bg-transparent pb-1.5 pl-4 pr-9 pt-6 text-[15px] font-semibold"
			>
				{all !== undefined && <option value="">{all}</option>}
				{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
			</select>
			<ChevronDown className="pointer-events-none absolute right-3.5 top-5 size-4" aria-hidden />
		</label>
	);
}
