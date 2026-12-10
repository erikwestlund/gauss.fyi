import { useEffect, useRef, useState } from 'react';

export interface Playback {
    revealed: number;
    playing: boolean;
    play: () => void;
    pause: () => void;
    add: (count: number) => void;
    showAll: () => void;
    reset: () => void;
}

// Decides how many computed draws are shown. The worker computes ahead, so
// adding draws never waits on it, and changing a control keeps the count shown.
// With autoplay, draws drop in slowly at first and then faster.
export function usePlayback(available: number, total: number, autoplay: boolean): Playback {
    const [revealed, setRevealed] = useState(autoplay ? 0 : total);
    const [playing, setPlaying] = useState(autoplay);
    const availableRef = useRef(available);

    useEffect(() => {
        availableRef.current = available;
    }, [available]);

    useEffect(() => setRevealed((current) => Math.min(current, total)), [total]);

    useEffect(() => {
        if (playing && revealed >= total) setPlaying(false);
    }, [playing, revealed, total]);

    useEffect(() => {
        if (!playing) return;

        let frame = requestAnimationFrame(function tick() {
            setRevealed((current) =>
                Math.min(total, availableRef.current, current + Math.max(1, Math.ceil(current * 0.035))),
            );
            frame = requestAnimationFrame(tick);
        });

        return () => cancelAnimationFrame(frame);
    }, [playing, total]);

    return {
        revealed,
        playing,
        play: () => setPlaying(true),
        pause: () => setPlaying(false),
        add: (count) => {
            setPlaying(false);
            setRevealed((current) => Math.min(total, current + count));
        },
        showAll: () => {
            setPlaying(false);
            setRevealed(total);
        },
        reset: () => {
            setPlaying(false);
            setRevealed(0);
        },
    };
}
