import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { idAt, lookUp } from '@/utils/addresses';

/**
 * The id of the record a public page shows, whichever of its addresses brought
 * the visitor there. `missing` once it is certain there is nothing here.
 */
export function useRecordId(): { id: string | undefined; missing: boolean } {
	const { pathname } = useLocation();
	const direct = idAt(pathname);
	const [found, setFound] = useState<{ pathname: string; id: string | null } | null>(null);

	useEffect(() => {
		if (direct) return;
		let left = false;
		void lookUp(pathname).then((id) => { if (!left) setFound({ pathname, id }); });
		return () => { left = true; };
	}, [pathname, direct]);

	const answer = found?.pathname === pathname ? found.id : undefined;
	return { id: direct ?? answer ?? undefined, missing: !direct && answer === null };
}

/**
 * Shows the page under the record's own address once it has loaded: an old
 * link, or one with an id, turns into the readable one in place.
 *
 * `record` must be the one `id` asked for: while the next page loads, the
 * previous record is still here and its address must not win.
 */
export function useOwnAddress(id: string | undefined, record: { id: string; path: string } | null | undefined) {
	const navigate = useNavigate();
	const { pathname, search, hash, state } = useLocation();
	const path = record && record.id === id ? record.path : null;

	useEffect(() => {
		if (path && path !== pathname.replace(/\/+$/, '')) {
			void navigate(`${path}${search}${hash}`, { replace: true, state, preventScrollReset: true });
		}
	}, [navigate, path, pathname, search, hash, state]);
}
