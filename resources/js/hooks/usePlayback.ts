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
export function usePlayback(available: number, total: number, autoplay: boolean, speed = 1): Playback {
    const [revealed, setRevealed] = useState(autoplay ? 0 : total);
    const [playing, setPlaying] = useState(autoplay);
    const availableRef = useRef(available);
    const speedRef = useRef(speed);

    useEffect(() => {
        speedRef.current = speed;
    }, [speed]);

    useEffect(() => {
        availableRef.current = available;
    }, [available]);

    useEffect(() => setRevealed((current) => Math.min(current, total)), [total]);

    useEffect(() => {
        if (playing && revealed >= total) setPlaying(false);
    }, [playing, revealed, total]);

    useEffect(() => {
        if (!playing) return;

        // Draws per second grow with the count: about 5 per second at first, so single
        // dots are visible, then faster. At speed 1, 5,000 draws take about 12 seconds.
        let last = performance.now();
        let carry = 0;
        let frame = requestAnimationFrame(function tick(now) {
            const seconds = Math.min(0.1, (now - last) / 1000);
            last = now;
            setRevealed((current) => {
                carry += seconds * speedRef.current * (5 + 0.5 * current);
                const step = Math.floor(carry);
                carry -= step;
                return Math.min(total, availableRef.current, current + step);
            });
            frame = requestAnimationFrame(tick);
        });

        return () => cancelAnimationFrame(frame);
    }, [playing, total]);

    return {
        revealed,
        playing,
        play: () => setPlaying(true),
        pause: () => setPlaying(false),
        // Not capped by `total`: a caller that adds draws raises its total to match.
        add: (count) => {
            setPlaying(false);
            setRevealed((current) => current + count);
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
