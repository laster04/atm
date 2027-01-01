interface SegmentsProps<T extends string> {
	options: { value: T; label: string }[];
	value: T;
	onChange: (value: T) => void;
	className?: string;
}

/** Two or three views of one list, side by side, across the whole width of a phone. */
export default function Segments<T extends string>({ options, value, onChange, className = 'sm:w-96' }: SegmentsProps<T>) {
	return (
		<div className={`flex gap-1 rounded-xl bg-border p-1 ${className}`}>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					aria-pressed={value === option.value}
					onClick={() => onChange(option.value)}
					className={`h-11 flex-auto basis-0 whitespace-nowrap rounded-lg px-1.5 text-sm font-semibold min-[360px]:text-[15px] ${value === option.value ? 'bg-card shadow-sm' : 'text-subtle-foreground hover:text-foreground'}`}
				>
					{option.label}
				</button>
			))}
		</div>
	);
}
