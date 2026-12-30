/** Holds a page's place while its code is on the way (App.tsx loads pages when they are opened). */
export default function PageLoading() {
	return (
		<div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-10 sm:px-8" aria-busy="true">
			<div className="h-10 w-64 animate-pulse rounded-lg bg-muted" />
			<div className="h-96 animate-pulse rounded-2xl bg-muted" />
		</div>
	);
}
