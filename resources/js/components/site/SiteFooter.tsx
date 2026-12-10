// The author on the left, with links, and the site's status on the right.
const LINK = 'font-semibold text-ink underline decoration-rule underline-offset-4 hover:decoration-ink';

export function SiteFooter() {
    return (
        <footer className="mt-10 flex flex-col gap-6 border-t border-rule pt-8 pb-4 text-sm text-ink-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1.5">
                <p>
                    Created by{' '}
                    <a href="https://erik-westlund.academic.page" className={LINK}>
                        Erik Westlund
                    </a>
                </p>
                <p className="flex gap-4">
                    <a href="https://github.com/erikwestlund" className={LINK}>
                        GitHub
                    </a>
                </p>
            </div>
            <div className="flex items-center gap-3">
                <img src="/images/under-construction.gif" alt="" width={56} height={56} className="rounded-lg" />
                <p className="font-semibold text-ink">gauss.fyi is Under Construction!</p>
            </div>
        </footer>
    );
}
