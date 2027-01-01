import { useTranslation } from 'react-i18next';
import { SelectField } from '@/components/public';

interface TeamSelectProps {
	teams: { id: string; name: string }[];
	/** Empty for every team. */
	value: string;
	onChange: (teamId: string) => void;
}

/** Narrows a list of the season down to one of its teams. */
export default function TeamSelect({ teams, value, onChange }: TeamSelectProps) {
	const { t, i18n } = useTranslation();
	return (
		<SelectField
			label={t('seasonDetail.schedule.team')}
			all={t('seasonDetail.schedule.allTeams')}
			options={[...teams].sort((a, b) => a.name.localeCompare(b.name, i18n.language)).map((team) => ({ value: team.id, label: team.name }))}
			value={value}
			onChange={onChange}
			className="sm:w-72"
		/>
	);
}
