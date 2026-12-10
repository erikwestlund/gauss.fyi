interface Props {
    playing: boolean;
    finished: boolean;
    onPlay: () => void;
    onPause: () => void;
    onStep: () => void;
    onReset: () => void;
}

const button =
    'rounded-md border border-rule bg-raised px-3 py-1.5 text-sm font-medium text-ink hover:border-ink-3 disabled:cursor-not-allowed disabled:opacity-50';

export function PlaybackControls({ playing, finished, onPlay, onPause, onStep, onReset }: Props) {
    return (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Playback">
            {playing ? (
                <button type="button" className={button} onClick={onPause}>
                    Pause
                </button>
            ) : (
                <button type="button" className={button} onClick={onPlay} disabled={finished}>
                    Play
                </button>
            )}
            <button type="button" className={button} onClick={onStep} disabled={finished}>
                Step
            </button>
            <button type="button" className={button} onClick={onReset}>
                Reset
            </button>
        </div>
    );
}
