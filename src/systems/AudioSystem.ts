import { useEffect, useRef } from 'react';

/** Original generated ambience. It uses no recordings or remote audio files. */
export function useAmbientAudio(enabled: boolean, volume: number) {
  const masterRef = useRef<GainNode | null>(null);
  const volumeRef = useRef(volume);
  useEffect(() => {
    volumeRef.current = volume;
    const master = masterRef.current;
    if (master) master.gain.setTargetAtTime(0.026 * volume, master.context.currentTime, 0.08);
  }, [volume]);
  useEffect(() => {
    if (!enabled) return;
    let context: AudioContext | undefined;
    let master: GainNode | undefined;
    let interval: number | undefined;
    const sustained: OscillatorNode[] = [];

    const start = () => {
      if (context) return;
      context = new AudioContext();
      master = context.createGain();
      masterRef.current = master;
      master.gain.value = 0.0001;
      master.connect(context.destination);
      master.gain.setTargetAtTime(0.026 * volumeRef.current, context.currentTime, 0.8);

      [110, 164.81].forEach((frequency, index) => {
        const voice = context!.createOscillator();
        const level = context!.createGain();
        voice.type = index === 0 ? 'triangle' : 'sine';
        voice.frequency.value = frequency;
        level.gain.value = index === 0 ? 0.12 : 0.055;
        voice.connect(level);
        level.connect(master!);
        voice.start();
        sustained.push(voice);
      });

      const notes = [220, 277.18, 329.63, 277.18, 246.94, 329.63, 392, 329.63];
      let note = 0;
      interval = window.setInterval(() => {
        if (!context || !master) return;
        const now = context.currentTime;
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = notes[note++ % notes.length];
        envelope.gain.setValueAtTime(0.0001, now);
        envelope.gain.exponentialRampToValueAtTime(0.12, now + 0.035);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
        oscillator.connect(envelope);
        envelope.connect(master);
        oscillator.start(now);
        oscillator.stop(now + 0.85);
      }, 820);
    };

    if (navigator.userActivation?.hasBeenActive) start();
    else window.addEventListener('pointerdown', start, { once: true });
    return () => {
      window.removeEventListener('pointerdown', start);
      if (interval !== undefined) window.clearInterval(interval);
      sustained.forEach((voice) => voice.stop());
      void context?.close();
      masterRef.current = null;
    };
  }, [enabled]);
}
