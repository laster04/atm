import { Suspense, useState } from 'react';
import { Outlet } from 'react-router-dom';
import PublicHeader from './PublicHeader';
import PublicFooter from './PublicFooter';
import ErrorBoundary from '../ErrorBoundary';
import PageLoading from '../PageLoading';
import { LightChromeContext, PoweredByAtm } from './chrome';

/**
 * The shell every public page sits in. Pages render their own hero, so the
 * layout owns only the chrome above and below it.
 */
export default function PublicLayout() {
	// A Turnaj Plus page switches this on for as long as it is shown.
	const [light, setLight] = useState(false);

	return (
		<LightChromeContext.Provider value={setLight}>
			<div className="flex min-h-screen flex-col bg-background">
				{!light && <PublicHeader />}
				{/* A screen tall even while the page loads: the footer would otherwise
				    show up first and jump away once the content arrives. */}
				<main className="min-h-screen">
					<ErrorBoundary>
						<Suspense fallback={<PageLoading />}>
							<Outlet />
						</Suspense>
					</ErrorBoundary>
				</main>
				{light ? (
					<footer className="flex justify-center border-t border-border px-4 py-5">
						<PoweredByAtm />
					</footer>
				) : (
					<PublicFooter />
				)}
			</div>
		</LightChromeContext.Provider>
	);
}
