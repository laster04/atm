import { Search } from 'lucide-react';

interface SearchFieldProps {
	label: string;
	value: string;
	onChange: (value: string) => void;
	className?: string;
}

/** Narrows a list by name while the visitor types. */
export default function SearchField({ label, value, onChange, className = 'sm:w-80' }: SearchFieldProps) {
	return (
		<label className={`flex h-14 items-center gap-2.5 rounded-xl border border-border bg-card px-4 shadow-sm ${className}`}>
			<Search className="size-[18px] shrink-0 text-subtle-foreground" aria-hidden />
			<input
				type="search"
				value={value}
				onChange={(event) => onChange(event.target.value)}
				placeholder={label}
				aria-label={label}
				className="h-full w-full bg-transparent text-base outline-none placeholder:text-subtle-foreground"
			/>
		</label>
	);
}
