export interface SectionTab<T extends string> {
	value: T;
	label: string;
	icon?: React.ReactNode;
}

interface SectionTabsProps<T extends string> {
	tabs: SectionTab<T>[];
	value: T;
	onChange: (value: T) => void;
}

/**
 * The strip of underline tabs a detail page hangs its sections from. It sits
 * directly under the hero, on white. Five sections fit a phone side by side,
 * without icons; more of them, or longer names, scroll sideways.
 */
export default function SectionTabs<T extends string>({ tabs, value, onChange }: SectionTabsProps<T>) {
	return (
		<div className="border-b border-border bg-card">
			<div className="no-scrollbar mx-auto flex max-w-[1600px] overflow-x-auto px-1 sm:gap-1 sm:px-8">
				{tabs.map((tab) => {
					const active = tab.value === value;
					return (
						<button
							key={tab.value}
							type="button"
							onClick={() => onChange(tab.value)}
							aria-current={active ? 'true' : undefined}
							className={[
								'flex h-12 flex-auto shrink-0 items-center justify-center gap-2 whitespace-nowrap border-b-[3px] px-1.5 text-[13px] transition-colors min-[360px]:px-2 min-[360px]:text-sm sm:h-14 sm:flex-none sm:px-4',
								active
									? 'border-primary font-semibold text-primary'
									: 'border-transparent font-medium text-subtle-foreground hover:text-foreground',
							].join(' ')}
						>
							{tab.icon && <span className="hidden sm:block">{tab.icon}</span>}
							{tab.label}
						</button>
					);
				})}
			</div>
		</div>
	);
}
