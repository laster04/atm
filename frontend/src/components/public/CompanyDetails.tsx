import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { COMPANY, phoneHref } from '@/content/company';

/** The company behind ATM and how to reach it, as a list of facts. */
export default function CompanyDetails() {
	const { t } = useTranslation();
	const link = 'font-semibold text-primary hover:underline';

	const rows: [string, ReactNode][] = [
		['operator', COMPANY.name],
		['address', <>{COMPANY.street}<br />{COMPANY.city}<br />{t('company.country')}</>],
		['director', COMPANY.director],
		['email', COMPANY.email && <a href={`mailto:${COMPANY.email}`} className={link}>{COMPANY.email}</a>],
		['phone', COMPANY.phone && <a href={phoneHref(COMPANY.phone)} className={link}>{COMPANY.phone}</a>],
		['ico', COMPANY.ico],
		['dic', COMPANY.dic],
		['register', t('company.registerEntry')],
	];

	return (
		<dl className="flex flex-col gap-3 text-[15px] leading-relaxed">
			{rows.filter(([, value]) => value).map(([key, value]) => (
				<div key={key} className="flex flex-col">
					<dt className="text-[13px] text-muted-foreground">{t(`company.fields.${key}`)}</dt>
					<dd className="break-words">{value}</dd>
				</div>
			))}
		</dl>
	);
}
