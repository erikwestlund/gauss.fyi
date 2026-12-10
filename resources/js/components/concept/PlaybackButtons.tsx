import type { Playback } from '@/hooks/usePlayback';

interface Props {
    playback: Playback;
    shown: number;
    total: number;
    item: string;
    reducedMotion: boolean;
    // Called after the pile is cleared, to restore default settings.
    onReset?: () => void;
}

export function PlaybackButtons({ playback, shown, total, item, reducedMotion, onReset }: Props) {
    const full = shown >= total;

    return (
        <>
            <button type="button" className="btn btn-primary" onClick={() => playback.add(1)} disabled={full}>
                Add one {item}
            </button>
            <button type="button" className="btn" onClick={() => playback.add(100)} disabled={full}>
                Add 100
            </button>
            {playback.playing ? (
                <button type="button" className="btn" onClick={playback.pause}>
                    Pause
                </button>
            ) : (
                <button
                    type="button"
                    className="btn"
                    onClick={reducedMotion ? playback.showAll : playback.play}
                    disabled={full}
                >
                    Play
                </button>
            )}
            <button
                type="button"
                className="btn"
                onClick={() => {
                    playback.reset();
                    onReset?.();
                }}
            >
                Reset
            </button>
        </>
    );
}
