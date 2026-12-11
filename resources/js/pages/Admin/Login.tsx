import { useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { SiteLayout } from '@/layouts/SiteLayout';

interface Props {
    configured: boolean;
}

interface FlashProps {
    status?: string | null;
    error?: string | null;
}

export default function AdminLogin({ configured }: Props) {
    const { status, error } = usePage().props as FlashProps;
    const form = useForm({ token: '' });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.post('/admin/login');
    };

    return (
        <SiteLayout>
            <div className="mx-auto flex w-full max-w-md flex-col gap-5 rounded-3xl border border-rule bg-card p-6 sm:p-8">
                <div className="flex flex-col gap-1.5">
                    <p className="font-mono text-xs tracking-wider text-ink-3 uppercase">gauss.fyi CMS</p>
                    <h1 className="text-2xl font-bold tracking-tight text-ink">Editor sign in</h1>
                    <p className="text-sm text-ink-2">
                        Enter the{' '}
                        <code className="rounded bg-paper-2 px-1 py-0.5 font-mono text-xs">CMS_ADMIN_TOKEN</code>{' '}
                        configured for this environment.
                    </p>
                </div>

                {status && (
                    <p className="rounded-xl border border-series-2/40 bg-series-2/10 px-3.5 py-2.5 text-sm text-ink">
                        {status}
                    </p>
                )}

                {error && (
                    <p
                        role="alert"
                        className="rounded-xl border border-series-3/50 bg-series-3/10 px-3.5 py-2.5 text-sm text-ink"
                    >
                        {error}
                    </p>
                )}

                {!configured && (
                    <p className="rounded-xl border border-series-4/50 bg-series-4/10 px-3.5 py-2.5 text-sm text-ink-2">
                        <code className="font-mono text-xs text-ink">CMS_ADMIN_TOKEN</code> is currently empty. Set it
                        in <code className="font-mono text-xs text-ink">.env</code> (or via Ansible Vault) to enable{' '}
                        <code className="font-mono text-xs text-ink">/admin</code> and{' '}
                        <code className="font-mono text-xs text-ink">/mcp</code>.
                    </p>
                )}

                <form onSubmit={submit} className="flex flex-col gap-4">
                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                        Admin token
                        <input
                            type="password"
                            name="token"
                            autoComplete="current-password"
                            required
                            value={form.data.token}
                            onChange={(e) => form.setData('token', e.target.value)}
                            className="rounded-xl border border-rule bg-paper-2 px-3.5 py-2.5 font-mono text-sm text-ink outline-none focus:border-ink"
                            placeholder="Paste token"
                        />
                        {form.errors.token && <span className="text-xs text-series-3">{form.errors.token}</span>}
                    </label>

                    <button type="submit" disabled={form.processing} className="btn btn-primary w-full justify-center">
                        {form.processing ? 'Signing in…' : 'Sign in'}
                    </button>
                </form>
            </div>
        </SiteLayout>
    );
}
