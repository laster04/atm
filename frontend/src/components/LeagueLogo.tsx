import LogoImage from '@/components/LogoImage';

interface LeagueLogoProps {
	name: string;
	logo?: string | null;
	/** Size, rounding and the letter's size. */
	className?: string;
}

/** A league's logo beside its name, or its first letter when it has none. */
export default function LeagueLogo({ name, logo, className = 'size-11 rounded-xl text-base' }: LeagueLogoProps) {
	return (
		<LogoImage
			src={logo}
			className={`shrink-0 object-cover ${className}`}
			fallback={
				<span aria-hidden className={`flex shrink-0 items-center justify-center bg-accent font-extrabold text-accent-foreground ${className}`}>
					{name.charAt(0).toUpperCase()}
				</span>
			}
		/>
	);
}
