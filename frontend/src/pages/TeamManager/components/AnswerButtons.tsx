import { useTranslation } from 'react-i18next';
import { Check, HelpCircle, X } from 'lucide-react';
import { AttendanceStatus } from '@types';

/** The three answers a player can give. "No response" is a state, not a choice. */
const ANSWERS: { status: AttendanceStatus; icon: typeof Check; tone: string }[] = [
	{ status: AttendanceStatus.ATTENDING, icon: Check, tone: '#166534' },
	{ status: AttendanceStatus.MAYBE, icon: HelpCircle, tone: '#92400e' },
	{ status: AttendanceStatus.NOT_ATTENDING, icon: X, tone: '#991b1b' },
];

interface AnswerButtonsProps {
	/** Whose answer it is, so that the icons make sense read aloud. */
	name: string;
	value: AttendanceStatus;
	onChange: (status: AttendanceStatus) => void;
}

/** A manager answering for one player. */
export default function AnswerButtons({ name, value, onChange }: AnswerButtonsProps) {
	const { t } = useTranslation();
	return (
		<span role="group" aria-label={name} className="flex shrink-0 gap-1.5">
			{ANSWERS.map(({ status, icon: Icon, tone }) => {
				const selected = value === status;
				return (
					<button
						key={status}
						type="button"
						onClick={() => onChange(status)}
						className="flex size-11 items-center justify-center rounded-lg border border-border"
						style={selected ? { backgroundColor: tone, borderColor: tone, color: '#ffffff' } : undefined}
						aria-label={t(`teamManagement.events.status.${status}`)}
						aria-pressed={selected}
					>
						<Icon className="size-4" aria-hidden />
					</button>
				);
			})}
		</span>
	);
}
